import "server-only";
import { spawn } from "node:child_process";
import type { Readable } from "node:stream";
import ffmpegStatic from "ffmpeg-static";

export const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic;

export class FfmpegError extends Error {}

/**
 * Runs FFmpeg. `stdin` can stream raw input (e.g. generated frames);
 * with `capture`, stdout is returned (e.g. decoded audio samples).
 */
export function runFfmpeg(
  args: string[],
  opts: { stdin?: Readable; capture?: boolean; friendlyError?: string; timeoutMs?: number } = {},
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (!FFMPEG) return reject(new FfmpegError("FFmpeg isn't available on this computer."));
    // Fewer filter threads keeps memory predictable on busy computers.
    const proc = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-filter_complex_threads", "2", "-filter_threads", "2", ...args], {
      stdio: [opts.stdin ? "pipe" : "ignore", opts.capture ? "pipe" : "ignore", "pipe"],
    });
    const chunks: Buffer[] = [];
    let stderr = "";
    proc.stdout?.on("data", (d: Buffer) => chunks.push(d));
    proc.stderr!.on("data", (d) => {
      stderr = (stderr + d).slice(-4000);
    });
    // Watchdog: a stuck FFmpeg (e.g. waiting on a broken pipe) must never hang around holding memory.
    const watchdog = setTimeout(() => proc.kill("SIGKILL"), opts.timeoutMs ?? 5 * 60_000);
    if (opts.stdin && proc.stdin) {
      // FFmpeg may close its input early (e.g. with -t); that's not an error.
      proc.stdin.on("error", () => undefined);
      opts.stdin.on("error", (err) => {
        // The frame source failed: end FFmpeg's input and stop it, so it can't wait forever.
        proc.stdin?.destroy();
        proc.kill("SIGKILL");
        reject(err instanceof Error ? new FfmpegError(opts.friendlyError ?? err.message) : err);
      });
      opts.stdin.pipe(proc.stdin);
    }
    proc.on("error", () => reject(new FfmpegError("FFmpeg couldn't be started.")));
    proc.on("close", (code) => {
      clearTimeout(watchdog);
      if (code === 0) resolve(Buffer.concat(chunks));
      else {
        console.error("[ffmpeg] failed", stderr);
        reject(new FfmpegError(opts.friendlyError ?? "The media couldn't be processed."));
      }
    });
  });
}
