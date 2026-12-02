"use client";

import { CircleCheck, Sparkles, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { getPlatform } from "@/config/platforms";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { TextLink } from "@/components/ui/TextLink";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { ContentProject, PlatformId } from "@/lib/types";

/** Start/stop the AI's edit-review-refine loop and watch it work. */
export function AutopilotPanel({ project, aiConfigured }: { project: ContentProject; aiConfigured: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = project.autopilot;
  const running = state?.status === "running";

  // While it runs, refresh the page data every few seconds.
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => startTransition(() => router.refresh()), 3000);
    return () => window.clearInterval(t);
  }, [running, router]);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/projects/${project.id}/autopilot`, { method: "POST" });
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start.");
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      await api(`/api/projects/${project.id}/autopilot`, { method: "DELETE" });
      startTransition(() => router.refresh());
    } finally {
      setBusy(false);
    }
  }

  const latest = new Map<PlatformId, number[]>();
  for (const r of state?.rounds ?? []) latest.set(r.platform, [...(latest.get(r.platform) ?? []), r.score]);

  return (
    <section
      aria-label="Auto-improve"
      className={cn(
        "rounded-xl border px-5 py-4",
        running ? "border-orange-300 bg-orange-50" : state?.status === "done" ? "border-teal-200 bg-teal-50" : "border-line bg-surface",
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-plum-500 text-cream-100">
          {running ? <Spinner className="size-5" /> : state?.status === "done" ? <CircleCheck className="size-5" /> : <Sparkles className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink">
            {running ? "AI is editing and reviewing…" : state?.status === "done" ? "AI finished. Ready for your review." : "Auto-improve"}
          </p>
          <p className="text-sm text-ink-muted" role="status" aria-live="polite">
            {running
              ? state.log.at(-1)?.text
              : state?.status === "stopped"
                ? "Stopped."
                : state?.status === "failed"
                  ? state.error ?? "Something went wrong."
                  : state?.status === "done"
                    ? `Best scores are kept. Target ${state.targetScore}+.`
                    : `The AI edits, checks the finished result, and refines up to ${3} times until it looks professional.`}
          </p>
        </div>
        {running ? (
          <Button variant="outline" size="sm" onClick={() => void stop()} loading={busy} leadingIcon={<Square aria-hidden className="size-3.5" />}>
            Stop
          </Button>
        ) : (
          <Button size="sm" onClick={() => void start()} loading={busy} disabled={!aiConfigured} leadingIcon={<Sparkles aria-hidden className="size-4" />}>
            {state ? "Improve again" : "Start"}
          </Button>
        )}
      </div>

      {latest.size > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {[...latest.entries()].map(([platform, scores]) => (
            <li key={platform} className="text-ink">
              <span className="font-semibold">{getPlatform(platform).label}</span>{" "}
              <span className="tabular text-ink-muted">{scores.join(" → ")}</span>
            </li>
          ))}
        </ul>
      )}

      {!running && state?.mediaLimit && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-warning-500/40 bg-warning-50 px-3 py-2 text-sm text-ink">
          <p className="min-w-0 flex-1">{state.mediaLimit} Add more clips or sharper photos, then improve again.</p>
          <TextLink href="/library">Add media</TextLink>
        </div>
      )}

      {state && state.log.length > 1 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-semibold text-teal-700">Steps ({state.log.length})</summary>
          <ol className="mt-2 max-h-48 space-y-0.5 overflow-y-auto text-ink-muted">
            {state.log.map((l, i) => (
              <li key={i}>{l.text}</li>
            ))}
          </ol>
        </details>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger-700">{error}</p>}
    </section>
  );
}
