import { rescoreVariant } from "@/server/content";
import { handle } from "@/server/http";

export const POST = handle(
  async (_request, ctx: RouteContext<"/api/projects/[id]/variants/[platform]/rescore">) => {
    const { id, platform } = await ctx.params;
    return Response.json({ project: await rescoreVariant(id, platform) });
  },
);
