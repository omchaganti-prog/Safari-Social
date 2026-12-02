import {
  CircleAlert,
  CircleCheck,
  Clock,
  FlaskConical,
  Info,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone =
  | "neutral"
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-plum-50 text-plum-600 ring-plum-200",
  brand: "bg-orange-50 text-orange-800 ring-orange-200",
  success: "bg-teal-50 text-teal-800 ring-teal-200",
  warning: "bg-warning-50 text-warning-800 ring-warning-100",
  danger: "bg-danger-50 text-danger-700 ring-danger-100",
  info: "bg-cream-200 text-plum-500 ring-cream-600",
};

const defaultIcons: Partial<Record<BadgeTone, ReactNode>> = {
  success: <CircleCheck aria-hidden className="size-3.5" />,
  warning: <TriangleAlert aria-hidden className="size-3.5" />,
  danger: <CircleAlert aria-hidden className="size-3.5" />,
  info: <Info aria-hidden className="size-3.5" />,
};

interface BadgeProps {
  tone?: BadgeTone;
  /** Pass `null` to hide the default icon for the tone. */
  icon?: ReactNode | null;
  className?: string;
  children: ReactNode;
}

/**
 * A small status label. Always pairs colour with text (and usually an icon)
 * so meaning never depends on colour alone.
 */
export function Badge({ tone = "neutral", icon, className, children }: BadgeProps) {
  const shownIcon = icon === null ? null : (icon ?? defaultIcons[tone]);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-semibold ring-1 ring-inset",
        tones[tone],
        className,
      )}
    >
      {shownIcon}
      {children}
    </span>
  );
}

/* ---- Product-specific status labels -------------------------------------- */

/** Marks any example content that is not real Safari data. */
export function DemoDataBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border border-dashed border-plum-400 bg-surface px-2 py-0.5 text-xs font-semibold text-plum-500",
        className,
      )}
    >
      <FlaskConical aria-hidden className="size-3.5" />
      Demo data
    </span>
  );
}

/** Marks business information not yet confirmed by Safari. */
export function UnverifiedBadge({ className }: { className?: string }) {
  return (
    <Badge tone="warning" className={className}>
      Unverified — awaiting Safari confirmation
    </Badge>
  );
}

/** Marks a feature or section that arrives in a later development stage. */
export function PlannedBadge({
  stage,
  className,
}: {
  stage?: number;
  className?: string;
}) {
  return (
    <Badge
      tone="neutral"
      icon={<Clock aria-hidden className="size-3.5" />}
      className={className}
    >
      {stage ? `Planned · Stage ${stage}` : "Planned"}
    </Badge>
  );
}
