import type { Metadata } from "next";
import { CalendarMonth } from "@/components/calendar/CalendarMonth";
import { PageHeader } from "@/components/ui/Layout";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" description="Scheduling is coming soon." />
      <CalendarMonth />
    </>
  );
}
