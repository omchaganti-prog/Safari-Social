import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const linkClass =
  "font-semibold text-teal-700 underline decoration-teal-700/40 underline-offset-2 hover:text-teal-800 hover:decoration-teal-800";

/** Inline link inside body text. Teal-700 keeps 5.4:1 contrast on cream. */
export function TextLink({ className, ...rest }: ComponentProps<typeof Link>) {
  return <Link className={cn(linkClass, className)} {...rest} />;
}

/** Link to another website; opens in a new tab and says so to screen readers. */
export function ExternalTextLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(linkClass, "inline-flex items-center gap-1 break-all", className)}
    >
      {children}
      <ExternalLink aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
