import { describe, expect, test } from "vitest";
import { GET as getSync, POST as postSync } from "../app/api/sync/route";
import { applySync, syncPostSchema, syncSummary } from "../engine/sync";
import { getSettings, openDb, type Db } from "../engine/db";
import { ingest } from "../engine/events";
import { builtInWeights, daily, hintPuzzle, nextDifficulty, nextPick, pickArea, puzzlesView, PuzzleError, startPuzzle, submitAnswer } from "../engine/puzzles";
import { getStory, loadTimeline } from "../engine/progress";
import { attempts, events, ownerSettings, puzzleItems, syncRuns } from "../engine/schema";
import { AREAS } from "../puzzles/_engine/kit";
import { listPuzzleTypes } from "../puzzles/_engine/registry";
import { eq } from "drizzle-orm";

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

// The generated and banked types added after the first six, which these tests turn off to keep their original six;
// tests/puzzles-set1.test.ts covers them.
const NEW_TYPES = ["sequencing", "sudoku", "number-sequence", "kenken", "n-back", "pattern-recall", "card-matching", "go-capture", "nim", "mental-rotation", "paper-folding", "tangram-fit", "spot-difference", "reaction", "symbol-search", "anagrams", "word-ladder", "flawed-argument", "assumption-finder", "strengthen-weaken", "read-the-chart", "misleading-stat", "odds", "word-groups", "remote-associates", "alternate-uses", "what-if"];
const setOff = (db: Db, names: string[]) => db.update(ownerSettings).set({ puzzlesOff: names }).where(eq(ownerSettings.id, 1));

// Serves a puzzle of `type` at `at` and answers it right 10 seconds later.
async function playRight(db: Db, type: string, at: Date) {
  const served = await startPuzzle(db, type, at);
  const [row] = await db.select().from(attempts).where(eq(attempts.id, served.attemptId));
  const sol = row.solution as Record<string, unknown>;
  const answers: Record<string, unknown> = {
    fermi: { value: sol.answer },
    calibration: sol.kind === "range" ? { low: sol.answer, high: sol.answer } : { p: sol.answer ? 1 : 0 },
    "mental-math": { value: sol.answer },
    "edit-drill": { text: Array.from({ length: Math.ceil(Number(sol.words) * 0.6) }, () => "x").join(" ") },
    "logic-grid": { grid: sol.grid },
    chess: { move: sol.move },
  };
  await submitAnswer(db, served.attemptId, answers[type], new Date(at.getTime() + 10_000));
  return served;
}

