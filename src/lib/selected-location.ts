"use client";

import { useSyncExternalStore } from "react";
import { locations, type LocationId } from "@/data/business";

/*
 * Frontend-only location selection (Stage 1). The choice is remembered per
 * browser as a convenience; it is not stored on a server and is not shared.
 * Storage access is wrapped because it can be unavailable (private mode,
 * blocked site data), in which case the app simply defaults to all locations.
 */

export type LocationSelection = LocationId | "all";

const STORAGE_KEY = "safari-social:selected-location";
const CHANGE_EVENT = "safari-social:location-change";
const valid = new Set<string>(["all", ...locations.map((l) => l.id)]);

function read(): LocationSelection {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && valid.has(stored)) return stored as LocationSelection;
  } catch {
    // Storage unavailable: fall through to the default.
  }
  return "all";
}

// In-memory copy of the latest choice in this tab. It keeps the control
// working when storage is blocked; a change made in another tab clears it so
// the stored value wins.
let memory: LocationSelection | null = null;

function subscribe(onChange: () => void) {
  function onStorage(e: StorageEvent) {
    if (e.key !== STORAGE_KEY) return;
    memory = null;
    onChange();
  }
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function setSelectedLocation(next: LocationSelection) {
  memory = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Not persisted; the in-memory value still applies for this session.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useSelectedLocation(): LocationSelection {
  return useSyncExternalStore(
    subscribe,
    () => memory ?? read(),
    () => "all",
  );
}

export function locationLabel(selection: LocationSelection): string {
  if (selection === "all") return "All locations";
  return locations.find((l) => l.id === selection)?.name ?? "All locations";
}
