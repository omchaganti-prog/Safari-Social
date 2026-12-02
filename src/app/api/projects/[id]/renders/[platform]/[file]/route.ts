import { ValidationError } from "@/server/content";
import { handle } from "@/server/http";
import { readRender } from "@/server/render";

/** Serves a finished file. Add ?download=1 to save it. */
export const GET = handle(
  async (request, ctx: RouteContext<"/api/projects/[id]/renders/[platform]/[file]">) => {
    const { id, platform, file } = await ctx.params;
    let result;
    try {
      result = await readRender(id, platform, file);
    } catch {
      throw new ValidationError("File not found.", 404);
    }
    const download = new URL(request.url).searchParams.has("download");
    return new Response(new Uint8Array(result.bytes), {
      headers: {
        "Content-Type": result.contentType,
        "Content-Length": String(result.bytes.length),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...(download ? { "Content-Disposition": `attachment; filename="safari-${platform}-${file}"` } : {}),
      },
    });
  },
);
