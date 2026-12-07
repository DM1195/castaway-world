import { eq } from "drizzle-orm";
import { z } from "zod";
import { describe, expect, test } from "vitest";
import { getSettings, openDb, type Db } from "../engine/db";
import { ingest } from "../engine/events";
import { startPuzzle, submitAnswer } from "../engine/puzzles";
import { attempts, ownerSettings } from "../engine/schema";
import { applySync, syncPostSchema, syncSummary } from "../engine/sync";
import { chartSchema, choiceSchemas, niceMax } from "../puzzles/_engine/choice";
import { AnswerError, type PuzzleContext } from "../puzzles/_engine/kit";
import flawedArgument from "../puzzles/flawed-argument/index";
import readTheChart from "../puzzles/read-the-chart/index";
import readBank from "../puzzles/read-the-chart/bank.json";
import statBank from "../puzzles/misleading-stat/bank.json";
import odds from "../puzzles/odds/index";
import { parseOdds } from "../puzzles/odds/parse";
import wordGroups from "../puzzles/word-groups/index";
import wordGroupsBank from "../puzzles/word-groups/bank.json";
import remoteAssociates from "../puzzles/remote-associates/index";
import remoteBank from "../puzzles/remote-associates/bank.json";

import alternateUses from "../puzzles/alternate-uses/index";
import whatIf from "../puzzles/what-if/index";
import assumptionBank from "../puzzles/assumption-finder/bank.json";
import flawedBank from "../puzzles/flawed-argument/bank.json";
import strengthenBank from "../puzzles/strengthen-weaken/bank.json";
import oddsBank from "../puzzles/odds/bank.json";
import alternateBank from "../puzzles/alternate-uses/bank.json";
import whatIfBank from "../puzzles/what-if/bank.json";

const empty: PuzzleContext = { items: [], focus: [], recent: [] };

const ZONE = "America/Los_Angeles";
// 2026-11-30 10:00 in Los Angeles.
const MORNING = new Date("2026-11-30T18:00:00Z");

// A fresh world with a little work in it.
async function world(): Promise<Db> {
  const db = await openDb({ kind: "pglite-memory" });
  await getSettings(db);
  await db.update(ownerSettings).set({ timeZone: ZONE }).where(eq(ownerSettings.id, 1));
  const at = new Date(MORNING.getTime() - 3 * 86_400_000).toISOString();
  await ingest(db, [1, 2, 3].map((i) => ({ id: `learn-${i}`, type: "interview_practice", project: "Study", occurredAt: at, source: "test" })));
  return db;
}

const minutes = (m: number) => m * 60_000;

