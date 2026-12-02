import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import sharp, { type OverlayOptions } from "sharp";
import { getPlatform } from "@/config/platforms";
import { getLocation } from "@/data/business";
import type { Box, ContentProject, EditPlan, EditSegment, MediaAsset, PlatformVariant, RenderInfo, Transition } from "@/lib/types";
import { DATA_DIR } from "@/server/config";
import { FfmpegError, runFfmpeg } from "@/server/ffmpeg";
import { prepareMusic } from "@/server/music";
import { CARD_SEC, planKey } from "@/server/plan";
import { readMediaFile } from "@/server/store/media";

/*
 * Media editor. Builds finished post media by following the AI's edit plan:
 * - photos become shots with a real camera move between two framings
 *   (wide -> detail, detail -> detail, pans), rendered frame by frame,
 * - video snippets are trimmed and reframed,
 * - on-screen text animates in (word by word for hooks),
 * - each cut uses the chosen transition and lands on the music's beat,
 * - an original composed track (or Safari's uploaded track) is mixed in,
 * - branded cards (logo + text) and the Safari logo badge are added.
 */

const LOGO = path.join(process.cwd(), "public", "brand", "safari-logo.png");
const PLUM = "#472834";
const CREAM = "#EAE7D1";
const ORANGE = "#E2893D";
const FPS = 30;
const FONT = "Arial Black, Segoe UI Black, Arial, sans-serif";

// Every frame is different, so caching decoded images only costs memory.
sharp.cache(false);

export class RenderError extends Error {}

/** Each version renders into its own folder so earlier (better) versions stay intact. */
export function renderFolder(variant: PlatformVariant) {
  return `${variant.platform}-v${variant.version}`;
}

export function renderDir(projectId: string, folder: string) {
  if (!/^[0-9a-f-]{36}$/.test(projectId) || !/^[a-z]+(-v\d+)?$/.test(folder)) throw new RenderError("Invalid path");
  return path.join(DATA_DIR, "renders", projectId, folder);
}

const escapeXml = (s: string) =>
  s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

/** Splits text into at most `maxLines` balanced lines. */
function wrap(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > maxChars && line) {
      lines.push(line);
      line = w;
    } else line = `${line} ${w}`.trim();
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) return [...lines.slice(0, maxLines - 1), lines.slice(maxLines - 1).join(" ")];
  return lines;
}

/** SVG text lines that never overflow `inner` width (squeezed if needed). */
function textLines(lines: string[], x: number, y0: number, lineH: number, fontSize: number, inner: number, fill: string) {
  const charW = fontSize * 0.86; // Arial Black capitals average about 0.86em
  return lines
    .map((l, i) => {
      const fit = l.length * charW > inner ? ` textLength="${inner}" lengthAdjust="spacingAndGlyphs"` : "";
      return `<text x="${x}" y="${y0 + lineH * i}" text-anchor="middle"${fit} font-family="${FONT}" font-weight="900" font-size="${fontSize}" fill="${fill}">${escapeXml(l)}</text>`;
    })
    .join("");
}

type TextPosition = EditSegment["textPosition"];
type TextStyle = EditSegment["textStyle"];

/** Top edge for a block of height boxH at a position (bottom stays above the logo). */
function blockY(height: number, boxH: number, position: TextPosition) {
  if (position === "middle") return Math.round((height - boxH) / 2 - height * 0.03);
  if (position === "bottom") return Math.round(height * 0.8 - boxH);
  return Math.round(height * 0.07);
}

/**
 * Creator-style text: big white letters with a plum outline, no box.
 * `reveal` shows only the first N words (the layout stays identical, so
 * words pop in place without the text jumping).
 */
function boldSvg(width: number, height: number, text: string, position: TextPosition, reveal = Infinity): string {
  const fontSize = Math.round(width * 0.082);
  const inner = Math.round(width * 0.88);
  const charW = fontSize * 0.86;
  const lines = wrap(text.toUpperCase(), Math.max(7, Math.floor(inner / charW)), 3);
  const lineH = Math.round(fontSize * 1.12);
  const y0 = blockY(height, lines.length * lineH, position) + fontSize * 0.9;
  const stroke = Math.round(fontSize * 0.16);
  let wordIndex = 0;
  return lines
    .map((l, i) => {
      const words = l.split(" ");
      const first = wordIndex;
      wordIndex += words.length;
      const spans = (hideAttr: string) =>
        words.map((w, j) => `<tspan${first + j < reveal ? "" : ` ${hideAttr}`}>${escapeXml(w)}</tspan>`).join(" ");
      const fit = l.length * charW > inner ? ` textLength="${inner}" lengthAdjust="spacingAndGlyphs"` : "";
      const common = `x="${width / 2}" y="${y0 + lineH * i}" text-anchor="middle"${fit} font-family="${FONT}" font-weight="900" font-size="${fontSize}"`;
      // Outline first, then the fill on top (a librsvg-safe stand-in for paint-order).
      return `<text ${common} fill="none" stroke="${PLUM}" stroke-width="${stroke}" stroke-linejoin="round" stroke-opacity="0.92">${spans('stroke-opacity="0"')}</text><text ${common} fill="#FFFFFF">${spans('fill-opacity="0"')}</text>`;
    })
    .join("");
}

