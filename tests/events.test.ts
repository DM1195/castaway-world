import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { openDb } from "../engine/db";
import { eventSchema, ingest, type WorldEvent } from "../engine/events";
import { events } from "../engine/schema";

const run: WorldEvent = { id: "strava-1", type: "learning_done", project: "Health", occurredAt: "2026-11-20T07:00:00Z", source: "strava", value: 5 };

describe("events", () => {
  test("ingest is idempotent on id, inside a batch and across calls", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    expect(await ingest(db, [run, run])).toEqual({ stored: ["strava-1"], duplicates: ["strava-1"] });
    expect(await ingest(db, [{ ...run, value: 9 }])).toEqual({ stored: [], duplicates: ["strava-1"] });
    const rows = await db.select().from(events);
    expect(rows).toHaveLength(1);
    expect(rows[0].value).toBe(5);
  });

  test("events cannot be updated or deleted", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, [run]);
    await expect(db.execute(sql`update events set project = 'x'`)).rejects.toThrow();
    await expect(db.execute(sql`delete from events`)).rejects.toThrow();
    expect(await db.select().from(events)).toHaveLength(1);
  });

  test("bad events are rejected", () => {
    const bad: unknown[] = [
      { ...run, type: "nap" },
      { ...run, id: "has space" },
      { ...run, id: "" },
      { ...run, project: " " },
      { ...run, source: "Strava" },
      { ...run, occurredAt: "2026-11-20" },
      { ...run, occurredAt: "2026-11-20T07:00:00" },
      { ...run, occurredAt: new Date(Date.now() + 2 * 3600_000).toISOString() },
      { ...run, value: "5" },
      { ...run, meta: { blob: "x".repeat(5000) } },
      { id: "t1", type: "task_done", project: "P", occurredAt: run.occurredAt, source: "todo" },
      { id: "t1", type: "task_opened", project: "P", occurredAt: run.occurredAt, source: "todo", meta: { taskId: "1" } },
      { id: "m1", type: "metric", project: "P", occurredAt: run.occurredAt, source: "sheet", meta: { name: "CAC", value: "40", unit: "$" } },
    ];
    for (const b of bad) expect(eventSchema.safeParse(b).success, JSON.stringify(b).slice(0, 80)).toBe(false);
    expect(eventSchema.safeParse(run).success).toBe(true);
    expect(eventSchema.safeParse({ id: "m1", type: "metric", project: "P", occurredAt: "2026-11-20T07:00:00-08:00", source: "sheet", meta: { name: "CAC", value: 40, unit: "$" } }).success).toBe(true);
  });
});
