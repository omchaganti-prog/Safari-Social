import type { ReactNode } from "react";
import { CalendarDays, Images, Inbox, LayoutDashboard, Plus, Settings, Upload } from "lucide-react";
import { SafariLogo } from "@/components/layout/Logo";
import { NavItem } from "@/components/layout/NavItem";
import {
  Badge,
  DemoDataBadge,
  PlannedBadge,
  UnverifiedBadge,
} from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/Card";
import { Select, TextArea, TextField } from "@/components/ui/Field";
import {
  DescriptionList,
  FormSection,
  PageHeader,
  SectionHeading,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@/components/ui/Layout";
import { Spinner } from "@/components/ui/Spinner";
import { Alert, EmptyState, LoadingState, Skeleton } from "@/components/ui/States";
import { DialogDemo, DropdownDemo, LoadingButtonDemo } from "./demos";

/* ---- Data for the colour section ----------------------------------------- */

const brand = [
  { name: "Warm cream", token: "cream-500", hex: "#EAE7D1", role: "App background and large surfaces. Exactly the logo's background.", className: "bg-cream-500", text: "text-plum-500" },
  { name: "Deep plum", token: "plum-500", hex: "#472834", role: "Headings, body text, navigation and strong contrast.", className: "bg-plum-500", text: "text-cream-100" },
  { name: "Orange", token: "orange-500", hex: "#E2893D", role: "Primary buttons, key actions and selected highlights.", className: "bg-orange-500", text: "text-plum-500" },
  { name: "Teal", token: "teal-500", hex: "#558777", role: "Secondary actions, accents and positive status (use teal-600/700 for text).", className: "bg-teal-500", text: "text-white" },
];

const steps = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"] as const;
const scales: Record<string, Record<(typeof steps)[number], string>> = {
  orange: { 50: "bg-orange-50", 100: "bg-orange-100", 200: "bg-orange-200", 300: "bg-orange-300", 400: "bg-orange-400", 500: "bg-orange-500", 600: "bg-orange-600", 700: "bg-orange-700", 800: "bg-orange-800", 900: "bg-orange-900" },
  teal: { 50: "bg-teal-50", 100: "bg-teal-100", 200: "bg-teal-200", 300: "bg-teal-300", 400: "bg-teal-400", 500: "bg-teal-500", 600: "bg-teal-600", 700: "bg-teal-700", 800: "bg-teal-800", 900: "bg-teal-900" },
  plum: { 50: "bg-plum-50", 100: "bg-plum-100", 200: "bg-plum-200", 300: "bg-plum-300", 400: "bg-plum-400", 500: "bg-plum-500", 600: "bg-plum-600", 700: "bg-plum-700", 800: "bg-plum-800", 900: "bg-plum-900" },
  cream: { 50: "bg-cream-50", 100: "bg-cream-100", 200: "bg-cream-200", 300: "bg-cream-300", 400: "bg-cream-400", 500: "bg-cream-500", 600: "bg-cream-600", 700: "bg-cream-700", 800: "bg-cream-800", 900: "bg-cream-900" },
};

const contrast = [
  { pair: "Plum text on cream", ratio: "10.39", use: "Body text and headings", pass: true },
  { pair: "Plum text on orange", ratio: "4.86", use: "Primary button labels", pass: true },
  { pair: "White text on orange", ratio: "2.67", use: "Not used: fails WCAG AA", pass: false },
  { pair: "White text on teal-600", ratio: "5.25", use: "Secondary button labels", pass: true },
  { pair: "White text on teal-500", ratio: "4.10", use: "Large or bold text only", pass: false },
  { pair: "Teal-700 text on cream", ratio: "5.45", use: "Links and teal text", pass: true },
  { pair: "Plum-400 text on cream", ratio: "5.25", use: "Secondary / muted text", pass: true },
  { pair: "Cream text on plum", ratio: "10.39", use: "Sidebar navigation", pass: true },
];

/* ---- Page ----------------------------------------------------------------- */

const sections = [
  ["colour", "Colour"],
  ["typography", "Typography"],
  ["buttons", "Buttons"],
  ["forms", "Form controls"],
  ["dropdowns", "Dropdowns"],
  ["cards", "Cards"],
  ["status", "Status labels"],
  ["navigation", "Navigation"],
  ["empty", "Empty states"],
  ["loading", "Loading"],
  ["alerts", "Alerts"],
  ["dialogs", "Dialogs"],
  ["tables", "Tables and lists"],
  ["layouts", "Form sections"],
  ["logo", "Logo usage"],
] as const;

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 border-t border-line py-10 first:border-t-0 first:pt-0">
      <SectionHeading id={`${id}-heading`} title={title} description={description} />
      {children}
    </section>
  );
}

