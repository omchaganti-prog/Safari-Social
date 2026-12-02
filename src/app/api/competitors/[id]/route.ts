import { researchCompetitor } from "@/server/ai/competitors";
import { ValidationError } from "@/server/content";
import { errorResponse, handle } from "@/server/http";
import { deleteCompetitor, getCompetitor, updateCompetitor } from "@/server/store/competitors";

/** Runs (or re-runs) AI research on one competitor. */
export const POST = handle(async (_request, ctx: RouteContext<"/api/competitors/[id]">) => {
  const { id } = await ctx.params;
  const competitor = await getCompetitor(id);
  if (!competitor) throw new ValidationError("Not found.", 404);
  try {
    const research = await researchCompetitor(competitor);
    await updateCompetitor(id, { research, researchError: null });
    return Response.json({ ok: true });
  } catch (err) {
    const response = errorResponse(err);
    const { error } = (await response.clone().json()) as { error: string };
    await updateCompetitor(id, { researchError: error });
    return response;
  }
});

export const DELETE = handle(async (_request, ctx: RouteContext<"/api/competitors/[id]">) => {
  const { id } = await ctx.params;
  if (!(await deleteCompetitor(id))) throw new ValidationError("Not found.", 404);
  return new Response(null, { status: 204 });
});
