/*
 * Browser-side video frame capture. The browser decodes the video, so no
 * video tools are needed on the server. Frames are used for the thumbnail
 * and for AI analysis; the original video is uploaded untouched.
 */

export class VideoReadError extends Error {}

function once(target: HTMLVideoElement, event: string, ms = 10000) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new VideoReadError("timeout")), ms);
    target.addEventListener(event, () => {
      window.clearTimeout(timer);
      resolve();
    }, { once: true });
    target.addEventListener("error", () => {
      window.clearTimeout(timer);
      reject(new VideoReadError("decode"));
    }, { once: true });
  });
}

export async function extractFrames(
  file: File,
  count: number,
): Promise<{ frames: Blob[]; times: number[]; duration: number }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  const unreadable = new VideoReadError(
    `"${file.name}" can't be read in this browser. Try an MP4 (H.264) video.`,
  );
  try {
    await once(video, "loadeddata").catch(() => {
      throw unreadable;
    });
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0 || !video.videoWidth) throw unreadable;

    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw unreadable;

    const frames: Blob[] = [];
    const times: number[] = [];
    for (let i = 0; i < count; i++) {
      const t = (duration * (i + 0.5)) / count;
      video.currentTime = t;
      await once(video, "seeked").catch(() => {
        throw unreadable;
      });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
      if (!blob) throw unreadable;
      frames.push(blob);
      times.push(t);
    }
    return { frames, times, duration };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
