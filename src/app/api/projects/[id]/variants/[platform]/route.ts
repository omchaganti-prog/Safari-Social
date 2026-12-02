import { editVariant } from "@/server/content";
import { handle, readJsonBody } from "@/server/http";

/** Saves a reviewer's manual edits to one platform version. */
export const PATCH = handle(
  async (request, ctx: RouteContext<"/api/projects/[id]/variants/[platform]">) => {
    const { id, platform } = await ctx.params;
    const body = await readJsonBody<Parameters<typeof editVariant>[2]>(request);
    return Response.json({ project: await editVariant(id, platform, body) });
  },
);
