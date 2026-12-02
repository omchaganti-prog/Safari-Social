import "server-only";
import path from "node:path";
import { DATA_DIR } from "@/server/config";
import { businessDetails, locations, type LocationId } from "@/data/business";
import type { Fact } from "@/lib/types";
import { readJson, updateJson } from "./json-file";

/*
 * Fact verification. Website-sourced facts start unverified. A person marks
 * each one verified after Safari confirms it. Only verified facts are given
 * to the AI.
 *
 * Until accounts exist (Stage 2), anyone using this local app can mark facts
 * verified; the time is recorded so it can be reviewed later.
 */

const FILE = path.join(DATA_DIR, "fact-verifications.json");

type Verifications = Record<string, { verifiedAt: string }>;

/** All website-sourced facts that have a value, as reviewable rows. */
function baseFacts(): Omit<Fact, "verified" | "verifiedAt">[] {
  const rows: Omit<Fact, "verified" | "verifiedAt">[] = [];
  if (businessDetails.tagline.value) {
    rows.push({
      key: "business.tagline",
      subject: "Business",
      locationId: null,
      field: "Tagline",
      value: businessDetails.tagline.value,
      source: businessDetails.tagline.source,
    });
  }
  for (const l of locations) {
    const add = (field: string, keySuffix: string, value: string | null, source: string) => {
      if (value) rows.push({ key: `${l.id}.${keySuffix}`, subject: l.name, locationId: l.id, field, value, source });
    };
    add("Address", "address", l.address.value, l.address.source);
    add("Phone", "phone", l.phone.value, l.phone.source);
    add("Hours", "hours", l.hours.value, l.hours.source);
    add("Services", "services", l.services.value?.join(", ") ?? null, l.services.source);
    add("Facility notes", "facility", l.facilityNotes.value?.join("; ") ?? null, l.facilityNotes.source);
  }
  return rows;
}

export async function listFacts(): Promise<Fact[]> {
  const v = await readJson<Verifications>(FILE, {});
  return baseFacts().map((f) => ({
    ...f,
    verified: Boolean(v[f.key]),
    verifiedAt: v[f.key]?.verifiedAt ?? null,
  }));
}

/** Verified facts the AI may use for a location (plus business-wide facts). */
export async function verifiedFactsFor(locationId: LocationId): Promise<Fact[]> {
  return (await listFacts()).filter(
    (f) => f.verified && (f.locationId === null || f.locationId === locationId),
  );
}

export async function setFactVerified(key: string, verified: boolean): Promise<boolean> {
  if (!baseFacts().some((f) => f.key === key)) return false;
  await updateJson<Verifications>(FILE, {}, (current) => {
    const next = { ...current };
    if (verified) next[key] = { verifiedAt: new Date().toISOString() };
    else delete next[key];
    return next;
  });
  return true;
}
