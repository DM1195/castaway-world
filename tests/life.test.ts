import { describe, expect, test } from "vitest";
import { eventSchema } from "../engine/events";
import { seed } from "../engine/seed";
import { openDb } from "../engine/db";
import { beachcomb, build, buyFloating, craft, furnish, holdFestival, moveSettler, sell } from "../engine/deals";
import { ingest } from "../engine/events";
import { playAlong } from "../engine/autoplay";
import { getStory, simulate, timeline, view, type Deal, type Timeline, type Work } from "../engine/progress";
import { builtinIssues } from "../app/_lib/events-api";
import { BASE_PRICES, combOptions, constellationsOn, FISH, floatingItems, furnitureProblem, GLASS, haul, placeProblem, RARE_PRICES, SHELLS, settlerLine, TRADE_PLACES, weekOf, weekPrices } from "../engine/life";
import { clipFor, CLIPS, listenerFor, sample, seasonAction, settlerAt } from "../app/_world/walk/actions";
import { placeLevels } from "../app/_world/walk/ambient";
import { namedPoints } from "../app/_world/walk/points";
import { DOORS, PLACES } from "../engine/island";
import { ACTIONS, type Action } from "../engine/names";
import { STORY } from "../engine/story";

const meta = (type: string, m: unknown) => eventSchema.safeParse({ id: "e1", type, occurredAt: "2026-11-29T12:00:00Z", source: "builtin", meta: m }).success;

describe("island-life events", () => {
  test("the API refuses the island-life events", () => {
    for (const type of ["crafted", "built", "sold", "bought", "festival_held", "beachcombed", "settler_moved", "furnished"]) {
      expect(builtinIssues([{ source: "todo", type }], () => "")).toHaveLength(1);
    }
  });

  test("island-life events need their meta", () => {
    expect(meta("crafted", { item: "Lanterns" })).toBe(false);
    expect(meta("crafted", { item: "Lanterns", paid: [{ good: "iron", amount: 5 }, { good: "fibre", amount: 5 }] })).toBe(true);
    expect(meta("sold", { where: "market", good: "timber", amount: 0, coins: 2 })).toBe(false);
    expect(meta("beachcombed", { after: "a1", pick: "rock", name: "x" })).toBe(false);
  });
});

