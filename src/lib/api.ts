/*
 * Browser-side helpers for calling Safari Social's own API routes.
 * Errors carry the server's plain-language message.
 */

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  init?: { method?: string; json?: unknown; body?: BodyInit },
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init?.method ?? (init?.json || init?.body ? "POST" : "GET"),
      headers: init?.json ? { "Content-Type": "application/json" } : undefined,
      body: init?.json ? JSON.stringify(init.json) : init?.body,
    });
  } catch {
    throw new ApiError("Couldn't reach the Safari Social server. Is it running?", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status}).`, res.status);
  return data as T;
}

export const mediaUrl = (id: string, variant: "thumb" | "display" | "original" = "thumb") =>
  `/api/media/${id}/file/${variant}`;

/** URL of a finished (edited) file. `v` busts the browser cache after re-renders. */
export const renderUrl = (projectId: string, platform: string, file: string, v: string, download = false) =>
  `/api/projects/${projectId}/renders/${platform}/${file}?v=${encodeURIComponent(v)}${download ? "&download=1" : ""}`;
