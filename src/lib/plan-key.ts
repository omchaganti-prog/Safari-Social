import type { EditPlan } from "@/lib/types";

/**
 * Stable fingerprint of an edit plan (djb2 hash of its JSON), shared by the
 * server and the browser to tell when finished media is out of date.
 */
export function planKey(plan: EditPlan | null): string {
  const s = JSON.stringify(plan ?? {});
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Fingerprint of the edit's structure only (shots, order, timing, framing), ignoring all words. */
export function structureKey(plan: EditPlan | null): string {
  if (!plan) return planKey(null);
  return planKey({
    ...plan,
    titleCard: plan.titleCard ? "card" : "",
    endCard: plan.endCard ? "card" : "",
    segments: plan.segments.map((s) => ({ ...s, text: "" })),
  });
}
