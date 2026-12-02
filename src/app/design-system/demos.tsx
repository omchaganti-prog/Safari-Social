"use client";

/*
 * Interactive examples for the design-system page. Example content here is
 * generic and labelled; it is not Safari data.
 */

import { Archive, Eye, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { DropdownMenu } from "@/components/ui/DropdownMenu";
import { TextField } from "@/components/ui/Field";
import { ChevronDown } from "lucide-react";

export function LoadingButtonDemo() {
  const [loading, setLoading] = useState(false);
  return (
    <Button
      variant="secondary"
      loading={loading}
      loadingText="Saving…"
      onClick={() => {
        setLoading(true);
        window.setTimeout(() => setLoading(false), 1800);
      }}
    >
      Click to see loading
    </Button>
  );
}

export function DropdownDemo() {
  const [last, setLast] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <DropdownMenu
        align="start"
        triggerClassName="inline-flex h-10 items-center gap-2 rounded-md border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-cream-200"
        trigger={
          <>
            Actions
            <ChevronDown aria-hidden className="size-4 text-ink-muted" />
          </>
        }
        items={[
          { id: "view", label: "View", icon: <Eye />, onSelect: () => setLast("View") },
          { id: "edit", label: "Edit", icon: <Pencil />, onSelect: () => setLast("Edit") },
          {
            id: "archive",
            label: "Archive",
            description: "Disabled example",
            icon: <Archive />,
            disabled: true,
          },
          { id: "delete", label: "Delete", icon: <Trash2 />, onSelect: () => setLast("Delete") },
        ]}
      />
      <p className="text-sm text-ink-muted" aria-live="polite">
        {last ? `Selected: ${last}` : "Try it with the mouse or keyboard (Enter, arrows, Esc)."}
      </p>
    </div>
  );
}

export function DialogDemo() {
  const [infoOpen, setInfoOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => setInfoOpen(true)}>
        Open dialog
      </Button>
      <Button variant="danger" onClick={() => setConfirmOpen(true)}>
        Open confirmation
      </Button>
      <p className="text-sm text-ink-muted" aria-live="polite">
        {result}
      </p>

      <Dialog
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        title="Example dialog"
        description="Dialogs trap focus, close with Escape and return focus when closed."
        footer={
          <>
            <Button variant="outline" onClick={() => setInfoOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setInfoOpen(false);
                setResult("Dialog saved (example only).");
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <TextField label="Example field" placeholder="Type something" />
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        tone="danger"
        title="Delete this example item?"
        description="This is a demonstration. Nothing will actually be deleted."
        confirmLabel="Delete"
        loading={working}
        onConfirm={() => {
          setWorking(true);
          window.setTimeout(() => {
            setWorking(false);
            setConfirmOpen(false);
            setResult("Confirmed (example only, nothing was deleted).");
          }, 1200);
        }}
      />
    </div>
  );
}
