"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { findNavItem } from "@/config/navigation";
import { LocationSelector } from "./LocationSelector";
import { SafariLogo } from "./Logo";
import { MobileNav } from "./MobileNav";
import { UserMenu } from "./UserMenu";

/**
 * Application header. Its background is the brand cream (#EAE7D1), which is
 * exactly the logo's built-in background, so the logo sits seamlessly here.
 */
function Breadcrumb() {
  const current = findNavItem(usePathname());
  if (!current) return null;
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
      <ol className="flex items-center gap-2 text-sm">
        <li aria-hidden>
          <ChevronRight className="size-4 text-ink-subtle" />
        </li>
        <li className="truncate font-semibold text-ink" aria-current="page">
          {current.label}
        </li>
      </ol>
    </nav>
  );
}

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas">
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-5">
        <MobileNav />

        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-md pr-1"
          aria-label="Safari Social home"
        >
          <SafariLogo height={48} preload />
          <span className="font-display text-lg font-extrabold text-ink">Safari Social</span>
        </Link>

        {/* The current URL is only known at request time on dynamic routes. */}
        <Suspense fallback={null}>
          <Breadcrumb />
        </Suspense>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {/* Below `sm` the location control moves into the navigation drawer. */}
          <div className="hidden sm:block">
            <LocationSelector />
          </div>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
