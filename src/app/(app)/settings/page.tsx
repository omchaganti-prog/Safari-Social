import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { MapPin, Store } from "lucide-react";
import { FactVerifyToggle } from "@/components/settings/FactVerifyToggle";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/Layout";
import { LoadingState } from "@/components/ui/States";
import { ExternalTextLink } from "@/components/ui/TextLink";
import { locations, WEBSITE_URL } from "@/data/business";
import type { Fact } from "@/lib/types";
import { listFacts } from "@/server/store/facts";

export const metadata: Metadata = { title: "Business Settings" };

function CountBadge({ facts }: { facts: Fact[] }) {
  const n = facts.filter((f) => f.verified).length;
  if (facts.length && n === facts.length) return <Badge tone="success">All verified</Badge>;
  return <Badge tone={n ? "warning" : "neutral"} icon={null}>{n}/{facts.length} verified</Badge>;
}

function FactRows({ facts }: { facts: Fact[] }) {
  return (
    <ul className="divide-y divide-line">
      {facts.map((f) => (
        <li key={f.key} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">{f.field}</p>
            <p className="text-sm text-ink">{f.value}</p>
          </div>
          <FactVerifyToggle factKey={f.key} verified={f.verified} label={`${f.subject} ${f.field}`} />
        </li>
      ))}
    </ul>
  );
}

async function SettingsBody() {
  await connection();
  const facts = await listFacts();
  const business = facts.filter((f) => f.locationId === null);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader as="h2" title="Safari Car Wash" icon={<Store className="size-4" />} actions={<CountBadge facts={business} />} />
        <CardBody>
          <FactRows facts={business} />
        </CardBody>
      </Card>

      {locations.map((l) => {
        const own = facts.filter((f) => f.locationId === l.id);
        return (
          <Card key={l.id}>
            <CardHeader as="h2" title={l.name} icon={<MapPin className="size-4" />} actions={<CountBadge facts={own} />} />
            <CardBody className="flex flex-col gap-4">
              <FactRows facts={own} />
              {l.openQuestions.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold text-teal-700">
                    Questions for Safari ({l.openQuestions.length})
                  </summary>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-ink-muted">
                    {l.openQuestions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </details>
              )}
            </CardBody>
          </Card>
        );
      })}

      <p className="text-sm text-ink-muted">
        Source: <ExternalTextLink href={WEBSITE_URL}>thesafaricarwash.com</ExternalTextLink>. Services &amp; pricing, brand
        voice and content rules are coming soon.
      </p>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Business Settings"
        description="Verify facts once Safari confirms them. The AI only uses verified facts."
      />
      <Suspense fallback={<LoadingState />}>
        <SettingsBody />
      </Suspense>
    </>
  );
}
