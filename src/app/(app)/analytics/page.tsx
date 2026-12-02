import type { Metadata } from "next";
import { ChartColumn } from "lucide-react";
import { PageHeader } from "@/components/ui/Layout";
import { EmptyState } from "@/components/ui/States";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader title="Analytics" />
      <EmptyState
        icon={<ChartColumn />}
        title="No analytics yet"
        description="Real results appear here once social accounts are connected. Nothing is estimated."
      />
    </>
  );
}
