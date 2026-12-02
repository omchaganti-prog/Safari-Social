import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { getFormat, getPlatform, MEDIA_LIMITS } from "@/config/platforms";
import { getLocation } from "@/data/business";
import { aiConfig } from "@/server/config";
import { MOODS, MUSIC_MOODS } from "@/config/music";
import {
  TRANSITIONS,
  isAiMedia,
  isLowRes,
  type ContentFormatId,
  type Fact,
  type MediaAsset,
  type MediaKind,
  type MusicChoice,
  type MusicMood,
  type MusicTrack,
  type PlatformId,
  type PlatformVariant,
} from "@/lib/types";
import type { LocationId } from "@/data/business";
import { normalizePlan } from "@/server/plan";
import { aiImages } from "@/server/store/media";
import { getOpenAI, toAiError, usageOf, type Usage } from "./client";
import { generateShots } from "./generate-media";
import { AUTHENTICITY_RULES, BUSINESS_IDENTITY, DEFAULT_VOICE } from "./rules";

const PLATFORM_IDS = ["instagram", "facebook", "tiktok", "google"] as const;

const BoxSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
});

const PlanSchema = z.object({
  segments: z
    .array(
      z.object({
        media: z.number().describe("Index of the media from the MEDIA list (1-based). Ignored when newShot is set."),
        newShot: z.string().describe("Letter of a NEW AI SHOT (from newShots) to use for this snippet instead of real media, or empty."),
        startSec: z.number().describe("Video snippets: start time in the clip. Photos: 0."),
        endSec: z.number().describe("Video snippets: end time in the clip. Photos: 0."),
        holdSec: z.number().describe("Photos in a video post: seconds on screen (1.5-4). Otherwise 0."),
        text: z.string().describe("On-screen text for this snippet, 0-6 words. Empty is fine."),
        motion: z.enum(["none", "zoom-in", "zoom-out", "pan-left", "pan-right"]).describe("Photos in a video only."),
        textStyle: z
          .enum(["bold", "banner", "caption"])
          .describe("bold = big white outlined creator-style text (best for hooks); banner = boxed brand banner; caption = small strip for supporting lines."),
        textPosition: z
          .enum(["top", "middle", "bottom"])
          .describe("Place text where it does NOT cover faces, signage, logos or the main subject in that shot."),
        focusStart: BoxSchema.describe("Photos: framing at the start of the shot, as a 0-1 box of the photo (use REGIONS). Whole photo = 0,0,1,1."),
        focusEnd: BoxSchema.describe("Photos in a video: framing at the end (the camera moves from focusStart to focusEnd). Same as focusStart for a simple push-in. Photo posts: same as focusStart."),
        transition: z.enum(TRANSITIONS).describe("How this snippet starts. cut = hard cut (punchy, on the beat); fade; slideleft/slideup/smoothleft = swipe; circleopen/zoomin = reveal. Mostly cuts, a few swipes; avoid repeating fancy ones."),
      }),
    )
    .describe("The snippets in order. Video post: the edit. Photo post: the carousel slides."),
  titleCard: z.string().describe("Optional branded opening card text (video only). Usually empty."),
  endCard: z.string().describe("Optional branded closing card text, e.g. a short call to action. Empty for Google."),
  music: z
    .string()
    .describe("Video posts: background music. One of: compose-upbeat, compose-chill, compose-hype, compose-warm (an original track composed for this post), upload-N (Safari's uploaded track N), or none. Photo posts: none."),
});

const DraftSchema = z.object({
  newShots: z
    .array(
      z.object({
        ref: z.string().describe("A, B, C..."),
        label: z.string().describe("2-4 words, e.g. 'foam close-up'."),
        prompt: z.string().describe("What the photo shows: subject, angle, light, mood. Generic car-care b-roll only."),
        basedOn: z.number().describe("MEDIA index of a real photo to match (same car and setting), or 0."),
      }),
    )
    .describe("AI-generated extra shots to fill gaps (e.g. close-ups the real media lacks). Shared by all platforms. Empty if not allowed or not needed."),
  variants: z.array(
    z.object({
      platform: z.enum(PLATFORM_IDS),
      headline: z.string().describe("Short headline, up to 8 words."),
      caption: z.string().describe("The post text, WITHOUT hashtags."),
      hashtags: z.array(z.string()).describe("Hashtags without the # symbol."),
      altText: z.string().describe("Accessible description of the media for screen readers."),
      rationale: z.string().describe("One or two sentences explaining the creative choices, for the human reviewer."),
      plan: PlanSchema,
    }),
  ),
});

