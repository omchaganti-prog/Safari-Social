import { getPlatform } from "@/config/platforms";
import { SafariLogo } from "@/components/layout/Logo";
import { mediaUrl } from "@/lib/api";
import type { MediaKind, PlatformId } from "@/lib/types";

/**
 * A simplified preview of the post (not a replica of any platform's UI).
 * Shows the finished, edited media when it exists, otherwise the original.
 */
export function PostPreview({
  platform,
  mediaKind,
  mediaIds,
  rendered,
  headline,
  caption,
  hashtags,
  textOverlay,
  altText,
}: {
  platform: PlatformId;
  mediaKind: MediaKind;
  mediaIds: string[];
  /** URLs of finished files and their size, when available. */
  rendered: { urls: string[]; width: number; height: number } | null;
  headline: string;
  caption: string;
  hashtags: string[];
  textOverlay: string;
  altText: string;
}) {
  const p = getPlatform(platform);
  const tags = hashtags.map((h) => `#${h}`).join(" ");
  const isVideo = mediaKind === "video";
  const ratio = rendered ? `${rendered.width} / ${rendered.height}` : isVideo ? "9 / 16" : "1 / 1";

  return (
    <figure className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <SafariLogo height={28} />
        <p className="text-sm font-bold text-ink">
          Safari Car Wash <span className="font-normal text-ink-muted">· {p.label}</span>
        </p>
      </div>
      <div className={isVideo ? "relative bg-plum-900" : "relative animate-pulse bg-cream-300 [&:has(img[data-loaded])]:animate-none"} style={{ aspectRatio: ratio }}>
        {isVideo ? (
          <video
            key={rendered?.urls[0] ?? "original"}
            src={rendered?.urls[0] ?? mediaUrl(mediaIds[0], "original")}
            poster={rendered ? undefined : mediaUrl(mediaIds[0], "display")}
            controls
            muted
            playsInline
            preload="metadata"
            aria-label={altText}
            className="absolute inset-0 size-full object-contain"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- served by our own API
          <img
            src={rendered?.urls[0] ?? mediaUrl(mediaIds[0], "display")}
            alt={altText}
            onLoad={(e) => e.currentTarget.setAttribute("data-loaded", "")}
            className="absolute inset-0 size-full object-cover"
          />
        )}
        {/* Text is baked into finished media; only draw it on the original. */}
        {!rendered && textOverlay && (
          <span className="pointer-events-none absolute inset-x-4 top-4 rounded-md bg-plum-500/85 px-3 py-2 text-center font-display text-lg font-extrabold text-cream-100">
            {textOverlay}
          </span>
        )}
        {mediaIds.length > 1 && (
          <span className="absolute right-3 bottom-3 rounded-full bg-plum-500/80 px-2 py-0.5 text-xs font-bold text-cream-100 tabular">
            1/{mediaIds.length}
          </span>
        )}
      </div>
      <figcaption className="px-3 py-3 text-sm text-ink">
        {headline && platform === "google" && <p className="mb-1 font-bold">{headline}</p>}
        <p className="whitespace-pre-line">{caption}</p>
        {tags && <p className="mt-2 font-semibold text-teal-700">{tags}</p>}
      </figcaption>
    </figure>
  );
}
