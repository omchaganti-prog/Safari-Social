import { ValidationError } from "@/server/content";
import { handle, readJsonBody } from "@/server/http";
import { addCompetitor, listCompetitors } from "@/server/store/competitors";

export const POST = handle(async (request) => {
  const body = await readJsonBody<{ name?: string; website?: string; notes?: string }>(request);
  const name = String(body.name ?? "").trim().slice(0, 120);
  if (!name) throw new ValidationError("Enter a name.");
  let website = String(body.website ?? "").trim().slice(0, 300);
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  if (website) {
    try {
      new URL(website);
    } catch {
      throw new ValidationError("That website address doesn't look right.");
    }
  }
  const existing = await listCompetitors();
  if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    throw new ValidationError(`${name} is already in the list.`, 409);
  }
  const competitor = await addCompetitor({ name, website, notes: String(body.notes ?? "").slice(0, 500) });
  return Response.json({ competitor }, { status: 201 });
});
