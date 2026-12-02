import { MOODS } from "@/config/music";
import type { MusicMood } from "@/lib/types";

/*
 * Original background music, composed and synthesised in code. Because the
 * app writes every note itself, nobody else owns the result: there are no
 * licences, attributions or Content ID claims to manage.
 *
 * Each mood is a small arrangement (drums, bass, chords, a hook/arpeggio)
 * with seeded variations (key, progression, patterns), so different posts
 * get different tracks. The beat grid is exact, so the editor cuts on the beat.
 */

export const SAMPLE_RATE = 44100;

/** Deterministic PRNG so the same seed always gives the same track. */
function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

const PROGRESSIONS_MAJOR = [
  [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], // I V vi IV
  [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], // I vi IV V
  [[5, 9, 12], [7, 11, 14], [9, 12, 16], [0, 4, 7]], // IV V vi I
];
const PROGRESSIONS_CHILL = [
  [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [9, 12, 16, 19]], // ii7 V7 Imaj7 vi7
  [[0, 4, 7, 11], [9, 12, 16, 19], [2, 5, 9, 12], [7, 11, 14, 17]],
];
const PROGRESSIONS_MINOR = [
  [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], // i VI III VII
  [[0, 3, 7], [10, 14, 17], [8, 12, 15], [7, 11, 14]], // i VII VI V
];

class Mix {
  readonly L: Float32Array;
  readonly R: Float32Array;
  readonly length: number;
  constructor(length: number) {
    this.length = length;
    this.L = new Float32Array(length);
    this.R = new Float32Array(length);
  }
  add(i: number, v: number, pan = 0) {
    if (i < 0 || i >= this.length) return;
    this.L[i] += v * (1 - Math.max(0, pan));
    this.R[i] += v * (1 + Math.min(0, pan));
  }
}

/** Schroeder reverb on a mono send, returned as a stereo-ish wet signal. */
function reverb(input: Float32Array, mix: Mix, amount: number) {
  const combs = [1557, 1617, 1491, 1422].map((d) => ({ d, buf: new Float32Array(d), i: 0, fb: 0.78 }));
  const allpasses = [225, 556].map((d) => ({ d, buf: new Float32Array(d), i: 0 }));
  for (let n = 0; n < input.length; n++) {
    let s = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.buf[c.i] = input[n] + y * c.fb;
      c.i = (c.i + 1) % c.d;
      s += y;
    }
    s /= combs.length;
    for (const a of allpasses) {
      const y = a.buf[a.i];
      a.buf[a.i] = s + y * 0.5;
      a.i = (a.i + 1) % a.d;
      s = y - s * 0.5;
    }
    mix.L[n] += s * amount;
    mix.R[n] += s * amount * 0.92;
  }
}

export interface ComposedTrack {
  left: Float32Array;
  right: Float32Array;
  bpm: number;
}

