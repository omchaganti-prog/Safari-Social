import { ValidationError } from "@/server/content";
import { handle } from "@/server/http";
import {
  getMedia,
  originalSize,
  readMediaFile,
  readOriginalRange,
  type MediaFileVariant,
} from "@/server/store/media";

const isVariant = (v: string): v is MediaFileVariant =>
  ["original", "display", "thumb"].includes(v) || /^frame-\d+$/.test(v);

/** Largest slice returned for one open-ended video range request. */
const CHUNK = 4 * 1024 * 1024;

/**
 * Serves a stored file. `original` is the untouched upload. Original videos
 * are served with HTTP range requests so the browser can play and seek them
 * without loading the whole file.
 */
export const GET = handle(async (request, ctx: RouteContext<"/api/media/[id]/file/[variant]">) => {
  const { id, variant } = await ctx.params;
  if (!isVariant(variant)) throw new ValidationError("Unknown file.", 404);
  const asset = await getMedia(id);
  if (!asset) throw new ValidationError("This file no longer exists.", 404);

  const base = {
    "Cache-Control": "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };

  if (asset.kind === "video" && variant === "original") {
    const size = await originalSize(asset);
    const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
    let start = 0;
    let end = Math.min(size - 1, CHUNK - 1);
    if (range) {
      if (range[1]) {
        start = Number(range[1]);
        end = range[2] ? Math.min(Number(range[2]), size - 1) : Math.min(start + CHUNK - 1, size - 1);
      } else if (range[2]) {
        start = Math.max(0, size - Number(range[2]));
        end = size - 1;
      }
    }
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const bytes = await readOriginalRange(asset, start, end);
    return new Response(new Uint8Array(bytes), {
      status: 206,
      headers: {
        ...base,
        "Content-Type": asset.mimeType,
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${start + bytes.length - 1}/${size}`,
        "Content-Length": String(bytes.length),
      },
    });
  }

  const { bytes, contentType } = await readMediaFile(asset, variant);
  return new Response(new Uint8Array(bytes), {
    headers: { ...base, "Content-Type": contentType, "Content-Length": String(bytes.length) },
  });
});
