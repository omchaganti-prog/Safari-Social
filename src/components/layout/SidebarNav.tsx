"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { isActivePath, mainNavigation } from "@/config/navigation";
import { NavItem } from "./NavItem";

interface SidebarNavProps {
  onNavigate?: () => void;
}

/** Navigation markup. `pathname` is null while the URL is still unknown. */
function SidebarNavView({ pathname, onNavigate }: SidebarNavProps & { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="px-3 py-5">
      <ul className="flex flex-col gap-1">
        {mainNavigation.map((item) => (
          <li key={item.href}>
            <NavItem
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={pathname !== null && isActivePath(pathname, item.href)}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function CurrentSidebarNav(props: SidebarNavProps) {
  return <SidebarNavView pathname={usePathname()} {...props} />;
}

/**
 * Navigation shared by the desktop sidebar and the mobile drawer. On routes
 * with dynamic segments the URL is only known at request time, so the active
 * highlight streams in; the links themselves render immediately.
 */
export function SidebarNav(props: SidebarNavProps) {
  return (
    <Suspense fallback={<SidebarNavView pathname={null} {...props} />}>
      <CurrentSidebarNav {...props} />
    </Suspense>
  );
}
