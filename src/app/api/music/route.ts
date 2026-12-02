import { ValidationError } from "@/server/content";
import { handle } from "@/server/http";
import { listTracks, saveTrack } from "@/server/music";

export const GET = handle(async () => Response.json({ tracks: await listTracks() }));

/** Uploads a music track. The uploader must confirm Safari has the rights to use it. */
export const POST = handle(async (request) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ValidationError("Choose an audio file.");
  if (form?.get("rights") !== "yes") throw new ValidationError("Confirm Safari has the rights to use this music.");
  return Response.json({ track: await saveTrack(file) }, { status: 201 });
});
