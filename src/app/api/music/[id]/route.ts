import { ValidationError } from "@/server/content";
import { handle } from "@/server/http";
import { deleteTrack } from "@/server/music";

export const DELETE = handle(async (_request, ctx: RouteContext<"/api/music/[id]">) => {
  const { id } = await ctx.params;
  if (!(await deleteTrack(id))) throw new ValidationError("This track no longer exists.", 404);
  return new Response(null, { status: 204 });
});
