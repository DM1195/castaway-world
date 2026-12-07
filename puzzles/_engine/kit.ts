// The puzzle plugin interface and the small helpers every type shares. A type is one folder in /puzzles with
// index.ts (a default export of PuzzleType) and View.tsx (its answer form). See docs/puzzles.md.
import type { z } from "zod";

// 1 (easiest) to 5.
export type Difficulty = 1 | 2 | 3 | 4 | 5;
export const DIFFICULTIES: Difficulty[] = [1, 2, 3, 4, 5];

// The ten brain areas (docs/story/10-puzzles-tab.md), in this order everywhere.
export const AREAS = ["Problem solving", "Critical reasoning", "Math", "Analytics", "Language", "Memory", "Imagination", "Spatial", "Attention and speed", "Strategy"] as const;
export type Area = (typeof AREAS)[number];

// "How it works", shown before a type's first puzzle and from its card at any time.
// `show` draws the example on the type's own board (Demo.tsx): `board` in the type's question shape, `answer` in its
// answer shape.
export type How = { summary: string; steps: string[]; examples: { question: string; answer: string; why: string; show?: { board: unknown; answer: unknown } }[] };

// One step of a lesson: a board in the type's question shape, what to light up (the type's own highlight shape, see
// its Demo.tsx), one sentence, and the answer to tap (the type's answer shape), or null when the step only shows.
export type LessonStep = { board: unknown; highlight: unknown | null; say: string; tap: unknown | null };
// A lesson, served when the owner keeps missing a type at one of `levels` (engine/puzzles.ts `stuck`): a few steps on
// the type's own board, then one guided try with hints.
export type Lesson = { key: string; title: string; levels: Difficulty[]; steps: LessonStep[]; tryIt: { board: unknown; answer: unknown; hints: string[] } };
// A type's Demo.tsx draws a board read-only: lights `highlight`, marks `answer` when given, and when `onTap` is given
// lets the owner tap one answer (the type's answer shape).
export type DemoProps = { board: unknown; highlight: unknown | null; answer: unknown | null; onTap: ((answer: unknown) => void) | null };

// A theme to practise (chess): a topic the type's generate() serves first when it is in context.focus.
export type Theme = { topic: string; title: string; text: string };

// What the owner sees after answering, apart from the verdict (the engine adds it).
export type ResultCard = {
  // "Your answer" line, for example "5,000 m".
  yours: string;
  // "Right answer" line, for example "8,849 m".
  right: string;
  // 1 to 6 short lines: what was wrong and why the right answer is right.
  why: string[];
  // Shown last, small, in a fixed place. Null when the item has no source.
  source: { label: string; url: string } | null;
  // Data for the type's Result.tsx. Present only for types that have a Result.tsx.
  show?: unknown;
};

export type Verdict = "Right" | "Close" | "Wrong";
// Right when correct; Close when not correct but the score is 0.5 or more; else Wrong.
export function verdictOf(score: number, correct: boolean): Verdict {
  return correct ? "Right" : score >= 0.5 ? "Close" : "Wrong";
}

// Score taken off per hint used.
export const HINT_COST = 0.15;

// Props every Result.tsx gets.
export type ResultProps = { show: unknown };

// An item a type can pick: from its bank file, or posted by the daily sync (puzzle_items). `fromWork` marks items
// made from the owner's own projects or drafts.
export type Item = { id: string; topic: string; difficulty: number; fromWork: boolean } & Record<string, unknown>;

export type PuzzleContext = {
  // Sync items for this type.
  items: Item[];
  // Focus topics from today's training plan; empty without one.
  focus: string[];
  // Item ids this type served in the last 30 days.
  recent: string[];
};

// `question` goes to the browser; `solution` stays on the server until the answer is in.
export type Generated = { itemId: string | null; topic: string | null; fromWork: boolean; question: unknown; solution: unknown };

export type Detail = Record<string, string | number | boolean>;

export type Scored = {
  // 0 to 1.
  score: number;
  correct: boolean;
  detail: Detail;
  card: ResultCard;
  // A button that copies text, for example the owner's tighter version of their own draft.
  copy?: { label: string; text: string };
};

// `quality` is the daily sync's 0 to 1 score for an edit drill, null until the daily sync has scored it.
export type FinishedAttempt = { difficulty: number; topic: string | null; score: number; correct: boolean; seconds: number; detail: Detail; day: string; quality: number | null };

