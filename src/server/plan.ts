import "server-only";
import { MEDIA_LIMITS } from "@/config/platforms";
import {
  TRANSITIONS,
  isAiMedia,
  type Box,
  type EditPlan,
  type EditSegment,
  type MediaAsset,
  type MediaKind,
  type MusicChoice,
  type PlatformId,
  type Transition,
} from "@/lib/types";

/*
 * Validates and repairs an AI edit plan so the renderer only ever receives
 * real media, times inside each clip, sensible lengths, no repeated shots,
 * and at least REAL_SHARE of real (uploaded) content.
 */

export const CARD_SEC = { title: 1.8, end: 2.4 };
/** Minimum share of each post that must be Safari's real media (by time, or by slides). */
export const REAL_SHARE = 0.4;
const MOTIONS = ["none", "zoom-in", "zoom-out", "pan-left", "pan-right"] as const;

export interface RawSegment {
  media: number;
  startSec: number;
  endSec: number;
  holdSec: number;
  text: string;
  motion: string;
  textStyle?: string;
  textPosition?: string;
  focus?: Box | null;
  focusEnd?: Box | null;
  transition?: string;
}

export interface RawPlan {
  segments: RawSegment[];
  titleCard: string;
  endCard: string;
  music?: MusicChoice | null;
}

const STYLES = ["bold", "banner", "caption"] as const;
const POSITIONS = ["top", "middle", "bottom"] as const;

