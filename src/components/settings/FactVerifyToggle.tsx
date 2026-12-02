"use client";

import { Check, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";

/** Marks one website-sourced fact verified (or reverts it). */
export function FactVerifyToggle({
  factKey,
  verified,
  label,
}: {
  factKey: string;
  verified: boolean;
  label: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/facts/${encodeURIComponent(factKey)}`, { method: "PUT", json: { verified: !verified } });
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {verified ? (
        <Button
          variant="ghost"
          size="sm"
          loading={busy}
          onClick={() => void toggle()}
          leadingIcon={<Undo2 aria-hidden className="size-4" />}
          aria-label={`Mark ${label} as unverified`}
        >
          Undo
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          loading={busy}
          onClick={() => void toggle()}
          leadingIcon={<Check aria-hidden className="size-4" />}
          aria-label={`Mark ${label} as verified`}
        >
          Mark verified
        </Button>
      )}
      {error && <span role="alert" className="text-xs text-danger-700">{error}</span>}
    </div>
  );
}