export type TypeStats = {
  // The card's one line, for example "Within 2x best". Null before the first attempt.
  headline: string | null;
  metrics: { label: string; value: string }[];
};

export type PuzzleMeta = {
  // Must equal the folder name.
  name: string;
  title: string;
  description: string;
  // "Trains ..." on the card.
  skill: string;
  // Time limit for one puzzle. Time past it does not count toward the day's 15 minutes.
  seconds: number;
  area: Area;
};

export type PuzzleType = {
  meta: PuzzleMeta;
  how: How;
  themes?: Theme[];
  lessons?: Lesson[];
  // One hint for a part-filled answer. Null means every part of `partial` is already right; that hint is free.
  hint?(attempt: { question: unknown; solution: unknown; partial: unknown }): { text: string } | null;
  generate(difficulty: Difficulty, seed: number, context: PuzzleContext): Generated;
  // Throws AnswerError when the answer has the wrong shape.
  score(attempt: { question: unknown; solution: unknown; answer: unknown; seconds: number }): Scored;
  stats(attempts: FinishedAttempt[]): TypeStats;
  // True when today's puzzles of this type can use the owner's own work. Shows "From your work" on the card.
  hasWork(context: PuzzleContext): boolean;
  // Present when the daily sync may post items of this type. Factual types require two sources on different sites.
  itemSchema?: z.ZodType<Record<string, unknown>>;
};

export class AnswerError extends Error {}

// Small deterministic random numbers, so one seed always makes the same puzzle.
export function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Picks an item: work items first, then focus topics, then the closest difficulty, skipping items served in
// the last 30 days unless every item was. Null only for an empty list.
export function pickItem<T extends Item>(list: T[], difficulty: number, context: PuzzleContext, rand: () => number): T | null {
  if (list.length === 0) return null;
  const recent = new Set(context.recent);
  let pool = list.filter((i) => !recent.has(i.id));
  if (pool.length === 0) pool = list;
  const work = pool.filter((i) => i.fromWork);
  if (work.length > 0) pool = work;
  const focused = pool.filter((i) => context.focus.includes(i.topic));
  if (focused.length > 0) pool = focused;
  const gap = Math.min(...pool.map((i) => Math.abs(i.difficulty - difficulty)));
  const best = pool.filter((i) => Math.abs(i.difficulty - difficulty) === gap);
  return best[Math.floor(rand() * best.length)];
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// 252 -> "4:12".
export function clock(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// A plain number for the owner to read: 1234567 -> "1,234,567", 0.5 -> "0.5", 5.97e24 -> "5.97e24".
export function plain(n: number): string {
  if (Math.abs(n) >= 1e15) return n.toExponential(2).replace("+", "");
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

// Props every View.tsx gets. `onSubmit` sends the answer in the shape the type's score() reads.
// `onHint` is null for types without `hint`; `hints` are the hint texts received so far for this attempt.
export type ViewProps = { question: unknown; busy: boolean; onSubmit: (answer: unknown) => void; onHint: ((partial: unknown) => void) | null; hints: string[] };

// What the owner typed as a number: "2,500", "2.5k", "3m", "1.2b", "5e6" or "-20.8". Null when it is not one.
export function parseNumber(text: string): number | null {
  const m = text.trim().toLowerCase().replace(/[,\s$%]/g, "").match(/^(-?\d*\.?\d+(?:e[+-]?\d+)?)([kmbt]?)$/);
  if (!m) return null;
  const n = Number(m[1]) * { "": 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[m[2] as "" | "k" | "m" | "b" | "t"];
  return Number.isFinite(n) ? n : null;
}

// The usual card line for a generated type: the highest level solved, and the share of right answers.
export function levelStats(attempts: FinishedAttempt[]): TypeStats {
  if (attempts.length === 0) return { headline: null, metrics: [] };
  const right = attempts.filter((a) => a.correct);
  return {
    headline: right.length > 0 ? `Level ${Math.max(...right.map((a) => a.difficulty))} best` : "None right yet",
    metrics: [{ label: "Right", value: `${Math.round((right.length / attempts.length) * 100)}%` }],
  };
}

// 1 at or under `target` seconds, falling in a straight line to 0.5 at `limit`.
export function speedFactor(seconds: number, target: number, limit: number): number {
  return seconds <= target ? 1 : Math.max(0.5, 1 - (0.5 * (seconds - target)) / (limit - target));
}
