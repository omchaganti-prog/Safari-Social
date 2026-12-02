import "server-only";
import path from "node:path";

/*
 * Server configuration. Secrets come only from environment variables
 * (.env.local, git-ignored). Nothing here is ever sent to the browser.
 */

/** Local data folder (git-ignored). Tests point this elsewhere. */
export const DATA_DIR = process.env.SAFARI_DATA_DIR
  ? path.resolve(process.env.SAFARI_DATA_DIR)
  : path.join(process.cwd(), "data");

export const aiConfig = {
  /** Photo analysis: OpenAI recommends Terra for interpreting visual information. */
  visionModel: process.env.OPENAI_VISION_MODEL ?? "gpt-6.1-terra",
  /** Drafting and quality review: OpenAI's general-purpose default. */
  textModel: process.env.OPENAI_TEXT_MODEL ?? "gpt-6.2-sol",
  /** "Bigger brain" for the auto-improve loop: OpenAI's flagship model. */
  plannerModel: process.env.OPENAI_PLANNER_MODEL ?? "gpt-6.2-astra",
  /** AI-generated shots (OpenAI's video model, Sora, was shut down in Sept 2026, so shots are stills the editor animates). */
  imageModel: process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2.6-flare",
};

/** Limits on AI-generated shots, to keep cost predictable. */
export const generationConfig = {
  /** New AI shots per draft request. */
  perRequest: Number(process.env.AI_SHOTS_PER_REQUEST ?? 2),
  /** AI shots in total for one post (all rounds of auto-improve). */
  perProject: Number(process.env.AI_SHOTS_PER_POST ?? 4),
  quality: (process.env.AI_SHOT_QUALITY ?? "medium") as "low" | "medium" | "high",
};

/** Auto-improve loop settings. */
export const autopilotConfig = {
  targetScore: Number(process.env.AUTOPILOT_TARGET_SCORE ?? 85),
  maxRounds: Number(process.env.AUTOPILOT_MAX_ROUNDS ?? 3),
};

export function isAiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

/** Upload rules. */
export const uploadLimits = {
  maxFileBytes: 20 * 1024 * 1024,
  maxFilesPerRequest: 10,
  acceptedFormats: ["jpeg", "png", "webp"] as const,
};
