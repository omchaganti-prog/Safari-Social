"use client";

import { Check, Download, Music, RefreshCw, Sparkles, Undo2, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MOODS, MUSIC_MOODS } from "@/config/music";
import { getPlatform } from "@/config/platforms";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Select, TextArea, TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { api, mediaUrl, renderUrl } from "@/lib/api";
import { planKey } from "@/lib/plan-key";
import { isAiMedia, type ContentProject, type EditSegment, type MediaAsset, type MusicChoice, type MusicTrack, type PlatformId, type PlatformVariant } from "@/lib/types";
import { AutopilotPanel } from "./AutopilotPanel";
import { PostPreview } from "./PostPreview";
import { FactsSummary, ScoreSummary } from "./QualityPanel";

const parseTags = (s: string) => s.split(/[\s,]+/).map((t) => t.replace(/^#+/, "")).filter(Boolean);
const showTags = (tags: string[]) => tags.map((h) => `#${h}`).join(" ");

/** Runs an API action, then refreshes the server data. */
function useAction() {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  async function run(name: string, fn: () => Promise<unknown>): Promise<boolean> {
    setPending(name);
    setError(null);
    try {
      await fn();
      startTransition(() => router.refresh());
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return false;
    } finally {
      setPending(null);
    }
  }
  return { run, pending, error };
}

function segmentLabel(seg: EditSegment, asset: MediaAsset | undefined, isVideo: boolean) {
  const source = isAiMedia(asset) ? "AI shot" : asset?.kind === "video" ? "Clip" : "Photo";
  const framing = seg.focusEnd ? "camera move" : seg.focus ? "close-up" : "";
  if (!isVideo) return [isAiMedia(asset) ? "AI slide" : "Slide", framing].filter(Boolean).join(" · ");
  if (asset?.kind === "video") return [`${source} ${seg.startSec}s–${seg.endSec}s`, seg.focus ? "reframed" : ""].filter(Boolean).join(" · ");
  return [source, `${seg.holdSec}s`, framing || (seg.motion !== "none" ? seg.motion.replace("-", " ") : "")].filter(Boolean).join(" · ");
}

function musicValue(m: MusicChoice | null | undefined) {
  if (!m) return "none";
  return m.kind === "composed" ? `compose:${m.mood}` : `upload:${m.trackId}`;
}

function VariantPanel({
  project,
  variant,
  media,
  factLabels,
  locked,
  tracks,
}: {
  project: ContentProject;
  variant: PlatformVariant;
  media: Map<string, MediaAsset>;
  tracks: MusicTrack[];
  factLabels: Record<string, string>;
  /** True while auto-improve is working on the draft. */
  locked: boolean;
}) {
  const platform = getPlatform(variant.platform);
  const isVideo = project.mediaKind === "video";
  const plan = variant.plan;
  const { run, pending, error } = useAction();
  const [headline, setHeadline] = useState(variant.headline);
  const [caption, setCaption] = useState(variant.caption);
  const [tags, setTags] = useState(showTags(variant.hashtags));
  const [altText, setAltText] = useState(variant.altText);
  const [texts, setTexts] = useState<string[]>(plan?.segments.map((s) => s.text) ?? []);
  const [endCard, setEndCard] = useState(plan?.endCard ?? "");
  const [redoOpen, setRedoOpen] = useState(false);
  const [redoAll, setRedoAll] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [warnOpen, setWarnOpen] = useState(false);

  const tagList = parseTags(tags);
  const dirty =
    headline !== variant.headline ||
    caption !== variant.caption ||
    tagList.join(" ") !== variant.hashtags.join(" ") ||
    altText !== variant.altText ||
    texts.join("\u0001") !== (plan?.segments.map((s) => s.text) ?? []).join("\u0001") ||
    endCard !== (plan?.endCard ?? "");
  const base = `/api/projects/${project.id}/variants/${variant.platform}`;
  const unsupported = variant.claims.filter((c) => !c.supported);
  const busy = pending !== null || locked;
  const usesAi = (plan?.segments ?? []).some((s) => isAiMedia(media.get(s.mediaId)));
  const setMusic = (value: string) => {
    const [kind, id] = value.split(":");
    const music = kind === "compose" ? { kind: "composed", mood: id } : kind === "upload" ? { kind: "upload", trackId: id } : null;
    return run("music", () => api(base, { method: "PATCH", json: { music } }));
  };

  // Finished media is out of date if the edit plan changed since it was built.
  const r = variant.render;
  const renderDone = r?.status === "done";
  const renderStale = renderDone && r.planKey !== planKey(plan);
  const rendered =
    renderDone && !renderStale && !dirty
      ? { urls: r.files.map((f) => renderUrl(project.id, r.folder, f, r.at)), width: r.width, height: r.height }
      : null;

  const save = () =>
    run("save", () =>
      api(base, { method: "PATCH", json: { headline, caption, hashtags: tagList, altText, segmentTexts: texts, endCard } }),
    );
  const approve = (acknowledgeWarnings = false) =>
    run("approve", () => api(`${base}/approval`, { json: { approve: true, acknowledgeWarnings } }));
  const discard = () => {
    setHeadline(variant.headline);
    setCaption(variant.caption);
    setTags(showTags(variant.hashtags));
    setAltText(variant.altText);
    setTexts(plan?.segments.map((s) => s.text) ?? []);
    setEndCard(plan?.endCard ?? "");
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <PostPreview
          platform={variant.platform}
          mediaKind={project.mediaKind}
          mediaIds={project.mediaIds}
          rendered={rendered}
          headline={headline}
          caption={caption}
          hashtags={tagList}
          textOverlay={texts[0] ?? ""}
          altText={altText}
        />
        <div className="flex flex-wrap items-center gap-2">
          {(!renderDone || renderStale) && (
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<Wand2 aria-hidden className="size-4" />}
              loading={pending === "render"}
              loadingText={isVideo ? "Editing video…" : "Editing…"}
              disabled={busy || dirty}
              onClick={() => void run("render", () => api(`${base}/render`, { method: "POST" }))}
            >
              {renderStale ? "Update media" : isVideo ? "Make final video" : "Make final image"}
            </Button>
          )}
          {rendered &&
            r!.files.map((f, i) => (
              <a
                key={f}
                href={renderUrl(project.id, r!.folder, f, r!.at, true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-sm font-semibold text-ink hover:bg-cream-200"
              >
                <Download aria-hidden className="size-4" />
                {r!.files.length > 1 ? `${i + 1}` : "Download"}
              </a>
            ))}
        </div>
        {rendered && (
          <p className="text-xs text-ink-muted">
            {r!.width}×{r!.height}
            {r!.durationSec ? ` · ${r!.durationSec}s` : ""}
            {r!.files.length > 1 ? ` · ${r!.files.length} slides` : ""} · edited from your originals
          </p>
        )}
        {r?.status === "failed" && <p className="text-xs text-danger-700">{r.error}</p>}
        {usesAi && (
          <p className="flex gap-1.5 text-xs text-ink-muted">
            <Sparkles aria-hidden className="mt-0.5 size-3.5 shrink-0 text-orange-700" />
            Includes AI-made shots. Turn on the platform&apos;s &ldquo;AI-generated&rdquo; label when you post.
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <TextArea
          label="Caption"
          rows={5}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          disabled={busy}
          hint={`${caption.length.toLocaleString("en-US")} / ${platform.captionLimit.toLocaleString("en-US")}`}
          error={caption.length > platform.captionLimit ? "Too long for this platform." : undefined}
        />
        {platform.hashtags.max > 0 && (
          <TextField label="Hashtags" value={tags} onChange={(e) => setTags(e.target.value)} disabled={busy} />
        )}

        {plan && plan.segments.length > 0 && variant.platform !== "google" && (
          <fieldset className="rounded-lg border border-line bg-surface p-4">
            <legend className="px-1 text-sm font-semibold text-ink">{isVideo ? "The edit" : "Slides"}</legend>
            <ol className="flex flex-col gap-3">
              {plan.titleCard && (
                <li className="flex items-center gap-3 text-sm text-ink-muted">
                  <span className="flex h-12 w-9 shrink-0 items-center justify-center rounded bg-cream-400 text-[0.625rem] font-bold">CARD</span>
                  Opening card: {plan.titleCard}
                </li>
              )}
              {plan.segments.map((seg, i) => {
                const asset = media.get(seg.mediaId);
                return (
                  <li key={i} className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- served by our own API */}
                    <img src={mediaUrl(seg.mediaId)} alt="" className="h-12 w-9 shrink-0 rounded bg-cream-300 object-cover" />
                    <div className="min-w-0 flex-1">
                      <TextField
                        label={`${i + 1}. ${segmentLabel(seg, asset, isVideo)}`}
                        value={texts[i] ?? ""}
                        placeholder="No text"
                        onChange={(e) => setTexts((t) => t.map((x, j) => (j === i ? e.target.value : x)))}
                        disabled={busy}
                      />
                    </div>
                  </li>
                );
              })}
              {(plan.endCard || isVideo || plan.segments.length > 0) && (
                <li className="flex items-center gap-3">
                  <span className="flex h-12 w-9 shrink-0 items-center justify-center rounded bg-cream-400 text-[0.625rem] font-bold">END</span>
                  <div className="min-w-0 flex-1">
                    <TextField label="Closing card (optional)" value={endCard} placeholder="No closing card" onChange={(e) => setEndCard(e.target.value)} disabled={busy} />
                  </div>
                </li>
              )}
            </ol>
          </fieldset>
        )}

        {isVideo && variant.platform !== "google" && plan && (
          <div className="flex items-end gap-2">
            <Music aria-hidden className="mb-2.5 size-4 shrink-0 text-ink-muted" />
            <Select
              className="min-w-0 flex-1"
              label="Music"
              value={musicValue(plan.music)}
              disabled={busy || dirty}
              onChange={(e) => void setMusic(e.target.value)}
              options={[
                ...MUSIC_MOODS.map((m) => ({ value: `compose:${m}`, label: `${MOODS[m].label} (original, made for this post)` })),
                ...tracks.map((t) => ({ value: `upload:${t.id}`, label: `${t.name} (your upload)` })),
                { value: "none", label: "No music" },
              ]}
              hint={tracks.length ? undefined : "Add your own tracks in the Library."}
            />
          </div>
        )}

        <details>
          <summary className="cursor-pointer text-sm font-semibold text-teal-700">More fields</summary>
          <div className="mt-3 flex flex-col gap-4">
            <TextField label="Headline" value={headline} onChange={(e) => setHeadline(e.target.value)} disabled={busy} />
            <TextArea label="Alt text" rows={2} value={altText} onChange={(e) => setAltText(e.target.value)} disabled={busy} />
          </div>
        </details>

        {dirty && (
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" loading={pending === "save"} onClick={() => void save()}>
              Save changes
            </Button>
            <Button variant="ghost" size="sm" onClick={discard} disabled={pending !== null}>
              Discard
            </Button>
          </div>
        )}

        <FactsSummary claims={variant.claims} factLabels={factLabels} />
        <ScoreSummary
          quality={variant.quality}
          stale={variant.scoreStale}
          rationale={variant.rationale}
          rescoring={pending === "rescore"}
          onRescore={() => void run("rescore", () => api(`${base}/rescore`, { method: "POST" }))}
        />

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {variant.approvedAt ? (
            <>
              <Badge tone={variant.approvedWithWarnings ? "warning" : "success"}>
                {variant.approvedWithWarnings ? "Approved with warnings" : "Approved"}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                leadingIcon={<Undo2 aria-hidden className="size-4" />}
                loading={pending === "unapprove"}
                disabled={busy}
                onClick={() => void run("unapprove", () => api(`${base}/approval`, { json: { approve: false } }))}
              >
                Withdraw approval
              </Button>
            </>
          ) : (
            <Button
              leadingIcon={<Check aria-hidden className="size-4" />}
              loading={pending === "approve"}
              disabled={busy || dirty}
              onClick={() => (unsupported.length ? setWarnOpen(true) : void approve())}
            >
              Approve
            </Button>
          )}
          <Button variant="outline" leadingIcon={<RefreshCw aria-hidden className="size-4" />} disabled={busy || dirty} onClick={() => setRedoOpen(true)}>
            Redo
          </Button>
          <span className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="sm" disabled title="Coming in Stage 6">Publish</Button>
            <Button variant="ghost" size="sm" disabled title="Coming in Stage 6">Schedule</Button>
            <Badge tone="neutral" icon={null}>Soon</Badge>
          </span>
        </div>
        {locked && <p className="text-xs text-ink-muted">Editing is paused while the AI is improving this draft.</p>}
        {dirty && !locked && <p className="text-xs text-ink-muted">Save or discard edits to approve, redo or update media.</p>}
        {pending === "redo" && <p role="status" className="text-sm text-ink-muted">Re-editing… up to a minute.</p>}
        {pending === "music" && <p role="status" className="text-sm text-ink-muted">Changing the music…</p>}
        {error && !redoOpen && (
          <Alert tone="danger" role="alert">
            {error}
          </Alert>
        )}
      </div>

      <Dialog
        open={redoOpen}
        onClose={() => pending !== "redo" && setRedoOpen(false)}
        title="What should change?"
        footer={
          <>
            <Button variant="outline" onClick={() => setRedoOpen(false)} disabled={pending === "redo"}>
              Cancel
            </Button>
            <Button
              disabled={!feedback.trim()}
              loading={pending === "redo"}
              loadingText="Rewriting…"
              onClick={async () => {
                const ok = await run("redo", () =>
                  api(`/api/projects/${project.id}/redo`, {
                    json: { feedback, platforms: redoAll ? project.platforms : [variant.platform] },
                  }),
                );
                if (ok) {
                  setRedoOpen(false);
                  setFeedback("");
                }
              }}
            >
              Redo
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextArea
            label="Feedback"
            hideLabel
            rows={3}
            maxLength={1000}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="e.g. Shorter, start on the water curtain, more playful."
          />
          {project.platforms.length > 1 && (
            <div role="radiogroup" aria-label="Apply to" className="flex flex-wrap gap-2">
              <Chip type="radio" name="redo-scope" value="one" checked={!redoAll} onChange={() => setRedoAll(false)}>
                {platform.label} only
              </Chip>
              <Chip type="radio" name="redo-scope" value="all" checked={redoAll} onChange={() => setRedoAll(true)}>
                All platforms
              </Chip>
            </div>
          )}
          {error && (
            <Alert tone="danger" role="alert">
              {error}
            </Alert>
          )}
        </div>
      </Dialog>

      <ConfirmDialog
        open={warnOpen}
        onClose={() => setWarnOpen(false)}
        onConfirm={async () => {
          if (await approve(true)) setWarnOpen(false);
        }}
        loading={pending === "approve"}
        tone="danger"
        title="Approve anyway?"
        description="These claims aren't in Safari's verified facts. Only approve if you've confirmed them."
        confirmLabel="Approve anyway"
      >
        <ul className="list-disc space-y-1 pl-5">
          {unsupported.map((c, i) => (
            <li key={i}>&ldquo;{c.text}&rdquo;</li>
          ))}
        </ul>
      </ConfirmDialog>
    </div>
  );
}

export function DraftReview({
  project,
  media,
  factLabels,
  aiConfigured,
  tracks,
}: {
  project: ContentProject;
  media: MediaAsset[];
  factLabels: Record<string, string>;
  aiConfigured: boolean;
  tracks: MusicTrack[];
}) {
  const [tab, setTab] = useState<PlatformId>(project.platforms[0]);
  const byId = new Map(media.map((m) => [m.id, m]));
  const locked = project.autopilot?.status === "running";
  return (
    <div className="flex flex-col gap-6">
      <AutopilotPanel project={project} aiConfigured={aiConfigured} />
      {project.mediaConcerns.length > 0 && (
        <Alert tone="warning">
          <ul className="list-disc space-y-0.5 pl-5">
            {project.mediaConcerns.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </Alert>
      )}
      <Tabs
        label="Platforms"
        value={tab}
        onChange={(id) => setTab(id as PlatformId)}
        items={project.variants.map((v) => ({
          id: v.platform,
          label: getPlatform(v.platform).label,
          badge: v.approvedAt ? (
            <Check aria-label="approved" className="size-4 text-teal-700" />
          ) : v.quality ? (
            <span className="rounded-sm bg-cream-300 px-1.5 text-xs text-ink tabular">{v.quality.overall}</span>
          ) : null,
          panel: (
            <VariantPanel
              // Reset the editor whenever the server version changes.
              key={`${v.platform}-${v.version}-${planKey(v.plan)}-${v.caption.length}`}
              project={project}
              variant={v}
              media={byId}
              factLabels={factLabels}
              locked={locked}
              tracks={tracks}
            />
          ),
        }))}
      />
    </div>
  );
}
