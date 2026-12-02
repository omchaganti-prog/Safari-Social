import "server-only";
import { AiNotConfiguredError, AiRequestError } from "@/server/ai/client";
import { ValidationError } from "@/server/content";
import { MusicError } from "@/server/music";
import { UploadRejectedError } from "@/server/store/media";

/*
 * Shared helpers for API route handlers.
 *
 * LOCAL-ONLY GUARD: there are no user accounts yet (Stage 2), so the API
 * refuses requests that don't come from this computer. This stops anyone
 * else from using the stored data or the OpenAI key if the app were exposed.
 * Remove it only once sign-in protects every route.
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export class ForbiddenError extends Error {}

export function assertLocal(request: Request) {
  const host = new URL(request.url).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new ForbiddenError("This API is only available on the local computer until sign-in is added.");
  }
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ForbiddenError) return Response.json({ error: err.message }, { status: 403 });
  if (err instanceof ValidationError) return Response.json({ error: err.message }, { status: err.status });
  if (err instanceof MusicError) return Response.json({ error: err.message }, { status: 400 });
  if (err instanceof UploadRejectedError) return Response.json({ error: err.message }, { status: 415 });
  if (err instanceof AiNotConfiguredError) return Response.json({ error: err.message }, { status: 503 });
  if (err instanceof AiRequestError) return Response.json({ error: err.message }, { status: err.status });
  console.error("[api] unexpected error", err);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** Wraps a handler with the local guard and consistent error responses. */
export function handle<C>(fn: (request: Request, ctx: C) => Promise<Response>) {
  return async (request: Request, ctx: C) => {
    try {
      assertLocal(request);
      return await fn(request, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export async function readJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ValidationError("The request body must be JSON.");
  }
}
