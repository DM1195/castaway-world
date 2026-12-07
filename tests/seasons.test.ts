import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { sell } from "../engine/deals";
import { openDb } from "../engine/db";
import { ingest, type WorldEvent } from "../engine/events";
import { weekOf, weekPrices } from "../engine/life";
import { events } from "../engine/schema";
import { makeChoice } from "../engine/setup";
import { settlersOn } from "../engine/goods";
import { playAlong } from "../engine/autoplay";
import { getStory, simulate, timeline, view, type ChoiceMade, type Timeline, type Work } from "../engine/progress";
import { branchOptions, choiceStage, lightsYear, nextSeasonStart, seasonNeed, seasonSlot, shipOf, visitorJob } from "../engine/seasons";
import { STORY } from "../engine/story";
import type { Good, Size } from "../engine/story/types";

const T0 = Date.parse("2026-01-01T11:00:00Z");
const pad = (i: number) => String(i).padStart(5, "0");
// The whole story: 1,213 big tasks and a small one, 40 seconds apart, are the 3,640 stars Days 1 to 180 cost. Played
// along, the last one, at 2026-01-02T00:28:40Z, finishes Day 180 1 ms later with the purse at 0.
const STORY_WORK: Work[] = Array.from({ length: 1214 }, (_, i) => ({ id: `w${pad(i)}`, at: new Date(T0 + i * 40_000), size: i === 1213 ? "small" : "big", project: "A", habit: false }));
const STORY_STEPS = playAlong(timeline({ work: STORY_WORK }), new Date(8.64e15)).steps;
// `count` pieces of work one minute apart from `from`.
const after = (count: number, from: string, size: Size = "big"): Work[] =>
  Array.from({ length: count }, (_, i) => ({ id: `s${from}-${pad(i)}`, at: new Date(Date.parse(from) + i * 60_000), size, project: "A", habit: false }));
// Work worth `n` stars, one minute apart from `from`: big tasks, then a small or medium one for the rest.
const stars = (n: number, from: string): Work[] => {
  const rest = n % 3;
  return [...after(Math.floor(n / 3), from), ...(rest ? after(1, new Date(Date.parse(from) + Math.floor(n / 3) * 60_000).toISOString(), rest === 1 ? "small" : "medium") : [])];
};
// One season stage of 40 steps costs 1 + 38 x 2 + 3 = 80 stars.
const STAGE = 80;
const choose = (key: string, value: string, when: string): ChoiceMade => ({ id: `c-${key}-${when}`, at: new Date(when), key, value });
// Only the work done by `now` plays, as getStory's `until` does, and the player takes every step it can after each
// piece of work. `more` adds deals or moves.
const play = (work: Work[], choices: ChoiceMade[], now: string, more: Partial<Timeline> = {}) => {
  const done = [...STORY_WORK, ...work].filter((w) => w.at.getTime() <= Date.parse(now));
  return simulate(playAlong(timeline({ ...more, work: done, choices, steps: STORY_STEPS }), new Date(now)), new Date(now));
};
const paid = (entries: { good: Good; amount: number; cause: string }[], cause: string) => entries.filter((e) => e.cause === cause).map((e) => ({ good: e.good, amount: e.amount }));
const cap60 = (g: Good) => (["food", "water", "firewood"].includes(g) ? 60 : null);

