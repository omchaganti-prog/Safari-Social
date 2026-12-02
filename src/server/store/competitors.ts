import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { DATA_DIR } from "@/server/config";
import type { Competitor } from "@/lib/types";
import { readJson, updateJson } from "./json-file";

const FILE = path.join(DATA_DIR, "competitors.json");

export async function listCompetitors(): Promise<Competitor[]> {
  return (await readJson<Competitor[]>(FILE, [])).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getCompetitor(id: string) {
  return (await readJson<Competitor[]>(FILE, [])).find((c) => c.id === id);
}

export async function addCompetitor(input: { name: string; website: string; notes: string }): Promise<Competitor> {
  const competitor: Competitor = {
    id: randomUUID(),
    name: input.name,
    website: input.website,
    notes: input.notes,
    createdAt: new Date().toISOString(),
    research: null,
    researchError: null,
  };
  await updateJson<Competitor[]>(FILE, [], (all) => [...all, competitor]);
  return competitor;
}

export async function updateCompetitor(id: string, patch: Partial<Competitor>) {
  await updateJson<Competitor[]>(FILE, [], (all) => all.map((c) => (c.id === id ? { ...c, ...patch } : c)));
}

export async function deleteCompetitor(id: string) {
  let found = false;
  await updateJson<Competitor[]>(FILE, [], (all) => {
    found = all.some((c) => c.id === id);
    return all.filter((c) => c.id !== id);
  });
  return found;
}
