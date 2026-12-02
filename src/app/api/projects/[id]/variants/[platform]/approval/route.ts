import { setApproval } from "@/server/content";
import { handle, readJsonBody } from "@/server/http";

export const POST = handle(
  async (request, ctx: RouteContext<"/api/projects/[id]/variants/[platform]/approval">) => {
    const { id, platform } = await ctx.params;
    const body = await readJsonBody<{ approve: boolean; acknowledgeWarnings?: boolean }>(request);
    return Response.json({ project: await setApproval(id, platform, body) });
  },
);
