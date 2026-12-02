"use client";

import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { Alert } from "@/components/ui/States";
import { MEDIA_LIMITS } from "@/config/platforms";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { MediaAsset, MediaKind } from "@/lib/types";
import { extractFrames } from "@/lib/video-frames";

interface Uploaded {
  asset: MediaAsset;
  duplicate: boolean;
}

const ACCEPT: Record<MediaKind | "any", string> = {
  photo: "image/jpeg,image/png,image/webp",
  video: "video/mp4,video/quicktime,video/webm",
  any: "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm",
};

const HINT: Record<MediaKind | "any", string> = {
  photo: "JPEG, PNG or WebP · up to 20 MB",
  video: "MP4, MOV or WebM · up to 250 MB",
  any: "Photos or videos from Safari",
};

/** Runs AI analysis, two at a time, refreshing as each finishes. */
async function analyzeAll(ids: string[], onEach: () => void) {
  const queue = [...ids];
  const errors: string[] = [];
  async function worker() {
    while (queue.length) {
      const id = queue.shift()!;
      try {
        await api(`/api/media/${id}/analyze`, { method: "POST" });
      } catch (err) {
        errors.push(err instanceof Error ? err.message : "Analysis failed.");
      }
      onEach();
    }
  }
  await Promise.all([worker(), worker()]);
  return errors;
}

async function uploadVideo(file: File): Promise<Uploaded> {
  const { frames, times, duration } = await extractFrames(file, MEDIA_LIMITS.videoFrames);
  const form = new FormData();
  form.append("file", file);
  frames.forEach((f, i) => form.append("frames", f, `frame-${i}.jpg`));
  form.append("frameTimes", JSON.stringify(times));
  form.append("duration", String(duration));
  return api<Uploaded>("/api/media/video", { method: "POST", body: form });
}

export function MediaUploader({
  aiConfigured,
  kind = "any",
  onUploaded,
  compact = false,
}: {
  aiConfigured: boolean;
  kind?: MediaKind | "any";
  onUploaded?: (assets: MediaAsset[]) => void;
  compact?: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [messages, setMessages] = useState<{ tone: "warning" | "danger" | "success"; text: string }[]>([]);

  async function handleFiles(list: FileList | File[]) {
    const all = Array.from(list);
    if (all.length === 0 || status) return;
    const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(f.name);
    const notes: typeof messages = [];
    let files = all;
    if (kind === "photo") files = all.filter((f) => !isVideo(f));
    if (kind === "video") files = all.filter(isVideo).slice(0, 1);
    if (files.length < all.length) {
      notes.push({ tone: "warning", text: kind === "video" ? "Only one video at a time." : "Videos were skipped. Choose Video instead." });
    }
    setMessages([]);

    const fresh: MediaAsset[] = [];
    const received: MediaAsset[] = [];
    const take = (u: Uploaded) => {
      received.push(u.asset);
      if (u.duplicate) notes.push({ tone: "warning", text: `"${u.asset.originalName}" is already in the library.` });
      else fresh.push(u.asset);
    };

    try {
      const photos = files.filter((f) => !isVideo(f));
      for (let i = 0; i < photos.length; i += 10) {
        setStatus("Uploading…");
        const form = new FormData();
        photos.slice(i, i + 10).forEach((f) => form.append("files", f));
        const res = await api<{ uploaded: Uploaded[]; rejected: { reason: string }[] }>("/api/media", { method: "POST", body: form });
        res.uploaded.forEach(take);
        res.rejected.forEach((r) => notes.push({ tone: "danger", text: r.reason }));
      }
      for (const video of files.filter(isVideo)) {
        setStatus("Preparing video…");
        try {
          take(await uploadVideo(video));
        } catch (err) {
          notes.push({ tone: "danger", text: err instanceof Error ? err.message : "Video upload failed." });
        }
      }
      router.refresh();
      onUploaded?.(received);

      if (fresh.length && aiConfigured) {
        setStatus("Analysing…");
        const errors = await analyzeAll(fresh.map((a) => a.id), () => router.refresh());
        if (errors.length) notes.push({ tone: "danger", text: `Analysis failed: ${errors[0]}` });
      }
      if (fresh.length) notes.push({ tone: "success", text: `${fresh.length} added.` });
    } catch (err) {
      notes.push({ tone: "danger", text: err instanceof Error ? err.message : "Upload failed." });
    } finally {
      setMessages(notes);
      setStatus(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void handleFiles(e.dataTransfer.files);
  }

  const title = kind === "video" ? "Drop a video here" : kind === "photo" ? "Drop photos here" : "Drop a photo or video to get started.";

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!status) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center rounded-xl border-2 border-dashed text-center transition-colors",
          compact ? "px-5 py-7" : "px-6 py-10",
          dragging ? "border-orange-500 bg-orange-100" : "border-orange-300 bg-orange-50",
        )}
      >
        <span aria-hidden className="mb-3 flex size-12 items-center justify-center rounded-full bg-orange-100 text-orange-700">
          {status ? <Spinner className="size-6" /> : <Upload className="size-6" />}
        </span>
        <p className="font-display text-lg font-extrabold text-ink">{title}</p>
        <p className="mt-1 text-sm text-ink-muted" role="status" aria-live="polite">
          {status ?? HINT[kind]}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT[kind]}
          multiple={kind !== "video"}
          className="sr-only"
          id="media-upload-input"
          onChange={(e) => e.target.files && void handleFiles(e.target.files)}
          disabled={Boolean(status)}
        />
        <Button className="mt-4" onClick={() => inputRef.current?.click()} loading={Boolean(status)} loadingText="Working…">
          Choose files
        </Button>
      </div>
      {!aiConfigured && (
        <Alert tone="warning" className="mt-3">
          AI is off. Add OPENAI_API_KEY to .env.local to analyse media.
        </Alert>
      )}
      {messages.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {messages.map((m, i) => (
            <Alert key={i} tone={m.tone} role={m.tone === "danger" ? "alert" : "status"}>
              {m.text}
            </Alert>
          ))}
        </div>
      )}
    </div>
  );
}
