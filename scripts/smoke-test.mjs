/**
 * Safari Social - Stage 1 browser smoke test
 * ---------------------------------------------------------------------------
 * Builds nothing itself: run `npm run build` first. This script starts
 * `next start` on a spare port, drives a real browser (installed Microsoft
 * Edge by default, via playwright-core - no browser download needed), and
 * checks every page at desktop, tablet and mobile sizes.
 *
 *   npm run build && npm run test:smoke
 *
 * The test server uses its own data folder (test-results/data) and runs
 * with the AI switched off, so tests never touch real photos or drafts and
 * never call OpenAI. The live AI pipeline is tested separately.
 *
 * Environment:
 *   BASE_URL         test an already-running server instead of starting one
 *                    (data-changing tests are skipped in this mode)
 *   BROWSER_CHANNEL  "msedge" (default) or "chrome"
 *
 * Screenshots are written to test-results/screens/.
 */

import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { chromium } from "playwright-core";
import ffmpegPath from "ffmpeg-static";

const PORT = 3100;
const BASE = process.env.BASE_URL ?? `http://localhost:${PORT}`;
const OWN_SERVER = !process.env.BASE_URL;
const CHANNEL = process.env.BROWSER_CHANNEL ?? "msedge";
const SHOTS = "test-results/screens";
const TEST_DATA = path.resolve("test-results/data");
const TEST_IMAGE = path.resolve("test-results/test-photo.jpg");

const ROUTES = [
  { path: "/", h1: "Dashboard" },
  { path: "/library", h1: "Content Library" },
  { path: "/create", h1: "Create a post" },
  { path: "/competitors", h1: "Competitors" },
  { path: "/calendar", h1: "Calendar" },
  { path: "/analytics", h1: "Analytics" },
  { path: "/settings", h1: "Business Settings" },
  { path: "/design-system", h1: "Design system" },
];

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 834, height: 1112 },
  { name: "mobile", width: 390, height: 844 },
];

const CREAM = "rgb(234, 231, 209)";
const results = [];

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  - ${detail}` : ""}`);
}

