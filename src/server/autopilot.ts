import "server-only";
import { getPlatform } from "@/config/platforms";
import { structureKey } from "@/lib/plan-key";
import type { AutopilotState, ContentProject, MediaAsset, MediaLimit, PlatformId, PlatformVariant } from "@/lib/types";
import { mergeClaims, ruleClaims, variantText } from "@/server/ai/claims";
import type { Usage } from "@/server/ai/client";
import { competitorContext, researchCompetitor, suggestCompetitors } from "@/server/ai/competitors";
import { evaluateDrafts } from "@/server/ai/evaluate";
import { generateDrafts } from "@/server/ai/generate";
import { aiConfig, autopilotConfig } from "@/server/config";
import { loadAnalysedMedia, locationName, record, requireProject, shotBudget, toVariant, ValidationError } from "@/server/content";
import { listTracks } from "@/server/music";
import { markUsed } from "@/server/store/media";
import { planKey } from "@/server/plan";
import { finishedFrames, renderVariant } from "@/server/render";
import { addCompetitor, listCompetitors, updateCompetitor } from "@/server/store/competitors";
import { verifiedFactsFor } from "@/server/store/facts";
import { updateProject } from "@/server/store/projects";

/*
 * Auto-improve ("autopilot"). For each platform it repeatedly:
 *   1. builds the finished media from the edit plan,
 *   2. has a critic model judge the FINISHED frames (incl. "looks human-made"
 *      and "stands out against competitors"),
 *   3. if below target, has the flagship planner revise caption + edit plan
 *      using the critique, at high reasoning effort,
 * until it reaches the target score or the round limit, keeping the best.
 * It never approves or publishes: a person always makes the final call.
 */

const jobs = new Map<string, { cancel: boolean }>();

export function isAutopilotRunning(id: string) {
  return jobs.has(id);
}

async function setState(id: string, fn: (s: AutopilotState) => AutopilotState) {
  await updateProject(id, (p) => (p.autopilot ? { ...p, autopilot: fn(p.autopilot) } : p));
}

const log = (id: string, text: string) =>
  setState(id, (s) => ({ ...s, log: [...s.log, { at: new Date().toISOString(), text }].slice(-60) }));

async function saveVariant(id: string, v: PlatformVariant) {
  await updateProject(id, (p) => ({ ...p, variants: p.variants.map((x) => (x.platform === v.platform ? v : x)) }));
}

/** Makes sure at least two competitors are researched, finding some if needed. */
async function ensureCompetitorResearch(id: string, usages: Usage[]) {
  let list = await listCompetitors();
  if (list.filter((c) => c.research).length >= 2) return;
  if (list.length < 3) {
    await log(id, "Finding nearby competitors…");
    try {
      const found = await suggestCompetitors(list.map((c) => c.name));
      for (const s of found.slice(0, 3 - list.length)) {
        await addCompetitor({ name: s.name, website: s.website, notes: `Near ${s.nearLocation}` });
      }
    } catch (err) {
      await log(id, `Couldn't search for competitors: ${err instanceof Error ? err.message : "error"}`);
    }
    list = await listCompetitors();
  }
  const todo = list.filter((c) => !c.research).slice(0, Math.max(0, 3 - list.filter((c) => c.research).length));
  if (todo.length) await log(id, `Researching ${todo.map((c) => c.name).join(", ")}…`);
  await Promise.all(
    todo.map(async (c) => {
      try {
        await updateCompetitor(c.id, { research: await researchCompetitor(c), researchError: null });
      } catch (err) {
        await updateCompetitor(c.id, { researchError: err instanceof Error ? err.message : "Research failed." });
      }
    }),
  );
  void usages;
}

interface Ctx {
  facts: Awaited<ReturnType<typeof verifiedFactsFor>>;
  competitorNotes: string;
  usages: Usage[];
  job: { cancel: boolean };
  /** All media for the post, including AI shots made so far (shared by the platforms). */
  media: MediaAsset[];
  tracks: Awaited<ReturnType<typeof listTracks>>;
  allowGenerate: boolean | undefined;
  /** Limits the critic reported on the final round, per platform. */
  limits: Map<PlatformId, MediaLimit[]>;
  /** AI shots reserved by drafts still in progress (keeps the per-post cap across parallel platforms). */
  reservedShots: number;
}

const LIMIT_TEXT: Record<MediaLimit, string> = {
  "media-resolution": "the photos or clips are low resolution",
  "too-few-shots": "there isn't enough different footage",
  "media-quality": "the source footage itself is weak (lighting, clutter or framing)",
};

