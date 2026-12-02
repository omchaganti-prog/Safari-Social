import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/* ---- Page header ----------------------------------------------------------- */

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Small label above the title, e.g. the section group. */
  eyebrow?: ReactNode;
  /** Status labels shown beside the eyebrow. */
  badges?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  eyebrow,
  badges,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        {(eyebrow || badges) && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {eyebrow && (
              <p className="text-xs font-bold tracking-[0.12em] text-teal-700 uppercase">
                {eyebrow}
              </p>
            )}
            {badges}
          </div>
        )}
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-2xl text-base text-ink-muted">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}

/* ---- Section heading inside a page ---------------------------------------- */

export function SectionHeading({
  title,
  description,
  actions,
  id,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-4 flex flex-wrap items-end justify-between gap-3",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 id={id} className="font-display text-xl font-bold tracking-tight">
          {title}
        </h2>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---- Form section ---------------------------------------------------------- */

interface FormSectionProps {
  title: ReactNode;
  description?: ReactNode;
  /** Status labels shown under the title. */
  badges?: ReactNode;
  id?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Two-column settings layout on wide screens: explanation on the left,
 * fields or content on the right. Stacks on small screens.
 */
export function FormSection({
  title,
  description,
  badges,
  id,
  children,
  className,
}: FormSectionProps) {
  return (
    <section
      aria-labelledby={id ? `${id}-title` : undefined}
      id={id}
      className={cn(
        "grid grid-cols-1 scroll-mt-24 gap-x-8 gap-y-4 border-t border-line py-8 first:border-t-0 first:pt-0 lg:grid-cols-3",
        className,
      )}
    >
      <div>
        <h2 id={id ? `${id}-title` : undefined} className="text-lg font-bold">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p>
        )}
        {badges && <div className="mt-3 flex flex-wrap gap-2">{badges}</div>}
      </div>
      <div className="min-w-0 lg:col-span-2">{children}</div>
    </section>
  );
}

/* ---- Definition list (read-only key/value facts) -------------------------- */

export function DescriptionList({
  items,
  className,
}: {
  items: Array<{ term: ReactNode; detail: ReactNode }>;
  className?: string;
}) {
  return (
    <dl className={cn("divide-y divide-line", className)}>
      {items.map((item, i) => (
        <div key={i} className="grid grid-cols-1 gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-3 sm:gap-4">
          <dt className="text-sm font-semibold text-ink-muted">{item.term}</dt>
          <dd className="text-sm text-ink sm:col-span-2">{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---- Table primitives ------------------------------------------------------ */

export function Table({
  caption,
  className,
  children,
}: {
  /** Describes the table for screen readers; shown visually when `showCaption`. */
  caption: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        // `relative` keeps visually-hidden (absolutely positioned) cell
        // content inside the scroll area so it can't widen the page.
        "relative overflow-x-auto rounded-lg border border-line bg-surface",
        className,
      )}
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function THead(props: ComponentProps<"thead">) {
  return <thead className="bg-cream-200 text-ink-muted" {...props} />;
}

export function TBody(props: ComponentProps<"tbody">) {
  return <tbody className="divide-y divide-line" {...props} />;
}

export function TR({ className, ...rest }: ComponentProps<"tr">) {
  return <tr className={cn("align-top", className)} {...rest} />;
}

export function TH({ className, ...rest }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 text-xs font-bold tracking-wide whitespace-nowrap uppercase",
        className,
      )}
      {...rest}
    />
  );
}

export function TD({ className, ...rest }: ComponentProps<"td">) {
  return <td className={cn("px-4 py-3 text-ink", className)} {...rest} />;
}
