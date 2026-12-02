import "server-only";
import { toFile } from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { MediaAsset } from "@/lib/types";
import { aiConfig, generationConfig } from "@/server/config";
import { readMediaFile, saveGeneratedPhoto } from "@/server/store/media";
import { getOpenAI, toAiError } from "./client";

/*
 * AI-generated shots ("b-roll") to mix with Safari's real media.
 *
 * Guardrails:
 * - shots are close-ups of car surfaces, water, foam and details only,
 * - every shot is checked by a vision model before use and rejected if it
 *   shows signage, logos, text, a building/bay/storefront, faces or borders
 *   (so an AI shot can never pass as a real Safari location),
 * - every post keeps real Safari media as its core (REAL_SHARE in plan.ts),
 * - each shot is stored with origin "ai" and labelled in the app.
 */

export interface ShotRequest {
  /** Letter the plan uses to refer to this shot, e.g. "A". */
  ref: string;
  /** What the shot shows. */
  prompt: string;
  /** 1-based index of a real photo to match (same car, colours, light), or 0. */
  basedOn: number;
  /** Short label for the library, e.g. "foam close-up". */
  label: string;
}

const GUARDRAILS = [
  "Framing: a tight close-up or macro of a car surface or detail (paint, glass, wheel, trim) or of water, foam or droplets. The subject fills the whole frame edge to edge: no borders, padding, frames or empty bands.",
  "Photorealistic, natural smartphone photo look, believable lighting, shallow depth of field.",
  "Absolutely no text, letters, numbers, signs, logos, brand names or licence plates anywhere in the image.",
  "No buildings, facades, car wash bays, tunnels, entrances or storefronts. No people, faces or hands.",
].join(" ");

const VetSchema = z.object({
  textOrSigns: z.boolean().describe("Any readable text, letters, numbers, signage, logos or licence plates."),
  buildingOrPlace: z
    .boolean()
    .describe("The picture is mainly a view of a building, facade, car wash bay/tunnel/entrance or storefront, so it could pass as a real location. A soft, out-of-focus background behind a close-up does NOT count."),
  people: z.boolean().describe("Any person, face or hand."),
  borders: z.boolean().describe("Borders, padding, letterboxing, empty bands or a picture-in-picture frame."),
  visibleDefects: z
    .boolean()
    .describe("Defects an ordinary viewer would notice at a glance: warped or melted shapes, broken geometry, extra or misshapen parts. Do not flag an image just for being clean or polished."),
});

/** A vision check that the shot obeys the guardrails. Returns the reasons it fails (empty = OK). */
async function vetShot(bytes: Buffer): Promise<string[]> {
  const response = await getOpenAI().responses.parse({
    model: aiConfig.visionModel,
    reasoning: { effort: "low" },
    instructions: "You check images before they are used in a car wash's social media post. Answer each question literally and precisely.",
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: "Check this image." },
          { type: "input_image", image_url: `data:image/png;base64,${bytes.toString("base64")}`, detail: "low" },
        ],
      },
    ],
    text: { format: zodTextFormat(VetSchema, "shot_check") },
  });
  const r = response.output_parsed;
  if (!r) return ["couldn't be checked"];
  return [
    r.textOrSigns && "has text or signs",
    r.buildingOrPlace && "shows a building or place",
    r.people && "shows people",
    r.borders && "has borders",
    r.visibleDefects && "has visible defects",
  ].filter((x): x is string => Boolean(x));
}

export interface GeneratedShot {
  ref: string;
  asset: MediaAsset;
}

/**
 * Generates up to `limit` shots in parallel. Each is checked before use and
 * re-made once if it fails; shots that still fail are skipped (the edit
 * works without them).
 */
export async function generateShots(
  requests: ShotRequest[],
  media: MediaAsset[],
  limit: number,
): Promise<{ shots: GeneratedShot[]; errors: string[] }> {
  const todo = requests.filter((r) => r.prompt.trim()).slice(0, Math.max(0, Math.min(limit, generationConfig.perRequest)));
  const errors: string[] = [];
  const results = await Promise.all(
    todo.map(async (r): Promise<GeneratedShot | null> => {
      try {
        const base = media[r.basedOn - 1];
        const reference = base && base.kind === "photo" && base.origin !== "ai" ? base : null;
        const client = getOpenAI();
        let problems: string[] = [];
        for (let attempt = 0; attempt < 2; attempt++) {
          const fix = problems.length ? `\nIMPORTANT, the previous attempt was rejected because it ${problems.join(", ")}. Avoid that.` : "";
          const prompt = `${r.prompt.trim()}\n\n${reference ? "Match only the reference photo's car colour, finish and light, as an extreme close-up detail. Do not reproduce the setting, building or any signs. " : ""}${GUARDRAILS}${fix}`;
          const common = {
            model: aiConfig.imageModel,
            prompt,
            // Portrait suits every output (9:16 video, 4:5 feed); the editor crops to size.
            size: "1024x1536" as const,
            quality: generationConfig.quality,
            n: 1,
          };
          const response = reference
            ? await client.images.edit({
                ...common,
                image: await toFile((await readMediaFile(reference, "display")).bytes, "reference.jpg", { type: "image/jpeg" }),
              })
            : await client.images.generate(common);
          const b64 = response.data?.[0]?.b64_json;
          if (!b64) throw new Error("No image returned.");
          const bytes = Buffer.from(b64, "base64");
          problems = await vetShot(bytes);
          if (problems.length === 0) {
            const asset = await saveGeneratedPhoto({
              bytes,
              prompt: r.prompt.trim(),
              basedOn: reference?.id ?? null,
              label: r.label.trim() || "extra shot",
            });
            return { ref: r.ref, asset };
          }
        }
        errors.push(`${r.label || r.ref}: rejected (${problems.join(", ")})`);
        return null;
      } catch (err) {
        errors.push(`${r.label || r.ref}: ${toAiError(err).message}`);
        return null;
      }
    }),
  );
  return { shots: results.filter((x): x is GeneratedShot => x !== null), errors };
}