async function improvePlatform(project: ContentProject, platform: PlatformId, ctx: Ctx) {
  const label = getPlatform(platform).label;
  const { targetScore, maxRounds } = autopilotConfig;
  let v = project.variants.find((x) => x.platform === platform)!;
  let best: PlatformVariant | null = null;

  for (let round = 1; round <= maxRounds; round++) {
    if (ctx.job.cancel) return;

    if (v.render?.status !== "done" || v.render.planKey !== planKey(v.plan)) {
      await log(project.id, `${label}: editing the ${project.mediaKind} (round ${round})…`);
      v = { ...v, render: await renderVariant(project, v, ctx.media) };
      if (v.render?.status !== "done") {
        await log(project.id, `${label}: editing failed: ${v.render?.error ?? "unknown error"}`);
        break;
      }
    }

    await log(project.id, `${label}: reviewing the finished ${project.mediaKind} (round ${round})…`);
    const frames = await finishedFrames(project, v);
    const { results, usage } = await evaluateDrafts({
      media: ctx.media,
      locationName: locationName(project.locationId),
      format: project.format,
      facts: ctx.facts,
      variants: [v],
      finished: frames ?? undefined,
      competitorNotes: ctx.competitorNotes,
      model: aiConfig.plannerModel,
      effort: "medium",
    });
    ctx.usages.push(usage);
    const ev = results.get(platform);
    v = {
      ...v,
      quality: ev?.quality ?? v.quality,
      claims: mergeClaims(ruleClaims(variantText(v), ctx.facts), ev?.claims ?? []),
      scoreStale: false,
    };
    const score = v.quality?.overall ?? 0;
    const unsupported = v.claims.some((c) => !c.supported);
    ctx.limits.set(platform, v.quality?.limits ?? []);
    await setState(project.id, (s) => ({ ...s, rounds: [...s.rounds, { platform, round, score, at: new Date().toISOString() }] }));
    await log(project.id, `${label}: round ${round} scored ${score}/100${unsupported ? " (has unsupported claims)" : ""}.`);

    // Prefer versions without unsupported claims, then higher scores.
    const rank = (x: PlatformVariant) => (x.claims.some((c) => !c.supported) ? -100 : 0) + (x.quality?.overall ?? 0);
    if (!best || rank(v) > rank(best)) best = v;
    await saveVariant(project.id, best);

    if ((score >= targetScore && !unsupported) || round === maxRounds || ctx.job.cancel) break;

    // Revise with the bigger brain, using the critic's concrete fixes.
    const weak = Object.entries(v.quality?.categories ?? {})
      .filter(([, c]) => c.score < 8)
      .map(([k, c]) => `${k} ${c.score}/10: ${c.reason}`);
    const limits = v.quality?.limits ?? [];
    const feedback = [
      `A demanding critic reviewed the FINISHED ${project.mediaKind} and scored it ${score}/100. Target: ${targetScore}+.`,
      ...(v.quality?.editNotes ?? []).map((n) => `- Edit: ${n}`),
      ...(v.quality?.improvements ?? []).map((i) => `- Fix: ${i}`),
      ...weak.map((w) => `- Weak: ${w}`),
      limits.length ? `- The critic says the source media limits the score (${limits.map((l) => LIMIT_TEXT[l]).join("; ")}). Work around it: wider framings for soft photos, more distinct shots from each photo${ctx.allowGenerate === false ? "" : ", and AI shots for the missing close-ups"}.` : "",
      unsupported ? "- Remove or rephrase any claim not backed by a verified fact." : "",
      "Change the EDIT itself (shots, framing, camera moves, order, pacing, transitions, music), not just the words. Make it feel like a skilled human editor cut it and clearly stand out from competitors.",
    ]
      .filter(Boolean)
      .join("\n");
    await log(project.id, `${label}: re-editing (new shots, framing and pacing)…`);

    const draft = async (extra: string) => {
      // Platforms run in parallel, so reserve shots up front: the per-post cap must hold across them.
      const budget = Math.max(0, shotBudget(ctx.allowGenerate, ctx.media) - ctx.reservedShots);
      ctx.reservedShots += budget;
      const drafted = await generateDrafts({
        media: ctx.media,
        mediaKind: project.mediaKind,
        locationId: project.locationId,
        platforms: [platform],
        format: project.format,
        notes: project.notes,
        facts: ctx.facts,
        competitorNotes: ctx.competitorNotes,
        feedback: feedback + extra,
        previous: [v],
        model: aiConfig.plannerModel,
        effort: "high",
        shotBudget: budget,
        tracks: ctx.tracks,
      }).finally(() => {
        ctx.reservedShots -= budget;
      });
      ctx.usages.push(drafted.usage);
      if (drafted.shotErrors.length) await log(project.id, `${label}: skipped AI shot(s): ${drafted.shotErrors.join("; ")}.`);
      if (drafted.newMedia.length) {
        ctx.media.push(...drafted.newMedia);
        await updateProject(project.id, (p) => ({ ...p, mediaIds: [...p.mediaIds, ...drafted.newMedia.map((m) => m.id)] }));
        await markUsed(drafted.newMedia.map((m) => m.id), project.id);
        await log(project.id, `${label}: created ${drafted.newMedia.length} AI shot${drafted.newMedia.length > 1 ? "s" : ""} (${drafted.newMedia.map((m) => m.originalName.replace(/^AI shot - /, "")).join(", ")}).`);
      }
      return drafted.variants[0];
    };

    let next = await draft("");
    if (project.mediaKind === "video" && structureKey(next.plan) === structureKey(v.plan)) {
      // The planner only reworded the text: insist on a real re-edit.
      await log(project.id, `${label}: only the words changed, asking for a real re-edit…`);
      next = await draft("\n- IMPORTANT: your last attempt kept exactly the same shots and timing. Produce a genuinely different edit.");
    }
    v = toVariant(next, ctx.facts, undefined, v.version + 1);
  }

  // Each version keeps its own render folder, so the best one is intact.
  if (best) await saveVariant(project.id, best);
}

