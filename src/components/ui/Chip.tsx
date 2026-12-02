import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A compact selectable pill backed by a real radio or checkbox input, so
 * keyboard and screen reader behaviour come from the browser.
 */
export function Chip({
  type,
  name,
  value,
  checked,
  onChange,
  children,
  disabled,
  icon,
}: {
  type: "radio" | "checkbox";
  name: string;
  value: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors select-none",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
        checked
          ? "border-orange-500 bg-orange-500 text-plum-500"
          : "border-line-strong bg-surface text-ink hover:bg-cream-200",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      {checked ? <Check aria-hidden className="size-4" strokeWidth={3} /> : icon}
      {children}
    </label>
  );
}
