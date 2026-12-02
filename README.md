# Safari Social

Social media workspace for Safari Car Wash, built by Catilist.

**Current status: Stage 1 plus a local AI content workflow.**

- Photos and videos can be uploaded and analysed by AI. Music tracks can be uploaded.
- Per-platform drafts are written and edited by AI (multi-shot videos with music, carousels, optional AI shots), then edited, redone with feedback, scored and approved.
- Finished, edited media can be downloaded.
- Competitors can be researched on the public web.
- Scheduling, publishing, analytics and user accounts are not built yet.

## AI content workflow

1. **Upload** photos (JPEG, PNG or WebP, up to 20 MB) or videos (MP4, MOV or WebM, up to 250 MB).
   - Originals are kept untouched.
   - Photo display copies are auto-rotated and have metadata such as GPS location stripped.
   - For videos, the browser takes 6 still frames, which are used for the thumbnail and for AI analysis.
   - Exact duplicates are detected.
2. **Analyse:** the AI describes the media and flags people (for consent), legible licence plates and quality problems.
3. **Create** a post, step by step:
   - Choose photo or video.
   - Choose the media. Video posts can mix several clips and photos (up to 8).
   - Choose the location and platforms. Google Business is photo-only.
   - Choose a style.
   - The AI writes one version per platform: caption, hashtags and an **edit plan**. A separate AI pass scores each version (eight categories, out of 100, including "human feel" and "stands out") and checks every claim.
4. **The AI edits.** The app builds the finished files by following the AI's edit plan:
   - **Several shots from one photo:** the analysis marks interesting regions, and the editor frames wide shots, close-ups and real camera moves (push-in, pull-out, pan) between them, rendered frame by frame so motion is smooth.
   - **Video:** clips are trimmed and reframed, photos get camera moves, the hook pops in word by word and other lines slide in. Each cut uses a chosen transition (mostly hard cuts, some swipes) and lands on the music's beat. Output is a vertical 1080×1920 MP4 with music.
   - **Photo:** a carousel. The AI orders the slides, can add detail crops of the same photo as extra slides, writes the hook and captions, and can add a branded closing slide.
   - Every file carries the Safari logo on its cream badge. Files are downloadable.
   - Low-resolution uploads are flagged (they look blurry when posted) and get extra sharpening.
5. **AI shots (optional, on by default):** the AI can create up to 2 extra photos per draft (4 per post), such as foam, paint or wheel close-ups, often matched to a real photo's car and colours. Rules:
   - Real media stays the core: at least 40% of every post, and Google posts use real photos only.
   - No signage, logos, text, number plates or identifiable people in AI shots; they're never presented as a Safari location, employee or customer.
   - AI shots are marked "AI shot" in the Library and the editor, and the review screen reminds you to turn on the platform's AI-content label.
   - OpenAI's video model (Sora) was shut down in September 2026, so AI shots are stills that the editor animates.
6. **Music:** each video gets an **original track composed by the app** (upbeat, chill, hype or warm; drums, bass, chords and a hook, synthesised in code), so there are no licences or copyright claims. You can also upload your own licensed tracks in the Library (the app detects their tempo) or choose no music.
7. **Auto-improve** (on by default) runs on its own:
   - It researches competitors first if fewer than two have been researched.
   - Then, per platform: build the finished media; a critic using the flagship model judges the finished frames (including notes on the edit itself); if the score is under the target, the flagship planner re-edits (new framings, order, pacing, transitions, music, AI shots) at high reasoning effort; repeat. A round that only changes words is rejected and redone.
   - If the critic says the uploaded media is the limit (low resolution, too few shots), the panel says so and suggests adding media.
   - It stops at the target score (default 85) or after 3 rounds, and keeps the best version.
   - You can watch progress and stop it at any time. It never approves or publishes.
8. **Review:** edit captions, snippet text and music, redo with feedback, re-score and approve. **Nothing is ever published.** Publish and Schedule arrive in Stage 6.

## Competitors

- **Find nearby** lists real car washes near Safari's locations.
- **Research** uses OpenAI web search to summarise a competitor's public offerings, social presence, content themes, strengths and gaps, plus ideas for Safari, with sources. Numbers such as follower counts are only reported when a source shows them.
- Researched themes and gaps are given to the post writer, so Safari's posts stand out. Competitors are never named in posts.

**Accuracy safeguards**

- The AI only receives facts marked **verified** in Business Settings. With none verified, it does not mention services, prices or hours.
- Every draft and every edit is checked automatically for prices, percentages, phone numbers, opening times and promotion wording. Anything not in a verified fact is flagged.
- A version with unsupported claims can only be approved after explicitly confirming the warning, and it is recorded as "approved with warnings".