export interface GenerateInput {
  media: MediaAsset[];
  mediaKind: MediaKind;
  locationId: LocationId;
  platforms: PlatformId[];
  format: ContentFormatId;
  notes: string;
  facts: Fact[];
  /** Summary of researched competitors, so posts stand out (may be empty). */
  competitorNotes?: string;
  /** For Redo or auto-improve: feedback and the versions being replaced. */
  feedback?: string;
  previous?: PlatformVariant[];
  /** Overrides for the "bigger brain" auto-improve loop. */
  model?: string;
  effort?: "low" | "medium" | "high";
  /** How many new AI-generated shots may be created now (0 = none). */
  shotBudget?: number;
  /** Safari's uploaded music tracks the editor may use. */
  tracks?: MusicTrack[];
}

export type DraftVariant = Pick<
  PlatformVariant,
  "platform" | "headline" | "caption" | "hashtags" | "textOverlay" | "altText" | "rationale" | "plan"
>;

export function factsBlock(facts: Fact[]): string {
  if (facts.length === 0) {
    return "VERIFIED FACTS: none. Safari has not verified any business facts yet, so do not mention services, prices, hours, addresses, phone numbers or offers.";
  }
  return `VERIFIED FACTS (the only business facts you may use):\n${facts
    .map((f) => `- [${f.key}] ${f.subject} ${f.field}: ${f.value}`)
    .join("\n")}`;
}

/** Image inputs for the AI: each photo, or each still frame of a video, in MEDIA order. */
export async function mediaImageParts(media: MediaAsset[]) {
  const images = (await Promise.all(media.map(aiImages))).flat();
  return images.map((i) => ({ type: "input_image" as const, image_url: i.url, detail: "auto" as const }));
}

const box = (b: { x: number; y: number; w: number; h: number }) => `[x ${b.x.toFixed(2)}, y ${b.y.toFixed(2)}, w ${b.w.toFixed(2)}, h ${b.h.toFixed(2)}]`;

export function describeMedia(media: MediaAsset[], outAspect?: number): string {
  return media
    .map((m, i) => {
      const origin = isAiMedia(m) ? "AI-GENERATED SHOT (made earlier for this post)" : "REAL";
      // How much of the photo a full-height output frame shows, so the planner can size close-ups.
      const aspect = m.width && m.height ? m.width / m.height : 0;
      const frame =
        outAspect && aspect && m.kind === "photo"
          ? `. The whole output frame shows at most a box of w ${Math.min(1, outAspect / aspect).toFixed(2)} x h ${Math.min(1, aspect / outAspect).toFixed(2)} of this photo; a close-up is about half that size`
          : "";
      const size = m.width ? `, ${m.width}x${m.height}px${isLowRes(m) ? " (low resolution: close-ups look soft)" : ""}${frame}` : "";
      const label =
        m.kind === "video"
          ? `Media ${i + 1} - ${origin} VIDEO, ${m.durationSec}s long${size} (attached as still frames at ${(m.frameTimes ?? []).map((t) => `${t}s`).join(", ")})`
          : `Media ${i + 1} - ${origin} PHOTO${size}`;
      const a = m.analysis;
      if (!a) return `${label}: (no analysis available)`;
      const regions = a.regions?.length ? `\n  Regions: ${a.regions.map((r) => `${r.label} ${box(r)}`).join("; ")}` : "";
      return `${label}: ${a.summary}\n  Subject: ${a.mainSubject}\n  Visible: ${a.visibleElements.join(", ")}\n  Text visible: ${a.visibleText.join(" | ") || "none"}\n  People present: ${a.peoplePresent ? `yes (${a.peopleNotes})` : "no"}\n  Quality issues: ${a.qualityIssues.join("; ") || "none"}${regions}`;
    })
    .join("\n");
}