describe("season rules", () => {
  test("seasons run 1 to 8, then repeat without the festival of lights and Wren", () => {
    expect(seasonSlot(1)).toEqual({ slot: 1, round: 0 });
    expect(seasonSlot(8)).toEqual({ slot: 8, round: 0 });
    expect(seasonSlot(9)).toEqual({ slot: 1, round: 1 });
    expect(seasonSlot(14)).toEqual({ slot: 7, round: 1 });
    expect(seasonSlot(15)).toEqual({ slot: 1, round: 2 });
    expect(seasonSlot(20)).toEqual({ slot: 7, round: 2 });
  });

  test("the next season starts 28 owner-local days after the last one started, or when its event ends if that is later", () => {
    const started = new Date("2026-01-02T00:09:00Z");
    expect(nextSeasonStart(started, new Date("2026-01-02T01:59:00Z"), "UTC").toISOString()).toBe("2026-01-30T00:00:00.000Z");
    expect(nextSeasonStart(started, new Date("2026-02-05T10:00:00Z"), "UTC").toISOString()).toBe("2026-02-05T10:00:00.000Z");
    expect(nextSeasonStart(started, new Date("2026-01-02T01:59:00Z"), "America/New_York").toISOString()).toBe("2026-01-29T05:00:00.000Z");
  });

  test("the festival of lights falls on each anniversary and the 6 days after", () => {
    const june = new Date("2026-06-10T12:00:00Z");
    expect(lightsYear(june, "UTC", "2027-06-10")).toBe(1);
    expect(lightsYear(june, "UTC", "2027-06-16")).toBe(1);
    expect(lightsYear(june, "UTC", "2027-06-17")).toBeNull();
    expect(lightsYear(june, "UTC", "2026-06-12")).toBeNull();
    expect(lightsYear(june, "UTC", "2028-06-12")).toBe(2);
    const leap = new Date("2028-02-29T12:00:00Z");
    expect(lightsYear(leap, "UTC", "2029-02-28")).toBe(1);
    expect(lightsYear(leap, "UTC", "2029-03-06")).toBe(1);
    expect(lightsYear(leap, "UTC", "2029-03-07")).toBeNull();
    const dec = new Date("2026-12-28T12:00:00Z");
    expect(lightsYear(dec, "UTC", "2028-01-02")).toBe(1);
    expect(lightsYear(dec, "UTC", "2028-01-04")).toBeNull();
  });

  test("a stage's need: Turn it away takes 20% off, rounded up, and a store never needs more than it holds", () => {
    const amounts = (n: ReturnType<typeof seasonNeed>) => n?.all.map((a) => [a.good, a.amount]);
    expect(seasonNeed(1, 1, false, cap60)).toEqual({ all: [{ good: "food", amount: 60 }, { good: "water", amount: 40 }], or: null });
    expect(amounts(seasonNeed(1, 1, true, cap60))).toEqual([["food", 48], ["water", 32]]);
    expect(amounts(seasonNeed(5, 3, false, cap60))).toEqual([["food", 60], ["fibre", 100], ["iron", 60]]);
    expect(amounts(seasonNeed(5, 3, true, cap60))).toEqual([["food", 60], ["fibre", 80], ["iron", 48]]);
    expect(seasonNeed(5, 1, false, cap60)).toBeNull();
  });

  test("the Helm's ships, the crew's options and the visitor", () => {
    expect(shipOf(1)).toBe("a trader");
    expect(shipOf(2)).toBe("a family");
    expect(shipOf(9)).toBe("a trader");
    expect(choiceStage(STORY.seasons.events[1])).toBe(2);
    expect(choiceStage(STORY.seasons.events[0])).toBeNull();
    expect(branchOptions(STORY.seasons.events[1])).toEqual(["Take them in as settlers", "Give them Gull Rock as their own port"]);
    expect(visitorJob(1)).toEqual(visitorJob(1));
    expect(visitorJob(1).goods.length).toBeGreaterThan(0);
  });
});

