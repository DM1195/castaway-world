import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db";
import { getSettings } from "./db";
import { events, tasks } from "./schema";
import { sizeOverridesSchema, typeSize } from "./sizing";
import { SIZES, WORK_TYPES } from "./event-types";
import { GOODS } from "./story/types";
import { applyTaskEvent } from "./tasks";

const MAX_BATCH = 500;
const MAX_META_BYTES = 4096;
const MAX_FUTURE_MS = 60 * 60 * 1000;

const base = {
  id: z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/, "1 to 128 letters, digits, dots, colons, dashes or underscores"),
  occurredAt: z.iso
    .datetime({ offset: true })
    .refine((v) => Date.parse(v) <= Date.now() + MAX_FUTURE_MS, "more than 1 hour in the future"),
  source: z.string().regex(/^[a-z0-9_-]{1,64}$/, "1 to 64 lowercase letters, digits, dashes or underscores"),
  value: z.number().optional(),
};
const project = z.string().trim().min(1).max(64);
const size = z.enum(SIZES);
const taskId = z.string().min(1).max(128);
const looseMeta = z.record(z.string(), z.unknown());
// `size` is the source's own size for the task; `minutes` its time estimate. Either one guides the sizing rules.
const taskMeta = z.looseObject({ taskId, title: z.string().trim().min(1).max(300), size: size.optional(), minutes: z.number().positive().max(10_000).optional() });
const metricMeta = z.looseObject({ name: z.string().trim().min(1).max(64), value: z.number(), unit: z.string().trim().max(32) });

const amount = z.object({ good: z.enum(GOODS), amount: z.number().int().positive() });
const paid = z.array(amount).min(1).max(4);
const coord = z.number().min(-1000).max(1000);
const questTask = z.object({ source: z.string().min(1).max(64), taskId, title: z.string().min(1).max(300), project: z.string().min(1).max(64) });
// One side quest as World (or the daily sync) posted it. The text is stored, so a later change to
// the lines never rewrites a posted quest.
const questMeta = z.object({
  giver: z.string().min(1).max(32), // "bottle", or a GIVERS name (engine/life.ts)
  place: z.enum(["bottle", "door", "board"]),
  kind: z.enum(["plain", "flash", "golden", "chain", "echo", "contract"]),
  text: z.string().min(1).max(300),
  tasks: z.array(questTask).max(3), // empty only for a contract
  deliver: amount.nullable(), // a contract's goods; null otherwise
  coins: z.number().int().min(0), // a contract's coins on delivery; 0 otherwise
  until: z.iso.datetime({ offset: true }),
  reward: z.object({ goods: z.array(amount).max(2), rare: z.boolean(), chest: z.boolean(), level: z.string().min(1).max(32).nullable() }),
  chain: z.object({ id: z.string().min(1).max(128), part: z.number().int().min(1).max(3) }).nullable(),
  echoOf: z.string().min(1).max(128).nullable(),
});
export type QuestMeta = z.infer<typeof questMeta>;

const TASK_TYPES = ["task_opened", "task_done", "task_dropped"] as const;
const PLAIN_WORK = WORK_TYPES.filter((t): t is Exclude<(typeof WORK_TYPES)[number], (typeof TASK_TYPES)[number] | "metric"> => !(TASK_TYPES as readonly string[]).includes(t) && t !== "metric");

