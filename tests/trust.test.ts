// A story you can trust (28b): a step once taken stays taken, and nothing that arrives later rewrites the past.
// Property tests: each runs 200 random histories (fast-check).
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { playAlong } from "../engine/autoplay";
import { openDb } from "../engine/db";
import { ingest } from "../engine/events";
import { getStory, simulate, timeline, view, type Deal, type Timeline, type Work } from "../engine/progress";
import { setTypeSize } from "../engine/setup";
import { STORY } from "../engine/story";
import type { Size } from "../engine/story/types";

const RUNS = { numRuns: 200 };
const DAY = 86_400_000;
const T0 = Date.parse("2026-03-01T00:00:00Z");
const END = new Date(T0 + 41 * DAY);
const sizeArb = fc.constantFrom<Size>("small", "medium", "big");
// A piece of work somewhere in 40 days.
const pieceArb = fc.record({ day: fc.integer({ min: 0, max: 39 }), minute: fc.integer({ min: 0, max: 1439 }), size: sizeArb });
type Piece = { day: number; minute: number; size: Size };
const toWork = (p: Piece, id: string): Work => ({ id, at: new Date(T0 + p.day * DAY + p.minute * 60_000), size: p.size, project: "A", habit: false });
const history = (pieces: Piece[]): Timeline => playAlong(timeline({ work: pieces.map((p, i) => toWork(p, `w${String(i).padStart(4, "0")}`)) }), END);
const position = (t: Timeline, at: Date) => {
  const s = simulate(t, at);
  return { day: s.day, beats: s.beats, moved: s.moved.length };
};