function Demo({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-2 text-xs font-bold tracking-[0.1em] text-ink-muted uppercase">{label}</p>
      {children}
    </div>
  );
}

export default function DesignSystemPage() {
  return (
    <div className="mx-auto flex max-w-7xl gap-10 px-4 py-8 sm:px-6 lg:py-10">
      <nav aria-label="Design system sections" className="sticky top-24 hidden h-fit w-48 shrink-0 lg:block">
        <ul className="flex flex-col gap-0.5 text-sm">
          {sections.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="block rounded-md px-3 py-1.5 font-medium text-ink-muted hover:bg-cream-300 hover:text-ink">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0 flex-1">
        <PageHeader
          eyebrow="Stage 1 · For review"
          title="Design system"
          description="Every reusable component and token in Safari Social, in one place, so the visual direction can be reviewed and approved before the application grows."
        />

        {/* ---------------------------------------------------------------- */}
        <Section id="colour" title="Colour" description="Brand colours come from the official logo. Cream and plum carry most of the interface; orange and teal are used sparingly for emphasis.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {brand.map((c) => (
              <div key={c.token} className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
                <div className={`${c.className} ${c.text} flex h-24 items-end px-4 pb-3 font-bold`}>{c.name}</div>
                <div className="px-4 py-3 text-sm">
                  <p className="font-mono text-xs text-ink-muted">
                    {c.hex} · {c.token}
                  </p>
                  <p className="mt-1.5 text-ink">{c.role}</p>
                </div>
              </div>
            ))}
          </div>

          <Demo label="Tint and shade scales (50 → 900)" className="mt-8">
            <div className="flex flex-col gap-2">
              {Object.entries(scales).map(([name, scale]) => (
                <div key={name} className="flex items-center gap-3">
                  <span className="w-14 shrink-0 text-sm font-semibold capitalize">{name}</span>
                  <div className="grid flex-1 grid-cols-10 overflow-hidden rounded-md border border-line">
                    {steps.map((s) => (
                      <div key={s} className={`${scale[s]} h-9`} title={`${name}-${s}`}>
                        <span className="sr-only">{`${name}-${s}`}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <div className="ml-17 grid grid-cols-10 text-center text-[0.6875rem] text-ink-muted tabular">
                {steps.map((s) => (
                  <span key={s}>{s}</span>
                ))}
              </div>
            </div>
          </Demo>

          <Demo label="Measured contrast (WCAG 2.x, AA needs 4.5:1 for body text)" className="mt-8">
            <Table caption="Colour contrast ratios">
              <THead>
                <TR>
                  <TH>Pairing</TH>
                  <TH>Ratio</TH>
                  <TH>How it is used</TH>
                </TR>
              </THead>
              <TBody>
                {contrast.map((c) => (
                  <TR key={c.pair}>
                    <TD className="font-semibold">{c.pair}</TD>
                    <TD className="tabular">
                      <Badge tone={c.pass ? "success" : "danger"}>{c.ratio}:1</Badge>
                    </TD>
                    <TD className="text-ink-muted">{c.use}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Demo>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="typography" title="Typography" description="Headings use Archivo at an expanded width; all interface text uses Nunito Sans.">
          <Card>
            <CardHeader
              as="h3"
              title="Heading font: Archivo Extra Bold, expanded"
              description="Approved by Catilist (Option A). Alternatives considered: Bowlby One, Fredoka."
              actions={<Badge tone="success">Approved</Badge>}
            />
            <CardBody>
              <div className="flex flex-col gap-6 rounded-md bg-canvas p-5 sm:flex-row sm:items-center">
                <SafariLogo height={96} />
                <div className="min-w-0">
                  <p className="font-display text-3xl leading-tight font-extrabold">Drafts awaiting review</p>
                  <p className="mt-2 font-display text-xl font-bold">Franklin location</p>
                  <p className="mt-2 max-w-md text-sm text-ink-muted">
                    Wide, heavy capitals echo the “SAFARI” lettering. Use it only for page
                    titles, section headings and short display text.
                  </p>
                </div>
              </div>
            </CardBody>
          </Card>

          <Demo label="Type scale" className="mt-8">
            <Card>
              <CardBody className="flex flex-col gap-4">
                <p className="font-display text-3xl font-extrabold tracking-tight">Page title · 30px Extra Bold</p>
                <p className="font-display text-xl font-bold tracking-tight">Section heading · 20px Bold</p>
                <p className="text-base font-bold">Card title · 16px Bold</p>
                <p className="text-base">Body text · 16px Regular. Used for descriptions and longer explanations.</p>
                <p className="text-sm text-ink-muted">Secondary text · 14px Regular, muted plum.</p>
                <p className="text-xs font-bold tracking-[0.12em] text-teal-700 uppercase">Eyebrow · 12px Bold caps</p>
                <p className="text-sm tabular">Tabular numbers · 1,234 · 56.7% · 08:30</p>
              </CardBody>
            </Card>
          </Demo>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="buttons" title="Buttons" description="Hover, press and Tab to see interactive states. Orange is reserved for the main action on a screen.">
          <div className="flex flex-col gap-6">
            <Demo label="Variants">
              <div className="flex flex-wrap gap-3">
                <Button>Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
              </div>
            </Demo>
            <Demo label="Disabled">
              <div className="flex flex-wrap gap-3">
                <Button disabled>Primary</Button>
                <Button variant="secondary" disabled>Secondary</Button>
                <Button variant="outline" disabled>Outline</Button>
                <Button variant="ghost" disabled>Ghost</Button>
                <Button variant="danger" disabled>Danger</Button>
              </div>
            </Demo>
            <Demo label="Loading">
              <div className="flex flex-wrap gap-3">
                <Button loading>Primary</Button>
                <Button variant="outline" loading loadingText="Saving…">Save</Button>
                <LoadingButtonDemo />
              </div>
            </Demo>
            <Demo label="Sizes and icons">
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" leadingIcon={<Plus aria-hidden className="size-4" />}>Small</Button>
                <Button size="md" leadingIcon={<Upload aria-hidden className="size-4" />}>Medium</Button>
                <Button size="lg">Large</Button>
              </div>
            </Demo>
          </div>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="forms" title="Form controls" description="Labels are always visible, hints and errors are linked to their fields for screen readers, and focus is clearly outlined.">
          <Card>
            <CardBody className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <TextField label="Default" placeholder="Placeholder text" />
              <TextField label="With hint" hint="Helpful guidance appears under the field." placeholder="Placeholder text" />
              <TextField label="Error" defaultValue="Invalid value" error="Explain what is wrong and how to fix it." />
              <TextField label="Disabled" placeholder="Not editable" disabled />
              <TextField label="Required" required placeholder="Required field" />
              <Select
                label="Select"
                defaultValue=""
                placeholder="Choose an option"
                options={[
                  { value: "one", label: "Option one" },
                  { value: "two", label: "Option two" },
                ]}
              />
              <Select label="Select with error" defaultValue="" placeholder="Choose an option" error="Please choose an option." options={[{ value: "one", label: "Option one" }]} />
              <Select label="Disabled select" disabled defaultValue="one" options={[{ value: "one", label: "Option one" }]} />
              <TextArea label="Multi-line text" hint="For longer text such as notes or feedback." className="md:col-span-2" placeholder="Write here…" />
            </CardBody>
          </Card>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="dropdowns" title="Dropdowns" description="Menus for actions. Native selects (above) are used for choosing a value.">
          <DropdownDemo />
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="cards" title="Cards" description="White surfaces with a soft border and restrained radius.">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardHeader title="Card with header" description="Optional description line." icon={<Inbox className="size-4" />} actions={<Badge tone="success">Active</Badge>} />
              <CardBody className="text-sm text-ink-muted">Card body content. Cards group related information and actions.</CardBody>
            </Card>
            <Card>
              <CardHeader title="Card with footer" />
              <CardBody className="text-sm text-ink-muted">Footers hold the actions that apply to the whole card.</CardBody>
              <CardFooter>
                <Button variant="outline" size="sm">Cancel</Button>
                <Button size="sm">Save</Button>
              </CardFooter>
            </Card>
          </div>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="status" title="Status labels" description="Colour is always paired with text, and usually an icon, so meaning never depends on colour alone.">
          <div className="flex flex-col gap-5">
            <Demo label="Tones">
              <div className="flex flex-wrap gap-2">
                <Badge tone="neutral">Neutral</Badge>
                <Badge tone="brand">Brand</Badge>
                <Badge tone="info">Info</Badge>
                <Badge tone="success">Approved</Badge>
                <Badge tone="warning">Needs review</Badge>
                <Badge tone="danger">Failed</Badge>
              </div>
            </Demo>
            <Demo label="Product labels">
              <div className="flex flex-wrap gap-2">
                <DemoDataBadge />
                <UnverifiedBadge />
                <PlannedBadge stage={2} />
              </div>
            </Demo>
          </div>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="navigation" title="Navigation" description="Sidebar items on the plum surface. The active item uses an orange marker, orange icon and bold label.">
          <div className="max-w-xs rounded-lg bg-plum-500 p-3">
            <ul className="flex flex-col gap-1">
              <li><NavItem href="/design-system#navigation" label="Default item" icon={LayoutDashboard} /></li>
              <li><NavItem href="/design-system#navigation" label="Active item" icon={Images} active /></li>
              <li><NavItem href="/design-system#navigation" label="Another item" icon={CalendarDays} /></li>
              <li><NavItem href="/design-system#navigation" label="Settings" icon={Settings} /></li>
            </ul>
          </div>
          <p className="mt-3 text-sm text-ink-muted">Hover an item to see its hover state; Tab to see the focus ring.</p>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="empty" title="Empty states" description="Explain what will appear, why it's empty and what to do next, without pretending features exist.">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <EmptyState icon={<Images />} badge={<PlannedBadge stage={2} />} title="Page empty state" description="Used when a whole section has nothing to show yet." actions={<Button variant="outline" size="sm">Secondary action</Button>} />
            <Card>
              <CardHeader title="Compact (inside a card)" />
              <CardBody>
                <EmptyState size="compact" title="Nothing here yet" description="Used inside cards and panels." />
              </CardBody>
            </Card>
          </div>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="loading" title="Loading" description="Announced politely to screen readers. Skeletons are decorative.">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardBody>
                <LoadingState label="Loading media…" />
              </CardBody>
            </Card>
            <Card>
              <CardBody className="flex flex-col gap-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <div className="flex items-center gap-2 pt-2 text-sm text-ink-muted">
                  <Spinner className="text-teal-600" /> Inline spinner
                </div>
              </CardBody>
            </Card>
          </div>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="alerts" title="Alerts" description="Inline messages for information, success, warnings and errors.">
          <div className="flex flex-col gap-3">
            <Alert tone="info" title="Information">Neutral guidance or context.</Alert>
            <Alert tone="success" title="Success">An action completed as expected.</Alert>
            <Alert tone="warning" title="Warning">Something needs attention before continuing.</Alert>
            <Alert tone="danger" title="Error">Something went wrong. Explain what happened and how to recover.</Alert>
          </div>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="dialogs" title="Dialogs" description="Modal dialogs and confirmations. Confirmations start focus on the safe choice and can't be dismissed by clicking outside.">
          <DialogDemo />
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="tables" title="Tables and lists" description="For structured records. Tables scroll horizontally on small screens.">
          <div className="mb-3">
            <DemoDataBadge />
          </div>
          <Table caption="Example table with demonstration data">
            <THead>
              <TR>
                <TH>Item</TH>
                <TH>Owner</TH>
                <TH>Updated</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              <TR>
                <TD className="font-semibold">Example item one</TD>
                <TD className="text-ink-muted">Example user</TD>
                <TD className="tabular text-ink-muted">Jan 1</TD>
                <TD><Badge tone="success">Approved</Badge></TD>
              </TR>
              <TR>
                <TD className="font-semibold">Example item two</TD>
                <TD className="text-ink-muted">Example user</TD>
                <TD className="tabular text-ink-muted">Jan 2</TD>
                <TD><Badge tone="warning">Needs review</Badge></TD>
              </TR>
            </TBody>
          </Table>
          <Demo label="Description list" className="mt-6">
            <Card>
              <CardBody>
                <DescriptionList
                  items={[
                    { term: "Label", detail: "Value" },
                    { term: "Another label", detail: "Another value" },
                  ]}
                />
              </CardBody>
            </Card>
          </Demo>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="layouts" title="Form sections" description="Settings pages pair an explanation with its fields. Stacks on small screens.">
          <Card>
            <CardBody>
              <FormSection title="Section title" description="Explain what these settings control and who should change them.">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextField label="Field one" placeholder="Example" />
                  <TextField label="Field two" placeholder="Example" />
                </div>
              </FormSection>
            </CardBody>
          </Card>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="logo" title="Logo usage" description="The official logo is used exactly as supplied.">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[auto_1fr] md:items-center">
            <div className="flex items-center justify-center rounded-lg border border-line bg-canvas p-6">
              <SafariLogo height={160} />
            </div>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink">
              <li>The logo&apos;s cream background is part of the image (not transparent), so it is only placed on the cream canvas (#EAE7D1) or white.</li>
              <li>It never appears on the plum sidebar or other dark surfaces.</li>
              <li>Original proportions are always kept; it is never stretched, recoloured, cropped or redrawn.</li>
              <li>The file is 434 × 460 px, so it is never shown larger than that.</li>
              <li>A transparent or vector version would allow more placements, but only if Safari supplies one. None has been created.</li>
            </ul>
          </div>
        </Section>
      </div>
    </div>
  );
}