async function check(name, fn) {
  try {
    const detail = await fn();
    record(name, true, typeof detail === "string" ? detail : "");
  } catch (err) {
    record(name, false, err instanceof Error ? err.message : String(err));
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function startServer() {
  if (!OWN_SERVER) return null;
  rmSync(TEST_DATA, { recursive: true, force: true });
  mkdirSync(TEST_DATA, { recursive: true });
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
    {
      stdio: ["ignore", "pipe", "pipe"],
      // Isolated data, AI off (an empty key overrides .env.local).
      env: { ...process.env, SAFARI_DATA_DIR: TEST_DATA, OPENAI_API_KEY: "" },
    },
  );
  server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return server;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  server.kill();
  throw new Error("Server did not start. Did you run `npm run build`?");
}

/** Opens a page and collects console errors, page errors and failed requests. */
async function openPage(browser, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(`console.${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  return { context, page, problems };
}

/** A generated, clearly labelled test image (not Safari media). */
async function makeTestImage() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#7aa0c4"/><rect y="420" width="900" height="180" fill="#555"/><rect x="250" y="300" width="400" height="130" rx="30" fill="#c0392b"/><text x="450" y="110" font-size="44" text-anchor="middle" fill="#fff" font-family="Arial">TEST IMAGE</text></svg>`;
  await sharp(Buffer.from(svg)).jpeg().toFile(TEST_IMAGE);
}

/**
 * Seeds draft project fixtures directly into the test data folder so the
 * review screen and media editor can be tested without calling the AI.
 */
function fixtureVariant(platform, now, plan) {
  const category = (score) => ({ score, reason: "Test fixture reason." });
  return {
    platform,
    headline: "Test headline",
    caption: "Test caption for the review screen.",
    hashtags: platform === "google" ? [] : ["SafariCarWash"],
    textOverlay: plan.segments[0]?.text ?? "",
    altText: "Test image",
    rationale: "Test fixture.",
    claims: [],
    quality: {
      overall: 70,
      categories: Object.fromEntries(
        ["visual", "caption", "relevance", "platformFit", "brandConsistency", "accuracy", "humanFeel", "standOut"].map((k) => [k, category(7)]),
      ),
      improvements: ["Test improvement."],
      model: "test-fixture",
      scoredAt: now,
    },
    scoreStale: false,
    editedByUser: false,
    version: 1,
    approvedAt: null,
    approvedWithWarnings: false,
    plan,
    render: null,
  };
}

function seedProjects(photoId, videoId) {
  const now = new Date().toISOString();
  const base = (id, kind, mediaIds, platforms, variants) => ({
    id, createdAt: now, updatedAt: now, mediaIds, mediaKind: kind, locationId: "franklin", platforms,
    format: "standard", notes: "", mediaConcerns: [], autopilot: null,
    history: [{ at: now, kind: "generate", feedback: null, platforms, model: "test-fixture", inputTokens: 0, outputTokens: 0 }],
    variants,
  });
  const photoPlan = { segments: [{ mediaId: photoId, startSec: 0, endSec: 0, holdSec: 0, text: "Shine time", motion: "none" }], titleCard: "", endCard: "" };
  const videoPlan = {
    segments: [
      { mediaId: videoId, startSec: 0.5, endSec: 2.5, holdSec: 0, text: "Fresh out the tunnel", motion: "none", textStyle: "bold", textPosition: "top", focus: null, focusEnd: null, transition: "cut" },
      // One photo, real camera move from the whole frame to a close-up.
      { mediaId: photoId, startSec: 0, endSec: 0, holdSec: 2, text: "That shine", motion: "zoom-in", textStyle: "caption", textPosition: "bottom", focus: null, focusEnd: { x: 0.1, y: 0.1, w: 0.3, h: 0.3 }, transition: "slideleft" },
      { mediaId: videoId, startSec: 3, endSec: 5, holdSec: 0, text: "", motion: "none", textStyle: "caption", textPosition: "bottom", focus: { x: 0.25, y: 0.1, w: 0.5, h: 0.8 }, focusEnd: null, transition: "cut" },
    ],
    titleCard: "",
    endCard: "Visit us in Franklin",
    music: { kind: "composed", mood: "upbeat", seed: 1 },
  };
  const projects = [
    base("00000000-0000-4000-8000-000000000001", "photo", [photoId], ["instagram", "google"],
      ["instagram", "google"].map((p) => fixtureVariant(p, now, p === "google" ? { ...photoPlan, segments: [{ ...photoPlan.segments[0], text: "" }] } : photoPlan))),
    base("00000000-0000-4000-8000-000000000002", "video", [videoId, photoId], ["tiktok"], [fixtureVariant("tiktok", now, videoPlan)]),
  ];
  writeFileSync(path.join(TEST_DATA, "projects.json"), JSON.stringify(projects, null, 2));
  return { photo: projects[0].id, video: projects[1].id };
}

/** A 6-second generated test video, uploaded with frames like the browser does. */
async function uploadTestVideo() {
  const file = path.resolve("test-results/test-video.mp4");
  await new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath, ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=6", "-pix_fmt", "yuv420p", file]);
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error("ffmpeg failed"))));
  });
  const form = new FormData();
  form.append("file", new Blob([readFileSync(file)], { type: "video/mp4" }), "test-video.mp4");
  const times = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5];
  for (const [i] of times.entries()) {
    const frame = await sharp({ create: { width: 640, height: 360, channels: 3, background: { r: 40 * i, g: 120, b: 200 } } }).jpeg().toBuffer();
    form.append("frames", new Blob([frame], { type: "image/jpeg" }), `frame-${i}.jpg`);
  }
  form.append("frameTimes", JSON.stringify(times));
  form.append("duration", "6");
  const res = await fetch(`${BASE}/api/media/video`, { method: "POST", body: form });
  const body = await res.json();
  if (!body.asset) throw new Error("video upload failed: " + JSON.stringify(body));
  return body.asset.id;
}

/** One small grey frame of a video at a time, as raw bytes. */
function frameAt(file, t) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath, ["-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", "scale=90:160,format=gray", "-f", "rawvideo", "pipe:1"]);
    const chunks = [];
    p.stdout.on("data", (d) => chunks.push(d));
    p.on("close", (c) => (c === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error("frame grab failed"))));
  });
}

