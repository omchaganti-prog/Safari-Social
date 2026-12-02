"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LocationSelector } from "./LocationSelector";
import { SidebarNav } from "./SidebarNav";

/**
 * Navigation drawer for screens narrower than the `lg` breakpoint.
 * Uses a native modal <dialog> for focus trapping and Escape-to-close.
 */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  // If the screen grows to desktop width while open, close the drawer.
  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia("(min-width: 64rem)");
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open navigation"
        aria-expanded={open}
        className="flex size-10 items-center justify-center rounded-md text-ink hover:bg-plum-500/8 lg:hidden"
      >
        <Menu aria-hidden className="size-6" />
      </button>

      <dialog
        ref={ref}
        aria-label="Navigation"
        onCancel={(e) => {
          e.preventDefault();
          setOpen(false);
        }}
        onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        className="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] bg-plum-500 p-0 text-cream-100 shadow-overlay"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <p className="font-display text-lg font-extrabold text-cream-100">
              Safari Social
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
              className="flex size-9 items-center justify-center rounded-md text-cream-300 hover:bg-white/10 focus-visible:outline-cream-300"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>

          {/* On the smallest screens the location control lives here. */}
          <div className="border-b border-white/10 px-5 py-4 sm:hidden">
            <p className="mb-1.5 text-xs font-bold tracking-[0.14em] text-plum-200 uppercase">
              Location
            </p>
            <LocationSelector className="w-full" />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <SidebarNav onNavigate={() => setOpen(false)} />
          </div>
        </div>
      </dialog>
    </>
  );
}
