import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CirclePlus, Play } from "lucide-react";
import { ProjectList } from "@/components/create/ProjectList";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/Layout";
import { Alert, EmptyState, Skeleton } from "@/components/ui/States";
import { TextLink } from "@/components/ui/TextLink";
import { mediaUrl } from "@/lib/api";
import { projectStatus } from "@/lib/types";
import { isAiConfigured } from "@/server/config";
import { listFacts } from "@/server/store/facts";
import { listMedia } from "@/server/store/media";
import { listProjects } from "@/server/store/projects";

export const metadata: Metadata = { title: "Dashboard" };

const Loading = () => <Skeleton className="h-24 w-full" />;

/** Only shows when setup is incomplete. */
async function SetupNotices() {
  await connection();
  const verified = (await listFacts()).filter((f) => f.verified).length;
  const ai = isAiConfigured();
  if (ai && verified > 0) return null;
  return (
    <div className="mb-6 flex flex-col gap-2">
      {!ai && <Alert tone="warning">AI is off. Add OPENAI_API_KEY to .env.local and restart.</Alert>}
      {verified === 0 && (
        <Alert tone="info">
          No facts verified yet, so posts won&apos;t mention services or prices.{" "}
          <TextLink href="/settings">Verify facts</TextLink>
        </Alert>
      )}
    </div>
  );
}

async function ToReview() {
  await connection();
  const drafts = (await listProjects()).filter((p) => projectStatus(p) === "in-review").slice(0, 6);
  if (drafts.length === 0) return <EmptyState size="compact" title="Nothing to review" />;
  return <ProjectList projects={drafts} />;
}

async function Approved() {
  await connection();
  const done = (await listProjects()).filter((p) => projectStatus(p) === "approved").slice(0, 6);
  if (done.length === 0) return <EmptyState size="compact" title="No approved posts yet" />;
  return <ProjectList projects={done} />;
}

async function RecentMedia() {
  await connection();
  const media = (await listMedia()).slice(0, 8);
  if (media.length === 0) {
    return (
      <EmptyState
        size="compact"
        title="No media yet"
        actions={<ButtonLink href="/library" variant="outline" size="sm">Upload</ButtonLink>}
      />
    );
  }
  return (
    <ul className="grid grid-cols-4 gap-2">
      {media.map((m) => (
        <li key={m.id}>
          <Link href="/library" className="relative block overflow-hidden rounded-md">
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our own API */}
            <img src={mediaUrl(m.id)} alt={m.analysis?.summary ?? m.originalName} className="aspect-square w-full bg-cream-300 object-cover" />
            {m.kind === "video" && (
              <Play aria-label="video" className="absolute right-1.5 bottom-1.5 size-5 rounded-full bg-plum-500/85 p-1 text-cream-100" />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        actions={
          <ButtonLink href="/create" size="lg" leadingIcon={<CirclePlus aria-hidden className="size-5" />}>
            Create a post
          </ButtonLink>
        }
      />
      <Suspense fallback={null}>
        <SetupNotices />
      </Suspense>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="To review" />
          <CardBody>
            <Suspense fallback={<Loading />}>
              <ToReview />
            </Suspense>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent media" />
          <CardBody>
            <Suspense fallback={<Loading />}>
              <RecentMedia />
            </Suspense>
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Approved" />
          <CardBody>
            <Suspense fallback={<Loading />}>
              <Approved />
            </Suspense>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
