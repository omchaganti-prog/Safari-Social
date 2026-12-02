"use client";

import { ChevronDown, CircleUser, LogOut, Palette, UserRound } from "lucide-react";
import { DropdownMenu } from "@/components/ui/DropdownMenu";

/**
 * Profile menu placeholder. Accounts and sign-in are not part of Stage 1, so
 * the menu says so plainly instead of pretending a user is signed in.
 */
export function UserMenu() {
  return (
    <DropdownMenu
      triggerLabel="Account menu"
      triggerClassName="flex h-10 items-center gap-1.5 rounded-md px-2 text-ink hover:bg-plum-500/8"
      trigger={
        <>
          <CircleUser aria-hidden className="size-6 text-plum-500" />
          <ChevronDown aria-hidden className="size-4 text-ink-muted" />
        </>
      }
      header={
        <>
          <p className="font-bold text-ink">Not signed in</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            User accounts and sign-in arrive in a later stage.
          </p>
        </>
      }
      items={[
        {
          id: "profile",
          label: "Your profile",
          description: "Available once accounts are added",
          icon: <UserRound />,
          disabled: true,
        },
        {
          id: "design-system",
          label: "Design system",
          description: "Internal component preview",
          icon: <Palette />,
          href: "/design-system",
        },
        {
          id: "sign-out",
          label: "Sign out",
          description: "Not available in Stage 1",
          icon: <LogOut />,
          disabled: true,
        },
      ]}
    />
  );
}