function textSvg(width: number, height: number, text: string, style: TextStyle, position: TextPosition, reveal = Infinity) {
  if (!text.trim()) return "";
  if (style === "banner") return bannerSvg(width, height, text, position);
  if (style === "caption") return captionSvg(width, height, text, position);
  return boldSvg(width, height, text, position, reveal);
}

/** Text look for a snippet (older plans without a style get sensible defaults). */
function look(seg: EditSegment, index: number) {
  const style: TextStyle = seg.textStyle ?? (index === 0 ? "bold" : "caption");
  const position: TextPosition = seg.textPosition ?? (style === "caption" ? "bottom" : "top");
  return { text: seg.text, style, position };
}

/** Boxed brand banner (plum with an orange rule). */
function bannerSvg(width: number, height: number, text: string, position: TextPosition): string {
  const fontSize = Math.round(width * 0.062);
  const padX = Math.round(width * 0.05);
  const inner = width - padX * 2 - Math.round(fontSize * 1.2);
  const lines = wrap(text.toUpperCase(), Math.max(8, Math.floor(inner / (fontSize * 0.86))));
  const lineH = Math.round(fontSize * 1.2);
  const padY = Math.round(fontSize * 0.55);
  const boxH = lines.length * lineH + padY * 2;
  const boxY = blockY(height, boxH, position);
  return `<rect x="${padX}" y="${boxY}" width="${width - padX * 2}" height="${boxH}" rx="${Math.round(fontSize * 0.35)}" fill="${PLUM}" fill-opacity="0.92"/>
  <rect x="${padX}" y="${boxY + boxH - Math.round(fontSize * 0.12)}" width="${width - padX * 2}" height="${Math.round(fontSize * 0.12)}" fill="${ORANGE}"/>
  ${textLines(lines, width / 2, boxY + padY + fontSize * 0.92, lineH, fontSize, inner, CREAM)}`;
}

/** Small cream caption strip for supporting lines. */
function captionSvg(width: number, height: number, text: string, position: TextPosition): string {
  const fontSize = Math.round(width * 0.048);
  const maxW = Math.round(width * 0.84);
  const inner = maxW - Math.round(fontSize * 1.4);
  const lines = wrap(text, Math.max(10, Math.floor(inner / (fontSize * 0.6))));
  const longest = Math.max(...lines.map((l) => l.length));
  const boxW = Math.min(maxW, Math.round(longest * fontSize * 0.6 + fontSize * 1.6));
  const lineH = Math.round(fontSize * 1.25);
  const padY = Math.round(fontSize * 0.5);
  const boxH = lines.length * lineH + padY * 2;
  const boxY = blockY(height, boxH, position);
  const x = Math.round((width - boxW) / 2);
  const rendered = lines
    .map((l, i) => {
      const fit = l.length * fontSize * 0.6 > boxW - fontSize * 1.2 ? ` textLength="${boxW - Math.round(fontSize * 1.2)}" lengthAdjust="spacingAndGlyphs"` : "";
      return `<text x="${width / 2}" y="${boxY + padY + fontSize * 0.95 + lineH * i}" text-anchor="middle"${fit} font-family="Arial, Segoe UI, sans-serif" font-weight="700" font-size="${fontSize}" fill="${PLUM}">${escapeXml(l)}</text>`;
    })
    .join("");
  return `<rect x="${x}" y="${boxY}" width="${boxW}" height="${boxH}" rx="${Math.round(boxH / 2.4)}" fill="${CREAM}" fill-opacity="0.95"/>${rendered}`;
}

/** The Safari logo on its own rounded cream badge (never on a dark surface). */
async function logoBadge(size: number): Promise<Buffer> {
  const radius = Math.round(size * 0.18);
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#fff"/></svg>`);
  return sharp(LOGO)
    .resize(size, size, { fit: "contain", background: CREAM })
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

const transparent = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });

