import "server-only";
import path from "node:path";
import { DATA_DIR } from "@/server/config";
import type { ContentProject } from "@/lib/types";
import { readJson, updateJson } from "./json-file";

const FILE = path.join(DATA_DIR, "projects.json");

export async function listProjects(): Promise<ContentProject[]> {
  const all = await readJson<ContentProject[]>(FILE, []);
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProject(id: string): Promise<ContentProject | undefined> {
  return (await readJson<ContentProject[]>(FILE, [])).find((p) => p.id === id);
}

export async function saveProject(project: ContentProject): Promise<ContentProject> {
  const stamped = { ...project, updatedAt: new Date().toISOString() };
  await updateJson<ContentProject[]>(FILE, [], (all) => {
    const i = all.findIndex((p) => p.id === project.id);
    if (i === -1) return [...all, stamped];
    const next = [...all];
    next[i] = stamped;
    return next;
  });
  return stamped;
}

/**
 * Atomic read-modify-write of one project, so concurrent background work
 * (e.g. several platforms improving at once) can't overwrite each other.
 */
export async function updateProject(
  id: string,
  fn: (p: ContentProject) => ContentProject,
): Promise<ContentProject | undefined> {
  let result: ContentProject | undefined;
  await updateJson<ContentProject[]>(FILE, [], (all) =>
    all.map((p) => {
      if (p.id !== id) return p;
      result = { ...fn(p), updatedAt: new Date().toISOString() };
      return result;
    }),
  );
  return result;
}

export async function deleteProject(id: string): Promise<boolean> {
  let found = false;
  await updateJson<ContentProject[]>(FILE, [], (all) => {
    found = all.some((p) => p.id === id);
    return all.filter((p) => p.id !== id);
  });
  return found;
}
