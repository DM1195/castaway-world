// The Puzzles tab: serving and scoring puzzles. Free and uncapped. Finished puzzle time adds up to the day's
// 15 minutes; reaching them writes one puzzles_done event, a medium task for the story (engine/progress.ts).
import { randomInt, randomUUID } from "node:crypto";
import { and, desc, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { AnswerError, AREAS, HINT_COST, rng, verdictOf, type Area, type Difficulty, type FinishedAttempt, type How, type Item, type Lesson, type PuzzleContext, type Theme, type PuzzleType, type Scored, type Verdict } from "../puzzles/_engine/kit";
import { getPuzzleType, listPuzzleTypes } from "../puzzles/_engine/registry";
import type { Db } from "./db";
import { getSettings } from "./db";
import { addDays } from "./life";
import { attempts, events, lessonRuns, puzzleItems, syncRuns } from "./schema";
import { dayKey } from "./time";

export class PuzzleError extends Error {}

const typeName = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
export const planSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  // Difficulty per type for the day. Types left out follow the built-in rules.
  types: z.record(typeName, z.object({ difficulty: z.number().int().min(1).max(5) })).default({}),
  // Topics to serve first, per type.
  focus: z.record(typeName, z.array(z.string().min(1).max(40)).max(10)).default({}),
  // How often "Next puzzle" picks each type, as weights. Types left out weigh 1; 0 never picks it.
  mix: z.record(typeName, z.number().min(0).max(10)).default({}),
});
export type Plan = z.infer<typeof planSchema>;

const DAY_MS = 86_400_000;
const DEFAULT_DIFFICULTY: Difficulty = 2;
// The day's puzzle time that earns its 2 stars.
const DAILY_SECONDS = 900;
const WEIGHT_DAYS = 14;

async function todayPlan(db: Db, day: string): Promise<Plan | null> {
  const [row] = await db.select({ output: syncRuns.output }).from(syncRuns).where(eq(syncRuns.day, day));
  return row?.output.plan ? planSchema.parse(row.output.plan) : null;
}

// The newest sync's area weights, when it ran today or yesterday. Read here, not through engine/sync.ts, which imports this file.
async function syncWeights(db: Db, today: string): Promise<Record<string, number> | null> {
  const [row] = await db.select({ output: syncRuns.output }).from(syncRuns).where(gte(syncRuns.day, addDays(today, -1))).orderBy(desc(syncRuns.day)).limit(1);
  return (row?.output.areaWeights as Record<string, number> | undefined) ?? null;
}

// Built-in rules. `finished` is this type's finished attempts, newest first. Three in a row at the current level
// scoring 0.8 or more go up one; the last two at it scoring under 0.4 go down one.
export function nextDifficulty(finished: { difficulty: number; score: number }[], planned?: number): Difficulty {
  if (planned) return planned as Difficulty;
  if (finished.length === 0) return DEFAULT_DIFFICULTY;
  const level = finished[0].difficulty;
  const run = [];
  for (const a of finished) {
    if (a.difficulty !== level) break;
    run.push(a);
  }
  let next = level;
  if (run.length >= 3 && run.slice(0, 3).every((a) => a.score >= 0.8)) next = level + 1;
  else if (run.length >= 2 && run.slice(0, 2).every((a) => a.score < 0.4)) next = level - 1;
  return Math.min(5, Math.max(1, next)) as Difficulty;
}

async function finishedOf(db: Db, type: string): Promise<(FinishedAttempt & { startedAt: Date })[]> {
  const rows = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.type, type), isNotNull(attempts.finishedAt)))
    .orderBy(desc(attempts.startedAt));
  return rows.map((r) => ({ difficulty: r.difficulty, topic: r.topic, score: r.score ?? 0, correct: r.correct ?? false, seconds: r.seconds ?? 0, detail: r.detail ?? {}, day: r.day, quality: r.quality, startedAt: r.startedAt }));
}

// True when the owner keeps missing a type: the 3 newest finished attempts all scored under 0.4, or 3 of the 5 newest
// did. `finished` is newest first and holds only attempts after the type's last finished lesson.
export function stuck(finished: { score: number }[]): boolean {
  const low = (a: { score: number }) => a.score < 0.4;
  return (finished.length >= 3 && finished.slice(0, 3).every(low)) || finished.slice(0, 5).filter(low).length >= 3;
}

