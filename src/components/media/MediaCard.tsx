"use client";

import { Check, Eye, MoreVertical, Play, RefreshCw, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { DropdownMenu } from "@/components/ui/DropdownMenu";
import { Spinner } from "@/components/ui/Spinner";
import { api, mediaUrl } from "@/lib/api";
import { cn } from "@/lib/cn";
import { isAiMedia, isLowRes, type MediaAsset } from "@/lib/types";
import { AnalysisDetails } from "./AnalysisDetails";

export const formatDuration = (s = 0) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** Status label, shown only while something still needs attention. */
function StatusBadge({ asset, busy }: { asset: MediaAsset; busy: boolean }) {
  if (busy || asset.analysisStatus === "running") {
    return <Badge tone="info" icon={<Spinner className="size-3.5" />}>Analysing</Badge>;
  }
  if (asset.analysisStatus === "failed") return <Badge tone="danger">Analysis failed</Badge>;
  if (asset.analysisStatus === "pending") return <Badge tone="neutral" icon={null}>Not analysed</Badge>;
  return null;
}

interface MediaCardProps {
  asset: MediaAsset;
  /** Selection mode (Create). */
  selectable?: boolean;
  selected?: boolean;
  onToggle?: () => void;
  aiConfigured: boolean;
}

export function MediaCard({ asset, selectable, selected, onToggle, aiConfigured }: MediaCardProps) {
  const router = useRouter();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState<"analyze" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const a = asset.analysis;
  const flagged = Boolean(a?.peoplePresent || a?.licensePlatesVisible);
  const ai = isAiMedia(asset);
  const lowRes = !ai && isLowRes(asset);

  async function analyze() {
    setBusy("analyze");
    setError(null);
    try {
      await api(`/api/media/${asset.id}/analyze`, { method: "POST" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setBusy(null);
      router.refresh();
    }
  }

  async function remove() {
    setBusy("delete");
    setError(null);
    try {
      await api(`/api/media/${asset.id}`, { method: "DELETE" });
      setDeleteOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete.");
      setDeleteOpen(false);
    } finally {
      setBusy(null);
    }
  }

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-lg border bg-surface shadow-card",
        selected ? "border-orange-500 ring-2 ring-orange-500" : "border-line",
      )}
    >
      <div className="relative aspect-[4/3] bg-cream-300">
        {/* eslint-disable-next-line @next/next/no-img-element -- served by our own API; already resized */}
        <img
          src={mediaUrl(asset.id, "thumb")}
          alt={a?.summary ?? asset.originalName}
          className="absolute inset-0 size-full object-cover"
          loading="lazy"
        />
        {asset.kind === "video" && (
          <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-full bg-plum-500/85 px-2 py-0.5 text-xs font-bold text-cream-100 tabular">
            <Play aria-hidden className="size-3 fill-current" />
            {formatDuration(asset.durationSec)}
          </span>
        )}
        {ai && (
          <span className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-plum-500/85 px-2 py-0.5 text-xs font-bold text-cream-100">
            <Sparkles aria-hidden className="size-3" />
            AI shot
          </span>
        )}
        {selectable && (
          <label className="absolute inset-0 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-focus">
            <input
              type="checkbox"
              className="sr-only"
              checked={Boolean(selected)}
              onChange={onToggle}
              disabled={asset.analysisStatus !== "done" && !selected}
              aria-label={`Use ${asset.originalName}`}
            />
            <span
              aria-hidden
              className={cn(
                "absolute top-2 left-2 flex size-7 items-center justify-center rounded-md border-2 shadow-card",
                selected ? "border-orange-600 bg-orange-500 text-plum-500" : "border-white bg-white/85",
              )}
            >
              {selected && <Check className="size-4" strokeWidth={3} />}
            </span>
          </label>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-semibold text-ink" title={asset.originalName}>
            {asset.originalName}
          </p>
          <DropdownMenu
            triggerLabel={`Actions for ${asset.originalName}`}
            triggerClassName="-mr-1 rounded-md p-1 text-ink-muted hover:bg-plum-500/8 hover:text-ink"
            trigger={<MoreVertical aria-hidden className="size-4" />}
            menuClassName="w-48"
            items={[
              { id: "view", label: "Details", icon: <Eye />, onSelect: () => setDetailsOpen(true) },
              {
                id: "analyze",
                label: asset.analysisStatus === "done" ? "Analyse again" : "Analyse",
                icon: <RefreshCw />,
                disabled: !aiConfigured || busy !== null,
                onSelect: () => void analyze(),
              },
              {
                id: "delete",
                label: "Delete",
                icon: <Trash2 />,
                disabled: asset.usedInProjects.length > 0,
                description: asset.usedInProjects.length ? "Used in a draft" : undefined,
                onSelect: () => setDeleteOpen(true),
              },
            ]}
          />
        </div>
        {(asset.analysisStatus !== "done" || busy || flagged || lowRes) && (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge asset={asset} busy={busy === "analyze"} />
            {flagged && (
              <Badge tone="warning" icon={<TriangleAlert aria-hidden className="size-3.5" />}>
                {a?.peoplePresent ? "People" : "Plate"}
              </Badge>
            )}
            {lowRes && (
              <Badge tone="warning" icon={null}>
                <span title={`${asset.width}×${asset.height}px: will look blurry when posted`}>Low resolution</span>
              </Badge>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-xs font-medium text-danger-700">{error}</p>}
        {aiConfigured && !busy && (asset.analysisStatus === "failed" || asset.analysisStatus === "pending") && (
          <Button size="sm" variant="outline" className="self-start" onClick={() => void analyze()}>
            {asset.analysisStatus === "failed" ? "Retry" : "Analyse"}
          </Button>
        )}
      </div>

      <Dialog open={detailsOpen} onClose={() => setDetailsOpen(false)} title={asset.originalName} size="lg">
        {asset.kind === "video" ? (
          <video
            src={mediaUrl(asset.id, "original")}
            poster={mediaUrl(asset.id, "display")}
            controls
            preload="none"
            className="mb-4 max-h-96 w-full rounded-md bg-plum-900"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- served by our own API
          <img src={mediaUrl(asset.id, "display")} alt={a?.summary ?? asset.originalName} className="mb-4 max-h-96 w-full rounded-md bg-cream-300 object-contain" />
        )}
        {a ? <AnalysisDetails analysis={a} /> : <p className="text-ink-muted">Not analysed yet.</p>}
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void remove()}
        loading={busy === "delete"}
        tone="danger"
        title="Delete this file?"
        description="This can't be undone."
        confirmLabel="Delete"
      />
    </article>
  );
}
