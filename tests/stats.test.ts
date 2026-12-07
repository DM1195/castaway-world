import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getSettings, openDb, type Db } from "../engine/db";
import { attempts, ownerSettings } from "../engine/schema";
import { addHabit, logHabit } from "../engine/setup";
import { calibrationCurve, habitStats, puzzleStats, storyWeeks } from "../engine/stats";
import type { PuzzleType } from "../puzzles/_engine/kit";
import { listPuzzleTypes } from "../puzzles/_engine/registry";

const NOW = new Date("2026-11-30T12:00:00Z");

type Row = { type: string; at: string; score: number; correct: boolean; seconds: number; detail: Record<string, string | number | boolean> };

async function world(rows: Row[]): Promise<Db> {
  const db = await openDb({ kind: "pglite-memory" });
  await getSettings(db);
  await db.update(ownerSettings).set({ timeZone: "UTC" }).where(eq(ownerSettings.id, 1));
  await db.insert(attempts).values(
    rows.map((r, i) => ({ id: `a${i}`, type: r.type, day: r.at.slice(0, 10), difficulty: 2, seed: i, itemId: null, topic: null, fromWork: false, question: {}, solution: {}, answer: {}, score: r.score, correct: r.correct, detail: r.detail, seconds: r.seconds, startedAt: new Date(r.at), finishedAt: new Date(r.at) })),
  );
  return db;
}

// A small history worked out by hand (see each expectation).
const HISTORY: Row[] = [
  { type: "fermi", at: "2026-11-30T09:00:00Z", score: 1, correct: true, seconds: 30, detail: { factor: 1 } },
  { type: "fermi", at: "2026-11-29T09:00:00Z", score: 0.9, correct: true, seconds: 60, detail: { factor: 1.3 } },
  { type: "fermi", at: "2026-11-28T09:00:00Z", score: 0.2, correct: false, seconds: 90, detail: { factor: 6.3 } },
  { type: "fermi", at: "2026-11-22T09:00:00Z", score: 0.1, correct: false, seconds: 40, detail: { factor: 7.9 } },
  { type: "calibration", at: "2026-11-30T10:00:00Z", score: 0.96, correct: true, seconds: 10, detail: { kind: "statement", p: 0.8, outcome: 1, brier: 0.04 } },
  { type: "calibration", at: "2026-11-30T10:01:00Z", score: 0.36, correct: false, seconds: 10, detail: { kind: "statement", p: 0.8, outcome: 0, brier: 0.64 } },
  { type: "calibration", at: "2026-11-30T10:02:00Z", score: 0.91, correct: true, seconds: 10, detail: { kind: "statement", p: 0.3, outcome: 0, brier: 0.09 } },
  { type: "calibration", at: "2026-11-30T10:03:00Z", score: 1, correct: true, seconds: 20, detail: { kind: "range", hit: true } },
  { type: "calibration", at: "2026-11-30T10:04:00Z", score: 0, correct: false, seconds: 20, detail: { kind: "range", hit: false } },
];