// Where a type stands after its lessons: the level to serve and, when the owner is stuck and the type has a lesson for
// that level, the lesson to give first. Only attempts after the last finished lesson count. Right after a lesson the
// level is one lower than when it was served; the daily sync's planned level waits until 3 attempts follow it.
async function standing(db: Db, t: PuzzleType, planned: number | undefined): Promise<{ difficulty: Difficulty; lesson: Lesson | null; finished: (FinishedAttempt & { startedAt: Date })[] }> {
  const all = await finishedOf(db, t.meta.name);
  const [run] = await db
    .select()
    .from(lessonRuns)
    .where(and(eq(lessonRuns.type, t.meta.name), isNotNull(lessonRuns.finishedAt)))
    .orderBy(desc(lessonRuns.finishedAt))
    .limit(1);
  const since = run ? all.filter((a) => a.startedAt.getTime() > run.finishedAt!.getTime()) : all;
  const difficulty: Difficulty = run && since.length === 0 ? (Math.max(1, run.difficulty - 1) as Difficulty) : nextDifficulty(since, !run || since.length >= 3 ? planned : undefined);
  const lesson = stuck(since) ? ((t.lessons ?? []).find((l) => l.levels.includes(difficulty)) ?? null) : null;
  return { difficulty, lesson, finished: all };
}

// The owner finished (or skipped) a lesson: the next puzzle of the type is one level lower.
export async function finishLesson(db: Db, type: string, lesson: string, now = new Date()): Promise<void> {
  const t = await getPuzzleType(type);
  if (!t || !(t.lessons ?? []).some((l) => l.key === lesson)) throw new PuzzleError(`There is no lesson called ${lesson}.`);
  const plan = await todayPlan(db, dayKey(now, (await getSettings(db)).timeZone));
  const { difficulty } = await standing(db, t, plan?.types[type]?.difficulty);
  await db.insert(lessonRuns).values({ id: randomUUID(), type, lesson, difficulty, startedAt: now, finishedAt: now });
}

async function contextFor(db: Db, type: string, plan: Plan | null, now: Date): Promise<PuzzleContext> {
  const itemRows = await db.select().from(puzzleItems).where(eq(puzzleItems.type, type));
  const recentRows = await db
    .select({ itemId: attempts.itemId })
    .from(attempts)
    .where(and(eq(attempts.type, type), gte(attempts.startedAt, new Date(now.getTime() - 30 * DAY_MS)), isNotNull(attempts.itemId)));
  return {
    items: itemRows.map((r): Item => ({ ...r.data, id: r.id, topic: r.topic, difficulty: r.difficulty, fromWork: r.source === "draft" || typeof r.data.project === "string" })),
    focus: plan?.focus[type] ?? [],
    recent: recentRows.map((r) => r.itemId!),
  };
}

export type Daily = { day: string; seconds: number; done: boolean };
// `lesson`: the lesson to give before the next puzzle, when the owner is stuck (see `stuck`).
export type Card = { name: string; title: string; description: string; skill: string; area: Area; headline: string | null; fromWork: boolean; difficulty: Difficulty; tried: boolean; how: How; themes: Theme[]; lesson: Lesson | null };
export type PuzzlesView = { day: string; planned: boolean; daily: Daily; areas: { area: Area; cards: Card[] }[] };
export type Served = { attemptId: string; type: string; title: string; area: Area; difficulty: Difficulty; fromWork: boolean; seconds: number; question: unknown; theme: Theme | null; canHint: boolean };
export type Result = Scored & { verdict: Verdict };

// Today's puzzle time: the seconds of today's finished attempts (by attempts.day). `done` when today's
// builtin-puzzles-<day> event exists.
export async function daily(db: Db, now = new Date()): Promise<Daily> {
  const settings = await getSettings(db);
  const day = dayKey(now, settings.timeZone);
  const rows = await db.select({ seconds: attempts.seconds }).from(attempts).where(and(eq(attempts.day, day), isNotNull(attempts.finishedAt)));
  const [event] = await db.select({ id: events.id }).from(events).where(eq(events.id, `builtin-puzzles-${day}`));
  return { day, seconds: rows.reduce((t, r) => t + (r.seconds ?? 0), 0), done: event !== undefined };
}

