"use client";

import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/States";

/** Shown when a page inside the app shell fails to render. */
export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <Alert
      tone="danger"
      role="alert"
      title="This page couldn't be displayed"
      actions={
        <Button variant="outline" size="sm" onClick={() => retry()}>
          Try again
        </Button>
      }
    >
      Something went wrong while loading this section. Other pages are
      unaffected.
      {digest && <span className="mt-1 block text-xs">Reference: {digest}</span>}
    </Alert>
  );
}