export const eventSchema = z
  .discriminatedUnion("type", [
    z.object({ ...base, project, type: z.enum(TASK_TYPES), meta: taskMeta }),
    z.object({ ...base, project, type: z.literal("metric"), meta: metricMeta }),
    z.object({ ...base, project, type: z.enum(PLAIN_WORK), meta: looseMeta.optional() }),
    // A habit logged once: a task of the habit's size with no project.
    z.object({ ...base, type: z.literal("habit_done"), meta: z.looseObject({ habitId: z.string().min(1).max(64), name: z.string().trim().min(1).max(80), size }) }),
    // The daily sync's one size correction of an open task (engine/sizing.ts).
    z.object({ ...base, type: z.literal("task_sized"), meta: z.looseObject({ taskSource: z.string().min(1).max(64), taskId, size }) }),
    z.object({ ...base, type: z.literal("choice_made"), meta: looseMeta }),
    // Solve it yourself: one trial puzzle solved for real (engine/solve.ts SOLVES `key`).
    z.object({ ...base, type: z.literal("trial_solved"), meta: z.object({ trial: z.string().min(1).max(32) }) }),
    z.object({ ...base, type: z.literal("side_quest_posted"), meta: questMeta }),
    z.object({ ...base, type: z.literal("side_quest_dropped"), meta: z.object({ quest: z.string().min(1).max(128) }) }),
    // The world opened, at most once per owner-local day: `gap` is the real days since the last visit (null on the
    // first). A gap of 2 or more is coming back (engine/away.ts).
    z.object({ ...base, type: z.literal("world_visited"), meta: z.object({ gap: z.number().int().min(1).nullable() }) }),
    // 15 minutes of puzzles finished on an owner-local day (engine/puzzles.ts); a medium task for the story.
    z.object({ ...base, type: z.literal("puzzles_done"), meta: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }) }),
    // One story step taken and the stars it paid: "d12.3" is Day 12, beat 3; "s2.1.4" is Keeper season 2, stage 1,
    // beat 4. Replay plays the next beat whatever the key, and takes `price` off the purse (engine/progress.ts).
    z.object({ ...base, type: z.literal("step_taken"), meta: z.object({ key: z.string().regex(/^(d\d{1,3}\.\d{1,2}|s\d{1,3}\.[1-3]\.\d{1,2})$/), price: z.number().int().min(0).max(99) }) }),
    // A settler moved to a job for the owner-local day it was written on.
    z.object({ ...base, type: z.literal("settler_moved"), meta: z.object({ settler: z.string().min(1).max(32), job: z.string().min(1).max(32) }) }),
    // One workshop item made (STORY.crafting `item`), and what it cost.
    z.object({ ...base, type: z.literal("crafted"), meta: z.object({ item: z.string().min(1).max(64), paid }) }),
    // One build placed for good on the home island (engine/life.ts BUILDS `key`), where and facing which way.
    z.object({ ...base, type: z.literal("built"), meta: z.object({ item: z.string().min(1).max(64), x: coord, z: coord, turn: z.number().min(-100).max(100), paid }) }),
    // Goods sold for coins: at the market ("market"), at a trade island (its STORY_ISLANDS id) or for a contract.
    z.object({ ...base, type: z.literal("sold"), meta: z.object({ where: z.string().min(1).max(64), good: z.enum(GOODS), amount: z.number().int().positive(), coins: z.number().int().positive() }) }),
    // One of the week's 5 Floating Market items bought.
    z.object({ ...base, type: z.literal("bought"), meta: z.object({ week: z.iso.date(), index: z.number().int().min(0).max(4), good: z.enum(GOODS), paid }) }),
    z.object({ ...base, type: z.literal("festival_held"), meta: z.object({ paid }) }),
    // The day's pick from the tide line, after the small task or puzzle `after` (an event id or an attempt id).
    z.object({ ...base, type: z.literal("beachcombed"), meta: z.object({ after: z.string().min(1).max(128), pick: z.enum(["shell", "seaGlass", "bottle"]), name: z.string().min(1).max(40) }) }),
    // One piece of the furniture set placed in your hut for good (engine/life.ts FURNITURE `key`), in metres from the
    // room's middle: x across, z toward the door.
    z.object({ ...base, type: z.literal("furnished"), meta: z.object({ piece: z.string().min(1).max(32), x: z.number().min(-5).max(5), z: z.number().min(-5).max(5), turn: z.number().min(-100).max(100) }) }),
  ])
  .refine((e) => e.meta === undefined || JSON.stringify(e.meta).length <= MAX_META_BYTES, { message: "meta is over 4096 bytes", path: ["meta"] });

export type WorldEvent = z.infer<typeof eventSchema>;

export const batchSchema = z.array(eventSchema).min(1).max(MAX_BATCH);

type IngestResult = { stored: string[]; duplicates: string[] };

export async function ingest(db: Db, input: WorldEvent[]): Promise<IngestResult> {
  return db.transaction(async (tx) => {
    const fresh = new Map<string, WorldEvent>();
    for (const e of input) if (!fresh.has(e.id)) fresh.set(e.id, e);
    const have = await existingIds(tx, [...fresh.keys()]);
    const stored = [...fresh.values()].filter((e) => !have.has(e.id)).sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
    // Task rows first, so each task_done is stamped with its task's size as it stands after it.
    for (const e of stored) if (e.type === "task_opened" || e.type === "task_done" || e.type === "task_dropped" || e.type === "task_sized") await applyTaskEvent(tx, e);
    const metas = await stampedMetas(tx, stored);
    if (stored.length > 0) {
      await tx
        .insert(events)
        .values(stored.map((e, i) => ({ id: e.id, type: e.type, project: "project" in e ? e.project : null, occurredAt: new Date(e.occurredAt), source: e.source, value: e.value ?? null, meta: metas[i] })))
        .onConflictDoNothing();
    }
    const storedIds = new Set(stored.map((e) => e.id));
    const counted = new Set<string>();
    const duplicates: string[] = [];
    for (const e of input) {
      if (storedIds.has(e.id) && !counted.has(e.id)) counted.add(e.id);
      else duplicates.push(e.id);
    }
    return { stored: stored.map((e) => e.id), duplicates };
  });
}

// Each event's meta as stored: every piece of work carries `size`, the size it counts at for good
// (engine/progress.ts reads nothing else). A task_done gets its task's size at this moment, a fixed-size type the
// owner's size for it now; habit_done carries its size already. A later override or project weight changes only
// work that arrives after it. Stamped before the insert, because events are append-only.
async function stampedMetas(db: Db, stored: WorldEvent[]): Promise<(Record<string, unknown> | null)[]> {
  let overrides: ReturnType<typeof sizeOverridesSchema.parse> | null = null;
  const out: (Record<string, unknown> | null)[] = [];
  for (const e of stored) {
    let size: string | null = null;
    if (e.type === "task_done") {
      const [row] = await db.select({ size: tasks.size }).from(tasks).where(and(eq(tasks.source, e.source), eq(tasks.externalId, e.meta.taskId)));
      size = row?.size ?? null;
    } else if (typeSize(e.type) !== null) {
      overrides ??= sizeOverridesSchema.parse((await getSettings(db)).sizeOverrides);
      size = typeSize(e.type, overrides);
    }
    out.push(size ? { ...e.meta, size } : (e.meta ?? null));
  }
  return out;
}

export async function existingIds(db: Db, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db.select({ id: events.id }).from(events).where(inArray(events.id, ids));
  return new Set(rows.map((r) => r.id));
}
