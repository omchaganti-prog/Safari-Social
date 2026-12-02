import { CircleCheck, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ClaimCheck, QualityCategory, QualityScore } from "@/lib/types";

const LABELS: Record<QualityCategory, string> = {
  visual: "Visual",
  caption: "Caption",
  relevance: "Relevance",
  platformFit: "Platform fit",
  brandConsistency: "Brand",
  accuracy: "Accuracy",
  humanFeel: "Human feel",
  standOut: "Stands out",
};

const tone = (n: number) => (n >= 75 ? "text-teal-700" : n >= 50 ? "text-orange-800" : "text-danger-700");

/** One-line AI score with an expandable breakdown. */
export function ScoreSummary({
  quality,
  stale,
  rationale,
  onRescore,
  rescoring,
}: {
  quality: QualityScore | null;
  stale: boolean;
  rationale: string;
  onRescore: () => void;
  rescoring: boolean;
}) {
  return (
    <details className="group rounded-lg border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className={cn("font-display text-2xl font-extrabold tabular", quality ? tone(quality.overall) : "text-ink-muted")}>
          {quality ? quality.overall : "–"}
        </span>
        <span className="text-sm text-ink">
          AI score
          {stale && <span className="ml-1.5 text-ink-muted">· out of date</span>}
        </span>
        <span className="ml-auto text-sm font-semibold text-teal-700 group-open:hidden">Details</span>
        <span className="ml-auto hidden text-sm font-semibold text-teal-700 group-open:inline">Hide</span>
      </summary>
      <div className="flex flex-col gap-3 border-t border-line px-4 py-3 text-sm">
        <p className="text-xs text-ink-muted">An AI review, not a prediction of performance.</p>
        {quality && (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(Object.keys(LABELS) as QualityCategory[]).map((c) => (
              <li key={c} title={quality.categories[c].reason}>
                <div className="flex justify-between">
                  <span className="font-semibold text-ink">{LABELS[c]}</span>
                  <span className="tabular text-ink-muted">{quality.categories[c].score}/10</span>
                </div>
                <p className="text-xs text-ink-muted">{quality.categories[c].reason}</p>
              </li>
            ))}
          </ul>
        )}
        {quality && quality.improvements.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-ink">
            {quality.improvements.map((i, idx) => (
              <li key={idx}>{i}</li>
            ))}
          </ul>
        )}
        {rationale && <p className="text-ink-muted">AI note: {rationale}</p>}
        <button
          type="button"
          onClick={onRescore}
          disabled={rescoring}
          className="self-start text-sm font-semibold text-teal-700 underline underline-offset-2 disabled:opacity-50"
        >
          {rescoring ? "Re-scoring…" : "Re-score"}
        </button>
      </div>
    </details>
  );
}

/** Fact check: a short "all clear", or the claims that need checking. */
export function FactsSummary({ claims, factLabels }: { claims: ClaimCheck[]; factLabels: Record<string, string> }) {
  const unsupported = claims.filter((c) => !c.supported);
  if (unsupported.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-teal-700">
        <CircleCheck aria-hidden className="size-4" />
        {claims.length ? "Facts check out" : "No business claims"}
        {claims.length > 0 && (
          <span className="sr-only">
            : {claims.map((c) => `${c.text} (${c.factKey === "context" ? "business or location" : (factLabels[c.factKey ?? ""] ?? "verified")})`).join(", ")}
          </span>
        )}
      </p>
    );
  }
  return (
    <div role="status" className="rounded-lg border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-800">
      <p className="flex items-center gap-2 font-bold">
        <TriangleAlert aria-hidden className="size-4" />
        {unsupported.length} {unsupported.length === 1 ? "claim needs" : "claims need"} checking
      </p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {unsupported.map((c, i) => (
          <li key={`${c.text}-${i}`}>
            <span className="font-semibold">&ldquo;{c.text}&rdquo;</span>{" "}
            <span className="text-danger-700">not in verified facts</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
