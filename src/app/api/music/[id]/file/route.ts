import { handle } from "@/server/http";
import { readTrack } from "@/server/music";

export const GET = handle(async (_request, ctx: RouteContext<"/api/music/[id]/file">) => {
  const { id } = await ctx.params;
  const { bytes, contentType } = await readTrack(id);
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": contentType, "Content-Length": String(bytes.length), "Cache-Control": "private, max-age=3600" },
  });
});
