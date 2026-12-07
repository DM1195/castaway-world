import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getSettings, openDb, type Db } from "../engine/db";
import { ingest, type WorldEvent } from "../engine/events";
import { ownerSettings } from "../engine/schema";
import { seed, SEED_DAY } from "../engine/seed";
import { setArchived } from "../engine/setup";
import { feedSince, getWorld } from "../engine/world";

const NOW = new Date("2026-11-29T12:00:00Z");
const ev = (id: string, type: WorldEvent["type"], project: string, at: string): WorldEvent =>
  (type === "task_opened" || type === "task_done" ? { id, type, project, occurredAt: at, source: "test", meta: { taskId: id, title: id } } : { id, type, project, occurredAt: at, source: "test" }) as WorldEvent;

async function empty(): Promise<Db> {
  return openDb({ kind: "pglite-memory" });
}

describe("world", () => {
  test("projects: work done per project, the last one, and quiet days in the owner's time zone", async () => {
    // 2026-11-23 07:30 UTC is still Nov 22 in Los Angeles. NOW is Nov 29 in both.
    const last = "2026-11-23T07:30:00Z";
    const utc = await empty();
    await ingest(utc, [ev("o", "task_opened", "Isle", "2026-11-20T08:00:00Z"), ev("a", "learning_done", "Isle", last)]);
    // Opening a task is not work.
    expect((await getWorld(utc, NOW)).projects).toEqual([{ project: "Isle", label: "Isle", tasks: 1, lastWorkAt: "2026-11-23T07:30:00.000Z", quietDays: 6 }]);
    const la = await empty();
    await getSettings(la);
    await la.update(ownerSettings).set({ timeZone: "America/Los_Angeles" }).where(eq(ownerSettings.id, 1));
    await ingest(la, [ev("a", "learning_done", "Isle", last)]);
    expect((await getWorld(la, NOW)).projects[0].quietDays).toBe(7);
    await ingest(la, [ev("b", "task_done", "Isle", "2026-11-29T11:30:00Z")]);
    expect((await getWorld(la, NOW)).projects[0]).toMatchObject({ tasks: 2, quietDays: 0 });
  });

  test("an archived project leaves the list", async () => {
    const db = await empty();
    await ingest(db, [ev("a", "shipped", "Old", "2026-10-01T08:00:00Z")]);
    expect((await getWorld(db, NOW)).projects.map((p) => p.project)).toEqual(["Old"]);
    await setArchived(db, "Old", true);
    expect((await getWorld(db, NOW)).projects).toEqual([]);
  });

  test("the seed is a Day 23 world with three projects, one quiet, and the food and water stores in use", async () => {
    const db = await empty();
    await seed(db, NOW);
    const w = await getWorld(db, NOW);
    expect(w.story).toMatchObject({ day: SEED_DAY, act: 2, actTitle: "The Hermit", finished: false });
    expect(w.projects.map((p) => p.project).sort()).toEqual(["Code Course", "Harbor Bakery", "Night Radio"]);
    expect(w.projects.filter((p) => p.quietDays >= 7).map((p) => p.project)).toEqual(["Code Course"]);
    // The colony ate and drank last night.
    const lastNight = w.story.entries.filter((e) => e.cause.startsWith("use:"));
    expect(lastNight.some((e) => e.good === "food")).toBe(true);
    expect(lastNight.some((e) => e.good === "water")).toBe(true);
    expect(w.story.nextGate).toMatchObject({ day: 28, beat: 1 });
    expect(w.story).toMatchObject({ islandName: "Saltwind", companionName: "Biscuit" });
    expect(w.story.clues.map((c) => c.n)).toEqual([1, 2, 3, 4, 5]);
  });

  test("the feed returns only events received after the cursor", async () => {
    const db = await empty();
    await ingest(db, [ev("a", "learning_done", "Isle", "2026-11-29T08:00:00Z")]);
    const start = (await getWorld(db, NOW)).cursor;
    expect((await feedSince(db, start)).events).toEqual([]);
    await ingest(db, [ev("b", "shipped", "Isle", "2026-11-29T09:00:00Z"), ev("c", "milestone", "Isle", "2026-11-29T09:00:00Z")]);
    const feed = await feedSince(db, start);
    expect(feed.events.map((e) => e.id).sort()).toEqual(["b", "c"]);
    expect((await feedSince(db, feed.cursor)).events).toEqual([]);
    await expect(feedSince(db, "yesterday")).rejects.toThrow("bad cursor");
  });

  test("weather follows the week's work", async () => {
    const db = await empty();
    await ingest(db, [ev("r1", "learning_done", "Isle", "2026-11-28T08:00:00Z")]);
    const quiet = await getWorld(db, NOW);
    expect(quiet.sunny).toBe(false);
    await ingest(db, Array.from({ length: 10 }, (_, i) => ev(`t${i}`, "shipped", "Other", `2026-11-2${3 + (i % 6)}T10:00:00Z`)));
    const busy = await getWorld(db, NOW);
    expect(busy.sunny).toBe(true);
    expect((await getWorld(await empty(), NOW)).projects).toEqual([]);
  });
});
