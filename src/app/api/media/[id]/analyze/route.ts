import { analyzeMedia } from "@/server/ai/analyze";
import { ValidationError } from "@/server/content";
import { errorResponse, handle } from "@/server/http";
import { getMedia, setAnalysis, updateMedia } from "@/server/store/media";

/** Runs (or re-runs) AI analysis for one photo or video. */
export const POST = handle(async (_request, ctx: RouteContext<"/api/media/[id]/analyze">) => {
  const { id } = await ctx.params;
  const asset = await getMedia(id);
  if (!asset) throw new ValidationError("This file no longer exists.", 404);

  await updateMedia(id, { analysisStatus: "running", analysisError: null });
  try {
    const analysis = await analyzeMedia(asset);
    return Response.json({ media: await setAnalysis(id, analysis) });
  } catch (err) {
    const response = errorResponse(err);
    const { error } = (await response.clone().json()) as { error: string };
    await updateMedia(id, { analysisStatus: "failed", analysisError: error });
    return response;
  }
});
