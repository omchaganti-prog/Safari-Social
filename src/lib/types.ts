/*
 * Domain types shared by the server (storage, AI) and the browser (UI).
 * Keep this file free of server-only imports.
 */

import type { LocationId } from "@/data/business";

export type PlatformId = "instagram" | "facebook" | "tiktok" | "google";

export type MediaKind = "photo" | "video";

/** The style of a post. Photo or video is chosen separately (MediaKind). */
export type ContentFormatId =
  | "standard"
  | "promotional"
  | "educational"
  | "behind-the-scenes"
  | "customer-focused";

/* ---- Media ----------------------------------------------------------------- */

export interface MediaAnalysis {
  summary: string;
  mainSubject: string;
  setting: string;
  visibleElements: string[];
  visibleText: string[];
  peoplePresent: boolean;
  peopleNotes: string;
  licensePlatesVisible: boolean;
  qualityIssues: string[];
  contentOpportunities: string[];
  /** Interesting areas of the frame (normalised 0-1 boxes), used to frame several shots from one photo. */
  regions?: FocusRegion[];
  model: string;
  analyzedAt: string;
}

/** A box in normalised image coordinates (0-1, origin top-left). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FocusRegion extends Box {
  label: string;
}

export type AnalysisStatus = "pending" | "running" | "done" | "failed";

export interface MediaAsset {
  id: string;
  kind: MediaKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  sha256: string;
  uploadedAt: string;
  analysisStatus: AnalysisStatus;
  analysisError: string | null;
  analysis: MediaAnalysis | null;
  /** Content projects that used this media. */
  usedInProjects: string[];
  /** Videos only: length in seconds and stored still frames (with times). */
  durationSec?: number;
  frameTimes?: number[];
  /** "upload" = Safari's real media (default); "ai" = an AI-generated shot. */
  origin?: "upload" | "ai";
  /** AI shots: the prompt used and the real photo it was based on, if any. */
  aiPrompt?: string;
  aiBasedOn?: string | null;
}

export const isAiMedia = (m: Pick<MediaAsset, "origin"> | undefined) => m?.origin === "ai";

/** Shorter side under this many pixels looks blurry when posted. */
export const LOW_RES_PX = 720;
export const isLowRes = (m: Pick<MediaAsset, "width" | "height">) =>
  m.width > 0 && Math.min(m.width, m.height) < LOW_RES_PX;

/* ---- Music ----------------------------------------------------------------- */

export type MusicMood = "upbeat" | "chill" | "hype" | "warm";

/** A music track uploaded by Safari (they confirm they have the rights). */
export interface MusicTrack {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  /** Estimated tempo, used to cut on the beat. */
  bpm: number | null;
  uploadedAt: string;
}

/** Music for a video: an original track composed by the app, or an uploaded one. */
export type MusicChoice =
  | { kind: "composed"; mood: MusicMood; seed: number }
  | { kind: "upload"; trackId: string; startSec: number };

/* ---- Business facts -------------------------------------------------------- */

export interface Fact {
  /** Stable key, e.g. "franklin.address". */
  key: string;
  /** "Business" or a location name. */
  subject: string;
  locationId: LocationId | null;
  field: string;
  value: string;
  source: string;
  verified: boolean;
  verifiedAt: string | null;
}

/* ---- Content projects and drafts ------------------------------------------- */

export type ClaimKind =
  | "price"
  | "service"
  | "hours"
  | "promotion"
  | "contact"
  | "location"
  | "other";

export interface ClaimCheck {
  text: string;
  kind: ClaimKind;
  supported: boolean;
  /** Fact key that supports the claim, when supported. */
  factKey: string | null;
  explanation: string;
  /** "rule" = automatic pattern check, "ai" = AI review. */
  source: "rule" | "ai";
}

export type QualityCategory =
  | "visual"
  | "caption"
  | "relevance"
  | "platformFit"
  | "brandConsistency"
  | "accuracy"
  /** Looks like a skilled person made it, not a template or AI. */
  | "humanFeel"
  /** Holds up against competitors' content. */
  | "standOut";

export type MediaLimit = "media-resolution" | "too-few-shots" | "media-quality";

export interface QualityScore {
  /** 0-100, the average of the category scores. */
  overall: number;
  categories: Record<QualityCategory, { score: number; reason: string }>;
  improvements: string[];
  /** Notes on the edit itself (shots, pacing, motion, text placement). */
  editNotes?: string[];
  /** What holds the score back that editing can't fix. */
  limits?: MediaLimit[];
  model: string;
  scoredAt: string;
}

