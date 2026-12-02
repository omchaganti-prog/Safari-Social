import "server-only";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/*
 * Minimal JSON file storage for local use. Writes are atomic (write to a
 * temporary file, then rename) and serialised per file, so concurrent
 * requests in one server process cannot corrupt data.
 *
 * This is a deliberate stand-in for a real database, which arrives with
 * sign-in and cloud storage in Stage 2. Only the modules in src/server/store
 * touch these files, so swapping the storage later is contained.
 */

const locks = new Map<string, Promise<unknown>>();

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw err;
  }
}

/**
 * On Windows, renaming over a file fails with EPERM/EBUSY/EACCES while
 * another process (OneDrive sync, antivirus, a concurrent read) briefly
 * has it open. Retry with backoff, then fall back to a direct write.
 */
async function renameWithRetry(tmp: string, file: string, json: string) {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      await rename(tmp, file);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES") throw err;
      await new Promise((r) => setTimeout(r, 25 * 2 ** attempt));
    }
  }
  await writeFile(file, json, "utf8");
  await rm(tmp, { force: true });
}

async function writeJsonUnlocked(file: string, data: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  const json = JSON.stringify(data, null, 2);
  const tmp = `${file}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  await writeFile(tmp, json, "utf8");
  await renameWithRetry(tmp, file, json);
}

/** Read-modify-write under a per-file lock. Returns the updated value. */
export async function updateJson<T>(
  file: string,
  fallback: T,
  update: (current: T) => T | Promise<T>,
): Promise<T> {
  const previous = locks.get(file) ?? Promise.resolve();
  const run = previous.then(async () => {
    const current = await readJson(file, fallback);
    const next = await update(current);
    await writeJsonUnlocked(file, next);
    return next;
  });
  locks.set(
    file,
    run.catch(() => undefined),
  );
  return run;
}