describe("Puzzles tab", () => {
  test("puzzles are free and uncapped, and a finished puzzle never writes goods", async () => {
    const db = await world();
    // A finished puzzle gives the companion a treat and opens the tide line; events and goods never change.
    const goodsOf = async () => { const v = await getStory(db, MORNING); return JSON.stringify({ goods: v.goods, entries: v.entries }); };
    const before = await goodsOf();
    const eventsBefore = (await db.select().from(events)).length;
    for (let i = 0; i < 3; i++) {
      const served = await startPuzzle(db, "mental-math", new Date(MORNING.getTime() + minutes(i * 20)));
      const [row] = await db.select().from(attempts).where(eq(attempts.id, served.attemptId));
      const result = await submitAnswer(db, served.attemptId, { value: (row.solution as { answer: number }).answer }, new Date(MORNING.getTime() + minutes(i * 20) + 20_000));
      expect(result.correct).toBe(true);
    }
    // An hour of puzzles in one day: no cap stops a fourth.
    await expect(startPuzzle(db, "logic-grid", new Date(MORNING.getTime() + minutes(61)))).resolves.toMatchObject({ type: "logic-grid" });
    expect((await db.select().from(events)).length).toBe(eventsBefore);
    expect(await goodsOf()).toBe(before);
  });

  test("15 minutes of puzzle time writes one puzzles_done event, and it counts as a medium task", async () => {
    const db = await world();
    const answerAt = async (i: number) => {
      const start = new Date(MORNING.getTime() + minutes(i * 5));
      const served = await startPuzzle(db, "mental-math", start);
      await submitAnswer(db, served.attemptId, { value: 1 }, new Date(start.getTime() + minutes(30)));
      return new Date(start.getTime() + minutes(30));
    };
    for (let i = 0; i < 7; i++) await answerAt(i);
    expect((await db.select().from(events).where(eq(events.type, "puzzles_done"))).length).toBe(0);
    await answerAt(7);
    const done = await db.select().from(events).where(eq(events.type, "puzzles_done"));
    expect(done.map((e) => e.id)).toEqual(["builtin-puzzles-2026-11-30"]);
    const ninth = await answerAt(8);
    expect((await db.select().from(events).where(eq(events.type, "puzzles_done"))).length).toBe(1);
    const entry = (await loadTimeline(db)).work.find((w) => w.id === "builtin-puzzles-2026-11-30");
    expect(entry).toMatchObject({ size: "medium", project: null, habit: false });
    expect(await daily(db, ninth)).toMatchObject({ seconds: 1080, done: true });
  });

  test("an answer counts only once and a wrong-shaped answer leaves the puzzle open", async () => {
    const db = await world();
    const served = await startPuzzle(db, "fermi", MORNING);
    await expect(submitAnswer(db, served.attemptId, { value: "lots" }, MORNING)).rejects.toThrow(PuzzleError);
    await submitAnswer(db, served.attemptId, { value: 10 }, new Date(MORNING.getTime() + 5000));
    await expect(submitAnswer(db, served.attemptId, { value: 10 }, MORNING)).rejects.toThrow("already answered");
  });

  test("time past a type's limit does not count", async () => {
    const db = await world();
    const served = await startPuzzle(db, "fermi", MORNING);
    await submitAnswer(db, served.attemptId, { value: 10 }, new Date(MORNING.getTime() + minutes(30)));
    const [row] = await db.select().from(attempts).where(eq(attempts.id, served.attemptId));
    expect(row.seconds).toBe(120);
  });

  test("works with no training plan: built-in difficulty rules", async () => {
    expect(nextDifficulty([])).toBe(2);
    expect(nextDifficulty([{ difficulty: 2, score: 0.9 }, { difficulty: 2, score: 1 }, { difficulty: 2, score: 0.8 }])).toBe(3);
    expect(nextDifficulty([{ difficulty: 2, score: 0.9 }, { difficulty: 2, score: 1 }, { difficulty: 1, score: 0.8 }])).toBe(2);
    expect(nextDifficulty([{ difficulty: 3, score: 0.1 }, { difficulty: 3, score: 0.3 }])).toBe(2);
    expect(nextDifficulty([{ difficulty: 1, score: 0 }, { difficulty: 1, score: 0 }])).toBe(1);
    expect(nextDifficulty([{ difficulty: 5, score: 1 }, { difficulty: 5, score: 1 }, { difficulty: 5, score: 1 }])).toBe(5);
    const db = await world();
    await setOff(db, NEW_TYPES);
    const view = await puzzlesView(db, MORNING);
    const cards = view.areas.flatMap((a) => a.cards);
    expect(view.planned).toBe(false);
    expect(cards).toHaveLength(6);
    expect(cards.every((c) => c.difficulty === 2)).toBe(true);
    expect((await startPuzzle(db, "chess", MORNING)).difficulty).toBe(2);
  });

  test("a posted plan changes the next puzzles", async () => {
    const db = await world();
    await setOff(db, NEW_TYPES);
    await applySync(db, syncPostSchema.parse({ plan: { day: "2026-11-30", types: { fermi: { difficulty: 5 } }, focus: { fermi: ["space"] }, mix: { fermi: 10, chess: 0, calibration: 0, "edit-drill": 0, "logic-grid": 0, "mental-math": 0 } } }), MORNING);
    expect(await nextPick(db, MORNING)).toBe("fermi");
    const served = await startPuzzle(db, "fermi", MORNING);
    expect(served.difficulty).toBe(5);
    const [row] = await db.select().from(attempts).where(eq(attempts.id, served.attemptId));
    expect(row.topic).toBe("space");
    expect((await puzzlesView(db, MORNING)).planned).toBe(true);
  });

  test("turned-off types are not served", async () => {
    const db = await world();
    await db.update(ownerSettings).set({ puzzlesOff: ["chess"] }).where(eq(ownerSettings.id, 1));
    await expect(startPuzzle(db, "chess", MORNING)).rejects.toThrow("off");
    expect((await puzzlesView(db, MORNING)).areas.flatMap((a) => a.cards).map((c) => c.name)).not.toContain("chess");
  });

  test("the first three puzzles of a day come from three different areas, and a reload picks the same", async () => {
    const db = await world();
    await setOff(db, NEW_TYPES);
    expect(await nextPick(db, MORNING)).toBe(await nextPick(db, MORNING));
    const areas: string[] = [];
    for (let i = 0; i < 3; i++) {
      const at = new Date(MORNING.getTime() + minutes(i * 2));
      areas.push((await playRight(db, (await nextPick(db, at))!, at)).area);
    }
    expect(new Set(areas).size).toBe(3);
  });

  test("built-in weights favour weak and untried areas", () => {
    const w = builtInWeights([{ area: "Math", score: 0.2 }, { area: "Math", score: 0.4 }, { area: "Analytics", score: 0.9 }], ["Math", "Analytics", "Strategy"]);
    expect(w.get("Math")).toBeCloseTo(1.7);
    expect(w.get("Analytics")).toBeCloseTo(1.1);
    expect(w.get("Strategy")).toBe(2);
  });

  test("pickArea walks the weights in area order", () => {
    const w = new Map([["Math" as const, 1], ["Strategy" as const, 3]]);
    expect(pickArea(w, new Set(), 0.2)).toBe("Math");
    expect(pickArea(w, new Set(), 0.5)).toBe("Strategy");
    expect(pickArea(w, new Set(["Strategy"]), 0.9)).toBe("Math");
    expect(pickArea(w, new Set(["Strategy", "Math"]), 0.5)).toBeNull();
  });

  test("the daily sync's area weights steer the pick", async () => {
    const db = await world();
    const weights = Object.fromEntries(AREAS.map((a) => [a, 0.08125]));
    await db.insert(syncRuns).values({ day: "2026-11-30", output: { areaWeights: { ...weights, Strategy: 0.3, Analytics: 0.05 }, requests: [], echoes: {}, chatter: {} } as never });
    await setOff(db, (await listPuzzleTypes()).map((t) => t.meta.name).filter((n) => n !== "chess" && n !== "fermi"));
    let chess = 0;
    for (let i = 0; i < 10; i++) {
      const at = new Date(MORNING.getTime() + minutes(i * 2));
      const type = (await nextPick(db, at))!;
      if (type === "chess") chess++;
      await playRight(db, type, at);
    }
    expect(chess).toBeGreaterThanOrEqual(6);
  });

  test("hints cost 15 points each and a grid can still be solved", async () => {
    const db = await world();
    await applySync(db, syncPostSchema.parse({ plan: { day: "2026-11-30", types: { "logic-grid": { difficulty: 1 } } } }), MORNING);
    const served = await startPuzzle(db, "logic-grid", MORNING);
    expect(served).toMatchObject({ difficulty: 1, canHint: true });
    const [row] = await db.select().from(attempts).where(eq(attempts.id, served.attemptId));
    const grid = (row.solution as { grid: number[][] }).grid;
    const blank = grid.map((r) => r.map(() => -1));
    expect((await hintPuzzle(db, served.attemptId, { grid: blank })).text).toMatch(/\.$/);
    await hintPuzzle(db, served.attemptId, { grid: blank });
    expect((await hintPuzzle(db, served.attemptId, { grid })).text).toBe("Everything you filled in is right so far.");
    expect((await db.select().from(attempts).where(eq(attempts.id, served.attemptId)))[0].hints).toBe(2);
    const result = await submitAnswer(db, served.attemptId, { grid }, new Date(MORNING.getTime() + 30_000));
    expect(result).toMatchObject({ correct: true, verdict: "Right" });
    expect(result.score).toBeCloseTo(0.7);
    expect(result.card.why.at(-1)).toBe("Hints used: 2 (minus 30 points).");
    await expect(hintPuzzle(db, served.attemptId, { grid })).rejects.toThrow("already answered");
    const fermi = await startPuzzle(db, "fermi", MORNING);
    await expect(hintPuzzle(db, fermi.attemptId, {})).rejects.toThrow("no hints");
  });

  test("a theme serves its topic at level 1, and an unknown theme is refused", async () => {
    const db = await world();
    const served = await startPuzzle(db, "chess", MORNING, "pin");
    expect(served).toMatchObject({ difficulty: 1, theme: { title: "Pins" } });
    const [row] = await db.select().from(attempts).where(eq(attempts.id, served.attemptId));
    expect((row.solution as { themes: string[] }).themes).toContain("pin");
    await expect(startPuzzle(db, "chess", MORNING, "castle")).rejects.toThrow(PuzzleError);
  });

  test("cards say whether a type was tried", async () => {
    const db = await world();
    const fermiCard = async () => (await puzzlesView(db, MORNING)).areas.flatMap((a) => a.cards).find((c) => c.name === "fermi")!;
    expect((await fermiCard()).tried).toBe(false);
    const served = await startPuzzle(db, "fermi", MORNING);
    await submitAnswer(db, served.attemptId, { value: 10 }, new Date(MORNING.getTime() + 5000));
    expect((await fermiCard()).tried).toBe(true);
  });
});

