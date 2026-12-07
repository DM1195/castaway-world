// Milestone beacons: permanent milestone markers, lit by events only and computed on read, so they never go out of
// step with the event log. Each one lights at the event that crossed its line, on that event's island. Hidden
// beacons keep their title secret until lit.
import { z } from "zod";
import type { Db } from "./db";
import { getSettings } from "./db";
import { WORK_TYPES } from "./event-types";
import file from "./milestones.json";
import { events } from "./schema";
import { dayKey } from "./time";

const rule = z.discriminatedUnion("kind", [
  // Lifetime count of one event type. task_done counts each task once (first done per source and task id).
  z.object({ kind: z.literal("count"), type: z.enum(WORK_TYPES), count: z.number().int().min(1) }),
  // Every listed type logged on one owner-local day.
  z.object({ kind: z.literal("sameDay"), types: z.array(z.enum(WORK_TYPES)).min(2) }),
]);
const milestonesSchema = z.object({
  beacons: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), title: z.string().min(1).max(60), hidden: z.boolean().default(false), rule })).refine((l) => new Set(l.map((x) => x.id)).size === l.length, "beacon ids must be unique"),
});
export const MILESTONES = milestonesSchema.parse(file).beacons;
export type Milestone = (typeof MILESTONES)[number];

export type Beacon = {
  id: string;
  title: string;
  hidden: boolean;
  // When and where it lit; null while dark.
  litAt: string | null;
  project: string | null;
  // The project key it lit on, or "home" when the event that lit it has no project.
  place: string;
  // Count rules only: how far along, capped at `goal`. Null for the other kinds.
  progress: number | null;
  goal: number | null;
};

type Ev = { id: string; type: string; project: string | null; occurredAt: Date; source: string; meta: Record<string, unknown> | null };
const byTime = (a: { occurredAt: Date; id: string }, b: { occurredAt: Date; id: string }) => a.occurredAt.getTime() - b.occurredAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Lights every milestone against the given events (sorted or not). Pure, for tests and recaps.
export function light(list: Ev[], timeZone: string, milestones: Milestone[] = MILESTONES): Beacon[] {
  const sorted = [...list].sort(byTime);
  return milestones.map((m): Beacon => {
    const base = { id: m.id, title: m.title, hidden: m.hidden, litAt: null, project: null, place: "home", progress: null, goal: null };
    const lit = (e: { occurredAt: Date; project: string | null }) => ({ litAt: e.occurredAt.toISOString(), project: e.project, place: e.project ?? "home" });
    if (m.rule.kind === "count") {
      const seen = new Set<string>();
      const counted = sorted.filter((e) => {
        if (e.type !== (m.rule as { type: string }).type) return false;
        if (e.type !== "task_done") return true;
        const key = `${e.source}\u0000${String(e.meta?.taskId)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const hit = counted[m.rule.count - 1];
      return { ...base, progress: Math.min(counted.length, m.rule.count), goal: m.rule.count, ...(hit ? lit(hit) : {}) };
    }
    const types = m.rule.types;
    const days = new Map<string, Set<string>>();
    for (const e of sorted) {
      if (!types.includes(e.type as (typeof types)[number])) continue;
      const day = dayKey(e.occurredAt, timeZone);
      const got = days.get(day) ?? new Set<string>();
      got.add(e.type);
      days.set(day, got);
      if (got.size === types.length) return { ...base, ...lit(e) };
    }
    return base;
  });
}

export async function getBeacons(db: Db): Promise<Beacon[]> {
  const { timeZone } = await getSettings(db);
  const list = await db.select({ id: events.id, type: events.type, project: events.project, occurredAt: events.occurredAt, source: events.source, meta: events.meta }).from(events);
  return light(list, timeZone);
}
