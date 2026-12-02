import "server-only";
import type { ClaimCheck, ClaimKind, Fact } from "@/lib/types";

/*
 * Automatic (non-AI) safety net for factual claims. Any price, percentage,
 * phone number, opening time or promotion wording in a draft must match a
 * verified fact, otherwise it is flagged. This runs on every draft and after
 * every manual edit, independent of the AI's own review.
 */

const PATTERNS: Array<{ kind: ClaimKind; re: RegExp; label: string }> = [
  { kind: "price", re: /\$\s?\d[\d,]*(?:\.\d{1,2})?/g, label: "Price" },
  { kind: "promotion", re: /\b\d{1,3}\s?%/g, label: "Percentage" },
  { kind: "contact", re: /\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, label: "Phone number" },
  { kind: "hours", re: /\b24\s?\/\s?7(?:\s?\/\s?365)?\b|\b\d{1,2}(?::\d{2})?\s?(?:a\.?m\.?|p\.?m\.?)(?=\W|$)/gi, label: "Opening time" },
  {
    kind: "promotion",
    re: /\b(?:discount(?:ed)?|coupon|promo(?:tion)?(?: code)?|limited[- ]time|special offer|deal|on sale|sale ends|today only|free wash|first wash free|\d+\s?off)\b/gi,
    label: "Promotion wording",
  },
];

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9$%/]/g, "");

export function ruleClaims(text: string, facts: Fact[]): ClaimCheck[] {
  const factText = facts.map((f) => ({ key: f.key, norm: normalise(f.value) }));
  const found = new Map<string, ClaimCheck>();
  for (const { kind, re, label } of PATTERNS) {
    for (const match of text.matchAll(re)) {
      const raw = match[0].trim();
      const norm = normalise(raw);
      if (!norm || found.has(norm)) continue;
      const support = factText.find((f) => f.norm.includes(norm));
      found.set(norm, {
        text: raw,
        kind,
        supported: Boolean(support),
        factKey: support?.key ?? null,
        explanation: support
          ? `${label} matches a verified fact.`
          : `${label} not found in any verified fact for this location.`,
        source: "rule",
      });
    }
  }
  return [...found.values()];
}

/** Combines AI-reviewed and rule-based claims, keeping rule results on overlap. */
export function mergeClaims(rule: ClaimCheck[], ai: ClaimCheck[]): ClaimCheck[] {
  const ruleNorms = rule.map((c) => normalise(c.text));
  const extra = ai.filter((c) => {
    const n = normalise(c.text);
    return !ruleNorms.some((r) => n.includes(r) || r.includes(n));
  });
  return [...rule, ...extra];
}

/** All text a viewer will see: caption, headline, on-screen text and cards. */
export function variantText(v: {
  headline: string;
  caption: string;
  textOverlay: string;
  plan?: { segments: { text: string }[]; titleCard: string; endCard: string } | null;
}) {
  const planText = v.plan ? [...v.plan.segments.map((s) => s.text), v.plan.titleCard, v.plan.endCard] : [v.textOverlay];
  return [v.headline, v.caption, ...planText].filter(Boolean).join("\n");
}
