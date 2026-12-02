import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CompetitorsView } from "@/components/competitors/CompetitorsView";
import { PageHeader } from "@/components/ui/Layout";
import { LoadingState } from "@/components/ui/States";
import { isAiConfigured } from "@/server/config";
import { listCompetitors } from "@/server/store/competitors";

export const metadata: Metadata = { title: "Competitors" };

async function Competitors() {
  await connection();
  return <CompetitorsView competitors={await listCompetitors()} aiConfigured={isAiConfigured()} />;
}

export default function CompetitorsPage() {
  return (
    <>
      <PageHeader
        title="Competitors"
        description="See how nearby car washes market themselves. Safari's posts use this to stand out."
      />
      <Suspense fallback={<LoadingState />}>
        <Competitors />
      </Suspense>
    </>
  );
}
