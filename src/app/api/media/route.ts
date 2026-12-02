import { uploadLimits } from "@/server/config";
import { handle } from "@/server/http";
import { listMedia, saveUpload, UploadRejectedError } from "@/server/store/media";
import { ValidationError } from "@/server/content";

export const GET = handle(async () => Response.json({ media: await listMedia() }));

/** Accepts one or more photos as multipart form data (field name "files"). */
export const POST = handle(async (request) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ValidationError("Upload the photos as form data.");
  }
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) throw new ValidationError("No files were received.");
  if (files.length > uploadLimits.maxFilesPerRequest) {
    throw new ValidationError(`Upload up to ${uploadLimits.maxFilesPerRequest} files at a time.`);
  }

  const uploaded = [];
  const rejected: { name: string; reason: string }[] = [];
  for (const file of files) {
    try {
      uploaded.push(await saveUpload(file));
    } catch (err) {
      if (err instanceof UploadRejectedError) rejected.push({ name: file.name, reason: err.message });
      else throw err;
    }
  }
  // 200 even when every file was rejected: the per-file reasons are the result.
  return Response.json({ uploaded, rejected }, { status: uploaded.length ? 201 : 200 });
});