const EDITING_GUIDE = `
YOU ARE THE EDITOR, not just the writer. Build each platform's "plan" so it looks like a skilled local social media editor cut it. Words on screen are the smallest part of the job.
VIDEO POSTS (vertical 9:16):
- Build a 8-20 second edit (max ${MEDIA_LIMITS.maxVideoSec}s) of 4-8 shots. Open on the most striking moment; the first shot carries a 2-6 word hook.
- SEVERAL SHOTS FROM ONE PHOTO: a single photo can give 3-5 different shots. Use REGIONS to frame them: e.g. wide establishing (0,0,1,1 -> push in), then a detail (focusStart = region box), then a slow move from one region to another. Never use the same framing twice.
- Camera moves: focusStart -> focusEnd. Push-in = wide box to a smaller box inside it; pull-out = the reverse; pan = two boxes of equal size side by side. Boxes are fractions of the whole photo: any box bigger than the photo's output frame size (given per photo) looks exactly like the full frame, so detail shots need small boxes. Minimum 0.2.
- Video snippets 1.5-4s each, cut on action, never repeat the same moment, times inside the clip. focusStart can reframe a clip (e.g. tighter on the action); 0,0,1,1 = full frame.
- Photo shots 1.5-3s. Vary pace: quick 1.5s cuts for energy, a longer hold for the payoff.
- Transitions: mostly "cut" (cuts land on the music's beat), one or two swipes, at most one reveal. Never the same fancy transition twice in a row.
- On-screen text: short, natural, sentence case like a real creator. Not every shot needs text; 2-4 text moments per video. No repeated lines. No hype.
- Text style: hook "bold" (it pops in word by word); supporting lines "caption"; "banner" sparingly.
- Text position: look at each shot and keep text off faces, signage (including Safari's own sign), logos and the main subject.
- titleCard: usually empty (strong reels start with footage). endCard: a short call to action naming the location, e.g. "Visit us in Franklin".
- Music: pick the mood that fits the style (upbeat for energy and promos, chill for satisfying/ASMR-style cleans, hype for fast before/after, warm for community and customer moments). Use an uploaded track only if it clearly fits.
PHOTO POSTS (carousel):
- Slides in order, strongest first. Slide 1 carries the hook. You may use the same photo again with a different focusStart (a detail crop) as its own slide.
- Same text style and position rules. endCard: optional closing slide with a short call to action (Instagram/Facebook carousels only).
GOOGLE BUSINESS: one real photo, no cards, no text on the image.
`.trim();

const SHOTS_GUIDE = (budget: number) => `
NEW AI SHOTS: you may request up to ${budget} AI-generated photo(s) in "newShots" to fill gaps the real media can't. ONLY close-ups and macros of car surfaces, water, foam and details, e.g. foam sliding off paint, water beading on a waxed hood, a glossy wheel, droplets on glass. NEVER wide shots, buildings, bays, tunnels, entrances, signs or equipment: those must come from Safari's real media (each shot is checked and rejected otherwise). Use basedOn to match a real photo's car colour.
Rules: real media must stay the core of every post (at least 40% of the run time, and the first shot should be real when possible). No signage, logos, text, number plates or identifiable people in AI shots, and never present an AI shot as a specific Safari location, employee or customer. Only request shots that genuinely make the edit better, and use each one in at least one plan.
On-screen text over an AI shot continues the story like any other shot (or is empty). Never write "AI", "illustrative", "example" or similar on screen: the post carries the platform's AI-content label instead.
`.trim();

