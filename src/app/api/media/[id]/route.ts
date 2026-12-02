import { ValidationError } from "@/server/content";
import { handle } from "@/server/http";
import { deleteMedia, getMedia } from "@/server/store/media";

export const DELETE = handle(async (_request, ctx: RouteContext<"/api/media/[id]">) => {
  const { id } = await ctx.params;
  const asset = await getMedia(id);
  if (!asset) throw new ValidationError("This file no longer exists.", 404);
  if (asset.usedInProjects.length > 0) {
    throw new ValidationError(
      `This file is used in ${asset.usedInProjects.length} draft(s), so it can't be deleted yet.`,
      409,
    );
  }
  await deleteMedia(id);
  return new Response(null, { status: 204 });
});
