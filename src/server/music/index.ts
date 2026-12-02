import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { MusicChoice, MusicTrack } from "@/lib/types";
import { DATA_DIR } from "@/server/config";
import { runFfmpeg } from "@/server/ffmpeg";
import { readJson, updateJson } from "@/server/store/json-file";
import { MOODS } from "@/config/music";
import { compose, toWav } from "./compose";

const INDEX = path.join(DATA_DIR, "music.json");
const DIR = path.join(DATA_DIR, "music");
const CACHE = path.join(DATA_DIR, "music-cache");
const MAX_BYTES = 40 * 1024 * 1024;

export class MusicError extends Error {}


export async function listTracks(): Promise<MusicTrack[]> {
  return (await readJson<MusicTrack[]>(INDEX, [])).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function getTrack(id: string) {
  return (await readJson<MusicTrack[]>(INDEX, [])).find((t) => t.id === id);
}

function trackFile(t: Pick<MusicTrack, "id" | "mimeType">) {
  if (!/^[0-9a-f-]{36}$/.test(t.id)) throw new MusicError("Invalid track");
  const ext = t.mimeType === "audio/mpeg" ? "mp3" : t.mimeType === "audio/wav" ? "wav" : "m4a";
  return path.join(DIR, `${t.id}.${ext}`);
}

/** Identifies MP3, WAV and M4A/AAC files from their first bytes. */
function detectAudio(head: Buffer): string | null {
  if (head.subarray(0, 3).toString("latin1") === "ID3") return "audio/mpeg";
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WAVE") return "audio/wav";
  if (head.subarray(4, 8).toString("latin1") === "ftyp") return "audio/mp4";
  return null;
}

/** Decodes audio to mono 16-bit samples at a low rate (for tempo detection). */
async function decodeMono(file: string, rate = 11025, maxSec = 90): Promise<Int16Array> {
  const out = await runFfmpeg(["-t", String(maxSec), "-i", file, "-ac", "1", "-ar", String(rate), "-f", "s16le", "pipe:1"], {
    capture: true,
    friendlyError: "That audio file couldn't be read.",
  });
  return new Int16Array(out.buffer, out.byteOffset, Math.floor(out.length / 2));
}

/** Rough tempo from onset-energy autocorrelation (70-180 BPM). Null when unclear. */
export function estimateBpm(samples: Int16Array, rate = 11025): number | null {
  const hop = Math.round(rate / 100); // 10 ms
  const frames = Math.floor(samples.length / hop);
  if (frames < 400) return null;
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) e += (samples[i] / 32768) ** 2;
    energy[f] = Math.log(1e-9 + e);
  }
  const flux = new Float32Array(frames);
  for (let f = 1; f < frames; f++) flux[f] = Math.max(0, energy[f] - energy[f - 1]);
  const mean = flux.reduce((s, v) => s + v, 0) / frames;
  for (let f = 0; f < frames; f++) flux[f] -= mean;
  // Autocorrelation at fractional lags (linear interpolation), in 10 ms units.
  const ac = (lag: number) => {
    const l0 = Math.floor(lag);
    const t = lag - l0;
    let s = 0;
    for (let f = l0 + 1; f < frames; f++) s += flux[f] * (flux[f - l0] * (1 - t) + flux[f - l0 - 1] * t);
    return s / (frames - l0);
  };
  // Comb score: a true beat period also lines up at 2 and 4 beats (half bar, bar) in 4/4 music.
  let best = -Infinity;
  let bestBpm = 0;
  for (let bpm = 70; bpm <= 180; bpm += 0.5) {
    const lag = 6000 / bpm;
    if (lag * 4 >= frames - 1) continue;
    const score = ac(lag) + ac(lag * 2) + ac(lag * 4);
    if (score > best) {
      best = score;
      bestBpm = bpm;
    }
  }
  return bestBpm ? Math.round(bestBpm) : null;
}

/** Stores an uploaded track. The uploader confirms they have the rights to use it. */
export async function saveTrack(file: File): Promise<MusicTrack> {
  if (file.size > MAX_BYTES) throw new MusicError(`"${file.name}" is larger than 40 MB.`);
  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = detectAudio(bytes.subarray(0, 16));
  if (!mimeType) throw new MusicError(`"${file.name}" isn't an MP3, M4A or WAV file.`);
  const id = randomUUID();
  const track: MusicTrack = {
    id,
    name: file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) || "Track",
    mimeType,
    sizeBytes: file.size,
    durationSec: 0,
    bpm: null,
    uploadedAt: new Date().toISOString(),
  };
  await mkdir(DIR, { recursive: true });
  const dest = trackFile(track);
  await writeFile(dest, bytes);
  try {
    const full = await decodeMono(dest, 8000, 900);
    track.durationSec = Math.round((full.length / 8000) * 10) / 10;
    track.bpm = estimateBpm(await decodeMono(dest));
  } catch (err) {
    await rm(dest, { force: true });
    throw err instanceof Error ? new MusicError(err.message) : err;
  }
  if (track.durationSec < 3) {
    await rm(dest, { force: true });
    throw new MusicError(`"${file.name}" is too short to use as music.`);
  }
  await updateJson<MusicTrack[]>(INDEX, [], (all) => [...all, track]);
  return track;
}

export async function deleteTrack(id: string) {
  const t = await getTrack(id);
  if (!t) return false;
  await updateJson<MusicTrack[]>(INDEX, [], (all) => all.filter((x) => x.id !== id));
  await rm(trackFile(t), { force: true });
  return true;
}

export async function readTrack(id: string) {
  const t = await getTrack(id);
  if (!t) throw new MusicError("Track not found.");
  return { bytes: await readFile(trackFile(t)), contentType: t.mimeType };
}

export function musicLabel(choice: MusicChoice | null | undefined, tracks: MusicTrack[]): string {
  if (!choice) return "No music";
  if (choice.kind === "composed") return `${MOODS[choice.mood].label} (original)`;
  return tracks.find((t) => t.id === choice.trackId)?.name ?? "Uploaded track (missing)";
}

/**
 * The audio file for a render, at least `seconds` long, and its tempo
 * (for cutting on the beat). Composed tracks are cached.
 */
export async function prepareMusic(
  choice: MusicChoice,
  seconds: number,
): Promise<{ file: string; bpm: number | null; startSec: number } | null> {
  if (choice.kind === "upload") {
    const t = await getTrack(choice.trackId);
    if (!t) return null;
    const start = Math.max(0, Math.min(choice.startSec, Math.max(0, t.durationSec - seconds)));
    return { file: trackFile(t), bpm: t.bpm, startSec: start };
  }
  const len = Math.ceil(seconds) + 2;
  const file = path.join(CACHE, `${choice.mood}-${choice.seed}-${len}.wav`);
  try {
    await stat(file);
  } catch {
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, toWav(compose(choice.mood, choice.seed, len)));
  }
  return { file, bpm: MOODS[choice.mood].bpm, startSec: 0 };
}

export const randomSeed = () => Math.floor(Math.random() * 1_000_000);