async function logoLayers(width: number, height: number): Promise<OverlayOptions[]> {
  const size = Math.round(width * 0.11);
  const margin = Math.round(width * 0.035);
  return [{ input: await logoBadge(size), top: height - size - margin, left: width - size - margin }];
}

/** Full-frame transparent layer with just the text (optionally only the first `reveal` words). */
async function textLayerPng(width: number, height: number, t: { text: string; style: TextStyle; position: TextPosition }, reveal = Infinity) {
  const svg = textSvg(width, height, t.text, t.style, t.position, reveal);
  const layers: OverlayOptions[] = svg
    ? [{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${svg}</svg>`), top: 0, left: 0 }]
    : [];
  return transparent(width, height).composite(layers).png().toBuffer();
}

/** Static overlay (text + logo) for still slides. */
async function overlayPng(width: number, height: number, t: { text: string; style: TextStyle; position: TextPosition }) {
  const svg = textSvg(width, height, t.text, t.style, t.position);
  const layers: OverlayOptions[] = svg
    ? [{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${svg}</svg>`), top: 0, left: 0 }]
    : [];
  layers.push(...(await logoLayers(width, height)));
  return transparent(width, height).composite(layers).png().toBuffer();
}

/** Branded card: cream background, large logo, plum text. */
async function cardPng(width: number, height: number, text: string, footer: string): Promise<Buffer> {
  const logoSize = Math.round(Math.min(width, height) * 0.42);
  const logo = await sharp(LOGO).resize(logoSize, logoSize, { fit: "contain", background: CREAM }).png().toBuffer();
  const fontSize = Math.round(width * 0.07);
  const inner = Math.round(width * 0.8);
  const lines = wrap(text.toUpperCase(), Math.max(8, Math.floor(inner / (fontSize * 0.86))), 3);
  const lineH = Math.round(fontSize * 1.18);
  const logoTop = Math.round(height * 0.18);
  const textTop = logoTop + logoSize + Math.round(height * 0.06);
  const barY = textTop + lines.length * lineH + Math.round(fontSize * 0.2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="${width}" height="${height}" fill="${CREAM}"/>
    ${textLines(lines, width / 2, textTop + fontSize, lineH, fontSize, inner, PLUM)}
    <rect x="${Math.round(width / 2 - width * 0.08)}" y="${barY}" width="${Math.round(width * 0.16)}" height="${Math.round(fontSize * 0.16)}" rx="${Math.round(fontSize * 0.08)}" fill="${ORANGE}"/>
    <text x="${width / 2}" y="${height - Math.round(height * 0.07)}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${Math.round(width * 0.034)}" fill="${PLUM}" fill-opacity="0.75">${escapeXml(footer)}</text>
  </svg>`;
  return sharp(Buffer.from(svg))
    .composite([{ input: logo, top: logoTop, left: Math.round((width - logoSize) / 2) }])
    .png()
    .toBuffer();
}

/* ---- Framing ("virtual camera") ------------------------------------------ */

type Rect = Box; // normalised 0-1 rectangle with the OUTPUT aspect ratio (in pixels)

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Largest rectangle with the output aspect, of relative size `scale`, centred near (cx, cy). */
function rectAt(cx: number, cy: number, scale: number, imgAspect: number, outAspect: number): Rect {
  const r = outAspect / imgAspect; // normalised width / height for the output aspect
  let w = r <= 1 ? r : 1;
  let h = r <= 1 ? 1 : 1 / r;
  w *= scale;
  h *= scale;
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
}

/** The output-aspect framing that shows a focus box (with a little margin), or the whole frame. */
export function framing(box: Box | null | undefined, imgAspect: number, outAspect: number, fallbackCentre: { x: number; y: number }): Rect {
  const full = rectAt(fallbackCentre.x, fallbackCentre.y, 1, imgAspect, outAspect);
  if (!box) return full;
  const r = outAspect / imgAspect;
  // Cover the box's height; a wide box can't fit a vertical frame, so show its centre (a real close-up).
  const w = Math.max(box.h * 1.12 * r, box.w * 0.6);
  const scale = clamp(w / full.w, 0.28, 1);
  return rectAt(box.x + box.w / 2, box.y + box.h / 2, scale, imgAspect, outAspect);
}

function scaleRect(r: Rect, f: number, cx = r.x + r.w / 2, cy = r.y + r.h / 2): Rect {
  const w = r.w * f;
  const h = r.h * f;
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
}

/** Start and end framing for a photo shot: the plan's focus boxes, or a move derived from `motion`. */
export function cameraMove(seg: EditSegment, asset: MediaAsset, outAspect: number): [Rect, Rect] {
  const imgAspect = asset.width && asset.height ? asset.width / asset.height : 1;
  const main = asset.analysis?.regions?.[0];
  const centre = main ? { x: main.x + main.w / 2, y: main.y + main.h / 2 } : { x: 0.5, y: 0.5 };
  const start = framing(seg.focus, imgAspect, outAspect, centre);
  if (seg.focusEnd) {
    const end = framing(seg.focusEnd, imgAspect, outAspect, centre);
    // Boxes wider than the vertical window collapse to the same framing; keep a visible move.
    const move = (Math.abs(end.x - start.x) + Math.abs(end.y - start.y) + Math.abs(end.w - start.w)) / start.w;
    if (move < 0.18) {
      const target = seg.focusEnd;
      return [start, scaleRect(start, 0.78, target.x + target.w / 2, target.y + target.h / 2)];
    }
    return [start, end];
  }
  switch (seg.motion) {
    case "zoom-out":
      return [scaleRect(start, 0.8, centre.x, centre.y), start];
    case "pan-left":
    case "pan-right": {
      const s = scaleRect(start, 0.86);
      const left = { ...s, x: clamp(start.x, 0, 1 - s.w) };
      const right = { ...s, x: clamp(start.x + start.w - s.w, 0, 1 - s.w) };
      return seg.motion === "pan-left" ? [right, left] : [left, right];
    }
    case "none":
      return [start, scaleRect(start, 0.95)];
    default:
      return [start, scaleRect(start, 0.8, centre.x, centre.y)];
  }
}

/** Ease in and out, so moves start and settle gently like a real camera. */
const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * p);

/** Photo source, oriented, enhanced; low-resolution photos are upscaled and sharpened more. */
async function photoSource(asset: MediaAsset, targetW: number, targetH: number) {
  const { bytes } = await readMediaFile(asset, "original");
  const upscale = Math.max(targetW / Math.max(1, asset.width), targetH / Math.max(1, asset.height));
  return sharp(bytes)
    .rotate()
    .resize(targetW, targetH, { kernel: "lanczos3" })
    .modulate({ saturation: 1.06, brightness: 1.02 })
    .sharpen({ sigma: upscale > 2 ? 1.3 : upscale > 1.2 ? 0.9 : 0.6 });
}

/**
 * Raw RGB frames of a camera move across a photo, for FFmpeg's stdin.
 * The photo is prepared once at a size where the tightest framing is still
 * downsampled, so the move stays smooth (no jitter).
 */
async function cameraFrames(asset: MediaAsset, from: Rect, to: Rect, W: number, H: number, frames: number): Promise<Readable> {
  const minW = Math.min(from.w, to.w);
  let srcW = Math.round((W * 1.4) / minW);
  const aspect = asset.width && asset.height ? asset.width / asset.height : W / H;
  let srcH = Math.round(srcW / aspect);
  const cap = 4500 / Math.max(srcW, srcH); // bounds memory (about 60 MB per shot)
  if (cap < 1) {
    srcW = Math.round(srcW * cap);
    srcH = Math.round(srcH * cap);
  }
  const raw = await (await photoSource(asset, srcW, srcH)).removeAlpha().raw().toBuffer();
  async function* gen() {
    for (let i = 0; i < frames; i++) {
      const p = ease(frames > 1 ? i / (frames - 1) : 0);
      const r = { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p, w: from.w + (to.w - from.w) * p };
      const width = clamp(Math.round(r.w * srcW), 2, srcW);
      const height = clamp(Math.round((width * H) / W), 2, srcH);
      const left = clamp(Math.round(r.x * srcW), 0, srcW - width);
      const top = clamp(Math.round(r.y * srcH), 0, srcH - height);
      yield await sharp(raw, { raw: { width: srcW, height: srcH, channels: 3 } })
        .extract({ left, top, width, height })
        .resize(W, H, { kernel: "cubic" })
        .raw()
        .toBuffer();
    }
  }
  return Readable.from(gen());
}

/* ---- Photo posts -------------------------------------------------------- */

async function renderPhotoPlan(project: ContentProject, variant: PlatformVariant, plan: EditPlan, media: Map<string, MediaAsset>) {
  const size = getPlatform(variant.platform).output.photo;
  if (!size) throw new RenderError("This platform doesn't take photos.");
  const { width: W, height: H } = size;
  const dir = renderDir(project.id, renderFolder(variant));
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const files: string[] = [];

  for (const [i, seg] of plan.segments.entries()) {
    const asset = media.get(seg.mediaId);
    if (!asset || asset.kind !== "photo") continue;
    const [rect] = cameraMove({ ...seg, focusEnd: null, motion: "none" }, asset, W / H);
    const srcW = Math.max(W, Math.round(W / rect.w));
    const srcH = Math.round(srcW / (asset.width / asset.height || 1));
    const src = await (await photoSource(asset, srcW, srcH)).removeAlpha().png().toBuffer();
    const width = clamp(Math.round(rect.w * srcW), 2, srcW);
    const height = clamp(Math.round((width * H) / W), 2, srcH);
    const name = `slide-${files.length + 1}.jpg`;
    await sharp(src)
      .extract({ left: clamp(Math.round(rect.x * srcW), 0, srcW - width), top: clamp(Math.round(rect.y * srcH), 0, srcH - height), width, height })
      .resize(W, H)
      .composite([{ input: await overlayPng(W, H, look(seg, i)), top: 0, left: 0 }])
      .jpeg({ quality: 90, mozjpeg: true })
      .toFile(path.join(dir, name));
    files.push(name);
  }
  if (plan.endCard && variant.platform !== "google") {
    const name = `slide-${files.length + 1}.jpg`;
    const footer = `Safari Car Wash · ${getLocation(project.locationId)?.name ?? ""}`;
    await sharp(await cardPng(W, H, plan.endCard, footer)).jpeg({ quality: 92 }).toFile(path.join(dir, name));
    files.push(name);
  }
  if (files.length === 0) throw new RenderError("No photos to edit.");
  return { files, width: W, height: H, durationSec: null };
}

/* ---- Video posts -------------------------------------------------------- */

// Threads are capped: FFmpeg otherwise allocates frame buffers per CPU core, which can exhaust RAM.
const ENCODE = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-r", String(FPS), "-threads", "4", "-x264-params", "rc-lookahead=10"];

/** Length of the overlap for a transition into a part (a "cut" is a near-instant blend). */
const transitionSec = (t: Transition | undefined) => (t === "cut" ? 0.04 : t === "zoomin" || t === "circleopen" ? 0.45 : 0.4);

interface Part {
  /** Time on screen before the next transition starts (beat-aligned). */
  slot: number;
  /** Transition into this part. */
  transition: Transition;
  build: (dur: number, out: string) => Promise<void>;
}

/** Repeats a single still frame as a 30 fps stream, generated only as fast as it is consumed. */
const REPEAT = `format=rgba,loop=loop=-1:size=1:start=0,setpts=N/${FPS}/TB`;

/** Filter graph that animates the text layers in and adds the logo. Inputs from `first` onwards are PNG layers. */
function textAnimation(base: string, first: number, layerTimes: number[], style: TextStyle, logoInput: number): string {
  const f: string[] = [];
  let cur = base;
  if (layerTimes.length > 0) {
    if (style === "bold") {
      // Word-by-word: each layer shows a few more words; the first fades in.
      layerTimes.forEach((t, k) => {
        const next = layerTimes[k + 1];
        const src = `[${first + k}:v]`;
        const layer = k === 0 ? `[tl0]` : src;
        if (k === 0) f.push(`${src}${REPEAT},fade=t=in:st=${t.toFixed(2)}:d=0.12:alpha=1[tl0]`);
        const enable = next === undefined ? `gte(t,${t.toFixed(2)})` : `between(t,${t.toFixed(2)},${(next - 0.001).toFixed(3)})`;
        // Single-frame layers are held by overlay (eof_action=repeat); the looped first layer must not outlive the video.
        f.push(`${cur}${layer}overlay=0:0${k === 0 ? ":shortest=1" : ""}:enable='${enable}'[o${k}]`);
        cur = `[o${k}]`;
      });
    } else {
      const t0 = layerTimes[0];
      f.push(`[${first}:v]${REPEAT},fade=t=in:st=${t0.toFixed(2)}:d=0.28:alpha=1[tl0]`);
      f.push(`${cur}[tl0]overlay=x=0:y='36*max(0,1-(t-${t0.toFixed(2)})/0.3)':eval=frame:shortest=1[o0]`);
      cur = "[o0]";
    }
  }
  f.push(`${cur}[${logoInput}:v]overlay=0:0,format=yuv420p[v]`);
  return f.join(";");
}

/** Builds the text layer PNGs for a part and returns FFmpeg inputs + reveal times. */
async function textInputs(work: string, id: string, W: number, H: number, t: { text: string; style: TextStyle; position: TextPosition }, dur: number) {
  if (!t.text.trim()) return { args: [] as string[], times: [] as number[] };
  const words = t.text.trim().split(/\s+/).length;
  const layers = t.style === "bold" ? Math.min(words, 6) : 1;
  const args: string[] = [];
  const times: number[] = [];
  const step = Math.min(0.2, (dur * 0.45) / Math.max(1, layers));
  for (let k = 0; k < layers; k++) {
    // Group words so at most 6 layers are used.
    const reveal = layers === 1 ? Infinity : Math.round(((k + 1) * words) / layers);
    const file = path.join(work, `${id}-text-${k}.png`);
    await writeFile(file, await textLayerPng(W, H, t, reveal));
    // A single image; it is repeated on demand inside the filter graph (looping the input instead
    // makes FFmpeg buffer hundreds of full-HD frames while waiting for the slower main video).
    args.push("-i", file);
    times.push(0.12 + k * step);
  }
  return { args, times };
}

async function renderVideoPlan(project: ContentProject, variant: PlatformVariant, plan: EditPlan, media: Map<string, MediaAsset>) {
  const size = getPlatform(variant.platform).output.video;
  if (!size) throw new RenderError("This platform doesn't take videos.");
  const { width: W, height: H } = size;
  const dir = renderDir(project.id, renderFolder(variant));
  const work = path.join(dir, "work");
  await rm(dir, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  const footer = `Safari Car Wash · ${getLocation(project.locationId)?.name ?? ""}`;
  const logoFile = path.join(work, "logo.png");
  await writeFile(logoFile, await transparent(W, H).composite(await logoLayers(W, H)).png().toBuffer());

  // Music first: its tempo sets the cut points.
  const roughSec = plan.segments.reduce((s, seg) => s + Math.max(seg.holdSec, seg.endSec - seg.startSec), 0) + 6;
  const music = plan.music ? await prepareMusic(plan.music, roughSec) : null;
  const beat = music?.bpm ? 60 / music.bpm : null;
  /** Snap a length to whole beats (at least 2) so every cut lands on the beat. */
  const snap = (sec: number, max = Infinity) => {
    if (!beat) return Math.min(sec, max);
    const beats = Math.max(2, Math.round(sec / beat));
    let s = beats * beat;
    while (s > max + 1e-6 && s - beat >= beat * 2 - 1e-6) s -= beat;
    return Math.min(s, max);
  };

  const parts: Part[] = [];
  const cardPart = (text: string, sec: number): Part => ({
    slot: snap(sec),
    transition: "fade",
    build: async (dur, out) => {
      const png = path.join(work, `card-${parts.length}-${Math.random().toString(36).slice(2, 6)}.png`);
      await writeFile(png, await cardPng(W, H, text, footer));
      await runFfmpeg(["-y", "-loop", "1", "-framerate", String(FPS), "-t", dur.toFixed(3), "-i", png, "-vf", "format=yuv420p", ...ENCODE, "-t", dur.toFixed(3), out]);
    },
  });

  if (plan.titleCard) parts.push(cardPart(plan.titleCard, CARD_SEC.title));

  for (const [index, seg] of plan.segments.entries()) {
    const asset = media.get(seg.mediaId);
    if (!asset) continue;
    const t = look(seg, index);
    const id = `p${index}`;
    if (asset.kind === "video") {
      const available = Math.max(0.5, (asset.durationSec ?? seg.endSec) - seg.startSec);
      const slot = snap(Math.max(0.5, seg.endSec - seg.startSec), available);
      parts.push({
        slot,
        transition: seg.transition ?? "fade",
        build: async (dur, out) => {
          const ext = asset.mimeType === "video/quicktime" ? "mov" : asset.mimeType.split("/")[1];
          const src = path.join(DATA_DIR, "media", asset.id, `original.${ext}`);
          const aspect = asset.width && asset.height ? asset.width / asset.height : 9 / 16;
          const r = framing(seg.focus, aspect, W / H, { x: 0.5, y: 0.5 });
          const text = await textInputs(work, id, W, H, t, dur);
          const take = Math.min(dur, available);
          await runFfmpeg(
            [
              "-y", "-ss", String(seg.startSec), "-t", take.toFixed(3), "-i", src,
              ...text.args,
              "-i", logoFile,
              "-filter_complex",
              `[0:v]crop=iw*${r.w.toFixed(4)}:ih*${r.h.toFixed(4)}:iw*${r.x.toFixed(4)}:ih*${r.y.toFixed(4)},scale=${W}:${H}:flags=lanczos,fps=${FPS},setsar=1,eq=saturation=1.07:contrast=1.03,tpad=stop_mode=clone:stop_duration=${Math.max(0, dur - take + 0.1).toFixed(3)},format=rgba[b];` +
                textAnimation("[b]", 1, text.times, t.style, 1 + text.times.length),
              "-map", "[v]", "-an", ...ENCODE, "-t", dur.toFixed(3), out,
            ],
            { friendlyError: "The video couldn't be edited. Try a different video file." },
          );
        },
      });
    } else {
      parts.push({
        slot: snap(seg.holdSec),
        transition: seg.transition ?? "fade",
        build: async (dur, out) => {
          const frames = Math.max(2, Math.round(dur * FPS));
          const [from, to] = cameraMove(seg, asset, W / H);
          const text = await textInputs(work, id, W, H, t, dur);
          await runFfmpeg(
            [
              "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-framerate", String(FPS), "-i", "pipe:0",
              ...text.args,
              "-i", logoFile,
              "-filter_complex", `[0:v]setsar=1,format=rgba[b];` + textAnimation("[b]", 1, text.times, t.style, 1 + text.times.length),
              "-map", "[v]", "-an", ...ENCODE, "-frames:v", String(frames), out,
            ],
            { stdin: await cameraFrames(asset, from, to, W, H, frames), friendlyError: "A photo couldn't be animated." },
          );
        },
      });
    }
  }

  if (plan.endCard) parts.push({ ...cardPart(plan.endCard, CARD_SEC.end), transition: "fade" });
  if (parts.length === 0) throw new RenderError("Nothing to edit.");
  if (parts[0]) parts[0].transition = "cut";

  // Everything is counted in whole frames: xfade silently truncates the video if a part
  // is even a fraction of a frame shorter than offset + duration. Slots are rounded
  // cumulatively, so cut points stay on the beat without drifting.
  const slotFrames: number[] = [];
  let cum = 0;
  for (const p of parts) {
    const before = Math.round(cum * FPS);
    cum += p.slot;
    slotFrames.push(Math.max(2, Math.round(cum * FPS) - before));
  }
  const overlapFrames = (t: Transition) => Math.max(1, Math.round(transitionSec(t) * FPS));

  // Each part runs past its slot by the next transition's overlap, so transitions start exactly on the beat.
  const files: string[] = [];
  for (const [k, p] of parts.entries()) {
    const frames = slotFrames[k] + (k < parts.length - 1 ? overlapFrames(parts[k + 1].transition) : 0);
    const file = path.join(work, `part-${k}.mp4`);
    // A spare frame guards against encoders dropping the last one; xfade ignores the excess.
    await p.build((frames + 1) / FPS, file);
    files.push(file);
  }

  const totalFrames = slotFrames.reduce((s, f) => s + f, 0);
  const total = totalFrames / FPS;
  const out = path.join(dir, "video.mp4");
  // Two decoder threads per part: the default (one per CPU core, each holding frames) can use gigabytes.
  const inputs = files.flatMap((f) => ["-threads", "2", "-i", f]);
  const chain: string[] = [];
  let offsetFrames = 0;
  let last = "[0:v]";
  for (let k = 1; k < files.length; k++) {
    offsetFrames += slotFrames[k - 1];
    const tr = parts[k].transition === "cut" ? "fade" : parts[k].transition;
    const label = k === files.length - 1 ? "[vout]" : `[x${k}]`;
    chain.push(`${last}[${k}:v]xfade=transition=${tr}:duration=${(overlapFrames(parts[k].transition) / FPS).toFixed(4)}:offset=${(offsetFrames / FPS).toFixed(4)}${label}`);
    last = label;
  }
  if (files.length === 1) chain.push("[0:v]null[vout]");

  const audio: string[] = [];
  if (music) {
    const n = files.length;
    audio.push("-ss", music.startSec.toFixed(2), "-i", music.file);
    chain.push(
      `[${n}:a]atrim=0:${total.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.08,afade=t=out:st=${Math.max(0, total - 1.2).toFixed(3)}:d=1.2,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[aout]`,
    );
  }
  await runFfmpeg(
    [
      "-y", ...inputs, ...audio,
      "-filter_complex", chain.join(";"),
      "-map", "[vout]", ...(music ? ["-map", "[aout]", "-c:a", "aac", "-b:a", "160k"] : ["-an"]),
      ...ENCODE, "-frames:v", String(totalFrames), "-movflags", "+faststart", out,
    ],
    { friendlyError: "The video couldn't be put together." },
  );
  await rm(work, { recursive: true, force: true });
  return { files: ["video.mp4"], width: W, height: H, durationSec: Math.round(total * 10) / 10 };
}

/** Renders run one at a time: each is CPU- and memory-heavy, and parallel renders can exhaust RAM. */
let renderQueue: Promise<unknown> = Promise.resolve();

/** Builds the finished media for one platform version from its edit plan. */
export function renderVariant(project: ContentProject, variant: PlatformVariant, mediaList: MediaAsset[]): Promise<RenderInfo> {
  const run = renderQueue.then(() => renderVariantNow(project, variant, mediaList));
  renderQueue = run.catch(() => undefined);
  return run;
}

async function renderVariantNow(
  project: ContentProject,
  variant: PlatformVariant,
  mediaList: MediaAsset[],
): Promise<RenderInfo> {
  const at = new Date().toISOString();
  const key = planKey(variant.plan);
  try {
    if (!variant.plan) throw new RenderError("There's no edit plan yet. Try Redo.");
    const media = new Map(mediaList.map((m) => [m.id, m]));
    const plan = variant.plan;
    const attempt = () =>
      project.mediaKind === "video"
        ? renderVideoPlan(project, variant, plan, media)
        : renderPhotoPlan(project, variant, plan, media);
    let r: Awaited<ReturnType<typeof attempt>>;
    try {
      r = await attempt();
    } catch (err) {
      // FFmpeg can fail transiently when the computer is short of memory; try once more.
      if (!(err instanceof FfmpegError)) throw err;
      console.warn("[render] retrying after:", err.message);
      await new Promise((ok) => setTimeout(ok, 1500));
      r = await attempt();
    }
    return { status: "done", folder: renderFolder(variant), ...r, planKey: key, error: null, at };
  } catch (err) {
    console.error("[render]", err);
    return {
      status: "failed",
      folder: renderFolder(variant),
      files: [],
      width: 0,
      height: 0,
      durationSec: null,
      planKey: key,
      error: err instanceof RenderError || err instanceof FfmpegError ? err.message : "The media couldn't be edited.",
      at,
    };
  }
}

/**
 * Small JPEG frames of the finished media, for the AI critic to judge
 * exactly what would be posted.
 */
export async function finishedFrames(project: ContentProject, variant: PlatformVariant): Promise<{ label: string; urls: string[] } | null> {
  const r = variant.render;
  if (!r || r.status !== "done") return null;
  const dir = renderDir(project.id, r.folder);
  const toUrl = async (buf: Buffer) =>
    `data:image/jpeg;base64,${(await sharp(buf).resize(640, 640, { fit: "inside" }).jpeg({ quality: 80 }).toBuffer()).toString("base64")}`;

  if (project.mediaKind === "photo") {
    const urls = await Promise.all(r.files.slice(0, 6).map(async (f) => toUrl(await readFile(path.join(dir, f)))));
    return { label: `${r.files.length} finished carousel slide(s), ${r.width}x${r.height}, in order`, urls };
  }
  const total = r.durationSec ?? 0;
  const count = Math.min(10, Math.max(6, Math.round(total / 1.5)));
  const times = Array.from({ length: count }, (_, i) => Math.min(Math.max(0, total - 0.3), 0.6 + (i * (total - 0.9)) / (count - 1)));
  const urls: string[] = [];
  for (const [i, t] of times.entries()) {
    const out = path.join(dir, `peek-${i}.jpg`);
    await runFfmpeg(["-y", "-ss", t.toFixed(2), "-i", path.join(dir, "video.mp4"), "-frames:v", "1", "-q:v", "4", out]);
    urls.push(await toUrl(await readFile(out)));
    await rm(out, { force: true });
  }
  const audio = variant.plan?.music ? "with background music" : "silent";
  return {
    label: `finished ${total}s vertical video (${audio}), frames at ${times.map((t) => `${t.toFixed(1)}s`).join(", ")}`,
    urls,
  };
}

export async function readRender(projectId: string, folder: string, file: string) {
  if (!/^[\w.-]+\.(jpg|mp4)$/.test(file)) throw new RenderError("Unknown file");
  const bytes = await readFile(path.join(renderDir(projectId, folder), file));
  return { bytes, contentType: file.endsWith(".mp4") ? "video/mp4" : "image/jpeg" };
}
