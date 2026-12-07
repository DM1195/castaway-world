import { describe, expect, test } from "vitest";
import { builtinIssues } from "../app/_lib/events-api";
import { levelFor, silasBar, trackOf } from "../engine/allies";
import { EVENT_TYPES } from "../engine/event-types";
import { openDb } from "../engine/db";
import { ingest, type QuestMeta, type WorldEvent } from "../engine/events";
import { deliverContract, dropQuest } from "../engine/deals";
import { postSideQuests } from "../engine/quests";
import { seed } from "../engine/seed";
import { STORY } from "../engine/story";
import { playAlong } from "../engine/autoplay";
import { getStory, simulate, timeline, view, type Deal, type Posted, type Timeline, type Work } from "../engine/progress";
import { playStored } from "./play";

// A timeline with every step a player would take after each piece of work (engine/autoplay.ts).
const line = (parts: Partial<Timeline>) => playAlong(timeline(parts), new Date(8.64e15));
import { BASE_PRICES, contractCoins, contractOptions, giversOn, placeOn, targetOpen } from "../engine/life";

describe("side quest rules", () => {
  test("the API refuses side quest and solve events", () => {
    for (const type of ["side_quest_posted", "side_quest_dropped", "trial_solved"]) expect(builtinIssues([{ source: "todo", type }], () => "")).toHaveLength(1);
    expect(EVENT_TYPES as readonly string[]).not.toContain("side_quest_done");
  });

  test("who posts where, and how many are open", () => {
    expect(giversOn(10)).toEqual(["bottle"]);
    expect(giversOn(25)).toEqual(["Elias"]);
    expect(giversOn(60)).toEqual(["Elias", "Silas", "Mira", "Teo", "Bram"]);
    expect(giversOn(140)).not.toContain("Silas");
    expect(placeOn(19)).toBe("bottle");
    expect(placeOn(20)).toBe("door");
    expect(placeOn(57)).toBe("board");
    expect(targetOpen(10, "2026-11-29")).toBe(1);
    const n = targetOpen(20, "2026-11-29");
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5);
    expect(targetOpen(20, "2026-11-29")).toBe(n);
  });

  test("levels: about 4 side quests a level, never above 5", () => {
    expect([0, 3, 4, 8, 16, 40].map(levelFor)).toEqual([1, 1, 2, 3, 5, 5]);
    expect(trackOf("Teo")).toBe("Mira and Teo");
    expect(trackOf("Jory")).toBeNull();
    expect(trackOf("bottle")).toBeNull();
  });

  test("Silas's bar fills and cracks on Day 141", () => {
    expect(silasBar(45, 8)).toBeNull();
    expect(silasBar(46, 8)).toEqual({ level: 3, cracked: false });
    expect(silasBar(141, 8)).toEqual({ level: 3, cracked: true });
  });

  test("contracts ask for 30 of what a trade island buys", () => {
    expect(contractOptions(85).map((o) => [o.place.name, o.word])).toEqual([
      ["Saltcomb", "food"],
      ["Saltcomb", "timber"],
      ["Ember Isle", "fish"],
      ["Ember Isle", "rope"],
      ["Stillwater Monastery", "food"],
    ]);
    expect(contractOptions(60).map((o) => [o.place.name, o.word])).toEqual([
      ["Saltcomb", "food"],
      ["Saltcomb", "timber"],
    ]);
    expect(contractCoins("fibre")).toBe(2 * 6 * BASE_PRICES.fibre);
  });
});

const SUNDAY = new Date("2026-11-29T12:00:00Z");
const H = 3_600_000;
const at = (ms: number) => new Date(SUNDAY.getTime() + ms);
const meta = (o: Partial<QuestMeta> = {}, posted = SUNDAY): QuestMeta => ({
  giver: "Elias",
  place: "door",
  kind: "plain",
  text: "Test.",
  tasks: [{ source: "todo", taskId: "1", title: "One", project: "A" }],
  deliver: null,
  coins: 0,
  until: new Date(posted.getTime() + 48 * H).toISOString(),
  reward: { goods: [{ good: "coins", amount: 20 }], rare: false, chest: false, level: null },
  chain: null,
  echoOf: null,
  ...o,
});
const quest = (id: string, o: Partial<QuestMeta> = {}, posted = SUNDAY): Posted => ({ id, at: posted, quest: meta(o, posted) });
const big = (n: number, from: number): Work[] => Array.from({ length: n }, (_, i) => ({ id: `b${i}`, at: at(from + i * 60_000), size: "big", project: "A", habit: false }));
const festivalDeal: Deal = { id: "fest", at: at(-H), kind: "festival", item: "festival", paid: [], got: [], place: null };

