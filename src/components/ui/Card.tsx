import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...rest }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "flex flex-col rounded-lg border border-line bg-surface shadow-card",
        className,
      )}
      {...rest}
    />
  );
}

interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Buttons, badges or links aligned to the right of the title. */
  actions?: ReactNode;
  /** Heading level for the title; keep the page outline logical. */
  as?: "h2" | "h3";
  icon?: ReactNode;
  className?: string;
}

export function CardHeader({
  title,
  description,
  actions,
  as: Heading = "h2",
  icon,
  className,
}: CardHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:flex-nowrap",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-cream-300 text-plum-500">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <Heading className="text-base font-bold">{title}</Heading>
          {description && (
            <p className="mt-0.5 text-sm text-ink-muted">{description}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function CardBody({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("flex-1 px-5 py-4", className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: ComponentProps<"footer">) {
  return (
    <footer
      className={cn(
        "flex flex-wrap items-center justify-end gap-2 border-t border-line bg-cream-100 px-5 py-3",
        "rounded-b-lg",
        className,
      )}
      {...rest}
    />
  );
}
