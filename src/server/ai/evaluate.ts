import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { getFormat, getPlatform } from "@/config/platforms";
import { aiConfig } from "@/server/config";
import type {
  ClaimCheck,
  ContentFormatId,
  Fact,
  MediaAsset,
  QualityCategory,
  QualityScore,
} from "@/lib/types";
import { getOpenAI, toAiError, usageOf, type Usage } from "./client";
import { describeMedia, factsBlock, mediaImageParts, type DraftVariant } from "./generate";
import { AUTHENTICITY_RULES } from "./rules";

const CATEGORIES = [
  "visual",
  "caption",
  "relevance",
  "platformFit",
  "brandConsistency",
  "accuracy",
  "humanFeel",
  "standOut",
] as const satisfies readonly QualityCategory[];

const Criterion = z.object({
  score: z.number().describe("Integer from 1 (poor) to 10 (excellent)."),
  reason: z.string().describe("One specific sentence explaining the score."),
});

const EvaluationSchema = z.object({
  evaluations: z.array(
    z.object({
      platform: z.enum(["instagram", "facebook", "tiktok", "google"]),
      visual: Criterion,
      caption: Criterion,
      relevance: Criterion,
      platformFit: Criterion,
      brandConsistency: Criterion,
      accuracy: Criterion,
      humanFeel: Criterion,
      standOut: Criterion,
      improvements: z
        .array(z.string())
        .describe("2-5 concrete fixes an editor can apply next round (which snippet, what text, what to cut or reorder)."),
      editNotes: z
        .array(z.string())
        .describe("Video/carousel only: 1-4 notes on the EDIT itself - shot variety and framing, camera moves, pacing and rhythm, transitions, text timing and placement, music fit. Empty for a single still."),
      limits: z
        .array(z.enum(["media-resolution", "too-few-shots", "media-quality"]))
        .describe("Problems that editing cannot fix and that hold the score back: media-resolution (source too small/blurry), too-few-shots (not enough distinct footage), media-quality (dark, cluttered, unappealing source). Empty if none."),
      claims: z.array(
        z.object({
          text: z.string().describe("The exact claim wording from the draft."),
          kind: z.enum(["price", "service", "hours", "promotion", "contact", "location", "other"]),
          supported: z.boolean(),
          factKey: z.string().nullable().describe("Key of the verified fact that supports it, or null."),
          explanation: z.string(),
        }),
      ),
    }),
  ),
});

const INSTRUCTIONS = `
You are an independent, demanding reviewer of social media posts for Safari Car Wash. You did not make them.
Score each post (1-10 each):
- visual: how good the media looks for the platform (sharpness, framing, crop, appeal).
- caption: clarity, hook, readability, appropriate length.
- relevance: does the text match what the media actually shows?
- platformFit: follows the platform's conventions (length, tone, hashtags, format).
- brandConsistency: friendly, local, professional; consistent with Safari's plum/orange/cream identity; no clutter.
- accuracy: every business claim is backed by a verified fact; nothing invented. Any unsupported business claim caps accuracy at 3.
- humanFeel: does it look and read like a skilled human social media manager made it (natural pacing, believable text, no template or AI feel)?
- standOut: would it hold its own next to polished local competitors and big car wash brands in the same feed? Use the competitor context if given.
When FINISHED MEDIA frames are attached, judge the finished edit itself: shot variety, framing and camera moves, pacing, text legibility and placement, cards and logo. Several frames that look the same mean a static, low-effort edit. 9-10 means it could run as-is on a professional brand account.
Some shots may be AI-generated (marked in the media list). That is allowed; judge whether they blend in naturally and whether real media stays the core of the post.
List EVERY factual business claim (services, prices, hours, contact details, promotions, location statements) and whether a verified fact supports it. Descriptions of what is visible are not business claims.
CONTEXT, not claims: the business name "Safari Car Wash" and the selected location name (given below) are known context. Naming them, including in hashtags or phrases like "in Franklin", is supported: use factKey "context". Generic place hashtags for that location's own city (e.g. #FranklinTN) are also context.
This is an assessment of quality, not a prediction of performance.

${AUTHENTICITY_RULES}
`.trim();

export interface Evaluation {
  quality: QualityScore;
  claims: ClaimCheck[];
}

const clamp = (n: number) => Math.min(10, Math.max(1, Math.round(n)));

