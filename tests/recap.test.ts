import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { GET } from "../app/api/recap/route";
import { getSettings, openDb } from "../engine/db";
import { ingest } from "../engine/events";
import { getStory } from "../engine/progress";
import { periodRange, recap, RecapError, startOfDay } from "../engine/recap";
import { ownerSettings } from "../engine/schema";
import { seed } from "../engine/seed";
import { TYPE_SIZES } from "../engine/sizing";

const LA = "America/Los_Angeles";
// 2026-12-10 04:00 in Los Angeles; the seed's days run from late October to 2026-12-09.
const NOW = new Date("2026-12-10T12:00:00Z");

describe("recaps", () => {
  test("local midnights and period ranges use the owner's time zone", () => {
    expect(startOfDay("2026-11-01", LA).toISOString()).toBe("2026-11-01T07:00:00.000Z");
    expect(startOfDay("2026-12-01", LA).toISOString()).toBe("2026-12-01T08:00:00.000Z");
    const month = periodRange("month", NOW, LA);
    expect(month).toMatchObject({ label: "November 2026", startDay: "2026-11-01", endDay: "2026-12-01", partial: false });
    expect(periodRange("month", NOW, LA, "2026-12")).toMatchObject({ label: "December 2026", partial: true });
    expect(periodRange("month", new Date("2026-01-05T12:00:00Z"), "UTC")).toMatchObject({ startDay: "2025-12-01", endDay: "2026-01-01" });
    expect(periodRange("week", NOW, LA)).toMatchObject({ startDay: "2026-12-03", endDay: "2026-12-10" });
    expect(() => periodRange("month", NOW, LA, "2027-01")).toThrow(RecapError);
    expect(() => periodRange("month", NOW, LA, "2026-13")).toThrow(RecapError);
  });

  test("last month's recap matches the story and the goods ledger", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    const list = await seed(db, NOW);
    await db.update(ownerSettings).set({ timeZone: LA }).where(eq(ownerSettings.id, 1));
    // A purchase inside November: what a deal pays never lowers what was made.
    await ingest(db, [{ id: "test-spend", type: "crafted", occurredAt: "2026-11-20T12:00:00Z", source: "builtin", meta: { item: "Furniture set", paid: [{ good: "timber", amount: 5 }] } }]);
    const r = periodRange("month", NOW, LA);
    const out = await recap(db, r, NOW);
    // Worked out directly: every unit made by work in November, and the steps played.
    const story = await getStory(db, NOW);
    const inNov = (at: Date) => at >= r.start && at < r.end;
    const made: Record<string, number> = {};
    for (const e of story.entries) if (e.amount > 0 && inNov(e.at)) made[e.good] = (made[e.good] ?? 0) + e.amount;
    expect(out.goods).toEqual(made);
    expect(out.story.beats).toBe(story.moved.filter((m) => inNov(m.at)).length);
    expect(out.story.dayTo).toBeGreaterThan(out.story.dayFrom);
    const tasks = out.projects.reduce((s, i) => s + i.tasks, 0);
    expect(tasks).toBe(list.filter((e) => (e.type === "task_done" || e.type in TYPE_SIZES) && inNov(new Date(e.occurredAt))).length);
    expect(out.text.split("\n")[0]).toBe("November 2026 on Saltwind");
    expect(out.clues).toEqual(story.clues.filter((c) => inNov(new Date(c.at))).map((c) => c.n));
    expect(out.settlers).toEqual([]);
    expect(out.puzzles).toEqual({ done: 0, right: 0, minutes: 0 });
    expect(out.text).not.toMatch(/—/);
  });

  test("the recap endpoint requires the key", async () => {
    process.env.DEMO_MODE = "1";
    process.env.WORLD_API_KEY = "recap-key";
    const get = (q: string, key = "recap-key") => GET(new Request(`http://localhost:3005/api/recap${q}`, { headers: { authorization: `Bearer ${key}` } }));
    expect((await get("?period=month", "wrong")).status).toBe(401);
    expect((await GET(new Request("http://localhost:3005/api/recap?period=week"))).status).toBe(401);
    expect((await get("?period=year")).status).toBe(400);
    expect((await get("?period=week&month=2026-11")).status).toBe(400);
    const json = await get("?period=week");
    expect(json.status).toBe(200);
    expect(await json.json()).toHaveProperty("text");
    const text = await get("?period=month&format=text");
    expect(text.headers.get("content-type")).toContain("text/plain");
  });

  test("an empty world has an empty recap", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await getSettings(db);
    const out = await recap(db, periodRange("week", NOW, "UTC"), NOW);
    expect(out.projects).toEqual([]);
    expect(out.text).toBe("2026-12-03 to 2026-12-09 on your island\nStory: still on Day 1.\nMade: nothing.\nPuzzles: none.");
  });
});
