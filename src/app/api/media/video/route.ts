import { ValidationError } from "@/server/content";
import { handle } from "@/server/http";
import { saveVideo } from "@/server/store/media";

/**
 * Accepts one video plus still frames the browser took from it:
 * fields "file", "frames" (JPEG, repeated), "frameTimes" (JSON array of
 * seconds) and "duration" (seconds).
 */
export const POST = handle(async (request) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ValidationError("Upload the video as form data.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new ValidationError("No video was received.");
  const frames = form.getAll("frames").filter((f): f is File => f instanceof File);
  let frameTimes: number[] = [];
  try {
    frameTimes = (JSON.parse(String(form.get("frameTimes") ?? "[]")) as unknown[]).map(Number);
  } catch {
    throw new ValidationError("Invalid frame times.");
  }
  const result = await saveVideo({
    file,
    frames,
    frameTimes,
    durationSec: Number(form.get("duration")),
  });
  return Response.json(result, { status: result.duplicate ? 200 : 201 });
});
