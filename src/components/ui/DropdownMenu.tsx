"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

export interface DropdownMenuItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  /** Secondary line under the label. */
  description?: ReactNode;
  onSelect?: () => void;
  /** Renders the item as a navigation link. */
  href?: string;
  disabled?: boolean;
}

interface DropdownMenuProps {
  /** Content of the trigger button. */
  trigger: ReactNode;
  /** Accessible name for the trigger when its content is icon-only. */
  triggerLabel?: string;
  triggerClassName?: string;
  items: DropdownMenuItem[];
  /** Non-interactive content shown above the items (e.g. account status). */
  header?: ReactNode;
  align?: "start" | "end";
  menuClassName?: string;
}

/**
 * Accessible menu button (WAI-ARIA APG pattern): arrow keys move between
 * items, Home/End jump, Escape closes and returns focus, Tab closes.
 */
export function DropdownMenu({
  trigger,
  triggerLabel,
  triggerClassName,
  items,
  header,
  align = "end",
  menuClassName,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const menuId = useId();

  // Close when the route is hidden by Next.js (Activity), per Next 16 guidance.
  useLayoutEffect(() => {
    return () => setOpen(false);
  }, []);

  // Move DOM focus to the active item while open.
  useEffect(() => {
    if (open) itemRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  // Close on outside pointer interaction.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function openAt(index: number) {
    setFocusIndex(index);
    setOpen(true);
  }

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function onButtonKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openAt(0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openAt(items.length - 1);
    }
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    const last = items.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setFocusIndex((i) => (i >= last ? 0 : i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setFocusIndex((i) => (i <= 0 ? last : i - 1));
        break;
      case "Home":
        e.preventDefault();
        setFocusIndex(0);
        break;
      case "End":
        e.preventDefault();
        setFocusIndex(last);
        break;
      case "Escape":
        e.preventDefault();
        close(true);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  function activate(item: DropdownMenuItem) {
    if (item.disabled) return;
    item.onSelect?.();
    close(!item.href);
  }

  const itemClass = (disabled?: boolean) =>
    cn(
      "flex w-full items-start gap-2.5 rounded-md px-3 py-2 text-left text-sm outline-none",
      disabled
        ? "cursor-not-allowed text-ink-subtle"
        : "text-ink hover:bg-cream-300 focus:bg-cream-300",
    );

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={triggerLabel}
        onClick={() => (open ? close(false) : openAt(0))}
        onKeyDown={onButtonKeyDown}
        className={triggerClassName}
      >
        {trigger}
      </button>

      {open && (
        <div
          className={cn(
            "absolute top-full z-40 mt-2 w-64 rounded-lg border border-line bg-surface p-1.5 shadow-raised",
            align === "end" ? "right-0" : "left-0",
            menuClassName,
          )}
        >
          {header && (
            <div className="mb-1 border-b border-line px-3 pt-1.5 pb-2.5 text-sm">
              {header}
            </div>
          )}
          <ul id={menuId} role="menu" aria-label={triggerLabel} onKeyDown={onMenuKeyDown}>
            {items.map((item, index) => {
              const content = (
                <>
                  {item.icon && (
                    <span className="mt-0.5 shrink-0 [&>svg]:size-4" aria-hidden>
                      {item.icon}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block font-semibold">{item.label}</span>
                    {item.description && (
                      <span className="block text-xs text-ink-muted">
                        {item.description}
                      </span>
                    )}
                  </span>
                </>
              );
              const common = {
                role: "menuitem",
                tabIndex: -1,
                "aria-disabled": item.disabled || undefined,
                className: itemClass(item.disabled),
                ref: (el: HTMLElement | null) => {
                  itemRefs.current[index] = el;
                },
              } as const;
              return (
                <li key={item.id} role="none">
                  {item.href && !item.disabled ? (
                    <Link href={item.href} {...common} onClick={() => activate(item)}>
                      {content}
                    </Link>
                  ) : (
                    <button type="button" {...common} onClick={() => activate(item)}>
                      {content}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
