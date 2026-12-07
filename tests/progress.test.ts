import { describe, expect, test } from "vitest";
import { openDb } from "../engine/db";
import { ingest } from "../engine/events";
import { playAlong } from "../engine/autoplay";
import { cap, emptyLedger, route, STORE_CAP } from "../engine/goods";
import { getStory, simulate, view, timeline, type Deal, type Timeline, type Work } from "../engine/progress";
import { seed, seedEvents } from "../engine/seed";
import { STORY } from "../engine/story";
import type { Size } from "../engine/story/types";

const H = 3_600_000;
const at = (iso: string, plusHours = 0) => new Date(Date.parse(iso) + plusHours * H);
let n = 0;
const work = (size: Size, when: Date, project = "A"): Work => ({ id: `w${String(++n).padStart(4, "0")}`, at: when, size, project, habit: false });
// `count` pieces of work one minute apart from `from`.
const batch = (count: number, size: Size, from: Date) => Array.from({ length: count }, (_, i) => work(size, new Date(from.getTime() + i * 60_000)));
// The work, with every step a player would take after it (engine/autoplay.ts).
const line = (w: Work[], deals: Deal[] = [], timeZone = "UTC"): Timeline => playAlong(timeline({ work: w, deals, timeZone }), new Date(8.64e15));
const play = (t: Timeline, now: Date) => view(simulate(t, now));

