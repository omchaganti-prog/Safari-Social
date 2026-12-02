import "server-only";
import { randomUUID } from "node:crypto";
import { contentFormats, MEDIA_LIMITS, platformsFor } from "@/config/platforms";
import { locations, type LocationId } from "@/data/business";
import { MUSIC_MOODS } from "@/config/music";
import {
  isAiMedia,
  isLowRes,
  type ContentFormatId,
  type ContentProject,
  type EditPlan,
  type GenerationRecord,
  type MediaAsset,
  type MediaKind,
  type MusicChoice,
  type PlatformId,
  type PlatformVariant,
} from "@/lib/types";
import { aiConfig, generationConfig } from "@/server/config";
import { getTrack, listTracks, randomSeed } from "@/server/music";
import { evaluateDrafts } from "@/server/ai/evaluate";
import { generateDrafts, type DraftVariant } from "@/server/ai/generate";
import { mergeClaims, ruleClaims, variantText } from "@/server/ai/claims";
import type { Usage } from "@/server/ai/client";
import { competitorContext } from "@/server/ai/competitors";
import { renderVariant } from "@/server/render";
import { listCompetitors } from "@/server/store/competitors";
import { verifiedFactsFor } from "@/server/store/facts";
import { getMedia, markUsed } from "@/server/store/media";
import { getProject, saveProject } from "@/server/store/projects";

/** A problem with the request that the user can fix. */
export class ValidationError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export const locationName = (id: LocationId) => locations.find((l) => l.id === id)?.name ?? id;

const MAX_TEXT = 1000;

/**
 * Loads the chosen media, all analysed. Photo posts: photos only (up to 10).
 * Video posts: clips and/or photos (up to 8) to cut into one video.
 */
export async function loadAnalysedMedia(ids: string[], kind: MediaKind): Promise<MediaAsset[]> {
  if (!Array.isArray(ids) || ids.length === 0) throw new ValidationError("Choose some media first.");
  const max = kind === "video" ? MEDIA_LIMITS.maxVideoInputs : MEDIA_LIMITS.maxPhotosPerPost;
  if (ids.length > max + generationConfig.perProject) throw new ValidationError(`Choose up to ${max} files.`);
  const media = await Promise.all(ids.map((id) => getMedia(String(id))));
  if (media.some((m) => !m)) throw new ValidationError("Some of the chosen media no longer exists.");
  const assets = media as MediaAsset[];
  // The limit is on Safari's own files; AI shots made for the post come on top.
  if (assets.filter((m) => !isAiMedia(m)).length > max) throw new ValidationError(`Choose up to ${max} files.`);
  if (kind === "photo" && assets.some((m) => m.kind !== "photo")) {
    throw new ValidationError("Photo posts can only use photos.");
  }
  if (assets.some((m) => m.analysisStatus !== "done")) {
    throw new ValidationError("Wait for the analysis to finish first.");
  }
  return assets;
}

export function mediaConcerns(media: MediaAsset[]): string[] {
  const out: string[] = [];
  media.forEach((m, i) => {
    const label = media.length > 1 ? `${m.kind === "video" ? "Clip" : "Photo"} ${i + 1}` : m.kind === "video" ? "The video" : "The photo";
    if (m.analysis?.peoplePresent) out.push(`${label} shows people. Confirm Safari has permission to post them.`);
    if (m.analysis?.licensePlatesVisible) out.push(`${label} has a legible licence plate. Consider cropping or blurring it before posting.`);
    if (!isAiMedia(m) && isLowRes(m)) {
      out.push(`${label} is low resolution (${m.width}×${m.height}), so it will look soft. Use the original photo or a higher-quality copy if you can.`);
    }
  });
  return out;
}

export function record(
  kind: GenerationRecord["kind"],
  platforms: PlatformId[],
  usages: Usage[],
  feedback: string | null,
  model = aiConfig.textModel,
): GenerationRecord {
  return {
    at: new Date().toISOString(),
    kind,
    feedback,
    platforms,
    model,
    inputTokens: usages.reduce((s, u) => s + u.inputTokens, 0),
    outputTokens: usages.reduce((s, u) => s + u.outputTokens, 0),
  };
}

