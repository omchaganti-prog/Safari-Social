import { redoProject } from "@/server/content";
import { handle, readJsonBody } from "@/server/http";

export const POST = handle(async (request, ctx: RouteContext<"/api/projects/[id]/redo">) => {
  const { id } = await ctx.params;
  const body = await readJsonBody<{ feedback?: string; platforms?: string[] }>(request);
  return Response.json({ project: await redoProject(id, body) });
});