describe("progress", () => {
  test("work earns stars and moves nothing; steps move the story, and a day ends with its last step", () => {
    const t0 = at("2026-11-02T09:00:00Z");
    const w = batch(4, "big", t0);
    expect(play(timeline({ work: w }), t0)).toMatchObject({ day: 1, beatsDone: 0, purse: 12 });
    // Day 1's six steps cost 1 + 2 + 2 + 2 + 2 + 3 = 12 stars: four big tasks pay them all, and Day 2 opens.
    const s = simulate(line(w), t0);
    expect(view(s)).toMatchObject({ day: 2, beatsDone: 0, purse: 0 });
    expect(s.moved).toHaveLength(6);
    expect(s.opened.map((o) => [o.day, o.at.getTime()])).toEqual([
      [1, w[0].at.getTime()],
      [2, w[3].at.getTime() + 1],
    ]);
  });

  test("routing: an empty store, then the current gate, then the next gate, then the lowest store, then timber", () => {
    const l = emptyLedger();
    const now = { current: null, next: null };
    const timber15 = { all: [{ good: "timber" as const, amount: 15 }], or: null };
    const fibre10 = { all: [{ good: "fibre" as const, amount: 10 }], or: null };
    // Day 2: no store is open yet.
    expect(route(l, now, 2)).toBe("timber");
    // Day 12: food, water open. Both empty: food first.
    expect(route(l, { current: timber15, next: fibre10 }, 12)).toBe("food");
    l.stock.food = 20;
    expect(route(l, { current: timber15, next: fibre10 }, 12)).toBe("water");
    l.stock.water = 30;
    expect(route(l, { current: timber15, next: fibre10 }, 12)).toBe("timber");
    l.stock.timber = 15;
    expect(route(l, { current: timber15, next: fibre10 }, 12)).toBe("fibre");
    l.stock.fibre = 10;
    expect(route(l, { current: timber15, next: fibre10 }, 12)).toBe("food");
    // Every store full: timber.
    l.stock.food = l.stock.water = cap(l, "food", 12)!;
    expect(route(l, now, 12)).toBe("timber");
  });

  test("a gate that needs a pearl or coins fills from coins once coins exist", () => {
    const l = emptyLedger();
    l.stock.food = l.stock.water = l.stock.firewood = 50;
    const pearlOrCoins = { all: [{ good: "pearls" as const, amount: 1 }], or: [{ good: "coins" as const, amount: 30 }] };
    expect(route(l, { current: pearlOrCoins, next: null }, 100)).toBe("coins");
  });

  test("daily use happens at the owner's midnight, in any time zone and across a daylight-saving change", () => {
    // 20 big tasks on Nov 20, played along, reach Day 6, so food and water are in daily use from the first midnight.
    const start = batch(20, "big", at("2026-11-20T12:00:00Z"));
    const a = work("small", at("2026-11-28T06:00:00Z"));
    const b = work("small", at("2026-11-28T09:00:00Z"));
    const uses = (timeZone: string) => simulate(line([...start, a, b], [], timeZone), at("2026-11-28T10:00:00Z")).ledger.entries.filter((e) => e.cause.startsWith("use:") && e.good === "food");
    // The Nov 27 use is stamped at the owner's own midnight: 00:00 UTC, or 08:00 UTC for Los Angeles (PST).
    expect(uses("UTC").find((e) => e.cause === "use:2026-11-27")!.at).toEqual(at("2026-11-28T00:00:00Z"));
    expect(uses("America/Los_Angeles").find((e) => e.cause === "use:2026-11-27")!.at).toEqual(at("2026-11-28T08:00:00Z"));
    expect(uses("UTC")).toHaveLength(8);
    expect(uses("America/Los_Angeles")).toHaveLength(8);
    // Los Angeles springs forward on 2026-03-08: from Mar 7 to Mar 9 is still exactly two midnights.
    const spring = batch(20, "big", at("2026-03-07T12:00:00Z"));
    const dst = simulate(line(spring, [], "America/Los_Angeles"), at("2026-03-09T12:00:00Z")).ledger.entries.filter((e) => e.cause.startsWith("use:") && e.good === "food");
    expect(dst.map((e) => e.cause)).toEqual(["use:2026-03-07", "use:2026-03-08"]);
  });

  test("an empty store stops the settlers, and one good day restarts them", () => {
    // 200 big tasks in a day reach Day 42: Elias has joined and takes a job.
    const t0 = at("2026-06-01T09:00:00Z");
    const start = batch(200, "big", t0);
    const settled = play(line(start), t0);
    expect(settled.day).toBe(42);
    expect(settled.settlers.map((s) => s.name)).toEqual(["Elias"]);
    // A month away: the stores run dry and the settlers stop.
    const away = at("2026-07-10T09:00:00Z");
    expect(play(line(start), away).stopped).toBe(true);
    // Back for one day: each task's shares go to the empty stores first, and only the player makes anything.
    const back = batch(3, "medium", away);
    const day1 = simulate(line([...start, ...back]), at("2026-07-10T20:00:00Z"));
    expect(view(day1).stopped).toBe(true);
    for (const w of back) expect(day1.ledger.entries.filter((e) => e.cause === w.id && e.amount > 0)).toHaveLength(2);
    // After the owner's midnight every store has something left, so the settlers work again.
    const next = work("small", at("2026-07-11T09:00:00Z"));
    const day2 = simulate(line([...start, ...back, next]), next.at);
    expect(view(day2).stopped).toBe(false);
    expect(day2.ledger.entries.filter((e) => e.cause === next.id && e.amount > 0)).toHaveLength(2);
  });

  test("stores never go past their cap: 30 until the hut, 60 from it, more with storehouses", () => {
    const t0 = at("2026-11-02T09:00:00Z");
    const early = play(line(batch(14, "big", t0)), t0);
    expect(early.day).toBeLessThan(11);
    expect(early.caps.food).toBe(STORE_CAP.start);
    expect(early.goods.food).toBeLessThanOrEqual(STORE_CAP.start);
    const later = play(line(batch(60, "big", t0)), t0);
    expect(later.day).toBeGreaterThanOrEqual(11);
    expect(later.caps).toEqual({ food: STORE_CAP.hut, water: STORE_CAP.hut, firewood: STORE_CAP.hut });
    expect(later.goods.food).toBe(STORE_CAP.hut);
    const l = emptyLedger();
    l.crafted.push("Storehouse");
    expect(cap(l, "water", 70)).toBe(120);
    l.crafted.push("Smokehouse");
    expect(cap(l, "food", 70)).toBe(180);
    expect(cap(l, "timber", 70)).toBeNull();
  });

  test("replaying the same events gives the same state, and every unit traces back", async () => {
    const NOW = new Date("2026-11-30T12:00:00Z");
    const a = await openDb({ kind: "pglite-memory" });
    await seed(a, NOW);
    const b = await openDb({ kind: "pglite-memory" });
    await seed(b, NOW);
    const c = await openDb({ kind: "pglite-memory" });
    await ingest(c, [...seedEvents(NOW)].reverse());
    const first = JSON.stringify(await getStory(a, NOW));
    expect(JSON.stringify(await getStory(a, NOW))).toBe(first);
    expect(JSON.stringify(await getStory(b, NOW))).toBe(first);
    expect(JSON.stringify(await getStory(c, NOW))).toBe(first);
    const story = await getStory(a, NOW);
    for (const [good, stock] of Object.entries(story.goods)) expect(story.entries.filter((e) => e.good === good).reduce((t, e) => t + e.amount, 0), good).toBe(stock);
    for (const e of story.entries) expect(e.cause).toMatch(/^(seed-|use:|gate:|spend:|got:|idle:|roll:|chest:|festival:|comb:)/);
  });

  // Big tasks one minute apart until clue 3 has been found, which marks chest 1. Returns what it took.
  const untilChest = () => {
    const w: Work[] = [];
    const t0 = at("2026-11-02T09:00:00Z");
    while (view(simulate(line(w), t0)).clues.length < 3) w.push(work("big", new Date(t0.getTime() + w.length * 60_000)));
    return w;
  };
  const next = (w: Work[], size: Size) => work(size, new Date(w[w.length - 1].at.getTime() + 60_000));

  test("rolls and chests are the same on every replay", () => {
    const t0 = at("2026-11-02T09:00:00Z");
    const w = [...untilChest(), ...batch(6, "big", at("2026-11-02T20:00:00Z"))];
    const a = JSON.stringify(simulate(line(w), t0).ledger.entries);
    expect(JSON.stringify(simulate(line([...w].reverse()), t0).ledger.entries)).toBe(a);
    expect(simulate(line(w), t0).treats).toBeGreaterThan(0);
  });

  test("clue 3 marks chest 1, which the next big task opens", () => {
    const w = untilChest();
    const t0 = w[0].at;
    expect(view(simulate(line(w), t0)).chests).toEqual([{ chest: 1, clue: 3, opened: false }]);
    const opener = next(w, "big");
    const s = simulate(line([...w, opener]), t0);
    expect(view(s).chests).toEqual([{ chest: 1, clue: 3, opened: true }]);
    expect(s.chests[0]).toMatchObject({ openedBy: opener.id });
    expect(s.ledger.entries.some((e) => e.cause === "chest:1") || s.treats > 0).toBe(true);
  });

  test("two medium tasks open a waiting chest, small ones never do", () => {
    const w = untilChest();
    const t0 = w[0].at;
    const smalls = [next(w, "small")];
    smalls.push(next(smalls, "small"));
    expect(view(simulate(line([...w, ...smalls]), t0)).chests[0].opened).toBe(false);
    const m1 = next(smalls, "medium");
    const m2 = next([m1], "medium");
    expect(view(simulate(line([...w, ...smalls, m1]), t0)).chests[0].opened).toBe(false);
    expect(view(simulate(line([...w, ...smalls, m1, m2]), t0)).chests[0].opened).toBe(true);
  });
});