describe("trust", () => {
  test("work arriving late, at any earlier time, never moves the story back, and every step event plays", () => {
    fc.assert(
      fc.property(fc.array(pieceArb, { minLength: 20, maxLength: 120 }), fc.array(pieceArb, { minLength: 1, maxLength: 10 }), (pieces, late) => {
        const t = history(pieces);
        const before = position(t, END);
        const after = position({ ...t, work: [...t.work, ...late.map((p, i) => toWork(p, `x${i}`))] }, END);
        expect(after.day * 100 + after.beats).toBeGreaterThanOrEqual(before.day * 100 + before.beats);
        expect(before.moved).toBe(t.steps.length);
        expect(after.moved).toBe(t.steps.length);
      }),
      RUNS,
    );
  });

  test("a time zone change leaves the story at that moment and the goods before it as they were", () => {
    const zones = ["UTC", "America/Los_Angeles", "Asia/Tokyo", "Europe/Berlin", "Pacific/Auckland"];
    fc.assert(
      fc.property(fc.array(pieceArb, { minLength: 20, maxLength: 80 }), fc.integer({ min: 1, max: 40 * 24 }), fc.constantFrom(...zones), fc.constantFrom(...zones), (pieces, hour, from, to) => {
        const t = { ...history(pieces), timeZone: from };
        const at = new Date(T0 + hour * 3_600_000);
        const moved: Timeline = { ...t, timeZone: to, zones: [{ until: at.toISOString(), zone: from }] };
        const a = simulate(t, at);
        const b = simulate(moved, at);
        expect([b.day, b.beats, b.purse, [...b.passed].sort()]).toEqual([a.day, a.beats, a.purse, [...a.passed].sort()]);
        const past = (s: typeof a) => JSON.stringify(s.ledger.entries.filter((e) => e.at.getTime() < at.getTime()));
        expect(past(b)).toBe(past(a));
      }),
      RUNS,
    );
  });

  test("a size override set later leaves the story as it was", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    let n = 0;
    const types = ["outreach_sent", "post_published", "learning_done", "shipped"] as const;
    await fc.assert(
      fc.asyncProperty(fc.array(fc.record({ type: fc.constantFrom(...types), minute: fc.integer({ min: 0, max: 600 }) }), { minLength: 1, maxLength: 5 }), fc.constantFrom(...types), sizeArb, async (list, type, size) => {
        const now = new Date(T0 + 2 * DAY);
        await ingest(db, list.map((e) => ({ id: `e${++n}`, type: e.type, project: "A", occurredAt: new Date(T0 + e.minute * 60_000).toISOString(), source: "test" })));
        const before = JSON.stringify(await getStory(db, now));
        await setTypeSize(db, type, size);
        expect(JSON.stringify(await getStory(db, now))).toBe(before);
      }),
      RUNS,
    );
  }, 120_000);

  test("a gate short on replay: the step plays and the stock goes below zero", () => {
    const gated = new Set(STORY.days.flatMap((d) => d.gates.map((g) => `d${d.day}.${g.beat}`)));
    fc.assert(
      fc.property(fc.array(pieceArb, { minLength: 60, maxLength: 120 }), (pieces) => {
        const t = history(pieces);
        const step = t.steps.find((x) => gated.has(x.key));
        fc.pre(step !== undefined);
        const [d, b] = step!.key.slice(1).split(".").map(Number);
        const need = STORY.days[d - 1].gates.find((g) => g.beat === b)!.need;
        // Everything of the gate's goods is spent just before the step ("drain" sorts before "play-").
        const stock = view(simulate({ ...t, steps: t.steps.filter((x) => x.at < step!.at || x.id < step!.id), work: t.work.filter((w) => w.at <= step!.at) }, step!.at)).goods;
        const paid = need.all.filter((a) => stock[a.good] > 0).map((a) => ({ good: a.good, amount: stock[a.good] }));
        fc.pre(paid.length > 0);
        const drain: Deal = { id: "drain", at: step!.at, kind: "crafted", item: "Furniture set", paid, got: [], place: null };
        const s = simulate({ ...t, deals: [drain], work: t.work.filter((w) => w.at <= step!.at), steps: t.steps.filter((x) => x.at <= step!.at) }, step!.at);
        expect(s.passed.has(`${d}.${b}`)).toBe(true);
        expect(s.moved.some((m) => m.id === step!.id)).toBe(true);
        expect(Object.values(s.ledger.stock).some((v) => v < 0)).toBe(true);
      }),
      RUNS,
    );
  });

  test("a step event with no next beat waits, then plays the moment a season opens", () => {
    // Days 1 to 180 and season 1 played along, 40 seconds a task; season 1 ends on Jan 2 and season 2 starts Jan 30.
    const start = Date.parse("2026-01-01T11:00:00Z");
    const stars = 3640 + 3 * 80;
    const work: Work[] = Array.from({ length: Math.ceil(stars / 3) }, (_, i) => ({ id: `w${String(i).padStart(5, "0")}`, at: new Date(start + i * 40_000), size: "big", project: "A", habit: false }));
    const base = playAlong(timeline({ work }), new Date(start + DAY));
    const ended = simulate(base, new Date("2026-01-10T00:00:00Z")).seasons[0];
    expect(ended.endedAt).not.toBeNull();
    const opens = Date.parse("2026-01-30T00:00:00Z");
    fc.assert(
      fc.property(fc.array(fc.integer({ min: ended.endedAt!.getTime() + 1, max: opens - 1 }), { minLength: 1, maxLength: 10 }), (times) => {
        const waiting = times.map((ms, i) => ({ id: `wait-${i}`, at: new Date(ms), key: "s1.3.40", price: 2 }));
        const t = { ...base, steps: [...base.steps, ...waiting] };
        const before = simulate(t, new Date(opens - 1));
        expect(before.seasons).toHaveLength(1);
        const after = simulate(t, new Date(opens + 60_000));
        expect(after.seasons[1]).toMatchObject({ n: 2, stage: 1, beats: times.length });
        expect(after.moved.filter((m) => m.id.startsWith("wait-")).map((m) => m.at.getTime())).toEqual(times.map(() => opens));
        expect(after.purse).toBe(before.purse - 2 * times.length);
      }),
      RUNS,
    );
  }, 120_000);
});