/** Turns an AI draft into a stored platform version. */
export function toVariant(
  d: DraftVariant,
  facts: Awaited<ReturnType<typeof verifiedFactsFor>>,
  ev: Awaited<ReturnType<typeof evaluateDrafts>>["results"] extends Map<string, infer E> ? E | undefined : never,
  version: number,
): PlatformVariant {
  return {
    ...d,
    claims: mergeClaims(ruleClaims(variantText(d), facts), ev?.claims ?? []),
    quality: ev?.quality ?? null,
    scoreStale: false,
    editedByUser: false,
    version,
    approvedAt: null,
    approvedWithWarnings: false,
    render: null,
  };
}

/** Writes drafts (with edit plans), then has them independently scored and claim-checked. */
async function draftAndEvaluate(args: {
  media: MediaAsset[];
  mediaKind: MediaKind;
  locationId: LocationId;
  platforms: PlatformId[];
  format: ContentFormatId;
  notes: string;
  feedback?: string;
  previous?: PlatformVariant[];
  versions?: Map<PlatformId, number>;
  shotBudget: number;
}): Promise<{ variants: PlatformVariant[]; usages: Usage[]; newMedia: MediaAsset[] }> {
  const [facts, competitors, tracks] = await Promise.all([
    verifiedFactsFor(args.locationId),
    listCompetitors(),
    args.mediaKind === "video" ? listTracks() : Promise.resolve([]),
  ]);
  const competitorNotes = competitorContext(competitors);
  const drafted = await generateDrafts({ ...args, facts, competitorNotes, tracks });
  const evaluated = await evaluateDrafts({
    media: [...args.media, ...drafted.newMedia],
    locationName: locationName(args.locationId),
    format: args.format,
    facts,
    variants: drafted.variants,
    competitorNotes,
  });
  const variants = drafted.variants.map((d) =>
    toVariant(d, facts, evaluated.results.get(d.platform), (args.versions?.get(d.platform) ?? 0) + 1),
  );
  if (drafted.shotErrors.length) console.warn("[generate] some AI shots failed:", drafted.shotErrors);
  return { variants, usages: [drafted.usage, evaluated.usage], newMedia: drafted.newMedia };
}

/** How many more AI shots this post may create right now. */
export function shotBudget(allowGenerate: boolean | undefined, media: MediaAsset[]) {
  if (allowGenerate === false) return 0;
  const used = media.filter(isAiMedia).length;
  return Math.max(0, Math.min(generationConfig.perRequest, generationConfig.perProject - used));
}

export async function createProject(body: {
  mediaKind: string;
  mediaIds: string[];
  locationId: string;
  platforms: string[];
  format: string;
  notes?: string;
  allowGenerate?: boolean;
}): Promise<ContentProject> {
  const kind: MediaKind = body.mediaKind === "video" ? "video" : "photo";
  const media = await loadAnalysedMedia(body.mediaIds, kind);
  const location = locations.find((l) => l.id === body.locationId);
  if (!location) throw new ValidationError("Choose a location.");
  const allowed = platformsFor(kind);
  const chosen = [...new Set(body.platforms)].filter((p): p is PlatformId => allowed.some((x) => x.id === p));
  if (chosen.length === 0) throw new ValidationError("Choose at least one platform.");
  const format = contentFormats.find((f) => f.id === body.format);
  if (!format) throw new ValidationError("Choose a style.");
  const notes = String(body.notes ?? "").slice(0, MAX_TEXT);
  const allowGenerate = body.allowGenerate !== false;

  const { variants, usages, newMedia } = await draftAndEvaluate({
    media,
    mediaKind: kind,
    locationId: location.id,
    platforms: chosen,
    format: format.id,
    notes,
    shotBudget: shotBudget(allowGenerate, media),
  });
  const now = new Date().toISOString();
  const project = await saveProject({
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    mediaIds: [...media, ...newMedia].map((m) => m.id),
    mediaKind: kind,
    allowGenerate,
    locationId: location.id,
    platforms: chosen,
    format: format.id,
    notes,
    variants,
    mediaConcerns: mediaConcerns(media),
    history: [record("generate", chosen, usages, null)],
    autopilot: null,
  });
  await markUsed(project.mediaIds, project.id);
  // Photos edit in seconds, so finish them now; videos are edited on request or by auto-improve.
  return kind === "photo" ? renderAll(project, [...media, ...newMedia], chosen) : project;
}