describe("puzzle stats", () => {
  test("match a hand-calculated example", async () => {
    const s = await puzzleStats(await world(HISTORY), NOW);
    // 9 finished attempts.
    expect(s.done).toBe(9);
    // Last 7 days: fermi 30 + 60 + 90 seconds, calibration 10 + 10 + 10 + 20 + 20 = 250 seconds: 4 minutes.
    expect(s.minutesWeek).toBe(4);
    // Fermi and calibration are both Analytics; no other area has a type with attempts, so there are no strongest and weakest.
    expect(s.strongest).toBeNull();
    expect(s.weakest).toBeNull();
    const analytics = s.areas.find((r) => r.area === "Analytics")!;
    // Mean score over 4 weeks: (2.2 fermi + 3.23 calibration) / 9 = 0.603, so 60.
    expect(analytics.score).toBe(60);
    // Last 7 days: (2.1 + 3.23) / 8 = 0.666, so 67. The week before: fermi 0.1, so 10. Up.
    expect(analytics.weekly).toEqual([null, null, null, null, null, null, 10, 67]);
    expect(analytics.trend).toBe("up");
    // 250 seconds is 4 minutes in the last window; the week before has 40 seconds, which is 0 minutes.
    expect(analytics.minutes).toEqual([0, 0, 0, 0, 0, 0, 0, 4]);
    expect(analytics.types.map((t) => t.name)).toEqual(["calibration", "fermi", "misleading-stat", "odds", "read-the-chart"]);
    const fermi = analytics.types.find((t) => t.name === "fermi")!;
    // 2 of 4 right; (30 + 60 + 90 + 40) / 4 = 55 seconds.
    expect(fermi).toMatchObject({ done: 4, accuracy: 50, averageSeconds: 55 });
    expect(fermi.metrics).toEqual([{ label: "Within 1.5x", value: "50%" }]);
    const cal = analytics.types.find((t) => t.name === "calibration")!;
    expect(cal).toMatchObject({ done: 5, accuracy: 60, averageSeconds: 14 });
    expect(cal.metrics).toEqual([
      { label: "90% ranges hit", value: "50%" },
      { label: "Brier score", value: "0.26" },
    ]);
    // Said 70% (p 0.3, false): right. Said 80% twice: one right. 90% ranges: one of two.
    expect(s.curve).toEqual([
      { said: 70, right: 100, count: 1 },
      { said: 80, right: 50, count: 2 },
      { said: 90, right: 50, count: 2 },
    ]);
    // An area with types but no attempts still has a row, with nothing in it.
    const strategy = s.areas.find((r) => r.area === "Strategy")!;
    expect(strategy).toMatchObject({ score: null, trend: null, minutes: [0, 0, 0, 0, 0, 0, 0, 0] });
    expect(strategy.types.map((t) => t.name)).toEqual(["chess", "go-capture", "nim"]);
    expect(strategy.types.find((t) => t.name === "chess")).toMatchObject({ done: 0, accuracy: null, averageSeconds: null });
  });

  test("strongest and weakest need 3 attempts in two areas", async () => {
    const fermi = (day: number, i: number): Row => ({ type: "fermi", at: `2026-11-${day}T09:0${i}:00Z`, score: 0.5, correct: false, seconds: 30, detail: { factor: 2 } });
    const five = [0, 1, 2, 3, 4].map((i) => fermi(28, i));
    const one = await puzzleStats(await world(five), NOW);
    expect(one.strongest).toBeNull();
    expect(one.weakest).toBeNull();
    const math = (i: number): Row => ({ type: "mental-math", at: `2026-11-29T09:0${i}:00Z`, score: 0.9, correct: true, seconds: 20, detail: { seconds: 20, level: 2 } });
    const two = await puzzleStats(await world([...five, math(0), math(1), math(2)]), NOW);
    expect(two.strongest).toEqual({ area: "Math", score: 90 });
    expect(two.weakest).toEqual({ area: "Analytics", score: 50 });
    // Two attempts in Math are too few.
    const short = await puzzleStats(await world([...five, math(0), math(1)]), NOW);
    expect(short.strongest).toBeNull();
  });

  test("a p of 0.5 counts as wrong at 50%", () => {
    expect(calibrationCurve([{ difficulty: 1, topic: null, score: 0.75, correct: false, seconds: 1, detail: { kind: "statement", p: 0.5, outcome: 1, brier: 0.25 }, day: "2026-11-30", quality: null }])).toEqual([{ said: 50, right: 0, count: 1 }]);
  });

  test("a new puzzle type appears with no change to the stats code", async () => {
    const dummy: PuzzleType = {
      meta: { name: "dummy", title: "Dummy", description: "Test only.", skill: "Trains nothing", seconds: 30, area: "Memory" },
      how: { summary: "Test only.", steps: [], examples: [{ question: "q", answer: "a", why: "w" }] },
      generate: () => ({ itemId: null, topic: null, fromWork: false, question: {}, solution: {} }),
      score: () => ({ score: 1, correct: true, detail: {}, card: { yours: "", right: "", why: [], source: null } }),
      stats: (list) => ({ headline: null, metrics: [{ label: "Dummy count", value: String(list.length) }] }),
      hasWork: () => false,
    };
    const db = await world([{ type: "dummy", at: "2026-11-30T09:00:00Z", score: 1, correct: true, seconds: 5, detail: {} }]);
    const s = await puzzleStats(db, NOW, [...(await listPuzzleTypes()), dummy]);
    expect(s.areas.find((r) => r.area === "Memory")!.types.find((t) => t.name === "dummy")).toEqual({ name: "dummy", title: "Dummy", done: 1, accuracy: 100, averageSeconds: 5, metrics: [{ label: "Dummy count", value: "1" }] });
  });

  test("habit stats count each week's logs against the target, Monday to Sunday, in the owner's time zone", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await getSettings(db);
    await db.update(ownerSettings).set({ timeZone: "America/Los_Angeles" }).where(eq(ownerSettings.id, 1));
    const id = await addHabit(db, "Run", "medium", 3);
    for (const at of ["2026-11-23T18:00:00Z", "2026-11-29T07:30:00Z", "2026-11-30T09:00:00Z"]) await logHabit(db, id, new Date(at));
    const [run] = await habitStats(db, new Date("2026-11-30T20:00:00Z"));
    expect(run).toMatchObject({ name: "Run", perWeek: 3, thisWeek: 1 });
    expect(run.weeks).toHaveLength(8);
    expect(run.weeks.slice(-2)).toEqual([2, 1]);
  });

  test("habit stats count the weeks a target was met", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await getSettings(db);
    await db.update(ownerSettings).set({ timeZone: "America/Los_Angeles" }).where(eq(ownerSettings.id, 1));
    const id = await addHabit(db, "Run", "medium", 1);
    for (const at of ["2026-11-23T18:00:00Z", "2026-11-29T07:30:00Z", "2026-11-30T09:00:00Z"]) await logHabit(db, id, new Date(at));
    const [run] = await habitStats(db, new Date("2026-11-30T20:00:00Z"));
    expect(run.met).toBe(2);
  });

  test("storyWeeks counts beats and character days per Monday-to-Sunday week", () => {
    const moved = [
      { at: new Date("2026-11-30T09:00:00Z") },
      { at: new Date("2026-11-30T09:05:00Z") },
      { at: new Date("2026-11-29T09:00:00Z") },
      { at: new Date("2026-11-23T10:00:00Z") },
      { at: new Date("2026-10-01T09:00:00Z") },
    ];
    const opened = [
      { day: 1, at: "2026-11-23T10:00:00.000Z" },
      { day: 2, at: "2026-11-29T09:00:00.000Z" },
      { day: 3, at: "2026-11-30T09:00:00.000Z" },
    ];
    const w = storyWeeks(moved, opened, new Date("2026-11-30T12:00:00Z"), "UTC");
    expect(w.weeks).toEqual(["2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(w.beats).toEqual([0, 0, 0, 0, 0, 0, 2, 2]);
    expect(w.days).toEqual([0, 0, 0, 0, 0, 0, 1, 1]);
    const la = storyWeeks([{ at: new Date("2026-11-30T05:00:00Z") }], [], new Date("2026-11-30T20:00:00Z"), "America/Los_Angeles");
    expect(la.beats).toEqual([0, 0, 0, 0, 0, 0, 1, 0]);
  });
});
