"use client";

import { Lightbulb, MoreVertical, Plus, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { DropdownMenu } from "@/components/ui/DropdownMenu";
import { TextField } from "@/components/ui/Field";
import { Alert, EmptyState } from "@/components/ui/States";
import { ExternalTextLink } from "@/components/ui/TextLink";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Competitor } from "@/lib/types";

interface Suggestion {
  name: string;
  website: string;
  nearLocation: string;
  why: string;
}

function useRefresh() {
  const router = useRouter();
  const [, start] = useTransition();
  return () => start(() => router.refresh());
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">{title}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink">
        {items.map((i, idx) => (
          <li key={idx}>{i}</li>
        ))}
      </ul>
    </div>
  );
}

function CompetitorCard({ c, aiConfigured }: { c: Competitor; aiConfigured: boolean }) {
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(c.researchError);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const r = c.research;

  async function research() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/competitors/${c.id}`, { method: "POST" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Research failed.");
    } finally {
      setBusy(false);
      refresh();
    }
  }

  async function remove() {
    await api(`/api/competitors/${c.id}`, { method: "DELETE" });
    setDeleteOpen(false);
    refresh();
  }

  let body: ReactNode;
  if (busy) {
    body = <p role="status" className="text-sm text-ink-muted">Researching the public web… about a minute.</p>;
  } else if (r) {
    body = (
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-ink">{r.summary}</p>
        {r.ideasForSafari.length > 0 && (
          <div className="rounded-lg bg-teal-50 px-4 py-3">
            <p className="flex items-center gap-1.5 text-sm font-bold text-teal-800">
              <Lightbulb aria-hidden className="size-4" /> Ideas for Safari
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-teal-900">
              {r.ideasForSafari.map((i, idx) => (
                <li key={idx}>{i}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <List title="What they post" items={r.contentThemes} />
          <List title="Strengths" items={r.strengths} />
          <List title="Gaps" items={r.weaknesses} />
        </div>
        {(r.socialChannels.length > 0 || r.sources.length > 0) && (
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-teal-700">Channels and sources</summary>
            <ul className="mt-2 flex flex-col gap-2">
              {r.socialChannels.map((s, idx) => (
                <li key={idx}>
                  <span className="font-semibold text-ink">{s.platform}</span>
                  {/^https?:\/\//.test(s.link) && (
                    <>
                      {" · "}
                      <ExternalTextLink href={s.link}>link</ExternalTextLink>
                    </>
                  )}
                  <span className="block text-ink-muted">{s.observations}</span>
                </li>
              ))}
            </ul>
            <ol className="mt-3 list-decimal space-y-0.5 pl-5">
              {r.sources.map((s, idx) => (
                <li key={idx}>
                  <ExternalTextLink href={s.url}>{s.title}</ExternalTextLink>
                </li>
              ))}
            </ol>
          </details>
        )}
        <p className="text-xs text-ink-muted">
          AI research of public web pages on {formatDate(r.researchedAt)}. May be incomplete.
        </p>
      </div>
    );
  } else {
    body = <p className="text-sm text-ink-muted">Not researched yet.</p>;
  }

  return (
    <Card>
      <CardHeader
        as="h2"
        title={c.name}
        description={c.website ? <ExternalTextLink href={c.website}>{c.website.replace(/^https?:\/\//, "")}</ExternalTextLink> : undefined}
        actions={
          <>
            <Button size="sm" variant={r ? "outline" : "secondary"} loading={busy} disabled={!aiConfigured} onClick={() => void research()}
              leadingIcon={<Search aria-hidden className="size-4" />}>
              {r ? "Update" : "Research"}
            </Button>
            <DropdownMenu
              triggerLabel={`More for ${c.name}`}
              triggerClassName="rounded-md p-1.5 text-ink-muted hover:bg-plum-500/8"
              trigger={<MoreVertical aria-hidden className="size-4" />}
              menuClassName="w-40"
              items={[{ id: "delete", label: "Remove", icon: <Trash2 />, onSelect: () => setDeleteOpen(true) }]}
            />
          </>
        }
      />
      <CardBody>
        {body}
        {error && !busy && (
          <Alert tone="danger" role="alert" className="mt-3">
            {error}
          </Alert>
        )}
      </CardBody>
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void remove()}
        tone="danger"
        title={`Remove ${c.name}?`}
        confirmLabel="Remove"
      />
    </Card>
  );
}

export function CompetitorsView({ competitors, aiConfigured }: { competitors: Competitor[]; aiConfigured: boolean }) {
  const refresh = useRefresh();
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [justAdded, setJustAdded] = useState<string[]>([]);

  async function addSuggestion(s: Suggestion) {
    setJustAdded((a) => [...a, s.name]);
    try {
      await add({ name: s.name, website: s.website, notes: `Near ${s.nearLocation}` });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add.");
    }
  }

  async function add(input: { name: string; website: string; notes?: string }) {
    await api("/api/competitors", { json: input });
    refresh();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setAdding(true);
    setError(null);
    try {
      await add({ name, website });
      setName("");
      setWebsite("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add.");
    } finally {
      setAdding(false);
    }
  }

  async function find() {
    setFinding(true);
    setError(null);
    try {
      const res = await api<{ suggestions: Suggestion[] }>("/api/competitors/suggest", { method: "POST" });
      setSuggestions(res.suggestions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setFinding(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {!aiConfigured && <Alert tone="warning">AI is off. Add OPENAI_API_KEY to .env.local and restart.</Alert>}

      <Card>
        <CardBody>
          <form onSubmit={onSubmit} className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_1fr_auto_auto]">
            <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Car wash name" />
            <TextField label="Website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="example.com" />
            <Button type="submit" loading={adding} leadingIcon={<Plus aria-hidden className="size-4" />}>
              Add
            </Button>
            <Button type="button" variant="outline" loading={finding} loadingText="Searching…" disabled={!aiConfigured} onClick={() => void find()}
              leadingIcon={<Search aria-hidden className="size-4" />}>
              Find nearby
            </Button>
          </form>
          {error && (
            <Alert tone="danger" role="alert" className="mt-3">
              {error}
            </Alert>
          )}
        </CardBody>
      </Card>

      {suggestions && (
        <Card>
          <CardHeader as="h2" title="Nearby car washes" description="Found by AI web search. Check before adding." />
          <CardBody>
            {suggestions.length === 0 ? (
              <p className="text-sm text-ink-muted">None found.</p>
            ) : (
              <ul className="divide-y divide-line">
                {suggestions.map((s, idx) => {
                  const added =
                    justAdded.includes(s.name) || competitors.some((c) => c.name.toLowerCase() === s.name.toLowerCase());
                  return (
                    <li key={idx} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink">
                          {s.name} <Badge tone="neutral" icon={null}>Near {s.nearLocation}</Badge>
                        </p>
                        <p className="text-sm text-ink-muted">{s.why}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={added}
                        onClick={() => void addSuggestion(s)}
                      >
                        {added ? "Added" : "Add"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>
      )}

      {competitors.length === 0 ? (
        <EmptyState title="No competitors yet" description="Add one above, or use Find nearby." />
      ) : (
        competitors.map((c) => <CompetitorCard key={c.id} c={c} aiConfigured={aiConfigured} />)
      )}
    </div>
  );
}