/** Builds finished media for the given platforms and saves the results. */
export async function renderAll(project: ContentProject, media: MediaAsset[], targets: PlatformId[]) {
  const variants = await Promise.all(
    project.variants.map(async (v) =>
      targets.includes(v.platform) ? { ...v, render: await renderVariant(project, v, media) } : v,
    ),
  );
  return saveProject({ ...project, variants });
}

export async function requireProject(id: string): Promise<ContentProject> {
  const p = await getProject(id);
  if (!p) throw new ValidationError("This draft no longer exists.", 404);
  return p;
}

function requireVariant(p: ContentProject, platform: string): PlatformVariant {
  const v = p.variants.find((x) => x.platform === platform);
  if (!v) throw new ValidationError("That platform isn't part of this draft.", 404);
  return v;
}

export async function projectMedia(project: ContentProject): Promise<MediaAsset[]> {
  const media = await Promise.all(project.mediaIds.map((m) => getMedia(m)));
  if (media.some((m) => !m)) throw new ValidationError("Some of this draft's media no longer exists.");
  return media as MediaAsset[];
}

/** Builds (or rebuilds) the finished photo or video for one platform. */
export async function renderPlatform(id: string, platform: string) {
  const project = await requireProject(id);
  requireVariant(project, platform);
  return renderAll(project, await projectMedia(project), [platform as PlatformId]);
}

/** Regenerates some or all platform versions using the reviewer's feedback. */
export async function redoProject(id: string, body: { feedback?: string; platforms?: string[] }) {
  const project = await requireProject(id);
  const feedback = String(body.feedback ?? "").trim().slice(0, MAX_TEXT);
  if (!feedback) throw new ValidationError("Tell the AI what to improve.");
  const targets = (body.platforms?.length ? body.platforms : project.platforms).filter(
    (p): p is PlatformId => project.platforms.includes(p as PlatformId),
  );
  if (targets.length === 0) throw new ValidationError("Choose which versions to redo.");

  const media = await loadAnalysedMedia(project.mediaIds, project.mediaKind);
  const previous = project.variants.filter((v) => targets.includes(v.platform));
  const { variants, usages, newMedia } = await draftAndEvaluate({
    media,
    mediaKind: project.mediaKind,
    locationId: project.locationId,
    platforms: targets,
    format: project.format,
    notes: project.notes,
    feedback,
    previous,
    versions: new Map(previous.map((v) => [v.platform, v.version])),
    shotBudget: shotBudget(project.allowGenerate, media),
  });
  if (newMedia.length) await markUsed(newMedia.map((m) => m.id), project.id);
  const saved = await saveProject({
    ...project,
    mediaIds: [...project.mediaIds, ...newMedia.map((m) => m.id)],
    variants: project.variants.map((v) => variants.find((n) => n.platform === v.platform) ?? v),
    history: [...project.history, record("redo", targets, usages, feedback)],
  });
  return project.mediaKind === "photo" ? renderAll(saved, [...media, ...newMedia], targets) : saved;
}