/**
 * True when a "claim" only names the business and/or the selected location
 * (e.g. "#FranklinTN", "Safari Car Wash in Franklin"), which needs no fact.
 */
function isContextOnly(text: string, locationName: string): boolean {
  let rest = text.toLowerCase().replace(/[^a-z]/g, "");
  for (const word of [
    "safaricarwash", "safari", "carwash", "car", "wash",
    locationName.toLowerCase().replace(/[^a-z]/g, ""),
    "tennessee", "tn", "visit", "us", "at", "in", "the", "our",
  ]) {
    rest = rest.replaceAll(word, "");
  }
  return rest.length === 0;
}

export async function evaluateDrafts(input: {
  media: MediaAsset[];
  locationName: string;
  format: ContentFormatId;
  facts: Fact[];
  variants: DraftVariant[];
  /** Frames from the finished, edited media (judged instead of the raw uploads). */
  finished?: { label: string; urls: string[] };
  competitorNotes?: string;
  model?: string;
  effort?: "low" | "medium" | "high";
}): Promise<{ results: Map<string, Evaluation>; usage: Usage }> {
  try {
    const images = input.finished
      ? input.finished.urls.map((url) => ({ type: "input_image" as const, image_url: url, detail: "auto" as const }))
      : await mediaImageParts(input.media);
    const drafts = input.variants
      .map((v) => {
        const p = getPlatform(v.platform);
        return [
          `### ${v.platform} (${p.label}; guidance: ${p.guidance})`,
          `Headline: ${v.headline}`,
          `Caption: ${v.caption}`,
          `Hashtags: ${v.hashtags.map((h) => `#${h}`).join(" ")}`,
          `Edit plan: ${JSON.stringify(v.plan)}`,
        ].join("\n");
      })
      .join("\n\n");

    const text = [
      `Selected location: ${input.locationName}`,
      `Style: ${getFormat(input.format).label}`,
      `Source media:\n${describeMedia(input.media)}`,
      input.finished ? `ATTACHED: FINISHED MEDIA (${input.finished.label}). Judge these.` : "ATTACHED: the source media.",
      factsBlock(input.facts),
      input.competitorNotes ?? "",
      `DRAFTS:\n${drafts}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const model = input.model ?? aiConfig.textModel;
    const response = await getOpenAI().responses.parse({
      model,
      reasoning: { effort: input.effort ?? "medium" },
      instructions: INSTRUCTIONS,
      input: [{ role: "user", content: [{ type: "input_text", text }, ...images] }],
      text: { format: zodTextFormat(EvaluationSchema, "draft_evaluation") },
    });
    const parsed = response.output_parsed;
    if (!parsed) throw new Error("The AI returned no evaluation.");

    // "context" = business name or selected location, which need no fact.
    const factKeys = new Set([...input.facts.map((f) => f.key), "context"]);
    const results = new Map<string, Evaluation>();
    for (const e of parsed.evaluations) {
      const categories = Object.fromEntries(
        CATEGORIES.map((c) => [c, { score: clamp(e[c].score), reason: e[c].reason }]),
      ) as QualityScore["categories"];
      const overall = Math.round(
        (CATEGORIES.reduce((sum, c) => sum + categories[c].score, 0) / CATEGORIES.length) * 10,
      );
      results.set(e.platform, {
        quality: {
          overall,
          categories,
          improvements: e.improvements,
          editNotes: e.editNotes,
          limits: [...new Set(e.limits)],
          model,
          scoredAt: new Date().toISOString(),
        },
        // A claim only counts as supported if it cites a real verified fact.
        claims: e.claims.map((c) => {
          if (isContextOnly(c.text, input.locationName)) {
            return {
              text: c.text,
              kind: c.kind,
              supported: true,
              factKey: "context",
              explanation: "Names the business or the selected location.",
              source: "ai" as const,
            };
          }
          const valid = c.supported && c.factKey !== null && factKeys.has(c.factKey);
          return {
            text: c.text,
            kind: c.kind,
            supported: valid,
            factKey: valid ? c.factKey : null,
            explanation: valid || !c.supported ? c.explanation : `${c.explanation} (No matching verified fact.)`,
            source: "ai" as const,
          };
        }),
      });
    }
    return { results, usage: usageOf(response) };
  } catch (err) {
    throw toAiError(err);
  }
}