describe("sync API", () => {
  const KEY = "sync-key";
  const req = (method: string, path: string, body?: unknown, key = KEY) =>
    new Request(`http://localhost:3005${path}`, { method, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

  test("needs the key", async () => {
    process.env.DEMO_MODE = "1";
    process.env.WORLD_API_KEY = KEY;
    expect((await getSync(req("GET", "/api/sync", undefined, "wrong"))).status).toBe(401);
    expect((await postSync(req("POST", "/api/sync", {}, "wrong"))).status).toBe(401);
    expect((await getSync(req("GET", "/api/sync?since=nope"))).status).toBe(400);
    expect((await getSync(req("GET", "/api/sync"))).status).toBe(200);
  });

  test("posts nothing that lacks a source, keeps the rest", async () => {
    process.env.DEMO_MODE = "1";
    process.env.WORLD_API_KEY = KEY;
    const good = { id: "sync-mealkit-us", type: "fermi", topic: "your market", difficulty: 3, source: "sync", data: { question: "How many US households used a meal kit in a test year?", answer: 1000, unit: "households", sourceUrl: "https://a.example.org/x", checkUrl: "https://b.example.org/y", project: "Shop" } };
    const noSource = { ...good, id: "sync-no-source", data: { question: "How many meal kits ship each week in the US?", answer: 5, unit: "kits" } };
    const oneSite = { ...good, id: "sync-one-site", data: { ...good.data, checkUrl: "https://a.example.org/z" } };
    const res = await postSync(req("POST", "/api/sync", { items: [good, noSource, oneSite] }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items.stored).toBe(1);
    expect(body.dropped.map((r: { kind: string; line: string }) => [r.kind, JSON.parse(r.line).id])).toEqual([["item", "sync-no-source"], ["item", "sync-one-site"]]);
    const again = await (await postSync(req("POST", "/api/sync", { items: [good] }))).json();
    expect(again.items.duplicate).toBe(1);
    const { getDb } = await import("../engine/db");
    const ids = (await (await getDb()).select({ id: puzzleItems.id }).from(puzzleItems)).map((r) => r.id);
    expect(ids).toEqual(["sync-mealkit-us"]);
  });

  test("a plan naming an unknown type is refused", async () => {
    process.env.DEMO_MODE = "1";
    process.env.WORLD_API_KEY = KEY;
    expect((await postSync(req("POST", "/api/sync", { plan: { day: "2026-11-30", types: { "not-a-type": { difficulty: 3 } } } }))).status).toBe(400);
  });

  test("summary lists only attempts since the last run; quality is set once on edit drills", async () => {
    const db = await world();
    const first = await startPuzzle(db, "edit-drill", MORNING);
    await submitAnswer(db, first.attemptId, { text: "Short version." }, new Date(MORNING.getTime() + 60_000));
    const second = await startPuzzle(db, "fermi", new Date(MORNING.getTime() + minutes(2)));
    await submitAnswer(db, second.attemptId, { value: 7 }, new Date(MORNING.getTime() + minutes(3)));
    const all = await syncSummary(db, null, MORNING);
    expect(all.attempts).toHaveLength(2);
    expect(all.toScore).toHaveLength(1);
    expect(all.toScore[0].answer).toBe("Short version.");
    expect(JSON.stringify(all)).not.toContain("solution");
    const since = await syncSummary(db, new Date(MORNING.getTime() + minutes(2)), MORNING);
    expect(since.attempts.map((a) => a.type)).toEqual(["fermi"]);
    const scored = await applySync(db, syncPostSchema.parse({ scores: [{ attemptId: first.attemptId, quality: 0.7, note: "kept the point" }, { attemptId: second.attemptId, quality: 0.5 }] }));
    expect(scored.scores).toEqual({ stored: 1, skipped: 1 });
    expect((await applySync(db, syncPostSchema.parse({ scores: [{ attemptId: first.attemptId, quality: 0.1 }] }))).scores.stored).toBe(0);
    expect((await syncSummary(db, null, MORNING)).toScore).toHaveLength(0);
  });
});