export async function puzzlesView(db: Db, now = new Date()): Promise<PuzzlesView> {
  const settings = await getSettings(db);
  const day = dayKey(now, settings.timeZone);
  const on = (await listPuzzleTypes()).filter((t) => !settings.puzzlesOff.includes(t.meta.name));
  const plan = await todayPlan(db, day);
  const areas: PuzzlesView["areas"] = [];
  for (const area of AREAS) {
    const cards: Card[] = [];
    for (const t of on.filter((x) => x.meta.area === area)) {
      const { difficulty, lesson, finished } = await standing(db, t, plan?.types[t.meta.name]?.difficulty);
      const context = await contextFor(db, t.meta.name, plan, now);
      cards.push({ ...t.meta, headline: t.stats(finished).headline, fromWork: t.hasWork(context), difficulty, tried: finished.length > 0, how: t.how, themes: t.themes ?? [], lesson });
    }
    if (cards.length > 0) areas.push({ area, cards });
  }
  return { day, planned: plan !== null, daily: await daily(db, now), areas };
}

// Built-in area weights from the last 14 days of finished attempts: 1 + (1 - mean score), and 2 for an area with no
// attempts. Only areas in `active` get a weight.
export function builtInWeights(recent: { area: Area; score: number }[], active: Area[]): Map<Area, number> {
  const weights = new Map<Area, number>();
  for (const area of active) {
    const mine = recent.filter((r) => r.area === area);
    weights.set(area, mine.length === 0 ? 2 : 1 + (1 - mine.reduce((t, r) => t + r.score, 0) / mine.length));
  }
  return weights;
}

// Picks an area: total = the sum of the weights of areas not in `exclude`; walks `weights` in AREAS order, skipping
// areas in `exclude`, subtracting each weight from r * total, and returns the area that takes it below 0. Null when
// nothing is left.
export function pickArea(weights: Map<Area, number>, exclude: Set<Area>, r: number): Area | null {
  const left = AREAS.filter((a) => !exclude.has(a) && (weights.get(a) ?? 0) > 0);
  if (left.length === 0) return null;
  let rest = r * left.reduce((t, a) => t + weights.get(a)!, 0);
  for (const area of left) {
    rest -= weights.get(area)!;
    if (rest < 0) return area;
  }
  return left[left.length - 1];
}

// The type "Start", "Keep going", "Play more" and "Next puzzle" serve. The same for the same day and count, so a
// reload does not change it.
export async function nextPick(db: Db, now = new Date()): Promise<string | null> {
  const settings = await getSettings(db);
  const today = dayKey(now, settings.timeZone);
  const all = await listPuzzleTypes();
  const on = all.filter((t) => !settings.puzzlesOff.includes(t.meta.name));
  if (on.length === 0) return null;
  const active = AREAS.filter((a) => on.some((t) => t.meta.area === a));
  const allTypes = new Map(all.map((t) => [t.meta.name, t.meta.area]));

  let weights = new Map<Area, number>();
  const synced = await syncWeights(db, today);
  if (synced) for (const area of active) if (typeof synced[area] === "number") weights.set(area, synced[area]);
  if (weights.size === 0) {
    const since = addDays(today, -(WEIGHT_DAYS - 1));
    const rows = await db.select({ type: attempts.type, score: attempts.score }).from(attempts).where(and(isNotNull(attempts.finishedAt), gte(attempts.day, since)));
    weights = builtInWeights(rows.flatMap((r) => (allTypes.has(r.type) ? [{ area: allTypes.get(r.type)!, score: r.score ?? 0 }] : [])), active);
  }

  const todays = await db.select({ type: attempts.type }).from(attempts).where(eq(attempts.day, today));
  const served = todays.length;
  const exclude = new Set<Area>(served < 3 && active.length >= 3 ? todays.flatMap((a) => (allTypes.has(a.type) ? [allTypes.get(a.type)!] : [])) : []);
  const plan = await todayPlan(db, today);
  const rand = rng(hash(`${today}:${served}`));
  for (;;) {
    const area = pickArea(weights, exclude, rand());
    if (area === null) return null;
    const names = on.filter((t) => t.meta.area === area).map((t) => t.meta.name).sort();
    const w = names.map((n) => plan?.mix[n] ?? 1);
    const total = w.reduce((t, x) => t + x, 0);
    if (total === 0) {
      exclude.add(area);
      continue;
    }
    let r = rand() * total;
    for (let i = 0; i < names.length; i++) {
      r -= w[i];
      if (r < 0) return names[i];
    }
    return names[names.length - 1];
  }
}