/** Applies a reviewer's manual edits. Claims are re-checked by rule at once. */
export async function editVariant(
  id: string,
  platform: string,
  patch: {
    headline?: string;
    caption?: string;
    hashtags?: string[];
    altText?: string;
    /** On-screen text for each snippet, in order. */
    segmentTexts?: string[];
    endCard?: string;
    /** Video music: a composed mood, an uploaded track, or null for silence. */
    music?: { kind: string; mood?: string; trackId?: string } | null;
  },
) {
  const project = await requireProject(id);
  const current = requireVariant(project, platform);
  const clean = (s: unknown, max: number) => String(s ?? "").slice(0, max);

  let plan: EditPlan | null = current.plan;
  if (plan && patch.music !== undefined) {
    if (project.mediaKind !== "video") throw new ValidationError("Only videos have music.");
    let music: MusicChoice | null = null;
    if (patch.music?.kind === "composed") {
      const mood = MUSIC_MOODS.find((m) => m === patch.music?.mood);
      if (!mood) throw new ValidationError("Choose a music style.");
      // Same mood keeps the same composition; a new mood gets a fresh one.
      const keep = plan.music?.kind === "composed" && plan.music.mood === mood;
      music = { kind: "composed", mood, seed: keep && plan.music?.kind === "composed" ? plan.music.seed : randomSeed() };
    } else if (patch.music?.kind === "upload") {
      const track = await getTrack(String(patch.music.trackId ?? ""));
      if (!track) throw new ValidationError("That track no longer exists.");
      music = { kind: "upload", trackId: track.id, startSec: 0 };
    }
    plan = { ...plan, music };
  }
  if (plan && (patch.segmentTexts !== undefined || patch.endCard !== undefined)) {
    plan = {
      ...plan,
      segments: plan.segments.map((seg, i) => ({
        ...seg,
        text: patch.segmentTexts?.[i] === undefined ? seg.text : clean(patch.segmentTexts[i], 60),
      })),
      endCard: patch.endCard === undefined ? plan.endCard : clean(patch.endCard, 50),
    };
  }
  const next: PlatformVariant = {
    ...current,
    headline: patch.headline === undefined ? current.headline : clean(patch.headline, 200),
    caption: patch.caption === undefined ? current.caption : clean(patch.caption, 70000),
    altText: patch.altText === undefined ? current.altText : clean(patch.altText, 1000),
    hashtags:
      patch.hashtags === undefined
        ? current.hashtags
        : patch.hashtags.map((h) => String(h).replace(/^#+/, "").replace(/\s+/g, "")).filter(Boolean).slice(0, 30),
    plan,
    textOverlay: plan?.segments[0]?.text ?? current.textOverlay,
  };
  const facts = await verifiedFactsFor(project.locationId);
  // AI claim review refers to the old text, so keep only fresh rule checks
  // until the reviewer re-scores.
  next.claims = ruleClaims(variantText(next), facts);
  next.scoreStale = true;
  next.editedByUser = true;
  next.approvedAt = null;
  next.approvedWithWarnings = false;
  return saveProject({ ...project, variants: project.variants.map((v) => (v.platform === platform ? next : v)) });
}

/** Re-runs the AI quality score and claim review for one version. */
export async function rescoreVariant(id: string, platform: string) {
  const project = await requireProject(id);
  const current = requireVariant(project, platform);
  const media = await loadAnalysedMedia(project.mediaIds, project.mediaKind);
  const facts = await verifiedFactsFor(project.locationId);
  const { results, usage } = await evaluateDrafts({
    media,
    locationName: locationName(project.locationId),
    format: project.format,
    facts,
    variants: [current],
    competitorNotes: competitorContext(await listCompetitors()),
  });
  const ev = results.get(current.platform);
  const next: PlatformVariant = {
    ...current,
    quality: ev?.quality ?? current.quality,
    claims: mergeClaims(ruleClaims(variantText(current), facts), ev?.claims ?? []),
    scoreStale: false,
  };
  return saveProject({
    ...project,
    variants: project.variants.map((v) => (v.platform === platform ? next : v)),
    history: [...project.history, record("rescore", [current.platform], [usage], null)],
  });
}

/** Human approval. Unsupported claims require an explicit acknowledgement. */
export async function setApproval(
  id: string,
  platform: string,
  body: { approve: boolean; acknowledgeWarnings?: boolean },
) {
  const project = await requireProject(id);
  const current = requireVariant(project, platform);
  let next: PlatformVariant;
  if (body.approve) {
    const unsupported = current.claims.filter((c) => !c.supported);
    if (unsupported.length && !body.acknowledgeWarnings) {
      throw new ValidationError(
        "This version has claims that aren't backed by verified facts. Edit them or confirm you've checked them.",
        409,
      );
    }
    next = { ...current, approvedAt: new Date().toISOString(), approvedWithWarnings: unsupported.length > 0 };
  } else {
    next = { ...current, approvedAt: null, approvedWithWarnings: false };
  }
  return saveProject({ ...project, variants: project.variants.map((v) => (v.platform === platform ? next : v)) });
}
