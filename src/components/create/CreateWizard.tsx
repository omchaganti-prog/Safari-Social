"use client";

import { ArrowLeft, ArrowRight, Film, ImageIcon, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { MediaCard } from "@/components/media/MediaCard";
import { MediaUploader } from "@/components/media/MediaUploader";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { TextArea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/States";
import { TextLink } from "@/components/ui/TextLink";
import { contentFormats, MEDIA_LIMITS, platformsFor } from "@/config/platforms";
import { locations, type LocationId } from "@/data/business";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useSelectedLocation } from "@/lib/selected-location";
import { isAiMedia, isLowRes, type ContentFormatId, type ContentProject, type MediaAsset, type MediaKind, type PlatformId } from "@/lib/types";

const STEPS = ["Type", "Media", "Post to", "Style"];

function StepTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-5 font-display text-2xl font-extrabold">{children}</h2>;
}

function KindCard({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-3 rounded-xl border-2 border-line bg-surface px-6 py-10 font-display text-xl font-extrabold text-ink shadow-card transition-colors hover:border-orange-500 hover:bg-orange-50"
    >
      <span aria-hidden className="flex size-16 items-center justify-center rounded-full bg-orange-100 text-orange-700 [&>svg]:size-8">
        {icon}
      </span>
      {label}
    </button>
  );
}

