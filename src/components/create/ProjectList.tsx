import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getFormat, getPlatform } from "@/config/platforms";
import { getLocation } from "@/data/business";
import { Badge } from "@/components/ui/Badge";
import { mediaUrl } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { projectStatus, type ContentProject } from "@/lib/types";

/** Compact list of content projects linking to their review pages. */
export function ProjectList({ projects }: { projects: ContentProject[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {projects.map((p) => {
        const status = projectStatus(p);
        const approved = p.variants.filter((v) => v.approvedAt).length;
        return (
          <li key={p.id}>
            <Link href={`/create/${p.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-cream-200">
              {/* eslint-disable-next-line @next/next/no-img-element -- served by our own API */}
              <img src={mediaUrl(p.mediaIds[0])} alt="" className="size-12 shrink-0 rounded-md bg-cream-300 object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">
                  {p.mediaKind === "video" ? "Video" : "Photo"} · {getFormat(p.format).label} · {getLocation(p.locationId)?.name}
                </p>
                <p className="truncate text-sm text-ink-muted">
                  {p.platforms.map((id) => getPlatform(id).label).join(", ")} · {formatDateTime(p.updatedAt)}
                </p>
              </div>
              {status === "approved" ? (
                <Badge tone="success">Approved</Badge>
              ) : (
                <Badge tone="warning">
                  {approved}/{p.variants.length} approved
                </Badge>
              )}
              <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-subtle" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
