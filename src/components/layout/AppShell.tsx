import type { ReactNode } from "react";
import { SidebarNav } from "./SidebarNav";
import { TopBar } from "./TopBar";

/**
 * Main application frame: cream top bar (with logo), plum sidebar on desktop,
 * drawer navigation below the `lg` breakpoint, and a width-constrained main
 * content area.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-surface px-4 py-2 font-semibold text-ink shadow-raised focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to main content
      </a>

      <TopBar />

      <div className="flex flex-1">
        {/* Outer column paints plum for the full page height; inner part sticks. */}
        <aside className="hidden w-64 shrink-0 bg-plum-500 lg:block">
          <div className="sticky top-16 h-[calc(100dvh-4rem)] overflow-y-auto">
            <SidebarNav />
          </div>
        </aside>

        <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