export function CreateWizard({
  media,
  verifiedFactCounts,
  aiConfigured,
}: {
  media: MediaAsset[];
  verifiedFactCounts: Record<LocationId, number>;
  aiConfigured: boolean;
}) {
  const router = useRouter();
  const globalLocation = useSelectedLocation();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<MediaKind>("photo");
  const [selected, setSelected] = useState<string[]>([]);
  const [chosenLocation, setChosenLocation] = useState<LocationId | null>(null);
  const [chosenPlatforms, setChosenPlatforms] = useState<PlatformId[]>([]);
  const [format, setFormat] = useState<ContentFormatId>("standard");
  const [notes, setNotes] = useState("");
  const [autoImprove, setAutoImprove] = useState(true);
  const [allowGenerate, setAllowGenerate] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Defaults to the location picked in the top bar.
  const location = chosenLocation ?? (globalLocation !== "all" ? globalLocation : null);
  // Video posts can mix clips and photos; photo posts use photos only.
  const options = kind === "video" ? media : media.filter((m) => m.kind === "photo");
  const byId = new Map(media.map((m) => [m.id, m]));
  const chosenMedia = selected.map((id) => byId.get(id)).filter((m): m is MediaAsset => Boolean(m));
  const mediaReady = chosenMedia.length > 0 && chosenMedia.every((m) => m.analysisStatus === "done");
  const max = kind === "video" ? MEDIA_LIMITS.maxVideoInputs : MEDIA_LIMITS.maxPhotosPerPost;
  const allowedPlatforms = platformsFor(kind);

  function chooseKind(k: MediaKind) {
    setKind(k);
    setSelected([]);
    setChosenPlatforms((p) => p.filter((id) => platformsFor(k).some((x) => x.id === id)));
    setStep(1);
  }

  function toggleMedia(id: string) {
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : s.length >= max ? s : [...s, id],
    );
  }

  async function generate() {
    if (!location) return;
    setSubmitting(true);
    setError(null);
    try {
      const { project } = await api<{ project: ContentProject }>("/api/projects", {
        json: { mediaKind: kind, mediaIds: selected, locationId: location, platforms: chosenPlatforms, format, notes, autoImprove, allowGenerate },
      });
      router.push(`/create/${project.id}`);
      // Pages stay mounted in the background, so start fresh for next time.
      setSubmitting(false);
      setStep(0);
      setSelected([]);
      setNotes("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create drafts.");
      setSubmitting(false);
    }
  }

  const canContinue = [true, mediaReady, Boolean(location) && chosenPlatforms.length > 0, true][step];

  return (
    <div className="mx-auto max-w-4xl">
      {!aiConfigured && (
        <Alert tone="warning" className="mb-6">
          AI is off. Add OPENAI_API_KEY to .env.local and restart.
        </Alert>
      )}

      <ol className="mb-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li
            key={s}
            aria-current={i === step ? "step" : undefined}
            className={cn("flex items-center gap-2", i === step ? "text-ink" : "text-ink-subtle")}
          >
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full text-xs tabular",
                i < step ? "bg-teal-600 text-white" : i === step ? "bg-orange-500 text-plum-500" : "bg-cream-400 text-ink-muted",
              )}
            >
              {i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section>
          <StepTitle>Photo or video?</StepTitle>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <KindCard icon={<ImageIcon />} label="Photo" onClick={() => chooseKind("photo")} />
            <KindCard icon={<Film />} label="Video" onClick={() => chooseKind("video")} />
          </div>
        </section>
      )}

      {step === 1 && (
        <section>
          <StepTitle>{kind === "video" ? "Choose clips and photos" : "Choose photos"}</StepTitle>
          {kind === "video" && (
            <p className="-mt-3 mb-4 text-sm text-ink-muted">Pick one or more. The AI cuts the best moments into one video.</p>
          )}
          <MediaUploader
            compact
            kind={kind === "video" ? "any" : "photo"}
            aiConfigured={aiConfigured}
            onUploaded={(assets) => {
              const ids = assets.filter((a) => kind === "video" || a.kind === "photo").map((a) => a.id);
              setSelected((s) => [...new Set([...s, ...ids])].slice(0, max));
            }}
          />
          {options.length > 0 && (
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {options.map((m) => (
                <li key={m.id}>
                  <MediaCard
                    asset={m}
                    aiConfigured={aiConfigured}
                    selectable
                    selected={selected.includes(m.id)}
                    onToggle={() => toggleMedia(m.id)}
                  />
                </li>
              ))}
            </ul>
          )}
          {chosenMedia.length > 0 && !mediaReady && (
            <p className="mt-4 text-sm text-ink-muted" role="status">Waiting for analysis…</p>
          )}
          {mediaReady && kind === "video" && chosenMedia.filter((m) => !isAiMedia(m)).length < 3 && (
            <p className="mt-4 text-sm text-ink-muted" role="status">
              Tip: 3 or more clips or photos make a better edit. The AI will also frame several shots from each photo.
            </p>
          )}
          {chosenMedia.some((m) => !isAiMedia(m) && isLowRes(m)) && (
            <p className="mt-2 text-sm font-medium text-warning-800" role="status">
              Some picks are low resolution and will look blurry. Use the original files if you have them.
            </p>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="flex flex-col gap-8">
          <div>
            <StepTitle>Which location?</StepTitle>
            <div role="radiogroup" aria-label="Location" className="flex flex-wrap gap-2">
              {locations.map((l) => (
                <Chip key={l.id} type="radio" name="location" value={l.id} checked={location === l.id} onChange={() => setChosenLocation(l.id)}>
                  {l.name}
                </Chip>
              ))}
            </div>
            {location && (verifiedFactCounts[location] ?? 0) === 0 && (
              <p className="mt-3 text-sm text-ink-muted">
                No verified facts yet, so the AI won&apos;t mention services or prices.{" "}
                <TextLink href="/settings">Verify facts</TextLink>
              </p>
            )}
          </div>
          <div>
            <h2 className="mb-4 font-display text-xl font-bold">Post to</h2>
            <div role="group" aria-label="Platforms" className="flex flex-wrap gap-2">
              {allowedPlatforms.map((p) => (
                <Chip
                  key={p.id}
                  type="checkbox"
                  name="platforms"
                  value={p.id}
                  checked={chosenPlatforms.includes(p.id)}
                  onChange={(on) => setChosenPlatforms((s) => (on ? [...s, p.id] : s.filter((x) => x !== p.id)))}
                >
                  {p.label}
                </Chip>
              ))}
            </div>
          </div>
        </section>
      )}

      {step === 3 && (
        <section>
          <StepTitle>Pick a style</StepTitle>
          <div role="radiogroup" aria-label="Style" className="flex flex-wrap gap-2">
            {contentFormats.map((f) => (
              <Chip key={f.id} type="radio" name="format" value={f.id} checked={format === f.id} onChange={() => setFormat(f.id)}>
                {f.label}
              </Chip>
            ))}
          </div>
          <details className="mt-6">
            <summary className="cursor-pointer text-sm font-semibold text-teal-700">Add a note for the AI</summary>
            <TextArea
              className="mt-3"
              label="Note"
              hideLabel
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Keep it upbeat."
              hint="Tone only. Facts come from Business Settings."
            />
          </details>
          <div className="mt-6">
            <Chip type="checkbox" name="auto-improve" value="on" checked={autoImprove} onChange={setAutoImprove}>
              Auto-improve until it looks pro
            </Chip>
            <p className="mt-1.5 text-xs text-ink-muted">
              The AI edits, reviews the finished result and refines it a few times. Takes a few minutes.
            </p>
          </div>
          <div className="mt-4">
            <Chip type="checkbox" name="ai-shots" value="on" checked={allowGenerate} onChange={setAllowGenerate}>
              Let AI create extra shots
            </Chip>
            <p className="mt-1.5 text-xs text-ink-muted">
              Adds a few AI-made close-ups (foam, shine, details), always mixed with your real media and marked as AI.
            </p>
          </div>
          {submitting && (
            <Alert tone="info" role="status" className="mt-6">
              Writing and editing your first drafts… up to a minute.
            </Alert>
          )}
          {error && (
            <Alert tone="danger" role="alert" className="mt-6">
              {error}
            </Alert>
          )}
        </section>
      )}

      <div className={cn("mt-10 flex items-center justify-between border-t border-line pt-5", step === 0 && "hidden")}>
        {step > 0 ? (
          <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={submitting} leadingIcon={<ArrowLeft aria-hidden className="size-4" />}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {step > 0 && step < 3 && (
          <Button onClick={() => setStep(step + 1)} disabled={!canContinue} trailingIcon={<ArrowRight aria-hidden className="size-4" />}>
            Next
          </Button>
        )}
        {step === 3 && (
          <Button
            size="lg"
            onClick={() => void generate()}
            disabled={!aiConfigured || !mediaReady || !location || chosenPlatforms.length === 0}
            loading={submitting}
            loadingText="Generating…"
            leadingIcon={<Sparkles aria-hidden className="size-4" />}
          >
            Generate drafts
          </Button>
        )}
      </div>
    </div>
  );
}
