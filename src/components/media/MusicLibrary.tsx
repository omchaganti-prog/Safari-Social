"use client";

import { Music, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/Layout";
import { api } from "@/lib/api";
import type { MusicTrack } from "@/lib/types";
import { formatDuration } from "./MediaCard";

/** Safari's own music tracks (optional). The AI composes original music when none fit. */
export function MusicLibrary({ tracks }: { tracks: MusicTrack[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy("upload");
    setMessage(null);
    let added = 0;
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      const form = new FormData();
      form.append("file", file);
      form.append("rights", "yes");
      try {
        await api("/api/music", { method: "POST", body: form });
        added++;
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `"${file.name}" couldn't be added.`);
      }
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    setMessage(errors.length ? { tone: "error", text: errors.join(" ") } : { tone: "ok", text: `${added} added.` });
    startTransition(() => router.refresh());
  }

  async function remove(id: string) {
    setBusy(id);
    try {
      await api(`/api/music/${id}`, { method: "DELETE" });
      startTransition(() => router.refresh());
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Couldn't delete." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="music-heading" className="mt-10">
      <SectionHeading
        id="music-heading"
        title="Music"
        description="Videos get an original track composed for each post. Add your own licensed music if you prefer."
      />
      {tracks.length > 0 && (
        <ul className="mb-4 flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
          {tracks.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Music aria-hidden className="size-4 shrink-0 text-ink-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{t.name}</p>
                <p className="text-xs text-ink-muted tabular">
                  {formatDuration(t.durationSec)}
                  {t.bpm ? ` · ~${t.bpm} BPM` : ""}
                </p>
              </div>
              <audio controls preload="none" src={`/api/music/${t.id}/file`} className="h-8 max-w-full" />
              <Button variant="ghost" size="sm" aria-label={`Delete ${t.name}`} loading={busy === t.id} onClick={() => void remove(t.id)}>
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="size-4 accent-orange-600" />
          Safari has the rights to use this music
        </label>
        <input ref={input} type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,.mp3,.m4a,.wav" multiple hidden onChange={(e) => void upload(e.target.files)} />
        <Button
          variant="outline"
          size="sm"
          disabled={!rights}
          loading={busy === "upload"}
          loadingText="Adding…"
          leadingIcon={<Upload aria-hidden className="size-4" />}
          onClick={() => input.current?.click()}
        >
          Add music
        </Button>
      </div>
      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "mt-2 text-sm text-danger-700" : "mt-2 text-sm text-ink-muted"}>
          {message.text}
        </p>
      )}
    </section>
  );
}