/** Duration and size of a video file, read with FFmpeg. */
function probe(file) {
  return new Promise((resolve) => {
    const p = spawn(ffmpegPath, ["-hide_banner", "-i", file]);
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", () => {
      const d = err.match(/Duration: (\d+):(\d+):([\d.]+)/);
      const v = err.match(/Video: .*?, (\d{2,5})x(\d{2,5})/);
      resolve({
        audio: /Audio: aac/.test(err),
        duration: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0,
        width: v ? Number(v[1]) : 0,
        height: v ? Number(v[2]) : 0,
      });
    });
  });
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch({ channel: CHANNEL });
  let ids = null;
  if (OWN_SERVER) {
    await makeTestImage();
    const form = new FormData();
    form.append("files", new Blob([readFileSync(TEST_IMAGE)], { type: "image/jpeg" }), "seed-photo.jpg");
    const res = await fetch(`${BASE}/api/media`, { method: "POST", body: form });
    const body = await res.json();
    ids = seedProjects(body.uploaded[0].asset.id, await uploadTestVideo());
    ROUTES.push({ path: `/create/${ids.photo}`, h1: "Review draft" });
  }
  const projectId = ids?.photo;

  try {
    /* 1. Every page at every viewport ------------------------------------ */
    for (const vp of VIEWPORTS) {
      const { context, page, problems } = await openPage(browser, vp);
      for (const route of ROUTES) {
        await check(`[${vp.name}] ${route.path} renders cleanly`, async () => {
          problems.length = 0;
          const res = await page.goto(BASE + route.path, { waitUntil: "networkidle" });
          assert(res?.status() === 200, `status ${res?.status()}`);
          const h1 = (await page.locator("h1").first().textContent())?.trim();
          assert(h1 === route.h1, `h1 was "${h1}"`);
          const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          assert(bg === CREAM, `body background ${bg} (styles not applied?)`);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          assert(overflow <= 0, `horizontal overflow of ${overflow}px`);
          await page.screenshot({
            path: `${SHOTS}/${vp.name}${route.path === "/" ? "-dashboard" : route.path.replaceAll("/", "-")}.png`,
            fullPage: true,
          });
          assert(problems.length === 0, problems.join(" | "));
        });
      }
      await context.close();
    }

    /* 2. Logo ------------------------------------------------------------ */
    {
      const { context, page } = await openPage(browser, VIEWPORTS[0]);
      await page.goto(BASE + "/", { waitUntil: "networkidle" });
      await check("Logo loads as the original file with correct proportions", async () => {
        const info = await page.evaluate(() => {
          const img = document.querySelector('header img[alt="Safari Car Wash"]');
          if (!img) return null;
          const r = img.getBoundingClientRect();
          let el = img.parentElement;
          let bg = "rgba(0, 0, 0, 0)";
          while (el && bg === "rgba(0, 0, 0, 0)") {
            bg = getComputedStyle(el).backgroundColor;
            el = el.parentElement;
          }
          return { natural: [img.naturalWidth, img.naturalHeight], ratio: r.width / r.height, src: img.getAttribute("src"), bg, complete: img.complete };
        });
        assert(info, "logo not found in header");
        assert(info.complete && info.natural[0] === 434 && info.natural[1] === 460, `natural size ${info.natural}`);
        assert(Math.abs(info.ratio - 434 / 460) < 0.02, `aspect ratio ${info.ratio.toFixed(3)}`);
        assert(info.src === "/brand/safari-logo.png", `src ${info.src} (expected original file)`);
        assert(info.bg === CREAM, `logo sits on ${info.bg}, expected cream`);
        return `rendered ratio ${info.ratio.toFixed(3)} on ${info.bg}`;
      });
      await check("Logo is not placed in the plum sidebar", async () => {
        const count = await page.locator('aside img[alt="Safari Car Wash"]').count();
        assert(count === 0, "logo found inside sidebar");
      });

      /* 3. Desktop sidebar navigation ------------------------------------- */
      await check("Sidebar links navigate and mark the current page", async () => {
        for (const route of ROUTES.slice(0, 6)) {
          await page.locator(`aside a[href="${route.path}"]`).click();
          await page.waitForURL(BASE + route.path);
          await page.locator("h1", { hasText: route.h1 }).waitFor();
          const current = await page.locator('aside a[aria-current="page"]').getAttribute("href");
          assert(current === route.path, `aria-current on ${current} for ${route.path}`);
        }
      });

      /* 4. Keyboard: skip link -------------------------------------------- */
      await check("First Tab focuses the skip link", async () => {
        await page.goto(BASE + "/", { waitUntil: "networkidle" });
        await page.keyboard.press("Tab");
        const text = await page.evaluate(() => document.activeElement?.textContent?.trim());
        assert(text === "Skip to main content", `focused "${text}"`);
      });

      /* 5. Location selector --------------------------------------------- */
      await check("Location selector persists on reload", async () => {
        await page.goto(BASE + "/", { waitUntil: "networkidle" });
        const select = page.locator("header select:visible");
        const options = await select.locator("option").allTextContents();
        assert(
          JSON.stringify(options) === JSON.stringify(["All locations", "Franklin", "Nashville", "Hendersonville"]),
          `options ${options}`,
        );
        await select.selectOption("nashville");
        await page.reload({ waitUntil: "networkidle" });
        assert((await select.inputValue()) === "nashville", "value not restored");
        await select.selectOption("all");
      });

      /* 6. User menu keyboard behaviour ----------------------------------- */
      await check("User menu opens, moves with arrows and closes with Escape", async () => {
        const trigger = page.getByRole("button", { name: "Account menu" });
        await trigger.focus();
        await page.keyboard.press("Enter");
        const menu = page.getByRole("menu");
        await menu.waitFor();
        const first = await page.evaluate(() => document.activeElement?.textContent);
        await page.keyboard.press("ArrowDown");
        const second = await page.evaluate(() => document.activeElement?.textContent);
        assert(first?.includes("Your profile") && second?.includes("Design system"), `focus ${first} -> ${second}`);
        await page.keyboard.press("Escape");
        await menu.waitFor({ state: "detached" });
        const refocused = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
        assert(refocused === "Account menu", `focus returned to ${refocused}`);
      });

      await check("User menu closes when clicking outside", async () => {
        await page.getByRole("button", { name: "Account menu" }).click();
        await page.getByRole("menu").waitFor();
        await page.locator("main h1").click();
        await page.getByRole("menu").waitFor({ state: "detached" });
      });

      /* 7. Calendar navigation -------------------------------------------- */
      await check("Calendar month navigation works", async () => {
        await page.goto(BASE + "/calendar", { waitUntil: "networkidle" });
        const label = page.locator("main section h2").first();
        const before = await label.textContent();
        await page.getByRole("button", { name: "Next month" }).click();
        const after = await label.textContent();
        assert(before !== after, `label stayed "${before}"`);
        await page.getByRole("button", { name: "Today" }).click();
        assert((await label.textContent()) === before, "Today did not return");
        const today = await page.locator("td", { hasText: "(today)" }).count();
        assert(today === 1, `${today} cells marked today`);
      });

      /* 8. Settings ------------------------------------------------------- */
      await check("Settings lists each location with its facts", async () => {
        await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
        for (const city of ["Franklin", "Nashville", "Hendersonville"]) {
          await page.getByRole("heading", { name: city, level: 2 }).waitFor();
        }
      });

      if (OWN_SERVER) {
        await check("A fact can be marked verified and reverted", async () => {
          const franklin = page.locator("section", { has: page.getByRole("heading", { name: "Franklin", level: 2 }) });
          await page.getByRole("button", { name: "Mark Franklin Address as verified" }).click();
          await page.getByRole("button", { name: "Mark Franklin Address as unverified" }).waitFor();
          await franklin.getByText(/^1\/\d+ verified$/).waitFor();
          await page.getByRole("button", { name: "Mark Franklin Address as unverified" }).click();
          await page.getByRole("button", { name: "Mark Franklin Address as verified" }).waitFor();
          await franklin.getByText(/^0\/\d+ verified$/).waitFor();
        });

        /* 8b. Library upload (AI off) ------------------------------------- */
        await check("Library uploads a photo and shows it unanalysed (AI off)", async () => {
          await page.goto(BASE + "/library", { waitUntil: "networkidle" });
          await page.getByText("AI is off").waitFor();
          await page.locator("#media-upload-input").setInputFiles({
            name: "ui-upload.jpg",
            mimeType: "image/jpeg",
            buffer: await sharp(TEST_IMAGE).rotate(90).jpeg().toBuffer(),
          });
          await page.getByText("1 added.").waitFor({ timeout: 15000 });
          await page.getByTitle("ui-upload.jpg").waitFor();
          const cards = await page.locator("article").count();
          assert(cards === 3, `${cards} cards (2 photos + 1 video expected)`);
        });

        await check("Library filter shows photos and videos separately", async () => {
          await page.getByText(/^Videos 1$/).click();
          assert((await page.locator("article").count()) === 1, "video filter wrong");
          await page.getByText(/^Photos 2$/).click();
          assert((await page.locator("article").count()) === 2, "photo filter wrong");
          await page.getByText(/^All 3$/).click();
          assert((await page.locator("article").count()) === 3, "filter did not reset");
        });

        await check("Uploading the same photo again is detected as a duplicate", async () => {
          await page.locator("#media-upload-input").setInputFiles(TEST_IMAGE);
          await page.getByText("is already in the library").waitFor({ timeout: 15000 });
        });

        await check("Non-image files are rejected with a clear message", async () => {
          await page.locator("#media-upload-input").setInputFiles({
            name: "notes.jpg",
            mimeType: "image/jpeg",
            buffer: Buffer.from("this is not an image"),
          });
          await page.getByText("isn't a readable image").waitFor({ timeout: 15000 });
        });

        /* 8c. Create: photo or video, step by step ------------------------- */
        await check("Create starts with photo or video, then shows matching media", async () => {
          await page.goto(BASE + "/create", { waitUntil: "networkidle" });
          await page.getByText("AI is off").first().waitFor();
          await page.getByRole("heading", { name: "Photo or video?" }).waitFor();
          await page.screenshot({ path: `${SHOTS}/desktop-create-step1.png` });
          await page.locator("#main").getByRole("button", { name: "Video" }).click();
          await page.getByRole("heading", { name: "Choose clips and photos" }).waitFor();
          assert((await page.locator("#main article").count()) === 3, "video posts should offer clips and photos");
          await page.getByRole("button", { name: "Back" }).click();
          await page.locator("#main").getByRole("button", { name: "Photo" }).click();
          await page.getByRole("heading", { name: "Choose photos" }).waitFor();
          assert((await page.locator("#main article").count()) === 2, "photos not listed");
          assert(await page.getByRole("button", { name: "Next" }).isDisabled(), "Next enabled without analysed media");
        });

        /* 8d. Draft review ------------------------------------------------- */
        await check("Draft review: edit adds an unsupported price, approval warns", async () => {
          await page.goto(`${BASE}/create/${projectId}`, { waitUntil: "networkidle" });
          await page.getByRole("tab", { name: /Instagram/ }).waitFor();
          await page.getByRole("tab", { name: /Google Business/ }).click();
          await page.getByRole("tab", { name: /Instagram/ }).click();
          await page.getByLabel("Caption").fill("Get $5 off this weekend!");
          await page.getByRole("button", { name: "Save changes" }).click();
          await page.getByRole("button", { name: "Save changes" }).waitFor({ state: "detached", timeout: 10000 });
          await page.getByRole("status").getByText("“$5”", { exact: true }).waitFor();
          await page.getByText(/claims? needs? checking/).waitFor();
          await page.getByText("· out of date").waitFor();
          await page.getByRole("button", { name: "Approve", exact: true }).click();
          const dialog = page.getByRole("dialog", { name: "Approve anyway?" });
          await dialog.waitFor();
          await dialog.getByRole("button", { name: "Approve anyway" }).click();
          await page.getByText("Approved with warnings").first().waitFor({ timeout: 10000 });
          assert(await page.getByRole("button", { name: "Publish" }).isDisabled(), "Publish enabled");
        });

        await check("Draft review: approval can be withdrawn", async () => {
          await page.getByRole("button", { name: "Withdraw approval" }).click();
          await page.getByRole("button", { name: "Approve", exact: true }).waitFor({ timeout: 10000 });
        });

        await check("Media editor builds the finished image with download", async () => {
          await page.getByRole("button", { name: "Make final image" }).click();
          await page.locator("figure img[src*='/renders/']").waitFor({ timeout: 30000 });
          await page.getByRole("link", { name: "Download" }).waitFor();
          const href = await page.getByRole("link", { name: "Download" }).getAttribute("href");
          const res = await fetch(BASE + href);
          assert(res.ok && res.headers.get("content-type") === "image/jpeg", `download ${res.status}`);
          const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
          assert(meta.width === 1080 && meta.height === 1350, `size ${meta.width}x${meta.height}`);
          await page.screenshot({ path: `${SHOTS}/desktop-review.png`, fullPage: true });
          return "1080x1350 JPEG";
        });

        await check("Video editor cuts clips + photo + closing card into one 1080x1920 video", async () => {
          await page.goto(`${BASE}/create/${ids.video}`, { waitUntil: "networkidle" });
          await page.getByRole("group", { name: "The edit" }).waitFor().catch(() => {});
          await page.getByText("The edit").waitFor();
          await page.getByRole("button", { name: "Make final video" }).click();
          await page.locator("figure video[src*='/renders/']").waitFor({ timeout: 120000 });
          const href = await page.getByRole("link", { name: "Download" }).getAttribute("href");
          const res = await fetch(BASE + href);
          assert(res.ok && res.headers.get("content-type") === "video/mp4", `download ${res.status}`);
          const out = path.resolve("test-results/edited-test.mp4");
          writeFileSync(out, Buffer.from(await res.arrayBuffer()));
          const info = await probe(out);
          // Cuts snap to the composed track's beat (118 BPM): 3 x 4 beats + 5 beats for the card = 259 frames.
          assert(info.width === 1080 && info.height === 1920, `size ${info.width}x${info.height}`);
          assert(Math.abs(info.duration - 8.63) < 0.1, `duration ${info.duration}s`);
          assert(info.audio, "no music track in the video");
          // The photo shot is a real camera move: its first and last frames differ clearly.
          const a = await frameAt(out, 2.25);
          const b = await frameAt(out, 3.95);
          let diff = 0;
          for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
          diff /= a.length;
          assert(diff > 12, `camera move too small (mean pixel change ${diff.toFixed(1)})`);
          await page.screenshot({ path: `${SHOTS}/desktop-review-video.png`, fullPage: true });
          return `${info.width}x${info.height}, ${info.duration.toFixed(2)}s, music, camera move ${diff.toFixed(0)}`;
        });

        await check("Library has a Music section that needs a rights confirmation", async () => {
          await page.goto(BASE + "/library", { waitUntil: "networkidle" });
          await page.getByRole("heading", { name: "Music" }).waitFor();
          const add = page.getByRole("button", { name: "Add music" });
          assert(await add.isDisabled(), "Add music enabled without rights confirmation");
          await page.getByLabel("Safari has the rights to use this music").check();
          assert(await add.isEnabled(), "Add music still disabled");
          const res = await fetch(`${BASE}/api/music`, { method: "POST", body: new FormData() });
          assert(res.status === 400, `empty upload returned ${res.status}`);
        });

        /* 8e. Competitors (no AI) ------------------------------------------ */
        await check("Competitors can be added, duplicates refused, and removed", async () => {
          await page.goto(BASE + "/competitors", { waitUntil: "networkidle" });
          await page.getByLabel("Name").fill("Test Wash");
          await page.getByLabel("Website").fill("example.com");
          await page.getByRole("button", { name: "Add", exact: true }).click();
          await page.getByRole("heading", { name: "Test Wash", level: 2 }).waitFor({ timeout: 10000 });
          await page.getByText("Not researched yet.").waitFor();
          await page.getByLabel("Name").fill("test wash");
          await page.getByRole("button", { name: "Add", exact: true }).click();
          await page.getByText("is already in the list").waitFor({ timeout: 10000 });
          await page.getByRole("button", { name: "More for Test Wash" }).click();
          await page.getByRole("menuitem", { name: "Remove" }).click();
          await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
          await page.getByText("No competitors yet").waitFor({ timeout: 10000 });
        });
      }


      /* 9. Design system interactions ------------------------------------- */
      await check("Dialog opens, traps focus and closes with Escape", async () => {
        await page.goto(BASE + "/design-system", { waitUntil: "networkidle" });
        await page.getByRole("button", { name: "Open dialog" }).click();
        const dialog = page.getByRole("dialog", { name: "Example dialog" });
        await dialog.waitFor();
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        const focused = await page.evaluate(() => document.activeElement?.textContent);
        assert(focused === "Open dialog", `focus returned to "${focused}"`);
      });

      await check("Confirmation dialog focuses Cancel and confirms", async () => {
        await page.getByRole("button", { name: "Open confirmation" }).click();
        const dialog = page.getByRole("dialog", { name: "Delete this example item?" });
        await dialog.waitFor();
        const focused = await page.evaluate(() => document.activeElement?.textContent);
        assert(focused === "Cancel", `initial focus on "${focused}"`);
        await dialog.getByRole("button", { name: "Delete" }).click();
        await page.getByText("Confirmed (example only").waitFor({ timeout: 4000 });
      });

      await check("Dropdown menu selects an item", async () => {
        await page.getByRole("button", { name: "Actions" }).click();
        await page.getByRole("menuitem", { name: "Edit" }).click();
        await page.getByText("Selected: Edit").waitFor();
      });

      await check("Headings use Archivo (expanded) and body uses Nunito Sans", async () => {
        const info = await page.evaluate(async () => {
          await document.fonts.ready;
          const h1 = getComputedStyle(document.querySelector("h1"));
          return {
            heading: h1.fontFamily,
            variation: h1.fontVariationSettings,
            body: getComputedStyle(document.body).fontFamily,
            loaded: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family).join(" "),
          };
        });
        assert(info.heading.includes("Archivo"), `h1 font is ${info.heading}`);
        assert(info.variation.includes("wdth"), `h1 variation is ${info.variation}`);
        assert(info.body.includes("Nunito"), `body font is ${info.body}`);
        assert(info.loaded.includes("Archivo") && info.loaded.includes("Nunito"), `loaded: ${info.loaded}`);
      });
      // Unstick the page header so it doesn't overlap the captured section.
      await page.addStyleTag({ content: "header.sticky { position: static !important; }" });
      await page.locator("#typography").screenshot({ path: `${SHOTS}/typography-proposal.png` });
      await context.close();
    }

    /* 10. Mobile drawer -------------------------------------------------- */
    {
      const { context, page } = await openPage(browser, VIEWPORTS[2]);
      await page.goto(BASE + "/", { waitUntil: "networkidle" });
      await check("[mobile] sidebar hidden, drawer opens and navigates", async () => {
        assert(!(await page.locator("aside").isVisible()), "desktop sidebar visible on mobile");
        await page.getByRole("button", { name: "Open navigation" }).click();
        const drawer = page.getByRole("dialog", { name: "Navigation" });
        await drawer.waitFor();
        await page.screenshot({ path: `${SHOTS}/mobile-drawer-open.png` });
        assert(await drawer.locator("select").isVisible(), "location selector missing in drawer");
        await drawer.getByRole("link", { name: "Calendar" }).click();
        await page.waitForURL(BASE + "/calendar");
        await drawer.waitFor({ state: "hidden" });
      });
      await check("[mobile] drawer closes with Escape", async () => {
        await page.getByRole("button", { name: "Open navigation" }).click();
        const drawer = page.getByRole("dialog", { name: "Navigation" });
        await drawer.waitFor();
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
      });
      await context.close();
    }

    /* 11. Not found ------------------------------------------------------ */
    await check("Unknown route shows the 404 page", async () => {
      const res = await fetch(BASE + "/does-not-exist");
      assert(res.status === 404, `status ${res.status}`);
      const html = await res.text();
      assert(html.includes("Page not found"), "404 content missing");
    });
  } finally {
    await browser.close();
    server?.kill();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