async function run(id: string, job: { cancel: boolean }) {
  const usages: Usage[] = [];
  try {
    const project = await requireProject(id);
    const media = await loadAnalysedMedia(project.mediaIds, project.mediaKind);
    await ensureCompetitorResearch(id, usages);
    if (job.cancel) return;
    const competitorNotes = competitorContext(await listCompetitors());
    const facts = await verifiedFactsFor(project.locationId);
    const fresh = await requireProject(id);
    const ctx: Ctx = {
      facts,
      competitorNotes,
      usages,
      job,
      media,
      tracks: project.mediaKind === "video" ? await listTracks() : [],
      allowGenerate: fresh.allowGenerate,
      limits: new Map(),
      reservedShots: 0,
    };

    const results = await Promise.allSettled(fresh.platforms.map((p) => improvePlatform(fresh, p, ctx)));
    for (const [i, r] of results.entries()) {
      if (r.status === "rejected") {
        await log(id, `${getPlatform(fresh.platforms[i]).label}: stopped with an error: ${r.reason instanceof Error ? r.reason.message : "error"}`);
      }
    }

    const final = await requireProject(id);
    const summary = final.variants.map((v) => `${getPlatform(v.platform).label} ${v.quality?.overall ?? "–"}`).join(" · ");
    // If the critic still blames the source media (and the target wasn't reached), say so plainly.
    const short = final.variants.filter((v) => (v.quality?.overall ?? 0) < autopilotConfig.targetScore);
    const blamed = [...new Set(short.flatMap((v) => ctx.limits.get(v.platform) ?? []))];
    const mediaLimit = blamed.length ? `Best possible with this media: ${blamed.map((l) => LIMIT_TEXT[l]).join(", and ")}.` : null;
    await updateProject(id, (p) => ({
      ...p,
      history: [...p.history, record("autopilot", p.platforms, usages, null, aiConfig.plannerModel)],
      autopilot: p.autopilot && {
        ...p.autopilot,
        status: job.cancel ? "stopped" : results.every((r) => r.status === "rejected") ? "failed" : "done",
        finishedAt: new Date().toISOString(),
        mediaLimit,
        log: [...p.autopilot.log, { at: new Date().toISOString(), text: job.cancel ? "Stopped." : `Ready for your review. ${summary}` }],
      },
    }));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Auto-improve failed.";
    await setState(id, (s) => ({ ...s, status: "failed", error: message, finishedAt: new Date().toISOString() }));
  } finally {
    jobs.delete(id);
  }
}

/** Starts auto-improve in the background. Returns immediately. */
export async function startAutopilot(id: string) {
  if (jobs.has(id)) throw new ValidationError("Auto-improve is already running.", 409);
  const project = await requireProject(id);
  if (project.variants.some((v) => v.approvedAt)) {
    throw new ValidationError("Withdraw approvals before auto-improving.", 409);
  }
  const job = { cancel: false };
  jobs.set(id, job);
  const now = new Date().toISOString();
  await updateProject(id, (p) => ({
    ...p,
    autopilot: {
      status: "running",
      startedAt: now,
      finishedAt: null,
      targetScore: autopilotConfig.targetScore,
      maxRounds: autopilotConfig.maxRounds,
      log: [{ at: now, text: "Started. The AI will edit, review and refine each version." }],
      rounds: [],
      error: null,
      mediaLimit: null,
    },
  }));
  void run(id, job);
}

export async function stopAutopilot(id: string) {
  const job = jobs.get(id);
  if (job) job.cancel = true;
  else await setState(id, (s) => (s.status === "running" ? { ...s, status: "stopped", finishedAt: new Date().toISOString() } : s));
}
