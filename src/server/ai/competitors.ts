import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { locations } from "@/data/business";
import { aiConfig } from "@/server/config";
import type { Competitor, CompetitorResearch } from "@/lib/types";
import { getOpenAI, toAiError } from "./client";

/*
 * Competitor research using OpenAI's live web search. Only public
 * information is used, every finding should be backed by a source, and
 * nothing (follower counts, prices, ratings) may be guessed.
 */

const RULES = `
Use only information you find on the public web during this research, and cite it.
Never guess or estimate numbers (followers, ratings, prices, post frequency). Only state a number if a source shows it, and say where.
If something can't be found, say "Not found" rather than guessing.
Do not access anything behind a login. Be fair and factual; no disparaging language.
Write plain sentences: never put links, URLs or citations inside text fields. List sources only in "sources".
`.trim();

/** Removes inline markdown links/citations the model may still add. */
function clean(text: string): string {
  return text
    .replace(/\s*\(\s*\[[^\]]*\]\([^)]*\)\s*\)/g, "") // " ([site](url))"
    .replace(/\[([^\]]+)\]\((?:[^)]*)\)/g, "$1") // "[label](url)" -> "label"
    .replace(/\s*\(?https?:\/\/\S+\)?/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
const cleanAll = (items: string[]) => items.map(clean).filter(Boolean);

const ResearchSchema = z.object({
  summary: z.string().describe("2-3 sentences: who they are and how they present themselves."),
  offerings: z.array(z.string()).describe("Services and packages they publicly advertise."),
  socialChannels: z.array(
    z.object({
      platform: z.string(),
      link: z.string(),
      observations: z.string().describe("What their public content looks like there. Numbers only if a source shows them."),
    }),
  ),
  contentThemes: z.array(z.string()).describe("Recurring themes or styles in their marketing and posts."),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()).describe("Gaps or weak spots visible in their public marketing."),
  ideasForSafari: z.array(z.string()).describe("3-5 concrete ways Safari Car Wash can stand out on social media."),
  sources: z.array(z.object({ title: z.string(), url: z.string() })),
});

type Annotated = { output?: Array<{ type: string; content?: Array<{ annotations?: Array<{ type: string; url?: string; title?: string }> }> }> };

function citations(response: Annotated) {
  const out: { title: string; url: string }[] = [];
  for (const item of response.output ?? []) {
    for (const c of item.content ?? []) {
      for (const a of c.annotations ?? []) {
        if (a.type === "url_citation" && a.url) out.push({ title: a.title ?? a.url, url: a.url.replace(/[?&]utm_source=openai$/, "") });
      }
    }
  }
  return out;
}

function mergeSources(a: { title: string; url: string }[], b: { title: string; url: string }[]) {
  const seen = new Set<string>();
  return [...a, ...b].filter((s) => {
    const key = s.url.replace(/[?#].*$/, "").replace(/\/$/, "");
    if (!/^https?:\/\//.test(s.url) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function researchCompetitor(c: Competitor): Promise<CompetitorResearch> {
  try {
    const response = await getOpenAI().responses.parse({
      model: aiConfig.textModel,
      reasoning: { effort: "medium" },
      tools: [{ type: "web_search" }],
      instructions: `You research local competitors of Safari Car Wash (car washes in Franklin, Nashville and Hendersonville, Tennessee) so Safari can improve its social media.\n\n${RULES}`,
      input: `Research this competitor's public presence, especially social media (Instagram, Facebook, TikTok, Google reviews/profile).\nName: ${c.name}\nWebsite: ${c.website || "unknown"}\nNotes: ${c.notes || "none"}`,
      text: { format: zodTextFormat(ResearchSchema, "competitor_research") },
    });
    const parsed = response.output_parsed;
    if (!parsed) throw new Error("The AI returned no research.");
    return {
      summary: clean(parsed.summary),
      offerings: cleanAll(parsed.offerings),
      socialChannels: parsed.socialChannels.map((s) => ({ ...s, observations: clean(s.observations) })),
      contentThemes: cleanAll(parsed.contentThemes),
      strengths: cleanAll(parsed.strengths),
      weaknesses: cleanAll(parsed.weaknesses),
      ideasForSafari: cleanAll(parsed.ideasForSafari),
      sources: mergeSources(parsed.sources, citations(response as unknown as Annotated))
        .map((s) => ({ title: clean(s.title) || s.url, url: s.url.replace(/[?&]utm_source=openai/, "") }))
        .slice(0, 12),
      model: aiConfig.textModel,
      researchedAt: new Date().toISOString(),
    };
  } catch (err) {
    throw toAiError(err);
  }
}

const SuggestSchema = z.object({
  competitors: z.array(
    z.object({
      name: z.string(),
      website: z.string().describe("Official website, or empty if not found."),
      nearLocation: z.string().describe("Which Safari location it is near."),
      why: z.string().describe("One short sentence."),
    }),
  ),
});

/** Finds car washes near Safari's locations using live web search. */
export async function suggestCompetitors(existing: string[]) {
  try {
    const response = await getOpenAI().responses.parse({
      model: aiConfig.textModel,
      reasoning: { effort: "low" },
      tools: [{ type: "web_search" }],
      instructions: `Find real car wash businesses that compete with Safari Car Wash. ${RULES}`,
      input: `Safari Car Wash locations: ${locations.map((l) => `${l.name} (${l.address.value})`).join("; ")}.\nList up to 6 nearby competing car washes that really exist. Exclude Safari Car Wash and these already-listed names: ${existing.join(", ") || "none"}.`,
      text: { format: zodTextFormat(SuggestSchema, "competitor_suggestions") },
    });
    const seen = new Set(existing.map((n) => n.toLowerCase()));
    return (response.output_parsed?.competitors ?? [])
      .filter((c) => {
        const key = c.name.trim().toLowerCase().replace(/^the\s+/, "");
        if (!key || seen.has(key) || seen.has(`the ${key}`)) return false;
        seen.add(key);
        return true;
      })
      .map((c) => ({
        ...c,
        why: clean(c.why),
        website: c.website.replace(/[?&]utm_source=openai/, ""),
      }));
  } catch (err) {
    throw toAiError(err);
  }
}

/** Short competitor context for the post writer, so Safari's posts stand out. */
export function competitorContext(list: Competitor[]): string {
  const researched = list.filter((c) => c.research);
  if (researched.length === 0) return "";
  const themes = researched.flatMap((c) => c.research!.contentThemes).slice(0, 12);
  const gaps = researched.flatMap((c) => c.research!.weaknesses).slice(0, 8);
  return `COMPETITOR CONTEXT (from public research). Make Safari's post feel distinct from these common competitor patterns, and lean into their gaps. NEVER name or mention competitors.\nCommon competitor themes: ${themes.join("; ")}\nCompetitor gaps: ${gaps.join("; ")}`;
}