export interface PlatformVariant {
  platform: PlatformId;
  headline: string;
  caption: string;
  hashtags: string[];
  textOverlay: string;
  altText: string;
  /** Why the AI wrote it this way (shown to reviewers). */
  rationale: string;
  claims: ClaimCheck[];
  quality: QualityScore | null;
  /** True when the text changed after the last quality score. */
  scoreStale: boolean;
  editedByUser: boolean;
  /** How the finished media is assembled from the real uploads. */
  plan: EditPlan | null;
  /** The finished, edited media for this platform (built from the real files). */
  render: RenderInfo | null;
  version: number;
  approvedAt: string | null;
  /** Set when a reviewer approved despite unsupported claims. */
  approvedWithWarnings: boolean;
}

/** One snippet of real media in a finished post. */
export interface EditSegment {
  mediaId: string;
  /** Video snippets: the part of the clip to use. Photos: ignored. */
  startSec: number;
  endSec: number;
  /** Photos in a video: how long to show it. */
  holdSec: number;
  /** On-screen text for this snippet (may be empty). */
  text: string;
  /** Gentle camera move for photos shown in a video. */
  motion: "none" | "zoom-in" | "zoom-out" | "pan-left" | "pan-right";
  /** How the text looks: bold outlined (creator style), boxed banner, or caption strip. */
  textStyle: "bold" | "banner" | "caption";
  /** Where the text sits, chosen to keep faces, signage and the subject clear. */
  textPosition: "top" | "middle" | "bottom";
  /** The part of the frame shown at the start and end of the shot (a camera move). Null = whole frame. */
  focus?: Box | null;
  focusEnd?: Box | null;
  /** How this snippet starts (the cut from the previous one). */
  transition?: Transition;
}

export const TRANSITIONS = ["cut", "fade", "slideleft", "slideup", "smoothleft", "circleopen", "zoomin"] as const;
export type Transition = (typeof TRANSITIONS)[number];

/**
 * The AI's edit: which real snippets, in what order, with what text, plus
 * optional branded opening and closing cards (logo + text, no imagery).
 */
export interface EditPlan {
  segments: EditSegment[];
  titleCard: string;
  endCard: string;
  /** Video posts: background music (null = silent). */
  music?: MusicChoice | null;
}

export interface AutopilotRound {
  platform: PlatformId;
  round: number;
  score: number;
  at: string;
}

/** The AI's own improve-and-check loop for a project. */
export interface AutopilotState {
  status: "running" | "done" | "stopped" | "failed";
  startedAt: string;
  finishedAt: string | null;
  targetScore: number;
  maxRounds: number;
  log: { at: string; text: string }[];
  rounds: AutopilotRound[];
  error: string | null;
  /** Set when the critic says the uploaded media is what holds the post back. */
  mediaLimit?: string | null;
}

export interface RenderInfo {
  status: "done" | "failed";
  /** Folder for this version's files, e.g. "instagram-v2" (kept per version). */
  folder: string;
  /** File names inside that folder. */
  files: string[];
  width: number;
  height: number;
  /** Fingerprint of the plan used, to detect when a re-render is needed. */
  planKey: string;
  /** Length of a finished video, in seconds. */
  durationSec: number | null;
  error: string | null;
  at: string;
}

/* ---- Competitors ------------------------------------------------------------ */

export interface CompetitorResearch {
  summary: string;
  offerings: string[];
  socialChannels: { platform: string; link: string; observations: string }[];
  contentThemes: string[];
  strengths: string[];
  weaknesses: string[];
  ideasForSafari: string[];
  sources: { title: string; url: string }[];
  model: string;
  researchedAt: string;
}

export interface Competitor {
  id: string;
  name: string;
  website: string;
  notes: string;
  createdAt: string;
  research: CompetitorResearch | null;
  researchError: string | null;
}

export interface GenerationRecord {
  at: string;
  kind: "generate" | "redo" | "rescore" | "autopilot";
  feedback: string | null;
  platforms: PlatformId[];
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface ContentProject {
  id: string;
  createdAt: string;
  updatedAt: string;
  mediaIds: string[];
  locationId: LocationId;
  platforms: PlatformId[];
  mediaKind: MediaKind;
  format: ContentFormatId;
  notes: string;
  variants: PlatformVariant[];
  mediaConcerns: string[];
  history: GenerationRecord[];
  autopilot: AutopilotState | null;
  /** The AI may create extra, AI-generated shots for this post. */
  allowGenerate?: boolean;
}

export function projectStatus(p: ContentProject): "approved" | "in-review" {
  return p.variants.length > 0 && p.variants.every((v) => v.approvedAt)
    ? "approved"
    : "in-review";
}