describe("seasons in the story", () => {
  test("finishing Day 180 starts season 1 at once, with the Helm choice open", () => {
    const v = view(play([], [], "2026-01-02T00:30:00Z"));
    expect(v.finished).toBe(true);
    expect(v.season).toMatchObject({
      n: 1,
      slot: 1,
      round: 0,
      title: "The castaways",
      variation: null,
      ship: "a trader",
      startedAt: "2026-01-02T00:28:40.001Z",
      stage: 1,
      stageTitle: "Shelter",
      group: 1,
      groupBeatsDone: 0,
      beatsDone: 0,
      opening: "A ship of lost families drifts in on the calm lanes you opened. Forty people, nowhere to go.",
      step: "Land the families",
      cliffhanger: "Forty people in tents. A storm is coming in nine days.",
      gate: null,
      waitingOnChoice: false,
      helm: null,
      bonus: null,
      visitor: null,
      ended: false,
      nextStart: null,
    });
    expect(v.season!.need).toEqual({ all: [{ good: "food", amount: 60 }, { good: "water", amount: 40 }], or: null });
    expect(v.season!.choices).toEqual([{ key: "season:1:helm", day: 180, prompt: "A lost ship asks to come in: a trader", kind: "pick", options: ["Let it in", "Turn it away", "Guide it to Saltcomb"], value: null, defaulted: false, open: true }]);
  });

  test("season steps cost stars: 1 for a stage's first beat, 2 after", () => {
    const work = [...after(1, "2026-01-02T01:00:00Z", "small"), ...after(1, "2026-01-02T01:01:00Z", "medium"), ...after(1, "2026-01-02T01:02:00Z", "big")];
    const s = play(work, [], "2026-01-02T01:10:00Z");
    expect(view(s)).toMatchObject({ purse: 1, season: { beatsDone: 3 } });
    expect(s.moved.slice(-3).map((m) => m.at.getTime())).toEqual(work.map((w) => w.at.getTime() + 1));
  });

  test("a stage's need is paid at its last beat, then the next stage opens on the last cliffhanger", () => {
    const v = view(play(stars(STAGE, "2026-01-02T01:00:00Z"), [], "2026-01-02T02:00:00Z"));
    expect(v.season).toMatchObject({ stage: 2, stageTitle: "The west quarter", beatsDone: 0, opening: "Forty people in tents. A storm is coming in nine days.", step: "Cut timber" });
    expect(paid(v.entries, "season:1.1")).toEqual([{ good: "food", amount: -60 }, { good: "water", amount: -40 }]);
  });

  test("Turn it away: the season's gates take 20% less", () => {
    const v = view(play(stars(STAGE, "2026-01-02T01:00:00Z"), [choose("season:1:helm", "Turn it away", "2026-01-02T00:30:00Z")], "2026-01-02T02:00:00Z"));
    expect(paid(v.entries, "season:1.1")).toEqual([{ good: "food", amount: -48 }, { good: "water", amount: -32 }]);
    expect(v.season!.helm!.choice).toBe("Turn it away");
    expect(v.season!.bonus).toBe("away");
    expect(v.season!.choices[0]).toMatchObject({ value: "Turn it away", open: false });
  });

  test("the event ends after stage 3 with its reward; later work moves nothing; season 2 starts on day 28", () => {
    const work = [...stars(3 * STAGE, "2026-01-02T01:00:00Z"), ...after(1, "2026-01-10T09:00:00Z")];
    const s = play(work, [], "2026-01-10T12:00:00Z");
    const v = view(s);
    expect(v.season).toMatchObject({
      n: 1,
      ended: true,
      stage: 3,
      beatsDone: 40,
      step: null,
      opening: "The west quarter is named by the player. Twelve new settlers join the jobs. Nahla learns a new verse of the stones song.",
      reward: "the west quarter district, 12 settlers, a cosmetic set (quarter banners).",
      nextStart: "2026-01-30",
    });
    expect(v.newcomers).toBe(12);
    expect(s.seasons[0].endedAt!.toISOString()).toBe("2026-01-02T02:19:00.001Z");
    expect(s.moved.some((m) => m.at.getTime() >= Date.parse("2026-01-10T00:00:00Z"))).toBe(false);
    expect(v.purse).toBe(3);
    expect(v.season!.choices).toContainEqual({ key: "season:1:name", day: 180, prompt: "Name the new quarter", kind: "name", options: [], value: null, defaulted: false, open: true });
    const later = view(play(work, [], "2026-01-30T00:00:00Z"));
    expect(later.season).toMatchObject({ n: 2, slot: 2, title: "The Undertow's crew", ship: "a family", startedAt: "2026-01-30T00:00:00.000Z", stage: 1, stageTitle: "Watch" });
    expect(later.seasons).toHaveLength(1);
    expect(later.seasons[0]).toMatchObject({ n: 1, title: "The castaways", name: "The new quarter", helm: null, branch: null });
  });

  test("an event that runs past day 28 starts the next season the moment it ends", () => {
    const work = [...stars(2 * STAGE, "2026-01-02T01:00:00Z"), ...stars(STAGE, "2026-02-02T09:00:00Z")];
    expect(view(play(work, [], "2026-02-01T12:00:00Z")).season).toMatchObject({ n: 1, stage: 3, ended: false });
    expect(view(play(work, [], "2026-02-02T10:00:00Z")).season).toMatchObject({ n: 2, startedAt: "2026-02-02T09:26:00.001Z" });
  });

  test("the crew's choice holds the last stage; the stars wait, and the next work after choosing spends them", () => {
    // Season 1 whole, then season 2's first two stages and 6 stars more; a small task after the choice.
    const work = [...stars(3 * STAGE, "2026-01-02T01:00:00Z"), ...stars(2 * STAGE + 6, "2026-01-30T08:00:00Z"), ...after(1, "2026-01-30T10:05:00Z", "small")];
    const held = view(play(work, [], "2026-01-30T09:50:00Z"));
    const waiting = held.season!;
    expect(waiting).toMatchObject({ n: 2, stage: 3, beatsDone: 0, waitingOnChoice: true, step: null });
    expect(held.purse).toBe(6);
    expect(waiting.choices[1]).toMatchObject({ key: "season:2:branch", prompt: "take them in as settlers, or give them Gull Rock as their own port", options: ["Take them in as settlers", "Give them Gull Rock as their own port"], value: null, open: true });
    const settlers = view(play(work, [choose("season:2:branch", "Take them in as settlers", "2026-01-30T10:00:00Z")], "2026-01-30T10:10:00Z")).season!;
    expect(settlers).toMatchObject({ beatsDone: 4, waitingOnChoice: false, step: "Build them a bunkhouse" });
    const rock = view(play(work, [choose("season:2:branch", "Give them Gull Rock as their own port", "2026-01-30T10:00:00Z")], "2026-01-30T10:10:00Z")).season!;
    expect(rock.step).toBe("Sail them there");
  });

  test("Let it in: a visitor works the season's job", () => {
    const work = after(1, "2026-01-02T01:00:00Z");
    // Sell all the food and send every settler to the quarry, so the Fisher visitor's food has room.
    const more: Partial<Timeline> = {
      deals: [{ id: "d-food", at: new Date("2026-01-02T00:59:00Z"), kind: "sold", item: "food", paid: [{ good: "food", amount: 60 }], got: [], place: null }],
      moves: settlersOn(180).map((name) => ({ id: `m-${name}`, at: new Date("2026-01-02T00:58:00Z"), settler: name, job: "Quarrier" })),
    };
    const s = play(work, [choose("season:1:helm", "Let it in", "2026-01-02T00:30:00Z")], "2026-01-02T01:10:00Z", more);
    const rows = s.made.filter((m) => m.settler === "Visitor");
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(visitorJob(1).goods).toContain(r.good);
    const v = view(s);
    expect(v.season!.visitor).toEqual({ job: visitorJob(1).name });
    expect(v.season!.bonus).toBe("in");
    expect(play(work, [], "2026-01-02T01:10:00Z", more).made.some((m) => m.settler === "Visitor")).toBe(false);
  });

  test("the same events give the same seasons, and every unit adds up", () => {
    const work = [...stars(3 * STAGE, "2026-01-02T01:00:00Z"), ...stars(2 * STAGE + 6, "2026-01-30T08:00:00Z"), ...after(1, "2026-01-30T10:05:00Z", "small")];
    const choices = [choose("season:2:branch", "Take them in as settlers", "2026-01-30T10:00:00Z")];
    const a = view(play(work, choices, "2026-01-30T10:10:00Z"));
    const b = view(play(work, choices, "2026-01-30T10:10:00Z"));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const good of Object.keys(a.goods) as Good[]) expect(a.entries.filter((e) => e.good === good).reduce((n, e) => n + e.amount, 0)).toBe(a.goods[good]);
  });
});

