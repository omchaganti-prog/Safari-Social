import { ValidationError } from "@/server/content";
import { handle, readJsonBody } from "@/server/http";
import { setFactVerified } from "@/server/store/facts";

/** Marks a website-sourced fact as verified (or unverified) by a person. */
export const PUT = handle(async (request, ctx: RouteContext<"/api/facts/[key]">) => {
  const { key } = await ctx.params;
  const { verified } = await readJsonBody<{ verified: boolean }>(request);
  if (typeof verified !== "boolean") throw new ValidationError("Send { verified: true | false }.");
  const ok = await setFactVerified(key, verified);
  if (!ok) throw new ValidationError("Unknown fact.", 404);
  return Response.json({ ok: true });
});