// `topic` serves a theme to practise: context.focus becomes [topic] and the difficulty is 1.
export async function startPuzzle(db: Db, type: string, now = new Date(), topic?: string): Promise<Served> {
  const settings = await getSettings(db);
  const day = dayKey(now, settings.timeZone);
  const puzzle = await getPuzzleType(type);
  if (!puzzle || settings.puzzlesOff.includes(type)) throw new PuzzleError("That puzzle type is off.");
  const theme = topic === undefined ? null : ((puzzle.themes ?? []).find((l) => l.topic === topic) ?? null);
  if (topic !== undefined && theme === null) throw new PuzzleError(`There is no theme called ${topic}.`);
  const plan = await todayPlan(db, day);
  const difficulty: Difficulty = theme ? 1 : (await standing(db, puzzle, plan?.types[type]?.difficulty)).difficulty;
  const seed = randomInt(2 ** 31);
  const context = await contextFor(db, type, plan, now);
  const g = puzzle.generate(difficulty, seed, theme ? { ...context, focus: [theme.topic] } : context);
  const id = randomUUID();
  await db.insert(attempts).values({ id, type, day, difficulty, seed, itemId: g.itemId, topic: g.topic, fromWork: g.fromWork, question: g.question as object, solution: g.solution as object, startedAt: now });
  return { attemptId: id, type, title: puzzle.meta.title, area: puzzle.meta.area, difficulty, fromWork: g.fromWork, seconds: puzzle.meta.seconds, question: g.question, theme, canHint: typeof puzzle.hint === "function" };
}

// One hint: calls the type's hint(); when it returns a hint, attempts.hints goes up by one.
export async function hintPuzzle(db: Db, attemptId: string, partial: unknown): Promise<{ text: string }> {
  const [a] = await db.select().from(attempts).where(eq(attempts.id, attemptId));
  if (!a) throw new PuzzleError("That puzzle is gone.");
  if (a.finishedAt) throw new PuzzleError("That puzzle is already answered.");
  const puzzle = await getPuzzleType(a.type);
  if (!puzzle?.hint) throw new PuzzleError("This puzzle has no hints.");
  let hint: { text: string } | null;
  try {
    hint = puzzle.hint({ question: a.question, solution: a.solution, partial });
  } catch (error) {
    if (error instanceof AnswerError) throw new PuzzleError(error.message);
    throw error;
  }
  if (hint === null) return { text: "Everything you filled in is right so far." };
  await db.update(attempts).set({ hints: sql`${attempts.hints} + 1` }).where(and(eq(attempts.id, attemptId), isNull(attempts.finishedAt)));
  return hint;
}

export async function submitAnswer(db: Db, attemptId: string, answer: unknown, now = new Date()): Promise<Result> {
  const [a] = await db.select().from(attempts).where(eq(attempts.id, attemptId));
  if (!a) throw new PuzzleError("That puzzle is gone.");
  if (a.finishedAt) throw new PuzzleError("That puzzle is already answered.");
  const puzzle = await getPuzzleType(a.type);
  if (!puzzle) throw new PuzzleError("That puzzle type no longer exists.");
  const seconds = Math.max(0, Math.min(puzzle.meta.seconds, Math.round((now.getTime() - a.startedAt.getTime()) / 1000)));
  let scored: Scored;
  try {
    scored = puzzle.score({ question: a.question, solution: a.solution, answer, seconds });
  } catch (error) {
    if (error instanceof AnswerError) throw new PuzzleError(error.message);
    throw error;
  }
  const score = Math.max(0, Math.min(1, scored.score) - HINT_COST * a.hints);
  const done = await db
    .update(attempts)
    .set({ answer: answer as object, score, correct: scored.correct, detail: scored.detail, seconds, finishedAt: now })
    .where(and(eq(attempts.id, attemptId), isNull(attempts.finishedAt)))
    .returning({ id: attempts.id });
  if (done.length === 0) throw new PuzzleError("That puzzle is already answered.");
  const card = a.hints > 0 ? { ...scored.card, why: [...scored.card.why, `Hints used: ${a.hints} (minus ${a.hints * 15} points).`] } : scored.card;
  const today = await db.select({ seconds: attempts.seconds }).from(attempts).where(and(eq(attempts.day, a.day), isNotNull(attempts.finishedAt)));
  if (today.reduce((t, r) => t + (r.seconds ?? 0), 0) >= DAILY_SECONDS) {
    await db.insert(events).values({ id: `builtin-puzzles-${a.day}`, type: "puzzles_done", project: null, occurredAt: now, source: "builtin", value: null, meta: { day: a.day } }).onConflictDoNothing();
  }
  return { ...scored, card, score, verdict: verdictOf(score, scored.correct) };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