**Configuration** (`.env.local`, git-ignored):

| Variable | Default | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | (none) | Required for AI features |
| `OPENAI_VISION_MODEL` | `gpt-6.1-terra` | Photo analysis |
| `OPENAI_TEXT_MODEL` | `gpt-6.2-sol` | First drafts, quality review, competitor research |
| `OPENAI_PLANNER_MODEL` | `gpt-6.2-astra` | Auto-improve: critic and planner ("bigger brain") |
| `OPENAI_IMAGE_MODEL` | `gpt-image-2.6-flare` | AI shots |
| `AI_SHOTS_PER_REQUEST` | `2` | AI shots per draft or re-edit |
| `AI_SHOTS_PER_POST` | `4` | AI shots per post in total |
| `AI_SHOT_QUALITY` | `medium` | `low`, `medium` or `high` (cost vs detail) |
| `AUTOPILOT_TARGET_SCORE` | `85` | Auto-improve stops once a version reaches this score |
| `AUTOPILOT_MAX_ROUNDS` | `3` | Maximum edit-review rounds per platform |
| `FFMPEG_PATH` | bundled `ffmpeg-static` | Video editing |

Each draft records the tokens it used in its project data.

**Local only:** there is no sign-in yet, so every API route refuses requests that don't come from this computer. Photos, drafts and fact verifications are stored in `data/`, which is git-ignored. A database and cloud storage replace this in Stage 2.

## Running locally

Requires Node.js 22+.

```bash
npm install
npm run dev          # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build (also validates prerendering) |
| `npm run start` | Serve the production build |
| `npm run typecheck` | Generate Next.js route types, then run TypeScript |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm run test:smoke` | Browser smoke test against the production build (run `npm run build` first) |

The smoke test drives the installed Microsoft Edge through `playwright-core`, so no browser download is needed. Set `BROWSER_CHANNEL=chrome` to use Chrome instead. It visits every page at desktop, tablet and mobile sizes, and checks for console errors and horizontal overflow. It exercises the navigation, menus, dialogs, location selector, uploads, fact verification and draft review. It uses its own data folder (`test-results/data`) with the AI switched off, so it never touches real data or calls OpenAI. Screenshots are saved to `test-results/screens/`.

## Pages

| Route | Page |
|---|---|
| `/` | Dashboard |
| `/library` | Content Library |
| `/create` | Create Content |
| `/calendar` | Calendar |
| `/analytics` | Analytics |
| `/settings` | Business Settings |
| `/design-system` | Internal design-system preview (for Catilist review) |

## Project structure

```
public/brand/safari-logo.png   Official logo, byte-for-byte original (434 × 460, not transparent)
src/app/globals.css            Design tokens: the single source of colour, radius, shadow and font tokens
src/styles/fonts.ts            Body font and the heading-font candidates awaiting approval
src/app/(app)/                 Pages inside the application shell
src/app/design-system/         Internal component preview
src/components/ui/             Reusable UI components (Button, Field, Card, Badge, Dialog, …)
src/components/layout/         Shell: top bar, sidebar, mobile drawer, logo, menus
src/config/navigation.ts       Sidebar sections
src/data/business.ts           Website-sourced Safari information, all marked unverified
src/lib/                       Small utilities (class names, location selection)
scripts/smoke-test.mjs         Browser smoke test
```

## Design rules worth knowing

- **Use tokens, not hex values.** Components use utilities such as `bg-canvas`, `text-ink` and `bg-orange-500`. Tailwind's default palette is switched off, so only approved colours exist.
- **Contrast.** Primary (orange) buttons use plum text, because white on orange fails WCAG. Teal text uses `teal-700`, and solid teal buttons use `teal-600`.
- **Logo.** Use it only on cream or white. Never place it on the plum sidebar, and never stretch, recolour or enlarge it beyond its native size.
- **Business facts.** Everything in `src/data/business.ts` came from the public website and is labelled *Unverified — awaiting Safari confirmation*. It must not be treated as approved content.

## Typography

- **Headings:** Archivo Extra Bold at an expanded width (`"wdth" 118`), via the `font-display` utility. Catilist approved it (Option A). Use it only for titles and short display text.
- **Everything else:** Nunito Sans (`font-sans`, the default).

Both fonts are defined in `src/styles/fonts.ts`, and the width setting lives on the `font-display` token in `globals.css`.

## Secrets

`.env*` files are git-ignored. Keep keys in `.env.local` only. Never paste them into code, chat or commits. Restart the server after changing it.
