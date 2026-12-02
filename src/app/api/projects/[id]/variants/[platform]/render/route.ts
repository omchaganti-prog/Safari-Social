import { renderPlatform } from "@/server/content";
import { handle } from "@/server/http";

/** Builds the finished (edited) photo or video for one platform. */
export const POST = handle(
  async (_request, ctx: RouteContext<"/api/projects/[id]/variants/[platform]/render">) => {
    const { id, platform } = await ctx.params;
    return Response.json({ project: await renderPlatform(id, platform) });
  },
);
