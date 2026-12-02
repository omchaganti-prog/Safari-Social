import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { aiConfig } from "@/server/config";
import type { MediaAnalysis, MediaAsset } from "@/lib/types";
import { cleanBox } from "@/server/plan";
import { aiImages } from "@/server/store/media";
import { getOpenAI, toAiError } from "./client";

const AnalysisSchema = z.object({
  summary: z.string().describe("One or two plain sentences describing what the photo or video shows."),
  mainSubject: z.string(),
  setting: z.string().describe("Where the photo appears to be taken, described generically."),
  visibleElements: z.array(z.string()).describe("Concrete visible things: vehicles, equipment, signage, surfaces."),
  visibleText: z.array(z.string()).describe("Exact text readable in the photo, e.g. signs. Empty if none."),
  peoplePresent: z.boolean(),
  peopleNotes: z.string().describe("Neutral note on people visible (count, roles visible). Never identify anyone. Empty if none."),
  licensePlatesVisible: z.boolean().describe("True if any licence plate is legible."),
  qualityIssues: z.array(z.string()).describe("Problems such as blur, darkness, poor framing, clutter. Empty if none."),
  contentOpportunities: z.array(z.string()).describe("2-4 honest social post angles supported by what is visible."),
  regions: z
    .array(
      z.object({
        label: z.string().describe("What is in this area, e.g. 'foam on the rear window', 'brush arch', 'wheel'."),
        x: z.number().describe("Left edge, 0-1 of the image width."),
        y: z.number().describe("Top edge, 0-1 of the image height."),
        w: z.number().describe("Width, 0-1 of the image width."),
        h: z.number().describe("Height, 0-1 of the image height."),
      }),
    )
    .describe("3-6 visually interesting areas an editor could zoom into for close-up shots (for a video: in the first frame). Include the main subject. Boxes at least 0.2 wide and tall."),
});

const INSTRUCTIONS = `
You analyse photos and videos supplied by Safari Car Wash, a car wash business, so staff can turn them into social media posts.
Be factual and specific. Report only what you can see. Do not guess the location, identify people, or assume services that are not visibly shown.
If text is legible (signs, screens), copy it exactly in visibleText.
For a video you receive still frames in time order: describe what happens across the video, and treat anything visible in any frame as visible.
`.trim();

/** Analyses a photo, or a video through its stored still frames. */
export async function analyzeMedia(asset: MediaAsset): Promise<MediaAnalysis> {
  try {
    const images = await aiImages(asset);
    const intro =
      asset.kind === "video"
        ? `Analyse this ${asset.durationSec}s video. Frames in order: ${images.map((i) => i.label).join(", ")}.`
        : "Analyse this photo.";
    const response = await getOpenAI().responses.parse({
      model: aiConfig.visionModel,
      reasoning: { effort: "low" },
      instructions: INSTRUCTIONS,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: intro },
            ...images.map((i) => ({ type: "input_image" as const, image_url: i.url, detail: "auto" as const })),
          ],
        },
      ],
      text: { format: zodTextFormat(AnalysisSchema, "media_analysis") },
    });
    const parsed = response.output_parsed;
    if (!parsed) throw new Error("The AI returned no analysis.");
    const regions = parsed.regions.flatMap((r) => {
      const box = cleanBox(r);
      return box ? [{ label: r.label.slice(0, 80), ...box }] : [];
    });
    return { ...parsed, regions, model: aiConfig.visionModel, analyzedAt: new Date().toISOString() };
  } catch (err) {
    throw toAiError(err);
  }
}
