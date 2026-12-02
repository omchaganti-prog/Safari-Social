import {
  Binoculars,
  CalendarDays,
  ChartColumn,
  CirclePlus,
  Images,
  LayoutDashboard,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItemConfig {
  label: string;
  href: string;
  icon: LucideIcon;
}

/** Main application sections, in sidebar order. */
export const mainNavigation: NavItemConfig[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Create Content", href: "/create", icon: CirclePlus },
  { label: "Content Library", href: "/library", icon: Images },
  { label: "Calendar", href: "/calendar", icon: CalendarDays },
  { label: "Analytics", href: "/analytics", icon: ChartColumn },
  { label: "Competitors", href: "/competitors", icon: Binoculars },
  { label: "Business Settings", href: "/settings", icon: Settings },
];

/** True when `pathname` belongs to the section at `href`. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findNavItem(pathname: string): NavItemConfig | undefined {
  return mainNavigation.find((item) => isActivePath(pathname, item.href));
}