/** Composes `seconds` of music for a mood. */
export function compose(mood: MusicMood, seed: number, seconds: number): ComposedTrack {
  const spec = MOODS[mood];
  const rand = rng(seed * 7919 + mood.length);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const sr = SAMPLE_RATE;
  const beat = 60 / spec.bpm;
  const step = beat / 4;
  const bar = beat * 4;
  const bars = Math.ceil(seconds / bar) + 1;
  const length = Math.ceil(bars * bar * sr);
  const mix = new Mix(length); // drums
  const bed = new Mix(length); // music (ducked by the kick)
  const send = new Float32Array(length); // reverb send
  const duck = new Float32Array(length).fill(1); // sidechain from the kick

  const root = 45 + Math.floor(rand() * 7); // A2..D#3
  const prog = pick(mood === "hype" ? PROGRESSIONS_MINOR : mood === "chill" ? PROGRESSIONS_CHILL : PROGRESSIONS_MAJOR);

  /* ---- instruments ---- */
  const noise = () => rand() * 2 - 1;

  function kick(t: number, gain = 1, long = false) {
    const start = Math.round(t * sr);
    const dur = long ? 0.9 : 0.32;
    let phase = 0;
    for (let k = 0; k < dur * sr; k++) {
      const tt = k / sr;
      const f = (long ? midiHz(root - 12) : 48) + (long ? 90 : 110) * Math.exp(-tt * 38);
      phase += (2 * Math.PI * f) / sr;
      const env = Math.exp(-tt * (long ? 3.2 : 9));
      const v = Math.tanh(Math.sin(phase) * env * 1.6) * gain * 0.75;
      mix.add(start + k, v);
    }
    // Sidechain: duck the music bed right after each kick.
    for (let k = 0; k < 0.22 * sr; k++) {
      const i = start + k;
      if (i < length) duck[i] = Math.min(duck[i], 1 - 0.55 * Math.exp(-(k / sr) * 14));
    }
  }

  function snare(t: number, gain = 1, clap = false) {
    const start = Math.round(t * sr);
    let prev = 0;
    for (let k = 0; k < 0.25 * sr; k++) {
      const tt = k / sr;
      const n = noise();
      const hp = n - prev; // brighten the noise
      prev = n;
      const bursts = clap ? (tt < 0.03 ? (Math.floor(tt / 0.01) % 2 === 0 ? 1 : 0.4) : 1) : 1;
      const env = Math.exp(-tt * (clap ? 16 : 22)) * bursts;
      const tone = clap ? 0 : Math.sin(2 * Math.PI * 185 * tt) * Math.exp(-tt * 30) * 0.5;
      const v = (hp * 0.24 + tone) * env * gain * 0.5;
      mix.add(start + k, v, 0.05);
      send[start + k] += v * 0.25;
    }
  }

  function hat(t: number, gain = 1, open = false, pan = 0.25) {
    const start = Math.round(t * sr);
    let p1 = 0;
    let p2 = 0;
    const dur = open ? 0.22 : 0.05;
    for (let k = 0; k < dur * sr; k++) {
      const n = noise();
      const h1 = n - p1;
      const h2 = h1 - p2;
      p1 = n;
      p2 = h1;
      const v = h2 * Math.exp(-(k / sr) * (open ? 22 : 80)) * gain * 0.065;
      mix.add(start + k, v, pan);
    }
  }

  function bass(t: number, midi: number, dur: number, gain = 1) {
    const start = Math.round(t * sr);
    const f = midiHz(midi);
    let lp = 0;
    for (let k = 0; k < dur * sr; k++) {
      const tt = k / sr;
      const env = Math.min(1, tt / 0.006) * Math.min(1, (dur - tt) / 0.03) * (0.75 + 0.25 * Math.exp(-tt * 6));
      const ph = 2 * Math.PI * f * tt;
      const raw = Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.15 * Math.sin(3 * ph);
      lp += (raw - lp) * 0.25;
      bed.add(start + k, Math.tanh(lp * 1.2) * env * gain * 0.32);
    }
  }

  /** Soft, wide chord: detuned harmonics with a slow attack (upbeat, hype). */
  function pad(t: number, notes: number[], dur: number, gain = 1) {
    const start = Math.round(t * sr);
    for (const [ni, m] of notes.entries()) {
      const f = midiHz(m);
      const pan = ni % 2 === 0 ? -0.35 : 0.35;
      for (let k = 0; k < dur * sr; k++) {
        const tt = k / sr;
        const env = Math.min(1, tt / 0.08) * Math.min(1, (dur - tt) / 0.15);
        let s = 0;
        for (let h = 1; h <= 5; h++) s += Math.sin(2 * Math.PI * f * h * tt * (1 + (h === 1 ? 0.0015 : 0))) / (h * 1.4);
        const v = s * env * gain * 0.045;
        bed.add(start + k, v, pan);
        send[start + k] += v * 0.6;
      }
    }
  }

  /** Electric-piano chord with gentle tremolo (chill). */
  function keys(t: number, notes: number[], dur: number, gain = 1) {
    const start = Math.round(t * sr);
    for (const [ni, m] of notes.entries()) {
      const f = midiHz(m);
      for (let k = 0; k < dur * sr; k++) {
        const tt = k / sr;
        const env = Math.min(1, tt / 0.004) * Math.exp(-tt * 1.4) * Math.min(1, (dur - tt) / 0.1);
        const trem = 1 + 0.12 * Math.sin(2 * Math.PI * 4.5 * tt);
        const s = Math.sin(2 * Math.PI * f * tt + 0.6 * Math.sin(2 * Math.PI * f * 2 * tt) * Math.exp(-tt * 4));
        const v = s * env * trem * gain * 0.07;
        bed.add(start + k + ni * 30, v, ni % 2 ? 0.25 : -0.25);
        send[start + k] += v * 0.5;
      }
    }
  }

  /** Plucked string (Karplus-Strong): arpeggios and acoustic strums. */
  function pluck(t: number, midi: number, gain = 1, pan = 0, decay = 0.996) {
    const start = Math.round(t * sr);
    const period = Math.max(2, Math.round(sr / midiHz(midi)));
    const buf = new Float32Array(period).map(() => noise());
    const dur = Math.round(1.2 * sr);
    let i = 0;
    for (let k = 0; k < dur; k++) {
      const a = buf[i];
      const b = buf[(i + 1) % period];
      buf[i] = ((a + b) / 2) * decay;
      i = (i + 1) % period;
      const v = a * gain * 0.16 * Math.min(1, (dur - k) / 2000);
      bed.add(start + k, v, pan);
      send[start + k] += v * 0.35;
    }
  }

  /* ---- arrangement ---- */
  const hookShape = pick([[0, 2, 1, 2], [0, 1, 2, 1], [2, 1, 0, 1], [0, 2, 0, 1]]);
  const swing = mood === "chill" ? step * 0.18 : 0;
  const at = (barIdx: number, s: number) => barIdx * bar + s * step + (s % 2 === 1 ? swing : 0);

  for (let b = 0; b < bars; b++) {
    const chord = prog[b % prog.length].map((x) => root + 12 + x);
    const bassNote = root + prog[b % prog.length][0] - (prog[b % prog.length][0] >= 7 ? 12 : 0);
    const intro = b === 0;

    if (mood === "upbeat") {
      pad(b * bar, chord, bar, 0.8);
      for (let s = 0; s < 16; s++) {
        if (!intro && s % 4 === 0) kick(at(b, s));
        if (!intro && (s === 4 || s === 12)) snare(at(b, s), 0.9, true);
        if (s % 4 === 2) hat(at(b, s), 0.9, true);
        else if (s % 2 === 1) hat(at(b, s), 0.6);
        if (s % 4 === 2) bass(at(b, s), bassNote, step * 1.6);
        // Hook: a plucked arpeggio over the chord.
        if (s % 2 === 0) pluck(at(b, s), chord[hookShape[(s / 2) % 4] % chord.length] + 12, 0.8, (s / 2) % 2 ? 0.3 : -0.3, 0.993);
      }
    } else if (mood === "chill") {
      keys(b * bar, chord, bar * 0.95, 0.9);
      const kicks = pick([[0, 7, 10], [0, 6, 10], [0, 10]]);
      for (let s = 0; s < 16; s++) {
        if (kicks.includes(s)) kick(at(b, s), 0.75);
        if (s === 4 || s === 12) snare(at(b, s), 0.55);
        if (s % 2 === 0) hat(at(b, s), s % 4 === 0 ? 0.5 : 0.35);
      }
      bass(at(b, 0), bassNote, beat * 1.5, 0.9);
      bass(at(b, 10), bassNote + (rand() < 0.5 ? 7 : 12), beat * 1.2, 0.8);
      if (b % 2 === 1) pluck(at(b, 12), chord[chord.length - 1] + 12, 0.5, 0.2, 0.995);
    } else if (mood === "hype") {
      pad(b * bar, chord.map((n) => n - 12), bar, 0.7);
      const pattern = pick([[0, 3, 10], [0, 6, 11], [0, 3, 7, 10]]);
      for (let s = 0; s < 16; s++) {
        if (!intro && pattern.includes(s)) kick(at(b, s), 0.9, true);
        if (!intro && s === 8) snare(at(b, s), 1, true);
        // Hi-hats in 16ths, with a fast roll at the end of every other bar.
        if (b % 2 === 1 && s >= 14) {
          for (let r = 0; r < 3; r++) hat(at(b, s) + (r * step) / 3, 0.55);
        } else hat(at(b, s), s % 2 ? 0.45 : 0.6);
        if (s % 4 === 0) pluck(at(b, s), chord[hookShape[(s / 4) % 4] % chord.length] + 12, 0.55, 0, 0.99);
      }
    } else {
      // warm
      for (const s of [0, 3, 6, 10, 12]) {
        chord.forEach((n, i) => pluck(at(b, s) + i * 0.014, n, s === 0 ? 0.75 : 0.55, i % 2 ? 0.25 : -0.25, 0.997));
      }
      for (let s = 0; s < 16; s++) {
        if (!intro && (s === 0 || s === 8)) kick(at(b, s), 0.7);
        if (!intro && (s === 4 || s === 12)) snare(at(b, s), 0.5);
        hat(at(b, s), s % 2 ? 0.3 : 0.45, false, -0.2);
      }
      bass(at(b, 0), bassNote, beat * 1.8, 0.8);
      bass(at(b, 8), bassNote, beat * 1.8, 0.7);
    }
  }

  // Bed (everything except drums) is ducked by the kick for that pumping, produced sound.
  reverb(send, bed, 0.55);
  for (let i = 0; i < length; i++) {
    mix.L[i] += bed.L[i] * (0.55 + 0.45 * duck[i]);
    mix.R[i] += bed.R[i] * (0.55 + 0.45 * duck[i]);
  }

  // Master: gentle saturation, then normalise.
  let peak = 0;
  const out = Math.min(length, Math.ceil(seconds * sr));
  for (let i = 0; i < out; i++) {
    mix.L[i] = Math.tanh(mix.L[i] * 1.3);
    mix.R[i] = Math.tanh(mix.R[i] * 1.3);
    peak = Math.max(peak, Math.abs(mix.L[i]), Math.abs(mix.R[i]));
  }
  const g = peak > 0 ? 0.89 / peak : 1;
  const left = mix.L.subarray(0, out).map((v) => v * g);
  const right = mix.R.subarray(0, out).map((v) => v * g);
  return { left, right, bpm: spec.bpm };
}

/** 16-bit stereo WAV. */
export function toWav(track: ComposedTrack): Buffer {
  const n = track.left.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, track.left[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, track.right[i])) * 32767), 46 + i * 4);
  }
  return buf;
}
