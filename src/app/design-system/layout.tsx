import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { SafariLogo } from "@/components/layout/Logo";
import { Badge } from "@/components/ui/Badge";

export const metadata: Metadata = { title: "Design System" };

/**
 * Internal design-system preview. Deliberately separate from the app shell so
 * it reads as a review tool for Catilist, not a customer-facing page.
 */
export default function DesignSystemLayout({ children }: LayoutProps<"/design-system">) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <SafariLogo height={40} />
          <div className="min-w-0">
            <p className="truncate font-bold text-ink">Safari Social · Design system</p>
            <p className="hidden text-xs text-ink-muted sm:block">
              Internal review page for Catilist. Not customer-facing.
            </p>
          </div>
          <Badge tone="brand" icon={null} className="hidden sm:inline-flex">
            Internal
          </Badge>
          <Link
            href="/"
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-ink hover:bg-plum-500/8"
          >
            <ArrowLeft aria-hidden className="size-4" />
            <span className="hidden sm:inline">Back to app</span>
            <span className="sm:hidden">App</span>
          </Link>
        </div>
      </header>
      {children}
    </div>
  );
}
