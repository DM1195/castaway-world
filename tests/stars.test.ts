import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { openDb } from "../engine/db";
import { takeStep } from "../engine/deals";
import { eventSchema, ingest } from "../engine/events";
import { seasonPrice, simulate, timeline, view, type Deal, type Timeline, type Work } from "../engine/progress";
import { events } from "../engine/schema";
import { STORY, tuning } from "../engine/story";
import type { Size } from "../engine/story/types";
import { pricesOf } from "../scripts/story-build.mts";

const at = (iso: string) => new Date(iso);
let n = 0;
const work = (size: Size, when: Date): Work => ({ id: `w${String(++n).padStart(4, "0")}`, at: when, size, project: "A", habit: false });
// A step event as takeStep stores it: its key and the price that key shows.
const priceOf = (key: string) => (key.startsWith("d") ? STORY.days[Number(key.slice(1).split(".")[0]) - 1].prices[Number(key.split(".")[1]) - 1] : seasonPrice(Number(key.split(".")[2])));
const step = (key: string, when: Date, price = priceOf(key)) => ({ id: `builtin-step-${key}-${when.getTime()}`, at: when, key, price });
const line = (parts: Partial<Timeline>): Timeline => timeline(parts);

describe("stars", () => {
  test("prices", () => {
    expect(STORY.days[0].prices).toEqual([1, 2, 2, 2, 2, 3]);
    for (const d of STORY.days) {
      expect(d.prices).toHaveLength(d.beats.length);
      const mean = d.prices.reduce((a, b) => a + b, 0) / d.prices.length;
      expect(mean).toBeGreaterThanOrEqual(1.5);
      expect(mean).toBeLessThanOrEqual(2.5);
    }
    expect(pricesOf("test", ["Wake.", "Walk (3 stars)", "Look.", "Fire."])).toEqual({ prices: [1, 3, 2, 3], bare: ["Wake.", "Walk", "Look.", "Fire."] });
    expect(() => pricesOf("test", ["A (3 stars)", "B (3 stars)", "C"])).toThrow(/average 3.00 stars/);
  });

  test("a medium task gives 2 stars and moves nothing", () => {
    const t = at("2026-11-02T09:00:00Z");
    const v = view(simulate(line({ work: [work("medium", t)] }), t));
    expect(v).toMatchObject({ day: 1, beatsDone: 0, purse: 2, step: { key: "d1.1", price: 1, afford: true } });
  });

  test("a step with enough stars plays one beat", () => {
    const t = at("2026-11-02T09:00:00Z");
    const s = simulate(line({ work: [work("medium", t)], steps: [step("d1.1", at("2026-11-02T09:01:00Z"))] }), at("2026-11-02T10:00:00Z"));
    expect(view(s)).toMatchObject({ beatsDone: 1, purse: 1, step: { key: "d1.2", price: 2, afford: false } });
    expect(s.moved).toEqual([{ id: expect.stringContaining("d1.1"), at: at("2026-11-02T09:01:00Z") }]);
  });

  test("each step event plays the next beat whatever its key, at its own price", () => {
    const t = at("2026-11-02T09:00:00Z");
    const w = [work("big", t)];
    const other = view(simulate(line({ work: w, steps: [step("d1.4", at("2026-11-02T09:01:00Z"), 1)] }), at("2026-11-02T10:00:00Z")));
    expect(other).toMatchObject({ beatsDone: 1, purse: 2, step: { key: "d1.2" } });
    const twice = view(simulate(line({ work: w, steps: [step("d1.1", at("2026-11-02T09:01:00Z")), step("d1.1", at("2026-11-02T09:02:00Z"), 1)] }), at("2026-11-02T10:00:00Z")));
    expect(twice).toMatchObject({ beatsDone: 2, purse: 1 });
  });

  test("a step stays taken when the work that paid for it is gone, and the purse owes", () => {
    const v = view(simulate(line({ steps: [step("d1.1", at("2026-11-02T09:01:00Z"))] }), at("2026-11-02T10:00:00Z")));
    expect(v).toMatchObject({ beatsDone: 1, purse: -1, step: { key: "d1.2", afford: false } });
  });

  test("a gated step shows what it needs; the step that plays it pays the goods", () => {
    // 12 big tasks (36 stars) and 17 steps (33 stars) reach Day 3, beat 6, which needs 5 timber.
    const old = at("2026-11-01T00:00:00Z");
    const ws = Array.from({ length: 12 }, (_, i) => work("big", new Date(old.getTime() + i * 60_000)));
    const keys = [...[1, 2, 3, 4, 5, 6].map((b) => `d1.${b}`), ...[1, 2, 3, 4, 5, 6].map((b) => `d2.${b}`), ...[1, 2, 3, 4, 5].map((b) => `d3.${b}`)];
    const steps = keys.map((k, i) => step(k, new Date(old.getTime() + 3_600_000 + i * 60_000)));
    const late = at("2026-11-01T12:00:00Z");
    const timber = view(simulate(line({ work: ws, steps }), late)).goods.timber;
    const drain: Deal = { id: "d1", at: late, kind: "crafted", item: "Furniture set", paid: [{ good: "timber", amount: timber }], got: [], place: null };
    const held = view(simulate(line({ work: ws, steps, deals: [drain] }), at("2026-11-01T13:00:00Z")));
    expect(held).toMatchObject({ day: 3, beatsDone: 5, purse: 3, step: { key: "d3.6", price: 3, afford: false } });
    expect(held.step!.missing).toEqual([{ good: "timber", amount: 5 }]);
    expect(held.gate!.missing).toEqual(held.step!.missing);
    // A medium task brings timber; the step pays the gate and its 3 stars, and Day 4 opens.
    const m = work("medium", at("2026-11-02T11:00:00Z"));
    const tap = step("d3.6", at("2026-11-02T11:02:00Z"));
    const s = simulate(line({ work: [...ws, m], steps: [...steps, tap], deals: [drain] }), at("2026-11-02T11:03:00Z"));
    expect(view(s)).toMatchObject({ day: 4, beatsDone: 0, purse: 2, gate: null });
    expect(s.ledger.entries.filter((e) => e.cause === "gate:3.6")).toEqual([{ at: at("2026-11-02T11:02:00Z"), good: "timber", amount: -5, cause: "gate:3.6" }]);
  });

  test("out-of-order delivery ends in the same state", () => {
    const w = [work("medium", at("2026-11-02T09:00:00Z")), work("big", at("2026-11-02T09:05:00Z")), work("small", at("2026-11-02T09:06:00Z"))];
    const steps = [step("d1.1", at("2026-11-02T09:01:00Z")), step("d1.2", at("2026-11-02T09:07:00Z"))];
    const a = view(simulate(line({ work: w, steps }), at("2026-11-02T10:00:00Z")));
    const b = view(simulate(line({ work: [...w].reverse(), steps: [...steps].reverse() }), at("2026-11-02T10:00:00Z")));
    expect(b).toEqual(a);
    expect(a).toMatchObject({ beatsDone: 2, purse: 3 });
  });

  test("season steps cost 1, 2 and 3 over a stage", () => {
    const last = tuning().stageBeats;
    expect(seasonPrice(1)).toBe(1);
    expect(seasonPrice(2)).toBe(2);
    expect(seasonPrice(last - 1)).toBe(2);
    expect(seasonPrice(last)).toBe(3);
  });

  test("two quick taps store one event", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    const now = at("2026-11-02T09:00:00Z");
    await ingest(db, [{ id: "p1", type: "puzzles_done", occurredAt: now.toISOString(), source: "builtin", meta: { day: "2026-11-02" } }]);
    await takeStep(db, "d1.1", at("2026-11-02T09:01:00Z"));
    await expect(takeStep(db, "d1.1", at("2026-11-02T09:01:01Z"))).rejects.toThrow("That step is already taken.");
    await expect(takeStep(db, "d1.2", at("2026-11-02T09:01:02Z"))).rejects.toThrow("2 stars needed, you have 1.");
    expect(await db.select().from(events).where(eq(events.type, "step_taken"))).toHaveLength(1);
  });

  test("step_taken validates", () => {
    const base = { id: "x", occurredAt: "2026-11-02T09:00:00Z", source: "builtin", type: "step_taken" as const };
    expect(eventSchema.safeParse({ ...base, meta: { key: "d12.3", price: 2 } }).success).toBe(true);
    expect(eventSchema.safeParse({ ...base, meta: { key: "s2.1.4", price: 0 } }).success).toBe(true);
    expect(eventSchema.safeParse({ ...base, meta: { key: "d12.3" } }).success).toBe(false);
    expect(eventSchema.safeParse({ ...base, meta: { key: "d12.3", price: 100 } }).success).toBe(false);
    expect(eventSchema.safeParse({ ...base, meta: { key: "d1", price: 1 } }).success).toBe(false);
    expect(eventSchema.safeParse({ ...base, meta: { key: "x1.1", price: 1 } }).success).toBe(false);
  });
});