describe("season answers", () => {
  test("season answers: open, the first counts, closed and bad ones refused; Saltcomb pays double", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, [
      ...STORY_WORK.map((w, i) => ({ id: w.id, type: "task_done", project: "A", occurredAt: w.at.toISOString(), source: "todo", meta: { taskId: `t${i}`, title: "Ship it", size: w.size } }) as WorldEvent),
      ...STORY_STEPS.map((x) => ({ id: x.id, type: "step_taken", occurredAt: x.at.toISOString(), source: "builtin", meta: { key: x.key, price: x.price } }) as WorldEvent),
    ]);
    const NOW = new Date("2026-01-02T00:30:00Z");
    const plus = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
    await expect(makeChoice(db, "season:1:branch", "x", NOW)).rejects.toThrow("That choice is closed.");
    await expect(makeChoice(db, "season:1:helm", "Sail away", NOW)).rejects.toThrow("Pick one of the choices.");
    await expect(makeChoice(db, "season:1:helm", "Guide it to Saltcomb", NOW)).resolves.toBeUndefined();
    await expect(makeChoice(db, "season:1:helm", "Let it in", plus(1))).rejects.toThrow("That choice is closed.");
    const story = await getStory(db, plus(2));
    expect(story.season!.helm!.choice).toBe("Guide it to Saltcomb");
    expect(story.season!.bonus).toBe("saltcomb");
    await expect(sell(db, "saltcomb", "timber", 5, plus(3))).resolves.toBeUndefined();
    const sold = await db.select().from(events).where(eq(events.type, "sold"));
    expect(sold).toHaveLength(1);
    expect((sold[0].meta as { coins: number }).coins).toBe(2 * weekPrices(weekOf("2026-01-02")).timber);
  });
});
