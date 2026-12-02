import {
  CircleAlert,
  CircleCheck,
  Info,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

/* ---- Empty state ----------------------------------------------------------- */

interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Primary and/or secondary actions. */
  actions?: ReactNode;
  /** Small status label shown above the title, e.g. a PlannedBadge. */
  badge?: ReactNode;
  /** `compact` fits inside cards; `page` fills a main content area. */
  size?: "compact" | "page";
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  actions,
  badge,
  size = "page",
  className,
}: EmptyStateProps) {
  const isPage = size === "page";
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        isPage
          ? "rounded-lg border border-dashed border-cream-700 bg-cream-100 px-6 py-14"
          : "px-4 py-8",
        className,
      )}
    >
      {icon && (
        <span
          className={cn(
            "mb-4 flex items-center justify-center rounded-full bg-cream-400 text-plum-500",
            isPage ? "size-14 [&>svg]:size-7" : "size-10 [&>svg]:size-5",
          )}
          aria-hidden
        >
          {icon}
        </span>
      )}
      {badge && <div className="mb-3">{badge}</div>}
      <p className={cn("font-bold text-ink", isPage ? "text-lg" : "text-base")}>
        {title}
      </p>
      {description && (
        <div
          className={cn(
            "mt-1.5 max-w-md text-ink-muted",
            isPage ? "text-base" : "text-sm",
          )}
        >
          {description}
        </div>
      )}
      {actions && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}

/* ---- Loading --------------------------------------------------------------- */

export function LoadingState({
  label = "Loading…",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center justify-center gap-3 px-4 py-10 text-sm font-medium text-ink-muted",
        className,
      )}
    >
      <Spinner className="size-5 text-teal-600" />
      {label}
    </div>
  );
}

/** Placeholder block shown while content loads. Decorative only. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-md bg-cream-400", className)}
    />
  );
}

/* ---- Alert / inline message ------------------------------------------------ */

export type AlertTone = "info" | "success" | "warning" | "danger";

const alertTones: Record<AlertTone, { box: string; icon: ReactNode }> = {
  info: {
    box: "border-teal-200 bg-teal-50 text-teal-900",
    icon: <Info aria-hidden className="size-5 text-teal-700" />,
  },
  success: {
    box: "border-teal-300 bg-teal-50 text-teal-900",
    icon: <CircleCheck aria-hidden className="size-5 text-teal-700" />,
  },
  warning: {
    box: "border-warning-100 bg-warning-50 text-warning-800",
    icon: <TriangleAlert aria-hidden className="size-5 text-warning-800" />,
  },
  danger: {
    box: "border-danger-100 bg-danger-50 text-danger-800",
    icon: <CircleAlert aria-hidden className="size-5 text-danger-700" />,
  },
};

interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** Use "alert" only for urgent, newly-appearing errors. */
  role?: "status" | "alert" | "note";
  className?: string;
}

export function Alert({
  tone = "info",
  title,
  children,
  actions,
  role = "note",
  className,
}: AlertProps) {
  const t = alertTones[tone];
  return (
    <div
      role={role}
      className={cn("flex gap-3 rounded-lg border px-4 py-3", t.box, className)}
    >
      <span className="mt-0.5 shrink-0">{t.icon}</span>
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={cn(title ? "mt-0.5" : undefined, "leading-relaxed")}>{children}</div>}
        {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}
