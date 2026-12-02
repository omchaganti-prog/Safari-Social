import { isAiConfigured } from "@/server/config";
import { ValidationError } from "@/server/content";
import { startAutopilot, stopAutopilot } from "@/server/autopilot";
import { handle } from "@/server/http";

/** Starts the AI's edit-review-refine loop in the background. */
export const POST = handle(async (_request, ctx: RouteContext<"/api/projects/[id]/autopilot">) => {
  if (!isAiConfigured()) throw new ValidationError("AI is off. Add OPENAI_API_KEY to .env.local.", 503);
  const { id } = await ctx.params;
  await startAutopilot(id);
  return Response.json({ ok: true }, { status: 202 });
});

/** Stops it after the current step. */
export const DELETE = handle(async (_request, ctx: RouteContext<"/api/projects/[id]/autopilot">) => {
  const { id } = await ctx.params;
  await stopAutopilot(id);
  return new Response(null, { status: 204 });
});