describe("set 3: the shared choice engine", () => {
  test("niceMax rounds up to a readable axis end", () => {
    expect(niceMax(12756)).toBe(15000);
    expect(niceMax(331.4)).toBe(400);
    expect(niceMax(8849)).toBe(10000);
    expect(niceMax(60)).toBe(60);
    expect(niceMax(0)).toBe(1);
  });

  test("chart items follow the axis rules", () => {
    const chart = { kind: "bar" as const, title: "Test chart", x: "X", y: "Y", points: [{ label: "A", value: 10 }, { label: "B", value: 20 }] };
    expect(chartSchema.safeParse(chart).success).toBe(true);
    expect(chartSchema.safeParse({ ...chart, yMin: 15 }).success).toBe(false);
    expect(chartSchema.safeParse({ ...chart, yMax: 15 }).success).toBe(false);
    const item = { passage: "", ask: "Which bar is taller?", options: ["A", "B", "Equal", "Neither"], right: 1, trap: 2, why: "B is 20 and A is 10, so B is taller.", trapWhy: "is wrong because the bars are plainly different.", real: false, chart };
    const honest = choiceSchemas({ chart: "honest", real: true }).itemSchema;
    expect(honest.safeParse(item).success).toBe(true);
    expect(honest.safeParse({ ...item, chart: { ...chart, yMin: 5 } }).success).toBe(false);
    expect(honest.safeParse({ ...item, chart: { ...chart, yMin: 5, yFormat: "year" } }).success).toBe(true);
    const any = choiceSchemas({ chart: "any", real: true }).itemSchema;
    expect(any.safeParse({ ...item, chart: { ...chart, yMin: 5 } }).success).toBe(true);
  });

  test("a choice type shuffles options by seed and keeps the right one", () => {
    const rights = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const g = flawedArgument.generate(3, seed, empty);
      const q = g.question as { options: string[] };
      const s = g.solution as { right: number; trap: number; options: string[] };
      expect(q.options).toEqual(s.options);
      expect(flawedArgument.generate(3, seed, empty)).toEqual(g);
      rights.add(s.right);
      const answer = { question: g.question, solution: g.solution, seconds: 10 };
      const ok = flawedArgument.score({ ...answer, answer: { pick: s.right } });
      expect(ok.score).toBe(1);
      expect(ok.correct).toBe(true);
      expect(ok.card.yours).toBe(ok.card.right);
      expect(ok.card.why).toHaveLength(2);
      expect(ok.card.why[1].startsWith('Tempting but wrong: "')).toBe(true);
      const bad = flawedArgument.score({ ...answer, answer: { pick: s.trap } });
      expect(bad.score).toBe(0);
      expect(bad.detail.trap).toBe(true);
      expect(() => flawedArgument.score({ ...answer, answer: { pick: 9 } })).toThrow(AnswerError);
      expect(() => flawedArgument.score({ ...answer, answer: { pick: "a" } })).toThrow(AnswerError);
    }
    expect(rights.size).toBeGreaterThanOrEqual(2);
  });

  test("factual chart and stat items have two https sources on different sites, and at least 5 real chart items", () => {
    for (const bank of [readBank, statBank] as Record<string, unknown>[][]) {
      for (const i of bank) {
        if (i.real === true) {
          expect(String(i.sourceUrl).startsWith("https://")).toBe(true);
          expect(String(i.checkUrl).startsWith("https://")).toBe(true);
          expect(new URL(String(i.sourceUrl)).hostname).not.toBe(new URL(String(i.checkUrl)).hostname);
        } else {
          expect(i.sourceUrl).toBeUndefined();
          expect(i.checkUrl).toBeUndefined();
        }
      }
    }
    expect((readBank as Record<string, unknown>[]).filter((i) => i.real === true).length).toBeGreaterThanOrEqual(5);
  });

  test("real chart items show their source on the card; made-up ones say so", () => {
    let withSource = 0;
    for (const d of [1, 2, 3, 4, 5] as const) {
      for (let seed = 1; seed <= 30; seed++) {
        const g = readTheChart.generate(d, seed, empty);
        const q = g.question as { madeUp: boolean };
        const s = g.solution as { sourceUrl: string | null };
        expect(q.madeUp).toBe(s.sourceUrl === null);
        const card = readTheChart.score({ question: g.question, solution: g.solution, answer: { pick: 0 }, seconds: 5 }).card;
        if (s.sourceUrl === null) expect(card.source).toBeNull();
        else {
          withSource++;
          expect(card.source?.url).toBe(s.sourceUrl);
          expect(card.source?.label).toBe(new URL(s.sourceUrl).hostname);
        }
      }
    }
    expect(withSource).toBeGreaterThan(0);
  });

  test("odds: exact answers, typed as a fraction, a percent or a decimal", () => {
    expect(parseOdds("1/6")).toBeCloseTo(1 / 6, 10);
    expect(parseOdds("1 in 6")).toBeCloseTo(1 / 6, 10);
    expect(parseOdds("16.7%")).toBeCloseTo(0.167, 10);
    expect(parseOdds("0.25")).toBe(0.25);
    expect(parseOdds("50")).toBeNull();
    expect(parseOdds("7/3")).toBeNull();
    expect(parseOdds("abc")).toBeNull();
    expect(parseOdds("")).toBeNull();
    const solution = { num: 1, den: 6, steps: ["Six faces, one wanted."] };
    const run = (value: unknown, sol: unknown = solution) => odds.score({ question: { text: "x" }, solution: sol, answer: { value }, seconds: 5 });
    const exact = run(1 / 6);
    expect(exact.score).toBe(1);
    expect(exact.card.right).toBe("1/6 (16.7%)");
    expect(run(0.167).score).toBe(1);
    const close = run(0.18);
    expect(close.score).toBe(0.5);
    expect(close.correct).toBe(false);
    expect(run(0.25).score).toBe(0);
    expect(() => run(1.5)).toThrow(AnswerError);
    const tiny = run(0.0005, { num: 33, den: 66640, steps: ["x"] });
    expect(tiny.score).toBe(1);
    expect(tiny.card.right).toBe("33/66640 (0.050%)");
  });

  test("word groups: four groups of four, and the declared red herrings leave exactly one grouping", () => {
    type Group = { name: string; words: string[] };
    type WItem = { groups: Group[]; alsoFits: { word: string; group: number }[] };
    // Ways to put the 16 words into four groups of four when a word may go in its own group or one alsoFits names.
    const groupings = (item: WItem) => {
      const words = item.groups.flatMap((g, gi) => g.words.map((w) => ({ w: w.toLowerCase(), allowed: [gi, ...item.alsoFits.filter((f) => f.word.toLowerCase() === w.toLowerCase()).map((f) => f.group)] })));
      const fill = [0, 0, 0, 0];
      const go = (i: number): number => {
        if (i === words.length) return 1;
        let n = 0;
        for (const g of words[i].allowed) {
          if (fill[g] < 4) {
            fill[g]++;
            n += go(i + 1);
            fill[g]--;
          }
        }
        return n;
      };
      return go(0);
    };
    for (const item of wordGroupsBank as unknown as WItem[]) expect(groupings(item)).toBe(1);
    const g = wordGroups.generate(1, 1, empty);
    const q = g.question as { words: string[] };
    const sol = g.solution as { groups: Group[] };
    expect(q.words).toHaveLength(16);
    expect([...q.words].sort()).toEqual(sol.groups.flatMap((x) => x.words).sort());
    const base = { question: g.question, solution: g.solution, seconds: 30 };
    const exact = sol.groups.map((x) => [...x.words]);
    expect(wordGroups.score({ ...base, answer: { groups: exact } }).score).toBe(1);
    const swapped = exact.map((x) => [...x]);
    [swapped[0][0], swapped[1][0]] = [swapped[1][0], swapped[0][0]];
    expect(wordGroups.score({ ...base, answer: { groups: swapped } }).score).toBe(0.5);
    const missing = exact.map((x) => [...x]);
    missing[3][3] = missing[0][0];
    expect(() => wordGroups.score({ ...base, answer: { groups: missing } })).toThrow(AnswerError);
    expect(wordGroups.score({ ...base, answer: { groups: exact.map((x) => x.map((w) => w.toUpperCase())) } }).score).toBe(1);
  });

  test("remote associates: each phrase holds its cue and the link, and answers match loosely", () => {
    const parsed = remoteAssociates.itemSchema!;
    for (const i of remoteBank as Record<string, unknown>[]) {
      const { id, topic, difficulty, ...fields } = i;
      expect(id).toBeTruthy();
      expect(topic).toBeTruthy();
      expect(difficulty).toBeTruthy();
      expect(parsed.safeParse(fields).success).toBe(true);
    }
    const solution = { link: "light", also: [], phrases: ["moonlight", "flashlight", "lighthouse"] };
    const run = (text: string) => remoteAssociates.score({ question: { cues: ["moon", "flash", "house"] }, solution, answer: { text }, seconds: 5 });
    expect(run(" Light. ").score).toBe(1);
    expect(run("lamp").score).toBe(0);
    expect(() => run("")).toThrow(AnswerError);
    expect(run("light").card.why[0]).toBe("Moonlight, flashlight, lighthouse.");
    expect(parsed.safeParse({ cues: ["moon", "flash", "house"], link: "light", phrases: ["moonbeam", "flashlight", "lighthouse"] }).success).toBe(false);
  });

  test("alternate uses and what-if give a provisional score that says the sync scores it tomorrow", () => {
    const run = (type: typeof alternateUses, text: string) => type.score({ question: {}, solution: {}, answer: { text }, seconds: 20 });
    const a = run(alternateUses, "doorstop\nbookend\n\nDoorstop\nplant pot");
    expect(a.score).toBe(0.375);
    expect(a.correct).toBe(false);
    expect(a.detail.uses).toBe(3);
    expect(a.card.right).toBe("No single right answer.");
    expect(a.card.why[1]).toContain("daily sync");
    const eight = run(alternateUses, "a\nb\nc\nd\ne\nf\ng\nh");
    expect(eight.score).toBe(1);
    expect(eight.correct).toBe(true);
    expect(() => run(alternateUses, "")).toThrow(AnswerError);
    const w = run(whatIf, "Mail would slow down a lot\nshort\nPeople would call each other instead\nPhone companies would add more lines");
    expect(w.score).toBe(0.6);
    expect(w.correct).toBe(true);
    expect(w.detail.effects).toBe(3);
    expect(() => run(whatIf, "too short")).toThrow(AnswerError);
  });

  test("the sync scores alternate uses and what-if once, and its score replaces the provisional one", async () => {
    const db = await world();
    const alt = await startPuzzle(db, "alternate-uses", MORNING);
    const altResult = await submitAnswer(db, alt.attemptId, { text: "doorstop\nbookend\nplant pot" }, new Date(MORNING.getTime() + 60_000));
    expect(altResult.score).toBe(0.375);
    const wi = await startPuzzle(db, "what-if", new Date(MORNING.getTime() + minutes(2)));
    await submitAnswer(db, wi.attemptId, { text: "Mail would slow down a lot\nPeople would call each other instead\nPhone companies would add more lines" }, new Date(MORNING.getTime() + minutes(3)));
    const ed = await startPuzzle(db, "edit-drill", new Date(MORNING.getTime() + minutes(4)));
    const edResult = await submitAnswer(db, ed.attemptId, { text: "Short version." }, new Date(MORNING.getTime() + minutes(5)));
    const at = new Date(MORNING.getTime() + minutes(10));
    const summary = await syncSummary(db, null, at);
    expect(summary.toScore.map((t) => t.type)).toEqual(["alternate-uses", "what-if", "edit-drill"]);
    expect(summary.toScore[0].question).toBe((alt.question as { text: string }).text);
    expect(summary.toScore[0].answer).toBe("doorstop\nbookend\nplant pot");
    const post = syncPostSchema.parse({
      scores: [
        { attemptId: alt.attemptId, quality: 0.8, note: "two uses few would think of" },
        { attemptId: wi.attemptId, quality: 0.3, note: "first effects only" },
        { attemptId: ed.attemptId, quality: 0.6, note: "keeps the meaning" },
      ],
    });
    expect((await applySync(db, post, at)).scores).toEqual({ stored: 3, skipped: 0 });
    const row = async (id: string) => (await db.select().from(attempts).where(eq(attempts.id, id)))[0];
    const a = await row(alt.attemptId);
    expect([a.score, a.correct, a.quality]).toEqual([0.8, true, 0.8]);
    const w = await row(wi.attemptId);
    expect([w.score, w.correct, w.quality]).toEqual([0.3, false, 0.3]);
    const e = await row(ed.attemptId);
    expect([e.score, e.quality]).toEqual([edResult.score, 0.6]);
    const again = await applySync(db, syncPostSchema.parse({ scores: [{ attemptId: alt.attemptId, quality: 0.1, note: "x" }] }), at);
    expect(again.scores).toEqual({ stored: 0, skipped: 1 });
    expect((await row(alt.attemptId)).score).toBe(0.8);
    expect((await syncSummary(db, null, at)).toScore).toEqual([]);
  });

  test("every written bank parses, with one right option and two explanations", () => {
    const choice = (bank: unknown, o: Parameters<typeof choiceSchemas>[0]) => z.array(choiceSchemas(o).bankItem).parse(bank);
    const reasoning = { chart: "none", real: false } as const;
    const parsed = [
      choice(flawedBank, reasoning),
      choice(assumptionBank, reasoning),
      choice(strengthenBank, reasoning),
      choice(readBank, { chart: "honest", real: true }),
      choice(statBank, { chart: "any", real: true }),
    ];
    const all = [...flawedBank, ...assumptionBank, ...strengthenBank, ...readBank, ...statBank, ...oddsBank, ...wordGroupsBank, ...remoteBank, ...alternateBank, ...whatIfBank] as { id: string }[];
    const ids = all.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith("bank-"))).toBe(true);
    for (const list of parsed) {
      for (const i of list) {
        expect(typeof i.why).toBe("string");
        expect(typeof i.trapWhy).toBe("string");
      }
    }
    const counts = [flawedBank, assumptionBank, strengthenBank, readBank, statBank, oddsBank, remoteBank, alternateBank, whatIfBank].map((b) => b.length);
    expect(counts.every((n) => n >= 15)).toBe(true);
    expect(wordGroupsBank.length).toBeGreaterThanOrEqual(12);
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    for (const i of oddsBank) {
      expect(i.num).toBeLessThanOrEqual(i.den);
      expect(gcd(i.num, i.den)).toBe(1);
    }
  });

  test("the sync can add items to eight of the new types, never to odds or word groups", async () => {
    const db = await world();
    const chart = { kind: "bar" as const, title: "Test chart", x: "X", y: "Y", points: [{ label: "A", value: 10 }, { label: "B", value: 20 }] };
    const minimal = { passage: "", ask: "Which bar is taller?", options: ["A", "B", "Equal", "Neither"], right: 1, trap: 2, why: "B is 20 and A is 10, so B is taller.", trapWhy: "is wrong because the bars are plainly different.", real: false, chart };
    const item = (id: string, type: string, data: Record<string, unknown>) => ({ id, type, topic: "test", difficulty: 2, source: "sync", data });
    const items = [
      item("sync-sw-test", "strengthen-weaken", { passage: "A shop says its new sign raised sales.", ask: "Which of these, if true, most weakens the argument?", options: ["The sign is blue", "A new road opened the same week", "The shop is small", "The owner likes the sign"], right: 1, trap: 0, why: "A new road could bring the extra buyers.", trapWhy: "is wrong because colour says nothing about sales." }),
      item("sync-rc-real", "read-the-chart", { ...minimal, real: true, sourceUrl: "https://a.example.org/x", checkUrl: "https://b.example.org/y" }),
      item("sync-rc-one-site", "read-the-chart", { ...minimal, real: true, sourceUrl: "https://a.example.org/x", checkUrl: "https://a.example.org/z" }),
      item("sync-ms-made-up-source", "misleading-stat", { ...minimal, sourceUrl: "https://a.example.org/x" }),
      item("sync-ra-bad", "remote-associates", { cues: ["moon", "flash", "house"], link: "light", phrases: ["moonbeam", "flashlight", "lighthouse"] }),
      item("sync-au-teapot", "alternate-uses", { object: "a teapot" }),
      item("sync-wi-trains", "what-if", { scenario: "What if trains ran every two minutes?" }),
      item("sync-odds", "odds", { question: "x" }),
      item("sync-wg", "word-groups", {}),
    ];
    const result = await applySync(db, syncPostSchema.parse({ items }), MORNING);
    expect(result.items.stored).toBe(4);
    expect(result.dropped).toHaveLength(5);
    const reason = (i: number) => result.dropped[i].reason;
    expect(reason(0)).toContain("different sites");
    expect(reason(1)).toContain("made-up items carry no sources");
    expect(reason(2)).toContain("each phrase must contain its cue and the link");
    expect(reason(3)).toBe('puzzle type "odds" takes no items');
    expect(reason(4)).toBe('puzzle type "word-groups" takes no items');
  });
});
