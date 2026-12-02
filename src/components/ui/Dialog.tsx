"use client";

import { X } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

/*
 * Built on the native <dialog> element: the browser provides the modal focus
 * trap, Escape handling, inert background and top-layer stacking, so no
 * extra dependency is needed.
 */

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Set false for dialogs that must be answered explicitly. */
  dismissOnBackdrop?: boolean;
  className?: string;
}

const widths = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl" };

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  dismissOnBackdrop = true,
  className,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const latest = useRef({ open, onClose });

  useEffect(() => {
    latest.current = { open, onClose };
  });

  // Sync the native element with the `open` prop.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  // Next.js keeps visited routes mounted but hidden. Close transient dialogs
  // when their route is hidden so they are not open on return.
  useLayoutEffect(() => {
    return () => {
      if (latest.current.open) latest.current.onClose();
    };
  }, []);

  function handleCancel(e: SyntheticEvent<HTMLDialogElement>) {
    // Escape key: let React state drive closing.
    e.preventDefault();
    onClose();
  }

  function handleBackdropClick(e: MouseEvent<HTMLDialogElement>) {
    if (dismissOnBackdrop && e.target === e.currentTarget) onClose();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className={cn(
        "m-auto w-[calc(100%-2rem)] rounded-lg border border-line bg-surface p-0 text-ink shadow-overlay",
        widths[size],
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 px-5 pt-5">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-bold">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-1 text-sm text-ink-muted">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="-mt-1 -mr-1 rounded-md p-1.5 text-ink-muted hover:bg-plum-500/8 hover:text-ink"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {children && <div className="px-5 pt-4 text-sm leading-relaxed">{children}</div>}
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line bg-cream-100 px-5 py-3">
        {footer ?? (
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        )}
      </div>
    </dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** `danger` for destructive or irreversible actions. */
  tone?: "default" | "danger";
  loading?: boolean;
}

/** Asks the user to confirm an action. Focus starts on the safe choice. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  children,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={loading ? () => {} : onClose}
      title={title}
      description={description}
      size="sm"
      dismissOnBackdrop={false}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading} autoFocus>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