function buildPrompt(input: GenerateInput): string {
  const location = getLocation(input.locationId);
  const format = getFormat(input.format);
  const isVideo = input.mediaKind === "video";
  const budget = input.shotBudget ?? 0;
  const realCount = input.media.filter((m) => !isAiMedia(m)).length;

  const platformLines = input.platforms
    .map((id) => {
      const p = getPlatform(id);
      const extra = isVideo && p.videoGuidance ? ` ${p.videoGuidance}` : "";
      return `- ${p.id} (${p.label}): ${p.guidance}${extra} Hashtags: ${p.hashtags.min}-${p.hashtags.max}. Max ${p.captionLimit} characters.`;
    })
    .join("\n");

  const tracks = input.tracks ?? [];
  const music = isVideo
    ? `MUSIC OPTIONS: ${MUSIC_MOODS.map((m) => `compose-${m} (${MOODS[m].label}, ${MOODS[m].bpm} BPM)`).join("; ")}${
        tracks.length ? `; ${tracks.map((t, i) => `upload-${i + 1} ("${t.name}", ${t.durationSec}s${t.bpm ? `, ~${t.bpm} BPM` : ""})`).join("; ")}` : ""
      }; none.`
    : "";

  const parts = [
    BUSINESS_IDENTITY,
    `This post is for the ${location?.name ?? input.locationId} location.`,
    `POST TYPE: ${isVideo ? "VIDEO post (the plan becomes a vertical video)" : "PHOTO post (the plan becomes a carousel)"}. STYLE: ${format.label}. ${format.guidance}`,
    `MEDIA (attached images are in this order; box coordinates are 0-1 of each photo):\n${describeMedia(input.media, isVideo ? 9 / 16 : 4 / 5)}`,
    factsBlock(input.facts),
    `PLATFORMS - write exactly one variant for each, adapted to the platform (do not copy the same caption or edit):\n${platformLines}`,
    EDITING_GUIDE,
    music,
    budget > 0
      ? `${SHOTS_GUIDE(budget)}${realCount < 3 ? `\nThe real media is thin (${realCount} file${realCount === 1 ? "" : "s"}), so request ${budget} new shot(s) and use them (set newShot on those segments).` : ""}`
      : "NEW AI SHOTS: not available for this request. Leave newShots empty and newShot empty.",
    DEFAULT_VOICE,
  ];
  if (input.competitorNotes) parts.push(input.competitorNotes);
  if (input.notes.trim()) {
    parts.push(`REVIEWER NOTES (style and focus only; they are not verified facts):\n${input.notes.trim()}`);
  }
  if (input.feedback) parts.push(`FEEDBACK TO APPLY:\n${input.feedback}`);
  if (input.previous?.length) {
    parts.push(
      `PREVIOUS VERSIONS being replaced (improve on them; change the EDIT, not just the words):\n${input.previous
        .map((v) => `- ${v.platform}: caption "${v.caption}" | #${v.hashtags.join(" #")} | plan ${JSON.stringify(planForPrompt(v.plan, input.media))}`)
        .join("\n")}`,
    );
  }
  return parts.filter(Boolean).join("\n\n");
}

/** A previous plan with media referenced by MEDIA index (as the model writes them). */
function planForPrompt(plan: PlatformVariant["plan"], media: MediaAsset[]) {
  if (!plan) return null;
  return {
    ...plan,
    segments: plan.segments.map(({ mediaId, ...s }) => ({ media: media.findIndex((m) => m.id === mediaId) + 1, ...s })),
  };
}

function musicChoice(raw: string, tracks: MusicTrack[]): MusicChoice | null {
  const v = raw.trim().toLowerCase();
  const composed = v.match(/^compose-(\w+)$/);
  if (composed && (MUSIC_MOODS as string[]).includes(composed[1])) {
    return { kind: "composed", mood: composed[1] as MusicMood, seed: Math.floor(Math.random() * 1_000_000) };
  }
  const upload = v.match(/^upload-(\d+)$/);
  const track = upload ? tracks[Number(upload[1]) - 1] : undefined;
  if (track) return { kind: "upload", trackId: track.id, startSec: 0 };
  return null;
}

export async function generateDrafts(
  input: GenerateInput,
): Promise<{ variants: DraftVariant[]; usage: Usage; newMedia: MediaAsset[]; shotErrors: string[] }> {
  try {
    const response = await getOpenAI().responses.parse({
      model: input.model ?? aiConfig.textModel,
      reasoning: { effort: input.effort ?? "medium" },
      instructions: `You write AND edit social media posts for Safari Car Wash, starting from Safari's genuine photos and videos.\n\n${AUTHENTICITY_RULES}`,
      input: [
        {
          role: "user",
          content: [{ type: "input_text", text: buildPrompt(input) }, ...(await mediaImageParts(input.media))],
        },
      ],
      text: { format: zodTextFormat(DraftSchema, "platform_drafts") },
    });
    const parsed = response.output_parsed;
    if (!parsed) throw new Error("The AI returned no drafts.");

    // Create the AI shots the plans actually use (within budget), then point plans at them.
    const used = new Set(parsed.variants.flatMap((v) => v.plan.segments.map((s) => s.newShot.trim().toUpperCase()).filter(Boolean)));
    const requests = parsed.newShots.filter((s) => used.has(s.ref.trim().toUpperCase()));
    const { shots, errors } =
      (input.shotBudget ?? 0) > 0 && requests.length
        ? await generateShots(requests, input.media, input.shotBudget ?? 0)
        : { shots: [], errors: [] };
    const media = [...input.media, ...shots.map((s) => s.asset)];
    const indexOfShot = new Map(shots.map((s, i) => [s.ref.trim().toUpperCase(), input.media.length + i + 1]));

    const variants = input.platforms.map((id): DraftVariant => {
      const v = parsed.variants.find((x) => x.platform === id);
      if (!v) throw new Error(`The AI did not return a ${id} version.`);
      const segments = v.plan.segments.flatMap((s) => {
        const ref = s.newShot.trim().toUpperCase();
        if (!ref) return [{ ...s, focus: s.focusStart }];
        const index = indexOfShot.get(ref);
        // A shot that couldn't be created is simply left out of the edit.
        return index ? [{ ...s, media: index, focus: s.focusStart }] : [];
      });
      const plan = normalizePlan(
        { ...v.plan, segments, music: musicChoice(v.plan.music, input.tracks ?? []) },
        media,
        input.mediaKind,
        id,
      );
      return {
        platform: id,
        headline: v.headline,
        caption: v.caption,
        hashtags: v.hashtags.map((h) => h.replace(/^#+/, "").replace(/\s+/g, "")).filter(Boolean),
        altText: v.altText,
        rationale: v.rationale,
        plan,
        textOverlay: plan.segments[0]?.text ?? "",
      };
    });
    // Only keep shots that survived into at least one plan.
    const kept = new Set(variants.flatMap((v) => v.plan?.segments.map((s) => s.mediaId) ?? []));
    return { variants, usage: usageOf(response), newMedia: shots.map((s) => s.asset).filter((a) => kept.has(a.id)), shotErrors: errors };
  } catch (err) {
    throw toAiError(err);
  }
}
