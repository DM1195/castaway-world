import { EVENT_LABELS, type EventType } from "../../engine/event-types";
import type { Amount, Good } from "../../engine/story/types";

// Each island's dot color on the Tasks tab, by its place in island order.
export const ISLAND_DOTS = ["var(--color-mustard)", "var(--color-green)", "var(--color-red)", "var(--color-slate)", "var(--color-plum)"];

export function dotFor(index: number): string {
  return ISLAND_DOTS[((index % ISLAND_DOTS.length) + ISLAND_DOTS.length) % ISLAND_DOTS.length];
}

// The setup wizard's step count. Here, not in SetupWizard.tsx, because a server page cannot read a value from a
// "use client" file.
export const SETUP_STEPS = 7;

// Display text shared by the World tab and the island view. Dates use the owner's time zone.

export function day(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(new Date(iso));
}

// "Dec 27" for a YYYY-MM-DD owner-local day.
export function dateLabel(day: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(`${day}T00:00:00Z`));
}

export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export function eventLabel(type: string): string {
  return EVENT_LABELS[type as EventType] ?? type.replaceAll("_", " ");
}

export const GOOD_LABELS: Record<Good, string> = {
  food: "Food",
  water: "Water",
  firewood: "Firewood",
  timber: "Timber",
  stone: "Stone",
  fibre: "Fibre",
  iron: "Iron",
  coins: "Coins",
  pearls: "Pearls",
  seaGlass: "Sea glass",
  tidewrightTokens: "Tidewright tokens",
  starCharts: "Star charts",
};

// "15 timber and 2 fibre"
export function amounts(list: Amount[]): string {
  const parts = list.map((a) => `${a.amount.toLocaleString("en-US")} ${GOOD_LABELS[a.good].toLowerCase()}`);
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