describe("side quests in the story", () => {
  test("a quest done before its timer pays its reward on top of the tasks' own goods", () => {
    const t = timeline({ work: [{ id: "w1", at: at(H), size: "medium", project: "A", habit: false }], quests: [quest("q1")], taskDone: { "todo\u00001": at(H) } });
    const s = simulate(t, at(2 * H));
    const v = view(s);
    const q = v.quests.find((x) => x.id === "q1")!;
    expect(q.state).toBe("done");
    expect(q.endedAt).toBe(at(H).toISOString());
    expect(v.entries).toContainEqual(expect.objectContaining({ good: "coins", amount: 20, cause: "quest:q1" }));
    expect(v.entries.some((e) => e.cause.includes("w1"))).toBe(true);
  });

  test("a missed quest's plain reward is gone; an ally level comes back as an echo 2 character days later", () => {
    const q2 = quest("q2", { until: at(24 * H).toISOString(), reward: { goods: [{ good: "coins", amount: 20 }], rare: false, chest: false, level: "Elias" } });
    const early = view(simulate(line({ quests: [q2] }), at(25 * H)));
    const missed = early.quests[0];
    expect(missed.state).toBe("missed");
    expect(simulate(line({ quests: [q2] }), at(25 * H)).quests.get("q2")!.endDay).toBe(1);
    expect(early.entries.some((e) => e.cause === "quest:q2")).toBe(false);
    expect(early.echoDue).toEqual([]);
    const later = line({ quests: [q2], work: big(8, 26 * H) });
    const v = view(simulate(later, at(27 * H)));
    expect(v.day).toBeGreaterThanOrEqual(3);
    expect(v.echoDue).toEqual([{ of: "q2", giver: "Elias", tasks: 1, hours: 24, level: "Elias" }]);
    const echoed = line({ quests: [q2, quest("e1", { echoOf: "q2" }, at(26.5 * H))], work: big(8, 26 * H) });
    expect(view(simulate(echoed, at(27 * H))).echoDue).toEqual([]);
    const plain = line({ quests: [quest("q2", { until: at(24 * H).toISOString() })], work: big(8, 26 * H) });
    expect(view(simulate(plain, at(27 * H))).echoDue).toEqual([]);
  });

  test("a quest let go is never paid, and echoes like a missed one", () => {
    const base = { drops: [{ id: "d3", at: at(0.5 * H), quest: "q3" }], taskDone: { "todo\u00001": at(H) } };
    const v = view(simulate(line({ ...base, quests: [quest("q3")] }), at(2 * H)));
    expect(v.quests[0].state).toBe("dropped");
    expect(v.entries.some((e) => e.cause === "quest:q3")).toBe(false);
    const bram = line({ ...base, quests: [quest("q3", { reward: { goods: [], rare: false, chest: false, level: "Bram" } })], work: big(8, 2 * H) });
    expect(view(simulate(bram, at(3 * H))).echoDue.map((e) => e.of)).toEqual(["q3"]);
  });

  test("a festival makes each track's next quest count twice", () => {
    const level = { goods: [], rare: false, chest: false, level: "Bram" };
    const parts: Partial<Timeline> = {
      quests: [1, 2, 3].map((n) => quest(`f${n}`, { reward: level, tasks: [{ source: "todo", taskId: `t${n}`, title: "T", project: "A" }] })),
      taskDone: { "todo\u0000t1": at(H), "todo\u0000t2": at(2 * H), "todo\u0000t3": at(3 * H) },
    };
    expect(simulate(timeline(parts), at(4 * H)).points.Bram).toBe(3);
    expect(simulate(timeline({ ...parts, deals: [festivalDeal] }), at(4 * H)).points.Bram).toBe(4);
  });

  test("the same side quests always replay the same way", () => {
    const q2 = quest("q2", { until: at(24 * H).toISOString(), reward: { goods: [], rare: true, chest: true, level: "Elias" } });
    const parts: Partial<Timeline> = {
      work: [{ id: "w1", at: at(H), size: "medium", project: "A", habit: false }, ...big(6, 26 * H)],
      quests: [quest("q1", { reward: { goods: [{ good: "coins", amount: 20 }], rare: true, chest: true, level: null } }), q2],
      taskDone: { "todo\u00001": at(H) },
    };
    const once = view(simulate(timeline(parts), at(27 * H)));
    const again = view(simulate(timeline(parts), at(27 * H)));
    const reversed = view(simulate(timeline({ ...parts, work: [...parts.work!].reverse(), quests: [...parts.quests!].reverse() }), at(27 * H)));
    for (const v of [again, reversed]) {
      expect(JSON.stringify(v.quests)).toBe(JSON.stringify(once.quests));
      expect(JSON.stringify(v.entries)).toBe(JSON.stringify(once.entries));
    }
  });
});

