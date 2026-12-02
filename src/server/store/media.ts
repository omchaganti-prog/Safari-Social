import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Metadata } from "sharp";
import { MEDIA_LIMITS } from "@/config/platforms";
import { DATA_DIR, uploadLimits } from "@/server/config";
import type { MediaAnalysis, MediaAsset } from "@/lib/types";
import { readJson, updateJson } from "./json-file";

const INDEX = path.join(DATA_DIR, "media.json");
const MEDIA_DIR = path.join(DATA_DIR, "media");

/** "frame-N" are the still frames taken from a video. */
export type MediaFileVariant = "original" | "display" | "thumb" | `frame-${number}`;

function assetDir(id: string) {
  // ids are server-generated UUIDs; validate to prevent path traversal.
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Invalid media id");
  return path.join(MEDIA_DIR, id);
}

export class UploadRejectedError extends Error {}

export async function listMedia(): Promise<MediaAsset[]> {
  const all = await readJson<MediaAsset[]>(INDEX, []);
  return all.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function getMedia(id: string): Promise<MediaAsset | undefined> {
  return (await readJson<MediaAsset[]>(INDEX, [])).find((m) => m.id === id);
}

export async function updateMedia(
  id: string,
  patch: Partial<MediaAsset>,
): Promise<MediaAsset | undefined> {
  let updated: MediaAsset | undefined;
  await updateJson<MediaAsset[]>(INDEX, [], (all) =>
    all.map((m) => {
      if (m.id !== id) return m;
      updated = { ...m, ...patch };
      return updated;
    }),
  );
  return updated;
}

export async function setAnalysis(id: string, analysis: MediaAnalysis) {
  return updateMedia(id, { analysis, analysisStatus: "done", analysisError: null });
}

async function findDuplicate(sha256: string) {
  return (await readJson<MediaAsset[]>(INDEX, [])).find((m) => m.sha256 === sha256);
}

function newAsset(fields: Pick<MediaAsset, "id" | "kind" | "originalName" | "mimeType" | "sizeBytes" | "width" | "height" | "sha256"> & Partial<MediaAsset>): MediaAsset {
  return {
    uploadedAt: new Date().toISOString(),
    analysisStatus: "pending",
    analysisError: null,
    analysis: null,
    usedInProjects: [],
    ...fields,
  };
}

/**
 * Validates and stores one uploaded photo. The original bytes are kept
 * untouched (the authentic file). Display and thumbnail copies are
 * auto-rotated and have metadata such as GPS location stripped.
 * Returns the existing asset when the exact same file was uploaded before.
 */
export async function saveUpload(
  file: File,
): Promise<{ asset: MediaAsset; duplicate: boolean }> {
  if (file.type.startsWith("video/")) {
    throw new UploadRejectedError(`"${file.name}" is a video; upload it as a video.`);
  }
  if (file.size > uploadLimits.maxFileBytes) {
    throw new UploadRejectedError(`"${file.name}" is larger than 20 MB.`);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  let meta: Metadata;
  try {
    meta = await sharp(bytes).metadata();
  } catch {
    throw new UploadRejectedError(`"${file.name}" isn't a readable image.`);
  }
  const format = meta.format ?? "unknown";
  if (!(uploadLimits.acceptedFormats as readonly string[]).includes(format)) {
    const hint =
      format === "heif"
        ? " iPhone HEIC photos aren't supported yet: export as JPEG, or set Camera > Formats to 'Most Compatible'."
        : "";
    throw new UploadRejectedError(`"${file.name}" is not a JPEG, PNG or WebP photo.${hint}`);
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const existing = await findDuplicate(sha256);
  if (existing) return { asset: existing, duplicate: true };

  const asset = await storePhoto(bytes, format, sha256, { originalName: file.name.slice(0, 200) });
  return { asset, duplicate: false };
}

/** Writes a validated photo (original + display + thumbnail) and indexes it. */
async function storePhoto(bytes: Buffer, format: string, sha256: string, extra: Partial<MediaAsset> & { originalName: string }) {
  const id = randomUUID();
  const dir = assetDir(id);
  await mkdir(dir, { recursive: true });
  const ext = format === "jpeg" ? "jpg" : format;
  await writeFile(path.join(dir, `original.${ext}`), bytes);

  const rotated = sharp(bytes).rotate(); // apply EXIF orientation, drop metadata
  const meta = await rotated.clone().metadata();
  const portrait = (meta.orientation ?? 1) >= 5;
  await rotated
    .clone()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(path.join(dir, "display.jpg"));
  await rotated
    .clone()
    .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(path.join(dir, "thumb.webp"));

  const asset = newAsset({
    id,
    kind: "photo",
    mimeType: `image/${format}`,
    sizeBytes: bytes.length,
    // Full original size (after rotation), so low-resolution photos can be flagged.
    width: (portrait ? meta.height : meta.width) ?? 0,
    height: (portrait ? meta.width : meta.height) ?? 0,
    sha256,
    ...extra,
  });
  await updateJson<MediaAsset[]>(INDEX, [], (all) => [...all, asset]);
  return asset;
}

/**
 * Stores an AI-generated shot. It is marked origin "ai" everywhere it
 * appears, and comes with a description instead of a vision analysis.
 */
export async function saveGeneratedPhoto(input: { bytes: Buffer; prompt: string; basedOn: string | null; label: string }) {
  const meta = await sharp(input.bytes).metadata();
  const format = meta.format === "jpeg" || meta.format === "webp" ? meta.format : "png";
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  return storePhoto(input.bytes, format, sha256, {
    originalName: `AI shot - ${input.label}`.slice(0, 120),
    origin: "ai",
    aiPrompt: input.prompt,
    aiBasedOn: input.basedOn,
    analysisStatus: "done",
    analysis: {
      summary: `AI-generated shot: ${input.label}.`,
      mainSubject: input.label,
      setting: "AI-generated image",
      visibleElements: [],
      visibleText: [],
      peoplePresent: false,
      peopleNotes: "",
      licensePlatesVisible: false,
      qualityIssues: [],
      contentOpportunities: [],
      regions: [],
      model: "generated",
      analyzedAt: new Date().toISOString(),
    },
  });
}

/** Identifies MP4, MOV and WebM files from their first bytes. */
function detectVideo(head: Buffer): { mime: string; ext: string } | null {
  if (head.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    return { mime: "video/webm", ext: "webm" };
  }
  const box = head.subarray(4, 8).toString("latin1");
  if (box === "ftyp") {
    const brand = head.subarray(8, 12).toString("latin1");
    return brand === "qt  " ? { mime: "video/quicktime", ext: "mov" } : { mime: "video/mp4", ext: "mp4" };
  }
  if (["moov", "mdat", "wide", "free"].includes(box)) return { mime: "video/quicktime", ext: "mov" };
  return null;
}

/**
 * Stores one uploaded video plus still frames taken from it in the browser
 * (used for the thumbnail and for AI analysis). The video is kept untouched.
 */
export async function saveVideo(input: {
  file: File;
  frames: File[];
  frameTimes: number[];
  durationSec: number;
}): Promise<{ asset: MediaAsset; duplicate: boolean }> {
  const { file, frames } = input;
  if (file.size > MEDIA_LIMITS.videoMaxBytes) {
    throw new UploadRejectedError(`"${file.name}" is larger than 250 MB.`);
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = detectVideo(bytes.subarray(0, 16));
  if (!type) throw new UploadRejectedError(`"${file.name}" is not an MP4, MOV or WebM video.`);
  if (frames.length === 0 || frames.length > MEDIA_LIMITS.videoFrames + 2) {
    throw new UploadRejectedError(`Couldn't read frames from "${file.name}".`);
  }
  if (!Number.isFinite(input.durationSec) || input.durationSec <= 0) {
    throw new UploadRejectedError(`Couldn't read the length of "${file.name}".`);
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const existing = await findDuplicate(sha256);
  if (existing) return { asset: existing, duplicate: true };

  // Validate and normalise every frame before writing anything.
  const frameJpegs: Buffer[] = [];
  let width = 0;
  let height = 0;
  for (const frame of frames) {
    try {
      const img = sharp(Buffer.from(await frame.arrayBuffer()));
      const { data, info } = await img
        .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      frameJpegs.push(data);
      if (!width) ({ width, height } = info);
    } catch {
      throw new UploadRejectedError(`Couldn't read frames from "${file.name}".`);
    }
  }

  const id = randomUUID();
  const dir = assetDir(id);
  await mkdir(path.join(dir, "frames"), { recursive: true });
  await writeFile(path.join(dir, `original.${type.ext}`), bytes);
  await Promise.all(frameJpegs.map((f, i) => writeFile(path.join(dir, "frames", `frame-${i}.jpg`), f)));
  await sharp(frameJpegs[0])
    .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(path.join(dir, "thumb.webp"));

  const asset = newAsset({
    id,
    kind: "video",
    originalName: file.name.slice(0, 200),
    mimeType: type.mime,
    sizeBytes: file.size,
    width,
    height,
    sha256,
    durationSec: Math.round(input.durationSec * 10) / 10,
    frameTimes: input.frameTimes.slice(0, frameJpegs.length).map((t) => Math.round(t * 10) / 10),
  });
  await updateJson<MediaAsset[]>(INDEX, [], (all) => [...all, asset]);
  return { asset, duplicate: false };
}

function originalPath(asset: MediaAsset) {
  const ext =
    asset.mimeType === "image/jpeg" ? "jpg"
    : asset.mimeType === "video/quicktime" ? "mov"
    : asset.mimeType.split("/")[1];
  return path.join(assetDir(asset.id), `original.${ext}`);
}

/** Size of the original file, for range requests (video playback). */
export async function originalSize(asset: MediaAsset): Promise<number> {
  return (await stat(originalPath(asset))).size;
}

/** Reads bytes [start, end] of the original file without loading all of it. */
export async function readOriginalRange(asset: MediaAsset, start: number, end: number): Promise<Buffer> {
  const handle = await open(originalPath(asset), "r");
  try {
    const length = end - start + 1;
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, start);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function readMediaFile(
  asset: MediaAsset,
  variant: MediaFileVariant,
): Promise<{ bytes: Buffer; contentType: string }> {
  const dir = assetDir(asset.id);
  if (variant === "thumb") {
    return { bytes: await readFile(path.join(dir, "thumb.webp")), contentType: "image/webp" };
  }
  if (variant === "display") {
    const file = asset.kind === "video" ? path.join(dir, "frames", "frame-0.jpg") : path.join(dir, "display.jpg");
    return { bytes: await readFile(file), contentType: "image/jpeg" };
  }
  if (variant.startsWith("frame-")) {
    const n = Number(variant.slice(6));
    if (asset.kind !== "video" || !Number.isInteger(n) || n < 0 || n >= (asset.frameTimes?.length ?? 0)) {
      throw new UploadRejectedError("Unknown frame.");
    }
    return { bytes: await readFile(path.join(dir, "frames", `frame-${n}.jpg`)), contentType: "image/jpeg" };
  }
  return { bytes: await readFile(originalPath(asset)), contentType: asset.mimeType };
}

/**
 * Images sent to the AI for one asset: the photo itself, or each stored
 * video frame (with its time in the video).
 */
export async function aiImages(asset: MediaAsset): Promise<{ url: string; label: string }[]> {
  const toUrl = (b: Buffer) => `data:image/jpeg;base64,${b.toString("base64")}`;
  if (asset.kind === "photo") {
    const { bytes } = await readMediaFile(asset, "display");
    return [{ url: toUrl(bytes), label: "photo" }];
  }
  const times = asset.frameTimes ?? [];
  return Promise.all(
    times.map(async (t, i) => ({
      url: toUrl((await readMediaFile(asset, `frame-${i}`)).bytes),
      label: `frame at ${t}s`,
    })),
  );
}

export async function deleteMedia(id: string): Promise<boolean> {
  let found = false;
  await updateJson<MediaAsset[]>(INDEX, [], (all) => {
    found = all.some((m) => m.id === id);
    return all.filter((m) => m.id !== id);
  });
  if (found) await rm(assetDir(id), { recursive: true, force: true });
  return found;
}

export async function markUsed(ids: string[], projectId: string) {
  await updateJson<MediaAsset[]>(INDEX, [], (all) =>
    all.map((m) =>
      ids.includes(m.id) && !m.usedInProjects.includes(projectId)
        ? { ...m, usedInProjects: [...m.usedInProjects, projectId] }
        : m,
    ),
  );
}
