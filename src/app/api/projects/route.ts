import { startAutopilot } from "@/server/autopilot";
import { createProject } from "@/server/content";
import { handle, readJsonBody } from "@/server/http";

/**
 * Creates a content project: drafts every platform version with an edit
 * plan, scores them, and (optionally) starts the auto-improve loop.
 */
export const POST = handle(async (request) => {
  const body = await readJsonBody<Parameters<typeof createProject>[0] & { autoImprove?: boolean }>(request);
  const project = await createProject(body);
  if (body.autoImprove) await startAutopilot(project.id);
  return Response.json({ project }, { status: 201 });
});
