import Image from "next/image";
import { cn } from "@/lib/cn";

/** Intrinsic size of public/brand/safari-logo.png. Do not change unless the file changes. */
const LOGO_WIDTH = 434;
const LOGO_HEIGHT = 460;

interface SafariLogoProps {
  /** Rendered height in pixels; width follows the original aspect ratio. */
  height?: number;
  className?: string;
  preload?: boolean;
}

/**
 * The official Safari Car Wash logo, used exactly as supplied.
 *
 * Usage rules:
 *  - Only place on cream (`bg-canvas`, #EAE7D1) or white surfaces: the logo's
 *    cream background is part of the image and is not transparent.
 *  - Never place on the plum sidebar or other dark surfaces.
 *  - Never stretch, recolour or crop. Keep it at or below its native
 *    434 × 460 px size.
 *  - Served unoptimised so the original file is delivered byte-for-byte.
 */
export function SafariLogo({ height = 44, className, preload }: SafariLogoProps) {
  const safeHeight = Math.min(height, LOGO_HEIGHT);
  const width = Math.round((safeHeight * LOGO_WIDTH) / LOGO_HEIGHT);
  return (
    <Image
      src="/brand/safari-logo.png"
      alt="Safari Car Wash"
      width={width}
      height={safeHeight}
      unoptimized
      preload={preload}
      className={cn("shrink-0", className)}
    />
  );
}
