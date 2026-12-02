import { suggestCompetitors } from "@/server/ai/competitors";
import { handle } from "@/server/http";
import { listCompetitors } from "@/server/store/competitors";

/** Finds nearby competing car washes with live web search. */
export const POST = handle(async () => {
  const existing = (await listCompetitors()).map((c) => c.name);
  return Response.json({ suggestions: await suggestCompetitors(existing) });
});
