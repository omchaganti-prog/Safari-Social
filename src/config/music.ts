import type { MusicMood } from "@/lib/types";

/** Moods the app can compose original music in. */
export const MOODS: Record<MusicMood, { bpm: number; minor: boolean; label: string }> = {
  upbeat: { bpm: 118, minor: false, label: "Upbeat house" },
  chill: { bpm: 84, minor: false, label: "Chill lo-fi" },
  hype: { bpm: 140, minor: true, label: "Hype trap" },
  warm: { bpm: 100, minor: false, label: "Warm acoustic pop" },
};

export const MUSIC_MOODS = Object.keys(MOODS) as MusicMood[];
