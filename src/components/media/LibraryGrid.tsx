"use client";

import { Images } from "lucide-react";
import { useState } from "react";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/States";
import type { MediaAsset, MediaKind } from "@/lib/types";
import { MediaCard } from "./MediaCard";

export function LibraryGrid({ media, aiConfigured }: { media: MediaAsset[]; aiConfigured: boolean }) {
  const [filter, setFilter] = useState<MediaKind | "all">("all");
  const shown = filter === "all" ? media : media.filter((m) => m.kind === filter);
  const count = (k: MediaKind) => media.filter((m) => m.kind === k).length;

  if (media.length === 0) {
    return <EmptyState icon={<Images />} title="No media yet" description="Upload Safari's photos and videos above." />;
  }

  return (
    <div>
      <div role="radiogroup" aria-label="Show" className="mb-4 flex flex-wrap gap-2">
        <Chip type="radio" name="filter" value="all" checked={filter === "all"} onChange={() => setFilter("all")}>
          All {media.length}
        </Chip>
        <Chip type="radio" name="filter" value="photo" checked={filter === "photo"} onChange={() => setFilter("photo")}>
          Photos {count("photo")}
        </Chip>
        <Chip type="radio" name="filter" value="video" checked={filter === "video"} onChange={() => setFilter("video")}>
          Videos {count("video")}
        </Chip>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-ink-muted">Nothing here yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {shown.map((m) => (
            <li key={m.id}>
              <MediaCard asset={m} aiConfigured={aiConfigured} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