describe("island-life rules", () => {
  test("weeks run Monday to Sunday", () => {
    expect(weekOf("2026-11-23")).toBe("2026-11-29");
    expect(weekOf("2026-11-29")).toBe("2026-11-29");
    expect(weekOf("2026-11-30")).toBe("2026-12-06");
  });

  test("week prices are seeded by the week and stay within half and one and a half times the base", () => {
    expect(weekPrices("2026-11-29")).toEqual(weekPrices("2026-11-29"));
    const timber = new Set<number>();
    for (let i = 0; i < 52; i++) {
      const week = new Date(Date.parse("2026-01-04T00:00:00Z") + i * 7 * 86_400_000).toISOString().slice(0, 10);
      const p = weekPrices(week);
      for (const [g, v] of Object.entries(p)) {
        const base = BASE_PRICES[g as keyof typeof BASE_PRICES];
        expect(v).toBeGreaterThanOrEqual(Math.max(1, Math.round(base * 0.5)));
        expect(v).toBeLessThanOrEqual(Math.round(base * 1.5));
      }
      timber.add(p.timber);
    }
    expect(timber.size).toBeGreaterThanOrEqual(2);
  });

  test("the Floating Market brings 5 rare finds, the same all week", () => {
    const items = floatingItems("2026-11-29");
    expect(items).toHaveLength(5);
    expect(items).toEqual(floatingItems("2026-11-29"));
    for (const i of items) {
      expect(Object.keys(RARE_PRICES)).toContain(i.good);
      expect(i.price).toBe(RARE_PRICES[i.good as keyof typeof RARE_PRICES]);
    }
  });

  test("trade islands buy what 09 lists", () => {
    expect(TRADE_PLACES.map((p) => ({ id: p.id, opens: p.opens, sundays: p.sundays, goods: p.goods }))).toEqual([
      { id: "saltcomb", opens: 52, sundays: false, goods: ["food", "timber"] },
      { id: "ember-isle", opens: 85, sundays: false, goods: ["food", "fibre"] },
      { id: "stillwater", opens: 85, sundays: false, goods: ["food"] },
      { id: "floating-market", opens: 85, sundays: true, goods: ["pearls", "seaGlass"] },
    ]);
  });

  test("settler lines: the job line in voice, friend before Day 76, the empty-store line, the job name with no line", () => {
    expect(settlerLine("Mira", "Fisher", false, 60, "Biscuit")).toBe("\"I'm good with nets. I'll take the boats today.\"");
    expect(settlerLine("Mira", "Fisher", true, 60, "Biscuit")).toBe("\"No food, no fishing. Sorry, friend.\"");
    expect(settlerLine("Mira", "Fisher", true, 80, "Biscuit")).toMatch(/Sorry, Captain\."$/);
    expect(settlerLine("Teo", "Water carrier", false, 60, "Biscuit")).toBe("\"Water? Fine. Can I take your Biscuit?\"");
    expect(settlerLine("Elias", "Fisher", false, 60, "Biscuit")).toBe("Fisher");
  });

  test("constellations are named on Days 113, 139 and 180", () => {
    expect(constellationsOn(113, false)).toEqual([]);
    expect(constellationsOn(114, false)).toHaveLength(9);
    expect(constellationsOn(114, false)[0]).toBe("The Heron");
    expect(constellationsOn(140, false)).toHaveLength(11);
    expect(constellationsOn(140, false).at(-1)).toBe("the Lark");
    expect(constellationsOn(180, true)).toHaveLength(12);
    expect(constellationsOn(180, true).at(-1)).toBe("the Halcyon");
  });

  test("the tide line offers a shell, sea glass and a bottle, the same for the same task", () => {
    const o = combOptions("w1");
    expect(o).toEqual(combOptions("w1"));
    expect(o.map((x) => x.pick)).toEqual(["shell", "seaGlass", "bottle"]);
    expect(SHELLS).toContain(o[0].name);
    expect(GLASS).toContain(o[1].name);
  });

  test("a build stands on dry land, clear of buildings and other builds", () => {
    expect(placeProblem(20, 44, [])).toBeNull();
    expect(placeProblem(10, 37, [])).toContain("Too close");
    expect(placeProblem(0, 90, [])).toContain("dry land");
    expect(placeProblem(20, 44, [{ x: 21, z: 44 }])).toContain("already");
  });

  test("the haul counts the week by settler, by project and habits", () => {
    const at = new Date("2026-11-25T12:00:00Z");
    const made = [
      { at, good: "food" as const, amount: 10, settler: "Mira", project: null },
      { at, good: "timber" as const, amount: 5, settler: null, project: "A" },
      { at, good: "food" as const, amount: 5, settler: null, project: "A" },
      { at, good: "food" as const, amount: 5, settler: null, project: null },
      { at: new Date("2026-11-20T12:00:00Z"), good: "food" as const, amount: 9, settler: null, project: null },
    ];
    expect(haul(made, new Date("2026-11-23T00:00:00Z"), new Date("2026-11-30T00:00:00Z"))).toEqual({
      settlers: [{ name: "Mira", goods: [{ good: "food", amount: 10 }] }],
      projects: [{ project: "A", goods: [{ good: "food", amount: 5 }, { good: "timber", amount: 5 }] }],
      habits: [{ good: "food", amount: 5 }],
    });
  });

  test("the furniture set", () => {
    expect(furnitureProblem("chair", 1.4, 0, 80, [])).toBe("Keep it inside the walls.");
    expect(furnitureProblem("chair", 0, 1.0, 80, [])).toBe("Keep the doorway clear.");
    expect(furnitureProblem("chair", 0.95, -0.5, 80, [])).toBe("Something already stands here.");
    expect(furnitureProblem("rug", 0.95, -0.5, 80, [])).toBeNull();
    expect(furnitureProblem("plant", -0.5, -0.5, 80, [])).toBeNull();
    expect(furnitureProblem("plant", -0.5, -0.5, 80, [{ piece: "shelf", x: -0.5, z: -0.3 }])).toBe("Something already stands here.");
    expect(furnitureProblem("rug", -0.5, -0.5, 80, [{ piece: "shelf", x: -0.5, z: -0.3 }])).toBeNull();
    expect(meta("furnished", { piece: "chair", x: -0.5, z: -0.5, turn: 0 })).toBe(true);
    expect(meta("furnished", { piece: "chair", x: 9, z: -0.5, turn: 0 })).toBe(false);
  });
});

describe("daily use", () => {
  test("tonight's use", async () => {
    const { dailyUse } = await import("../engine/goods");
    expect(dailyUse(3)).toEqual([{ good: "food", amount: 1 }, { good: "water", amount: 1 }, { good: "firewood", amount: 0 }]);
    expect(dailyUse(70)).toEqual([{ good: "food", amount: 6 }, { good: "water", amount: 6 }, { good: "firewood", amount: 4 }]);
  });
});

const T0 = Date.parse("2026-11-02T09:00:00Z");
const SUNDAY = new Date("2026-11-29T12:00:00Z");
const MONDAY = new Date("2026-11-30T12:00:00Z");
const works = (n: number, size: Work["size"], from = T0, step = 60_000, idp = "w"): Work[] => Array.from({ length: n }, (_, i) => ({ id: `${idp}${i}`, at: new Date(from + i * step), size, project: "A", habit: false }));
// The story at `now`, with every step a player would take after each piece of work (engine/autoplay.ts).
const run = (t: Timeline, now: Date) => view(simulate(playAlong(t, now), now));

describe("island life in the story", () => {
  test("a deal takes what it paid and adds what it got, and every unit still traces back", () => {
    const w = works(16, "big");
    const at = new Date(T0 + 30 * 60_000);
    const deal: Deal = { id: "d1", at, kind: "sold", item: "market", paid: [{ good: "timber", amount: 10 }], got: [{ good: "coins", amount: 7 }], place: null };
    const v = run(timeline({ work: w, deals: [deal] }), new Date(T0 + 60 * 60_000));
    expect(v.entries).toContainEqual(expect.objectContaining({ good: "timber", amount: -10, cause: "spend:d1" }));
    expect(v.entries).toContainEqual(expect.objectContaining({ good: "coins", amount: 7, cause: "got:d1" }));
    expect(v.goods.coins).toBe(7);
    for (const good of Object.keys(v.goods) as (keyof typeof v.goods)[]) {
      expect(v.entries.filter((e) => e.good === good).reduce((t, e) => t + e.amount, 0)).toBe(v.goods[good]);
    }
  });

  test("a crafted item counts from its moment, a built one is placed", () => {
    const at = new Date(T0 + 60_000);
    const crafted: Deal = { id: "c1", at, kind: "crafted", item: "Storehouse", paid: [], got: [], place: null };
    const built: Deal = { id: "b1", at, kind: "built", item: "fence", paid: [], got: [], place: { x: 10, z: 45, turn: 0 } };
    const v = run(timeline({ work: works(1, "big"), deals: [crafted, built] }), new Date(T0 + 3_600_000));
    expect(v.crafted).toContain("Storehouse");
    expect(v.placed).toEqual([{ id: "b1", item: "fence", x: 10, z: 45, turn: 0 }]);
  });

  test("the day's first finished puzzle gives the companion a treat", () => {
    const a1 = { id: "a1", at: SUNDAY };
    const a2 = { id: "a2", at: new Date("2026-11-29T13:00:00Z") };
    const a3 = { id: "a3", at: MONDAY };
    const v = run(timeline({ puzzles: [a1, a2, a3] }), MONDAY);
    expect(v.treats).toBe(2);
    expect(v.treatToday).toBe(true);
    const w = run(timeline({ puzzles: [a1, a2] }), MONDAY);
    expect(w.treats).toBe(1);
    expect(w.treatToday).toBe(false);
  });

  test("a furnished piece shows, but no furniture is offered before the set is made", () => {
    const v = run(timeline({ furnished: [{ id: "f1", at: SUNDAY, piece: "chair", x: -0.5, z: -0.5, turn: 0 }] }), SUNDAY);
    expect(v.furnished).toEqual([{ id: "f1", piece: "chair", x: -0.5, z: -0.5, turn: 0 }]);
    expect(v.furniture).toEqual([]);
  });

  test("beachcombing: the day's first small task or puzzle opens the tide line once", () => {
    const at = new Date("2026-11-29T10:00:00Z");
    const medium: Work = { id: "m1", at, size: "medium", project: "A", habit: false };
    const small: Work = { id: "s1", at: new Date(at.getTime() + 60_000), size: "small", project: "A", habit: false };
    const now = new Date("2026-11-29T12:00:00Z");
    expect(run(timeline({ work: [medium] }), now).beachcomb).toBeNull();
    expect(run(timeline({ work: [medium, small] }), now).beachcomb?.after).toBe("s1");
    const early = { id: "a1", at: new Date(at.getTime() - 60_000) };
    expect(run(timeline({ work: [medium, small], puzzles: [early] }), now).beachcomb?.after).toBe("a1");
    const done = run(timeline({ work: [small], combs: [{ id: "c1", at: new Date(at.getTime() + 120_000), after: "s1", pick: "shell", name: "Cowrie" }] }), now);
    expect(done.beachcomb).toBeNull();
    expect(done.collections.find((c) => c.name === "Shells")!.have).toEqual(["Cowrie"]);
    expect(run(timeline({ work: [small] }), new Date("2026-11-30T12:00:00Z")).beachcomb).toBeNull();
  });

  test("a settler's job before today shows when it changed", () => {
    const w = works(200, "big", Date.parse("2026-06-01T09:00:00Z"));
    const first = run(timeline({ work: w }), new Date("2026-06-01T20:00:00Z"));
    const elias = first.settlers.find((x) => x.name === "Elias")!;
    expect(first.day).toBeGreaterThanOrEqual(42);
    const move = { id: "mv1", at: new Date("2026-06-02T08:00:00Z"), settler: "Elias", job: "Scholar" };
    const next = run(timeline({ work: w, moves: [move] }), new Date("2026-06-02T12:00:00Z"));
    const e2 = next.settlers.find((x) => x.name === "Elias")!;
    expect(e2.job).toBe("Scholar");
    expect(e2.before).toBe(elias.job);
  });

  test("fish are logged while someone fishes", () => {
    const w = works(200, "big", Date.parse("2026-06-01T09:00:00Z"));
    const more = works(3, "medium", Date.parse("2026-06-02T09:00:00Z"), 60_000, "x");
    const move = { id: "mv1", at: new Date("2026-06-02T08:00:00Z"), settler: "Elias", job: "Fisher" };
    const v = run(timeline({ work: [...w, ...more], moves: [move] }), new Date("2026-06-02T12:00:00Z"));
    const fish = v.collections.find((c) => c.name === "Fish")!.have;
    expect(fish.length).toBeGreaterThan(0);
    for (const f of fish) expect(FISH).toContain(f);
  });
});

const at = async (day: number) => {
  const db = await openDb({ kind: "pglite-memory" });
  await seed(db, SUNDAY, day);
  return db;
};

describe("island-life actions", () => {
  test("furnish: refused without the set and for a piece that is not in it", async () => {
    const db = await at(70);
    await expect(furnish(db, "chair", { x: -0.5, z: -0.5, turn: 0 }, SUNDAY)).rejects.toThrow("Make the furniture set at the workshop first.");
    await expect(furnish(db, "sofa", { x: -0.5, z: -0.5, turn: 0 }, SUNDAY)).rejects.toThrow("There is no sofa in the furniture set.");
  });

  test("the festival of Day 73 opens a chest; the next one waits 28 owner-local days", async () => {
    const db = await at(74);
    const v = await getStory(db, SUNDAY);
    expect(v.festival.last).not.toBeNull();
    expect(v.festival.open).toBe(false);
    expect(v.entries.some((e) => e.cause === "festival:day73")).toBe(true);
    await expect(holdFestival(db, SUNDAY)).rejects.toThrow("The next festival is from");
    const later = new Date(Date.parse(v.festival.next!) + 12 * 3_600_000);
    expect((await getStory(db, later)).festival.open).toBe(true);
  });

  test("craft: refused before the workshop and when short, boat paint made with pearls", async () => {
    const early = await at(23);
    await expect(craft(early, "Lanterns", SUNDAY)).rejects.toThrow("The workshop opens on Day 67.");
    const db = await at(70);
    await expect(craft(db, "Storehouse", SUNDAY)).rejects.toThrow("Not enough stone");
    const before = (await getStory(db, SUNDAY)).goods.pearls;
    await craft(db, "Boat paint", SUNDAY);
    const after = await getStory(db, SUNDAY);
    expect(after.goods.pearls).toBe(before - 2);
    expect(after.crafted).toContain("Boat paint");
  });

  test("build: placed where you stand, once a spot is free", async () => {
    const db = await at(70);
    const before = (await getStory(db, SUNDAY)).goods.timber;
    await build(db, "fence", { x: 20, z: 44, turn: 0.5 }, SUNDAY);
    const v = await getStory(db, SUNDAY);
    expect(v.placed).toHaveLength(1);
    expect(v.placed[0].item).toBe("fence");
    expect(v.goods.timber).toBe(before - 10);
    await expect(build(db, "fence", { x: 20.5, z: 44, turn: 0 }, SUNDAY)).rejects.toThrow("already");
    await expect(build(db, "statue", { x: 24, z: 44, turn: 0 }, SUNDAY)).rejects.toThrow("Statue opens on Day 74.");
  });

  test("sell: Sundays only, in lots of 5, never below tonight's use, at the week's price", async () => {
    const db = await at(70);
    const v0 = await getStory(db, SUNDAY);
    await sell(db, "market", "timber", 25, SUNDAY);
    const v1 = await getStory(db, SUNDAY);
    expect(v1.goods.coins - v0.goods.coins).toBe(5 * weekPrices("2026-11-29").timber);
    await expect(sell(db, "market", "timber", 7, SUNDAY)).rejects.toThrow("lots of 5");
    const food = v1.goods.food;
    const spare = food - (v1.use.find((u) => u.good === "food")?.amount ?? 0);
    await expect(sell(db, "market", "food", (Math.floor(spare / 5) + 1) * 5, SUNDAY)).rejects.toThrow("You can spare");
    await expect(sell(db, "market", "timber", 5, MONDAY)).rejects.toThrow("The market is open on Sundays.");
  });

  test("the Floating Market sells each of its 5 items once a week", async () => {
    const db = await at(86);
    const v0 = await getStory(db, SUNDAY);
    await buyFloating(db, 0, SUNDAY);
    const v1 = await getStory(db, SUNDAY);
    expect(v1.market.floating[0].bought).toBe(true);
    expect(v0.goods.coins - v1.goods.coins).toBe(v0.market.floating[0].price);
    await expect(buyFloating(db, 0, SUNDAY)).rejects.toThrow("already");
    await sell(db, "floating-market", "pearls", 1, SUNDAY);
    expect((await getStory(db, SUNDAY)).goods.coins - v1.goods.coins).toBe(30);
  });

  test("beachcombing writes one pick a day", async () => {
    const db = await at(23);
    await expect(beachcomb(db, "shell", SUNDAY)).rejects.toThrow("Nothing on the tide line");
    await ingest(db, [{ id: "small1", type: "outreach_sent", project: "Harbor Bakery", occurredAt: "2026-11-29T11:00:00Z", source: "test" }]);
    const v0 = await getStory(db, SUNDAY);
    const option = v0.beachcomb!.options[1];
    await beachcomb(db, "seaGlass", SUNDAY);
    const v1 = await getStory(db, SUNDAY);
    expect(v1.goods.seaGlass - v0.goods.seaGlass).toBe(1);
    expect(v1.collections.find((c) => c.name === "Sea glass colors")!.have).toContain(option.name);
    await expect(beachcomb(db, "seaGlass", SUNDAY)).rejects.toThrow();
  });

  test("moving a settler holds for the day", async () => {
    const db = await at(70);
    await moveSettler(db, "Elias", "Scholar", SUNDAY);
    expect((await getStory(db, SUNDAY)).settlers.find((s) => s.name === "Elias")!.job).toBe("Scholar");
    expect((await getStory(db, MONDAY)).settlers.find((s) => s.name === "Elias")!.job).not.toBe("Scholar");
    await expect(moveSettler(db, "Nahla", "Healer", SUNDAY)).rejects.toThrow("is not on the island");
    await expect(moveSettler(db, "Elias", "Pirate", SUNDAY)).rejects.toThrow("There is no job called Pirate.");
  });
});

// 28d: named points, varied steps, listeners, season actions, the new clips and the sound of the place.
describe("more life", () => {
  test("named points", () => {
    const points = namedPoints();
    const names = points.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    for (const key of Object.keys(PLACES)) expect(names).toContain(key);
    expect(names).toContain("bottle");
    for (let i = 1; i <= 5; i++) expect(names).toContain(`beacon-${i}`);
    expect(names.filter((n) => n.startsWith("door:")).length).toBe(DOORS.length);
    for (const p of points) expect(Number.isFinite(p.at[0]) && Number.isFinite(p.at[1])).toBe(true);
  });

  test("talk and search vary", () => {
    const talks = new Set<Action>();
    const searches = new Set<Action>();
    for (let d = 1; d <= 30; d++)
      for (let b = 1; b <= 5; b++) {
        talks.add(clipFor("talk", d, b));
        searches.add(clipFor("search", d, b));
        expect(clipFor("talk", d, b)).toBe(clipFor("talk", d, b));
      }
    expect([...talks].sort()).toEqual(["give", "point", "talk", "wave"]);
    expect([...searches].sort()).toEqual(["kneel", "point", "search"]);
    expect(clipFor("hammer", 3, 2)).toBe("hammer");
  });

  test("a talk step's listener", () => {
    const settlers = [
      { name: "A", job: "Fisher" },
      { name: "B", job: "Woodcutter" },
    ];
    const l = listenerFor(settlers, settlerAt("Fisher", 0, 0), 0)!;
    expect(l.name).toBe("A");
    expect(Math.abs(Math.hypot(l.meet[0] - l.to[0], l.meet[1] - l.to[1]) - 1.4)).toBeLessThan(1e-9);
    expect(listenerFor(settlers, [200, 200], 0)).toBeNull();
    expect(listenerFor([], [0, 0], 0)).toBeNull();
  });

  test("season steps act", () => {
    const counts: Record<string, number> = {};
    for (const e of STORY.seasons.events)
      for (const st of e.stages)
        for (const g of st.groups)
          for (const line of g.items) {
            const a = seasonAction(line);
            expect(ACTIONS).toContain(a);
            counts[a] = (counts[a] ?? 0) + 1;
          }
    expect(counts).toEqual({ talk: 24, hammer: 20, search: 21, read: 15, cheer: 11, wave: 8, point: 6, give: 4, carry: 4, sit: 3, chop: 2, dig: 2, kneel: 2, fish: 2, strike: 1 });
    expect(seasonAction("cut timber")).toBe("chop");
    expect(seasonAction("Elias sits on the beach all day")).toBe("sit");
    expect(seasonAction("plant a flag")).toBe("kneel");
    expect(seasonAction("a welcome feast")).toBe("cheer");
    expect(seasonAction("light the towers")).toBe("strike");
    expect(seasonAction("it leaks")).toBe("search");
  });

  test("new clips", () => {
    const rest = { armL: [0, 0], armR: [0, 0], legL: 0, legR: 0, torso: 0, turn: 0, drop: 0 };
    for (const a of ["sit", "kneel", "wave", "point", "give", "cheer"] as const) {
      const c = CLIPS[a];
      const { t: _a, ...first } = c.keys[0];
      const { t: _b, ...last } = c.keys[c.keys.length - 1];
      expect(first).toEqual(rest);
      expect(last).toEqual(rest);
      expect(c.seconds).toBeGreaterThan(0);
      expect(c.loops).toBeGreaterThanOrEqual(1);
    }
    expect(sample(CLIPS.sit, 0.5).drop).toBeCloseTo(0.5);
    expect(sample(CLIPS.cheer, 0.4).drop).toBeCloseTo(-0.15);
  });

  test("place levels", () => {
    const at = (p: readonly [number, number], o: Partial<{ atHome: boolean; inside: boolean; lit: boolean; night: boolean }> = {}) => placeLevels({ x: p[0], z: p[1], atHome: true, inside: false, lit: true, night: false, ...o });
    expect(at(PLACES.fire, { atHome: false })).toEqual({ fire: 0, sea: 1, wind: 1, crickets: 0 });
    expect(at(PLACES.fire).fire).toBe(1);
    expect(at(PLACES.fire, { lit: false }).fire).toBe(0);
    const indoors = at(PLACES.fire, { inside: true });
    expect(indoors.fire).toBe(0);
    expect(indoors.sea).toBeLessThanOrEqual(0.3);
    expect(at(PLACES.start).sea).toBeGreaterThan(0.6);
    expect(at(PLACES.hollowWood).sea).toBe(0.25);
    expect(at(PLACES.ruins).wind).toBeGreaterThan(1);
    expect(at(PLACES.fire).crickets).toBe(0);
    expect(at(PLACES.fire, { night: true }).crickets).toBeGreaterThan(0);
  });
});
