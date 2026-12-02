import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreateWizard } from "@/components/create/CreateWizard";
import { PageHeader } from "@/components/ui/Layout";
import { LoadingState } from "@/components/ui/States";
import { locations, type LocationId } from "@/data/business";
import { isAiConfigured } from "@/server/config";
import { listFacts } from "@/server/store/facts";
import { listMedia } from "@/server/store/media";

export const metadata: Metadata = { title: "Create Content" };

async function CreateContent() {
  await connection();
  const [media, facts] = await Promise.all([listMedia(), listFacts()]);
  const counts = Object.fromEntries(
    locations.map((l) => [
      l.id,
      facts.filter((f) => f.verified && (f.locationId === null || f.locationId === l.id)).length,
    ]),
  ) as Record<LocationId, number>;
  return <CreateWizard media={media} verifiedFactCounts={counts} aiConfigured={isAiConfigured()} />;
}

export default function CreateContentPage() {
  return (
    <>
      <PageHeader title="Create a post" />
      <Suspense fallback={<LoadingState />}>
        <CreateContent />
      </Suspense>
    </>
  );
}
