// The seen marks (engine/seen.ts) in the database: read whole, written one key at a time, merged inside a lock.
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db";
import { seen } from "./schema";
import { EMPTY_SEEN, mergeSeen, type Seen, type SeenKey } from "./seen";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const key = z.string().min(1).max(128);
const SCHEMAS: { [K in SeenKey]: z.ZodType<Seen[K]> } = {
  day: z.number().int().min(0).max(100_000),
  scene: z.string().min(1).max(128),
  cutscenes: z.array(key).max(500),
  talked: z.object({ on: day, names: z.array(z.string().min(1).max(32)).max(50) }),
  explored: z.array(z.string().regex(/^-?\d{1,4},-?\d{1,4}$/)).max(10_000),
  away: z.array(key).max(10),
  treat: day,
};

export async function readSeen(db: Db): Promise<Seen> {
  const out: Seen = { ...EMPTY_SEEN };
  for (const row of await db.select().from(seen)) {
    const k = row.key as SeenKey;
    const parsed = k in SCHEMAS ? SCHEMAS[k].safeParse(row.value) : null;
    if (parsed?.success) (out as Record<SeenKey, unknown>)[k] = parsed.data;
  }
  return out;
}

// Checks `value` for its key, then merges it with what is stored. A value that does not check throws.
export async function markSeen(db: Db, k: SeenKey, value: unknown): Promise<void> {
  if (!(k in SCHEMAS)) throw new Error(`There is no seen mark called ${k}.`);
  const next = SCHEMAS[k].parse(value);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7304)`);
    const old = (await readSeen(tx))[k];
    const merged = mergeSeen(k, old, next as never);
    await tx
      .insert(seen)
      .values({ key: k, value: merged, updatedAt: new Date() })
      .onConflictDoUpdate({ target: seen.key, set: { value: merged, updatedAt: new Date() } });
  });
}
