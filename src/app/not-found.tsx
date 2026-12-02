import { SafariLogo } from "@/components/layout/Logo";
import { ButtonLink } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-16 text-center">
      <SafariLogo height={120} />
      <h1 className="mt-6 font-display text-2xl font-extrabold">Page not found</h1>
      <p className="mt-2 max-w-sm text-ink-muted">
        This page doesn&apos;t exist in Safari Social. It may have moved, or the
        link may be incorrect.
      </p>
      <ButtonLink href="/" className="mt-6">
        Go to the dashboard
      </ButtonLink>
    </main>
  );
}
