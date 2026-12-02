import type { MediaAnalysis } from "@/lib/types";
import { Badge } from "@/components/ui/Badge";

/** What the AI saw, kept short. */
export function AnalysisDetails({ analysis }: { analysis: MediaAnalysis }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-base leading-relaxed text-ink">{analysis.summary}</p>
      {(analysis.peoplePresent || analysis.licensePlatesVisible || analysis.qualityIssues.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {analysis.peoplePresent && <Badge tone="warning">People visible: check permission</Badge>}
          {analysis.licensePlatesVisible && <Badge tone="warning">Licence plate visible</Badge>}
          {analysis.qualityIssues.map((q, idx) => (
            <Badge key={idx} tone="neutral" icon={null}>{q}</Badge>
          ))}
        </div>
      )}
      {analysis.contentOpportunities.length > 0 && (
        <div>
          <p className="font-semibold text-ink">Post ideas</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink-muted">
            {analysis.contentOpportunities.map((x, idx) => (
              <li key={idx}>{x}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
