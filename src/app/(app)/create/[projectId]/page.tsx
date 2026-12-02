import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DraftReview } from "@/components/create/DraftReview";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { LoadingState } from "@/components/ui/States";
import { getFormat } from "@/config/platforms";
import { getLocation } from "@/data/business";
import { projectStatus } from "@/lib/types";
import { isAiConfigured } from "@/server/config";
import { listTracks } from "@/server/music";
import { listFacts } from "@/server/store/facts";
import { getMedia } from "@/server/store/media";
import { getProject } from "@/server/store/projects";

export const metadata: Metadata = { title: "Review draft" };

async function Review({ params }: { params: Promise<{ projectId: string }> }) {
  await connection();
  const { projectId } = await params;
  const [project, facts, tracks] = await Promise.all([getProject(projectId), listFacts(), listTracks()]);
  if (!project) notFound();
  const factLabels = Object.fromEntries(facts.map((f) => [f.key, `${f.subject} · ${f.field}`]));
  const media = (await Promise.all(project.mediaIds.map((m) => getMedia(m)))).filter((m) => m !== undefined);

  return (
    <>
      <PageHeader
        title="Review draft"
        description={`${project.mediaKind === "video" ? "Video" : "Photo"} · ${getFormat(project.format).label} · ${getLocation(project.locationId)?.name}`}
        badges={projectStatus(project) === "approved" ? <Badge tone="success">All approved</Badge> : undefined}
        actions={
          <ButtonLink href="/" variant="ghost" leadingIcon={<ArrowLeft aria-hidden className="size-4" />}>
            Dashboard
          </ButtonLink>
        }
      />
      <DraftReview project={project} media={media} factLabels={factLabels} aiConfigured={isAiConfigured()} tracks={tracks} />
    </>
  );
}

export default function ReviewPage({ params }: PageProps<"/create/[projectId]">) {
  return (
    <Suspense fallback={<LoadingState />}>
      <Review params={params} />
    </Suspense>
  );
}
