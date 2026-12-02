import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap " +
  "transition-colors duration-150 select-none " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus " +
  "disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

const variants: Record<ButtonVariant, string> = {
  // Plum text on orange: 4.86:1. White on orange fails contrast, so never use it.
  primary:
    "bg-orange-500 text-plum-500 shadow-card hover:bg-orange-400 active:bg-orange-300 disabled:hover:bg-orange-500",
  // teal-600 (not the brand teal-500) so white text passes 4.5:1.
  secondary:
    "bg-teal-600 text-white shadow-card hover:bg-teal-700 active:bg-teal-800 disabled:hover:bg-teal-600",
  outline:
    "border border-line-strong bg-surface text-ink hover:bg-cream-200 active:bg-cream-300 disabled:hover:bg-surface",
  ghost:
    "text-ink hover:bg-plum-500/8 active:bg-plum-500/12 disabled:hover:bg-transparent",
  danger:
    "bg-danger-600 text-white shadow-card hover:bg-danger-700 active:bg-danger-800 disabled:hover:bg-danger-600",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-base",
};

/** Shared class builder so links and buttons look identical. */
export function buttonStyles({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}) {
  return cn(base, variants[variant], sizes[size], fullWidth && "w-full", className);
}

interface ButtonOwnProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Shows a spinner, disables the button and announces busy state. */
  loading?: boolean;
  /** Text shown while loading (defaults to the normal label). */
  loadingText?: ReactNode;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

export type ButtonProps = ButtonOwnProps & ComponentProps<"button">;

export function Button({
  variant,
  size,
  fullWidth,
  loading = false,
  loadingText,
  leadingIcon,
  trailingIcon,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonStyles({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? <Spinner /> : leadingIcon}
      {loading && loadingText ? loadingText : children}
      {!loading && trailingIcon}
    </button>
  );
}

type ButtonLinkProps = Omit<ButtonOwnProps, "loading" | "loadingText"> &
  ComponentProps<typeof Link>;

/** A navigation link styled as a button. Use for actions that change page. */
export function ButtonLink({
  variant,
  size,
  fullWidth,
  leadingIcon,
  trailingIcon,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link
      className={buttonStyles({ variant, size, fullWidth, className })}
      {...rest}
    >
      {leadingIcon}
      {children}
      {trailingIcon}
    </Link>
  );
}
