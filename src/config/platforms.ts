import type { ContentFormatId, MediaKind, PlatformId } from "@/lib/types";

/*
 * Platform writing guidance used by the AI and the review screen.
 *
 * Character limits are the platforms' published caption limits as understood
 * at the time of writing. They are shown as warnings, not enforced, and must
 * be re-verified against each platform's API when publishing is built
 * (Stage 6).
 */

export interface PlatformConfig {
  id: PlatformId;
  label: string;
  captionLimit: number;
  /** Recommended hashtag range for the AI. */
  hashtags: { min: number; max: number };
  guidance: string;
  /** Extra guidance when the post is a video. */
  videoGuidance: string;
  supports: MediaKind[];
  /** Output size of the finished media, in pixels. */
  output: Partial<Record<MediaKind, { width: number; height: number }>>;
}

export const platforms: PlatformConfig[] = [
  {
    id: "instagram",
    label: "Instagram",
    captionLimit: 2200,
    hashtags: { min: 3, max: 5 },
    guidance:
      "Visual-first. Open with a short hook in the first line (it shows before 'more'). 1-3 short paragraphs, a light call to action, hashtags at the end.",
    videoGuidance: "This is an Instagram Reel: keep the caption short; the on-screen text carries the hook.",
    supports: ["photo", "video"],
    output: { photo: { width: 1080, height: 1350 }, video: { width: 1080, height: 1920 } },
  },
  {
    id: "facebook",
    label: "Facebook",
    captionLimit: 63206,
    hashtags: { min: 0, max: 2 },
    guidance:
      "Conversational and community-focused for local customers. 1-3 sentences. Hashtags optional and few.",
    videoGuidance: "This is a Facebook video post.",
    supports: ["photo", "video"],
    output: { photo: { width: 1080, height: 1350 }, video: { width: 1080, height: 1920 } },
  },
  {
    id: "tiktok",
    label: "TikTok",
    captionLimit: 4000,
    hashtags: { min: 2, max: 4 },
    guidance:
      "Short, energetic and casual. One punchy line plus hashtags. With photos this is a TikTok photo post.",
    videoGuidance: "This is a short TikTok video: one punchy line; on-screen text should hook in the first seconds.",
    supports: ["photo", "video"],
    output: { photo: { width: 1080, height: 1920 }, video: { width: 1080, height: 1920 } },
  },
  {
    id: "google",
    label: "Google Business",
    captionLimit: 1500,
    hashtags: { min: 0, max: 0 },
    guidance:
      "Informative local update for people searching for a car wash nearby. Plain, clear sentences. No hashtags and no emojis.",
    videoGuidance: "",
    supports: ["photo"],
    output: { photo: { width: 1200, height: 900 } },
  },
];

export function getPlatform(id: PlatformId): PlatformConfig {
  const p = platforms.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown platform ${id}`);
  return p;
}

export function platformsFor(kind: MediaKind): PlatformConfig[] {
  return platforms.filter((p) => p.supports.includes(kind));
}

export interface ContentFormatConfig {
  id: ContentFormatId;
  label: string;
  /** Extra instruction for the AI. */
  guidance: string;
}

export const contentFormats: ContentFormatConfig[] = [
  {
    id: "standard",
    label: "Standard",
    guidance: "Describe what the media shows and why it matters to a local driver.",
  },
  {
    id: "promotional",
    label: "Promotional",
    guidance:
      "Encourage a visit to the selected location. Do NOT mention any offer, discount, price or deal unless it is a verified fact.",
  },
  {
    id: "educational",
    label: "Car-care tip",
    guidance:
      "Share one practical, widely accepted car-care tip related to what the media shows. Do not present tips as Safari service claims.",
  },
  {
    id: "behind-the-scenes",
    label: "Behind the scenes",
    guidance:
      "Give a behind-the-scenes feel based only on what is visible. Never name or invent staff.",
  },
  {
    id: "customer-focused",
    label: "Customer focused",
    guidance:
      "Focus on how a clean car feels for the customer. Never invent customer quotes, reviews or testimonials.",
  },
];

export function getFormat(id: ContentFormatId): ContentFormatConfig {
  const f = contentFormats.find((x) => x.id === id);
  if (!f) throw new Error(`Unknown format ${id}`);
  return f;
}

/** Upload limits shown in the UI and enforced on the server. */
export const MEDIA_LIMITS = {
  photoMaxBytes: 20 * 1024 * 1024,
  videoMaxBytes: 250 * 1024 * 1024,
  maxPhotosPerPost: 10,
  /** Still frames taken from each video for AI analysis. */
  videoFrames: 6,
  /** Longest finished video the editor will cut. */
  maxVideoSec: 45,
  /** Snippets per post. */
  maxSegments: 10,
  /** Clips and photos that can go into one video post. */
  maxVideoInputs: 8,
};
