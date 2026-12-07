import { describe, expect, test } from "vitest";
import { openDb } from "../engine/db";
import { getBeacons, light, MILESTONES } from "../engine/beacons";
import { events } from "../engine/schema";
import { seed } from "../engine/seed";

const NOW = new Date("2026-11-30T12:00:00Z");
const ev = (id: string, type: string, at: string, meta: Record<string, unknown> | null = null) => ({ id, type, project: "Shop", occurredAt: new Date(at), source: "test", meta });

describe("beacons", () => {
  test("the seed lights the right beacons", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await seed(db, NOW);
    const all = await getBeacons(db);
    expect(all.filter((l) => l.litAt).map((l) => l.id)).toEqual(["first-ship", "tasks-100"]);
    // Worked out from the seed's own events: the first shipped event lights first-ship, on its island.
    const list = await db.select().from(events);
    const firstShip = list.filter((e) => e.type === "shipped").sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())[0];
    expect(all.find((l) => l.id === "first-ship")).toMatchObject({ litAt: firstShip.occurredAt.toISOString(), project: firstShip.project });
    const tasksDone = new Set(list.filter((e) => e.type === "task_done").map((e) => `${e.source}:${String(e.meta?.taskId)}`)).size;
    expect(tasksDone).toBeGreaterThan(100);
    expect(all.find((l) => l.id === "tasks-100")).toMatchObject({ progress: 100, goal: 100 });
  });

  test("milestones.json has 6 visible and 2 hidden beacons", () => {
    expect(MILESTONES.filter((m) => !m.hidden)).toHaveLength(6);
    expect(MILESTONES.filter((m) => m.hidden).map((m) => m.id)).toEqual(["ship-and-sell", "write-and-post"]);
  });

  test("a task done twice counts once", () => {
    const list = [ev("a", "task_done", "2026-11-01T10:00:00Z", { taskId: "t1" }), ev("b", "task_done", "2026-11-02T10:00:00Z", { taskId: "t1" })];
    expect(light(list, "UTC").find((l) => l.id === "tasks-100")!.progress).toBe(1);
  });

  test("it lights at the event that crossed the line", () => {
    const list = [ev("s2", "sale_or_client", "2026-11-05T10:00:00Z"), ev("s1", "sale_or_client", "2026-11-03T10:00:00Z")];
    expect(light(list, "UTC").find((l) => l.id === "first-client")).toMatchObject({ litAt: "2026-11-03T10:00:00.000Z", project: "Shop", progress: 1, goal: 1 });
  });

  test("same-day beacons use the owner's day", () => {
    // 23:30 and 00:30 in Los Angeles are two days there, one day in UTC.
    const list = [ev("ship", "shipped", "2026-11-11T07:30:00Z"), ev("sale", "sale_or_client", "2026-11-11T08:30:00Z")];
    expect(light(list, "America/Los_Angeles").find((l) => l.id === "ship-and-sell")!.litAt).toBeNull();
    expect(light(list, "UTC").find((l) => l.id === "ship-and-sell")!.litAt).toBe("2026-11-11T08:30:00.000Z");
  });

  test("a beacon lit by an event with a project is placed on that island", () => {
    const list = [ev("s1", "sale_or_client", "2026-11-03T10:00:00Z")];
    expect(light(list, "UTC").find((l) => l.id === "first-client")).toMatchObject({ project: "Shop", place: "Shop" });
    expect(light(list, "UTC").find((l) => l.id === "tasks-100")).toMatchObject({ place: "home" });
  });
});
