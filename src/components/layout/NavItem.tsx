import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

interface NavItemProps {
  href: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  onNavigate?: () => void;
}

/**
 * Sidebar navigation link, designed for the plum navigation surface.
 * Active state uses an orange marker, orange icon and bolder label, so it
 * does not rely on colour alone. Contrast: cream on plum 10.4:1, orange on
 * plum 4.9:1.
 */
export function NavItem({ href, label, icon: Icon, active, onNavigate }: NavItemProps) {
  return (
    <Link
      href={href}
      onNavigate={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-11 items-center gap-3 rounded-md px-3 text-[0.9375rem] transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-cream-300",
        active
          ? "bg-white/10 font-bold text-cream-100"
          : "font-medium text-cream-400 hover:bg-white/6 hover:text-cream-100",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-2 bottom-2 left-0 w-1 rounded-r-sm transition-colors",
          active ? "bg-orange-500" : "bg-transparent",
        )}
      />
      <Icon
        aria-hidden
        className={cn(
          "size-5 shrink-0",
          active ? "text-orange-500" : "text-plum-200 group-hover:text-cream-300",
        )}
      />
      <span className="truncate">{label}</span>
    </Link>
  );
}