/** Text look and placement, with sensible defaults (bold hook on top, captions low). */
function textLook(r: RawSegment | undefined, index: number): Pick<EditSegment, "textStyle" | "textPosition"> {
  const style = (STYLES as readonly string[]).includes(r?.textStyle ?? "") ? (r!.textStyle as EditSegment["textStyle"]) : index === 0 ? "bold" : "caption";
  const position = (POSITIONS as readonly string[]).includes(r?.textPosition ?? "")
    ? (r!.textPosition as EditSegment["textPosition"])
    : style === "caption" ? "bottom" : "top";
  return { textStyle: style, textPosition: position };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const cleanText = (s: string, max = 60) => s.replace(/\s+/g, " ").trim().slice(0, max);

/** Clamps a box into the image. Tiny or invalid boxes become null; the whole frame becomes null. */
export function cleanBox(b: Box | null | undefined): Box | null {
  if (!b || ![b.x, b.y, b.w, b.h].every(Number.isFinite)) return null;
  let w = Math.min(1, Math.max(0.2, b.w));
  let h = Math.min(1, Math.max(0.2, b.h));
  const x = Math.min(1 - w, Math.max(0, b.x));
  const y = Math.min(1 - h, Math.max(0, b.y));
  if (w > 0.95 && h > 0.95) return null;
  w = Math.min(w, 1 - x);
  h = Math.min(h, 1 - y);
  return { x: round3(x), y: round3(y), w: round3(w), h: round3(h) };
}

function transitionOf(r: RawSegment): Transition {
  return (TRANSITIONS as readonly string[]).includes(r.transition ?? "") ? (r.transition as Transition) : "fade";
}

export function segmentDuration(seg: EditSegment, media: MediaAsset | undefined): number {
  if (media?.kind === "video") return Math.max(0, seg.endSec - seg.startSec);
  return seg.holdSec;
}

export function planDuration(plan: EditPlan, media: MediaAsset[]): number {
  const byId = new Map(media.map((m) => [m.id, m]));
  const body = plan.segments.reduce((s, seg) => s + segmentDuration(seg, byId.get(seg.mediaId)), 0);
  return round1(body + (plan.titleCard ? CARD_SEC.title : 0) + (plan.endCard ? CARD_SEC.end : 0));
}

/** Share of the post that is real media (by time for video, by slides for photos). */
export function realShare(plan: EditPlan, media: MediaAsset[], kind: MediaKind): number {
  const byId = new Map(media.map((m) => [m.id, m]));
  const weight = (s: EditSegment) => (kind === "video" ? segmentDuration(s, byId.get(s.mediaId)) : 1);
  const total = plan.segments.reduce((sum, s) => sum + weight(s), 0);
  if (total === 0) return 1;
  const real = plan.segments.filter((s) => !isAiMedia(byId.get(s.mediaId))).reduce((sum, s) => sum + weight(s), 0);
  return real / total;
}

function defaultPlan(media: MediaAsset[], kind: MediaKind): EditPlan {
  const real = media.filter((m) => !isAiMedia(m));
  return {
    segments: (real.length ? real : media).map((m, i) => ({
      ...textLook(undefined, i),
      mediaId: m.id,
      startSec: 0,
      endSec: m.kind === "video" ? Math.min(m.durationSec ?? 4, 4) : 0,
      holdSec: kind === "video" ? 2.5 : 0,
      text: "",
      motion: m.kind === "photo" && kind === "video" ? "zoom-in" : "none",
      focus: null,
      focusEnd: null,
      transition: "fade",
    })),
    titleCard: "",
    endCard: "",
    music: null,
  };
}

/** Same media, same moment, same framing: the viewer would see the same shot twice. */
function shotKey(s: EditSegment) {
  const box = (b: Box | null | undefined) => (b ? [b.x, b.y, b.w, b.h].map((n) => n.toFixed(2)).join(",") : "full");
  return [s.mediaId, s.startSec.toFixed(1), s.endSec.toFixed(1), box(s.focus), box(s.focusEnd)].join("|");
}

export function normalizePlan(
  raw: RawPlan | null | undefined,
  media: MediaAsset[],
  kind: MediaKind,
  platform: PlatformId,
): EditPlan {
  const segments: EditSegment[] = [];
  const seenShots = new Set<string>();
  const seenTexts = new Set<string>();
  for (const r of raw?.segments ?? []) {
    const m = media[Math.round(r.media) - 1];
    if (!m) continue;
    let seg: EditSegment;
    if (kind === "photo") {
      if (m.kind !== "photo") continue;
      seg = { mediaId: m.id, startSec: 0, endSec: 0, holdSec: 0, text: cleanText(r.text), motion: "none", ...textLook(r, segments.length), focus: cleanBox(r.focus), focusEnd: null, transition: "cut" };
    } else if (m.kind === "video") {
      const dur = m.durationSec ?? 0;
      let start = Math.max(0, Math.min(r.startSec, Math.max(0, dur - 1)));
      let end = Math.min(dur, r.endSec > start ? r.endSec : start + 3);
      if (end - start > 8) end = start + 8;
      if (end - start < 1) {
        start = Math.max(0, Math.min(start, dur - 1));
        end = Math.min(dur, start + 2);
      }
      seg = { mediaId: m.id, startSec: round1(start), endSec: round1(end), holdSec: 0, text: cleanText(r.text), motion: "none", ...textLook(r, segments.length), focus: cleanBox(r.focus), focusEnd: null, transition: transitionOf(r) };
    } else {
      const motion = (MOTIONS as readonly string[]).includes(r.motion) ? (r.motion as EditSegment["motion"]) : "zoom-in";
      seg = {
        mediaId: m.id,
        startSec: 0,
        endSec: 0,
        holdSec: round1(Math.min(4, Math.max(1.2, r.holdSec || 2.5))),
        text: cleanText(r.text),
        motion,
        ...textLook(r, segments.length),
        focus: cleanBox(r.focus),
        focusEnd: cleanBox(r.focusEnd),
        transition: transitionOf(r),
      };
    }
    // Never show the same shot twice, and never repeat the same on-screen text.
    const key = shotKey(seg);
    if (seenShots.has(key)) continue;
    seenShots.add(key);
    const textKey = seg.text.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (textKey && seenTexts.has(textKey)) seg.text = "";
    if (textKey) seenTexts.add(textKey);
    segments.push(seg);
  }

  let plan: EditPlan = {
    segments: segments.slice(0, kind === "photo" ? MEDIA_LIMITS.maxPhotosPerPost : MEDIA_LIMITS.maxSegments),
    titleCard: cleanText(raw?.titleCard ?? "", 50),
    endCard: cleanText(raw?.endCard ?? "", 50),
    music: kind === "video" ? (raw?.music ?? null) : null,
  };
  if (plan.segments.length === 0) plan = { ...defaultPlan(media, kind), titleCard: plan.titleCard, endCard: plan.endCard, music: plan.music };
  if (plan.segments[0]) plan.segments[0].transition = "cut";

  // Real content first: drop AI shots (from the end) until real media is at least REAL_SHARE.
  const byId = new Map(media.map((m) => [m.id, m]));
  const hasReal = () => plan.segments.some((s) => !isAiMedia(byId.get(s.mediaId)));
  if (!hasReal()) {
    const real = media.find((m) => !isAiMedia(m) && (kind === "video" || m.kind === "photo"));
    if (real) plan.segments.unshift(defaultPlan([real], kind).segments[0]);
  }
  while (realShare(plan, media, kind) < REAL_SHARE) {
    const idx = plan.segments.findLastIndex((s) => isAiMedia(byId.get(s.mediaId)));
    if (idx < 0) break;
    plan.segments.splice(idx, 1);
  }

  if (platform === "google") {
    // Google Business Profile posts take a single real photo, no cards or text.
    const first = plan.segments.find((s) => !isAiMedia(byId.get(s.mediaId))) ?? plan.segments[0];
    plan = { segments: first ? [{ ...first, text: "" }] : [], titleCard: "", endCard: "", music: null };
  }
  if (kind === "photo") plan.titleCard = "";

  if (kind === "video") {
    // Keep the finished video within the maximum length.
    while (plan.segments.length > 1 && planDuration(plan, media) > MEDIA_LIMITS.maxVideoSec) {
      plan.segments = plan.segments.slice(0, -1);
    }
  }
  return plan;
}

export { planKey } from "@/lib/plan-key";
