"use client";

import { Select } from "@/components/ui/Field";
import { locations } from "@/data/business";
import {
  setSelectedLocation,
  useSelectedLocation,
  type LocationSelection,
} from "@/lib/selected-location";
import { cn } from "@/lib/cn";

const options = [
  { value: "all", label: "All locations" },
  ...locations.map((l) => ({ value: l.id, label: l.name })),
];

/**
 * Frontend-only location switcher (Stage 1). It changes what the interface
 * shows as the current location context; no data is filtered yet.
 */
export function LocationSelector({ className }: { className?: string }) {
  const selected = useSelectedLocation();
  return (
    <Select
      label="Location"
      hideLabel
      className={cn("w-44", className)}
      options={options}
      value={selected}
      onChange={(e) => setSelectedLocation(e.target.value as LocationSelection)}
    />
  );
}