const T0 = Date.parse("2026-11-02T09:00:00Z");
const bigTasks = (n: number, from = 0): WorldEvent[] =>
  Array.from({ length: n }, (_, i) => ({ id: `big${from + i}`, type: "task_done", project: "A", occurredAt: new Date(T0 + (from + i) * 60_000).toISOString(), source: "todo", meta: { taskId: `t${from + i}`, title: "Ship it", size: "big" } }) as WorldEvent);
const AFTER = new Date(T0 + 10 * H);

describe("posting side quests", () => {
  test("no side quests before Day 3, then one bottle at a time before Day 16", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, [1, 2, 3].map((n) => ({ id: `open-o${n}`, type: "task_opened", project: "A", occurredAt: new Date(T0 - H + n * 1000).toISOString(), source: "todo", meta: { taskId: `o${n}`, title: `Open ${n}` } }) as WorldEvent));
    await ingest(db, bigTasks(5));
    await playStored(db);
    expect((await getStory(db, AFTER)).day).toBe(2);
    expect(await postSideQuests(db, AFTER)).toBe(0);
    await ingest(db, bigTasks(3, 5));
    await playStored(db);
    expect((await getStory(db, AFTER)).day).toBe(3);
    expect(await postSideQuests(db, AFTER)).toBe(1);
    const q = (await getStory(db, AFTER)).quests[0];
    expect(q).toMatchObject({ giver: "bottle", place: "bottle", state: "open" });
    expect(STORY.written.requests.Bottles).toContain(q.text);
    expect(q.tasks[0].taskId).toBe("o1");
    expect(await postSideQuests(db, AFTER)).toBe(0);
  });

  test("a request let go leaves its slot empty until tomorrow", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, [1, 2, 3].map((n) => ({ id: `open-o${n}`, type: "task_opened", project: "A", occurredAt: new Date(T0 - H + n * 1000).toISOString(), source: "todo", meta: { taskId: `o${n}`, title: `Open ${n}` } }) as WorldEvent));
    await ingest(db, bigTasks(8));
    await playStored(db);
    expect(await postSideQuests(db, AFTER)).toBe(1);
    const first = (await getStory(db, AFTER)).quests[0];
    await dropQuest(db, first.id, AFTER);
    expect(await postSideQuests(db, AFTER)).toBe(0);
    const tomorrow = new Date(AFTER.getTime() + 24 * H);
    expect(await postSideQuests(db, tomorrow)).toBe(1);
    const open = (await getStory(db, tomorrow)).quests.filter((q) => q.state === "open");
    expect(open).toHaveLength(1);
    expect(open[0].id).not.toBe(first.id);
  });

  test("from Day 16 the door holds 3 to 5 requests, oldest tasks first, one project each", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await seed(db, SUNDAY);
    const n = await postSideQuests(db, SUNDAY);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(targetOpen(23, "2026-11-29"));
    const story = await getStory(db, SUNDAY);
    const open = story.quests.filter((q) => q.state === "open");
    expect(open).toHaveLength(n);
    for (const q of open) {
      expect(q).toMatchObject({ giver: "Elias", place: "door" });
      expect(new Set(q.tasks.map((x) => x.project)).size).toBe(1);
    }
    const ids = open.flatMap((q) => q.tasks.map((x) => x.taskId));
    expect(ids).toContain("open1");
    expect(new Set(ids).size).toBe(ids.length);
  });
});

const handMade = (id: string): WorldEvent =>
  ({
    id,
    type: "side_quest_posted",
    occurredAt: new Date(SUNDAY.getTime() - H).toISOString(),
    source: "builtin",
    meta: meta({ kind: "contract", giver: "Oona", place: "board", tasks: [], deliver: { good: "timber", amount: 30 }, coins: 24, reward: { goods: [], rare: false, chest: false, level: "Oona" } }, new Date(SUNDAY.getTime() - H)),
  }) as WorldEvent;

describe("side quest actions", () => {
  test("a contract is done by delivering its goods before the timer", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await seed(db, SUNDAY, 86);
    await ingest(db, [handMade("q-contract")]);
    const before = await getStory(db, SUNDAY);
    await deliverContract(db, "q-contract", SUNDAY);
    const after = await getStory(db, SUNDAY);
    expect(after.quests.find((q) => q.id === "q-contract")!.state).toBe("done");
    expect(after.goods.timber).toBe(before.goods.timber - 30);
    expect(after.goods.coins).toBe(before.goods.coins + 24);
    await expect(deliverContract(db, "q-contract", SUNDAY)).rejects.toThrow("That side quest is not open.");
  });

  test("letting a quest go writes it once", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await seed(db, SUNDAY, 86);
    await ingest(db, [handMade("q-drop")]);
    await dropQuest(db, "q-drop", SUNDAY);
    expect((await getStory(db, SUNDAY)).quests.find((q) => q.id === "q-drop")!.state).toBe("dropped");
    await expect(dropQuest(db, "q-drop", SUNDAY)).rejects.toThrow("That side quest is not open.");
  });
});
