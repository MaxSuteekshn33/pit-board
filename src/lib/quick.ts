import type { Location, Severity } from "./types";

export const CHIPS: Record<Location["type"], string[]> = {
  washroom: ["No water", "Dirty", "Broken tap", "Light not working", "Blocked drain", "No soap or supplies", "Bad smell"],
  mess_counter: ["Food quality", "Hygiene", "Food ran out", "Dirty utensils", "Long queue"],
  common_room: ["Light not working", "Fan or AC not working", "Dirty", "Broken furniture", "Wi-Fi not working"],
  gym: ["Equipment broken", "Dirty", "Light not working", "Fan or AC not working"],
  other: ["Light not working", "Dirty", "Something broken", "Safety risk", "No water"],
};

export const SUGGESTED_CATEGORY: Record<Location["type"], string> = {
  washroom: "Housekeeping & Washrooms",
  mess_counter: "Mess & Food",
  common_room: "Hostel Maintenance",
  gym: "Sports & Gym",
  other: "Other",
};

const URGENT_CHIPS = new Set(["No water", "Safety risk"]);

export function severityForChips(chips: string[]): Severity {
  return chips.some((c) => URGENT_CHIPS.has(c)) ? "urgent" : "routine";
}

export function quickTitle(chips: string[], note: string, locationName: string): string {
  const what = chips.length ? chips.join(", ") : note.split(/\s+/).slice(0, 8).join(" ");
  const title = `${what} at ${locationName}`;
  return title.length > 140 ? title.slice(0, 137) + "…" : title;
}

/** A rating of 4-5 with no problem ticked is saved as a rating only. */
export function quickOutcome(rating: number, chips: string[], note: string): "rating_only" | "issue" | "need_detail" {
  const hasProblem = chips.length > 0 || note.trim().length > 0;
  if (hasProblem) return "issue";
  return rating >= 4 ? "rating_only" : "need_detail";
}
