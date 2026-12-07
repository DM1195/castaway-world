// Puzzle stats for the Stats tab. Everything is computed on read from finished attempts. Each type's own stats()
// adds its metrics, so a new type in /puzzles shows up here with no change to this file.
import { eq, isNotNull } from "drizzle-orm";
import { AREAS, type Area, type FinishedAttempt, type PuzzleType } from "../puzzles/_engine/kit";
import { listPuzzleTypes } from "../puzzles/_engine/registry";
import type { Db } from "./db";
import { getSettings } from "./db";
import { addDays, mondayOf } from "./life";
import { listHabits } from "./setup";
import { dayKey, daysBetween } from "./time";
import { attempts, events } from "./schema";
import type { Size } from "./event-types";

export const WEEKS = 8;
// An area needs this many finished attempts in the last 28 days to be strongest or weakest.
export const AREA_MIN = 3;
// Calibration curve buckets: stated confidence, 50% to 100%.
const BUCKETS = [50, 60, 70, 80, 90, 100] as const;

export type CurvePoint = { said: number; right: number; count: number };

type TypeRow = { name: string; title: string; done: number; accuracy: number | null; averageSeconds: number | null; metrics: { label: string; value: string }[] };
type AreaRow = {
  area: Area;
  // Mean score x 100 over the last 28 days, rounded. Null with no attempts there.
  score: number | null;
  // Mean score x 100 per 7-day window, oldest first, WEEKS long. Null for an empty window.
  weekly: (number | null)[];
  // Window 0 against window 1: "flat" within 2 points. Null when either is null.
  trend: "up" | "down" | "flat" | null;
  // Minutes per 7-day window, oldest first, WEEKS long, rounded down.
  minutes: number[];
  types: TypeRow[];
};
export type Stats = {
  done: number;
  // Minutes in window 0 (the last 7 days), rounded down.
  minutesWeek: number;
  areas: AreaRow[];
  // Among areas with AREA_MIN or more attempts in the last 28 days; both null when fewer than 2 areas qualify.
  // Ties go to the area first in AREAS order.
  strongest: { area: Area; score: number } | null;
  weakest: { area: Area; score: number } | null;
  curve: CurvePoint[];
};

type Attempt = FinishedAttempt & { type: string; finishedAt: Date };

function pct(list: { correct: boolean }[]): number | null {
  return list.length === 0 ? null : Math.round((list.filter((a) => a.correct).length / list.length) * 100);
}

// Window 0 is the last 7 owner-local days (today and the 6 before), window 1 the 7 before that.
function windowOf(a: Attempt, now: Date, timeZone: string): number {
  return Math.floor(daysBetween(a.finishedAt, now, timeZone) / 7);
}

// Calibration points: a statement where the owner said p counts at max(p, 1 - p), right when the side they leaned
// to was the truth; a 90% range counts at 90, right when it held the answer. Buckets with no attempts are left out.
export function calibrationCurve(list: FinishedAttempt[]): CurvePoint[] {
  const tally = new Map<number, { right: number; count: number }>();
  for (const a of list) {
    let said: number;
    let right: boolean;
    if (a.detail.kind === "range") {
      said = 90;
      right = a.detail.hit === true;
    } else if (a.detail.kind === "statement") {
      const p = Number(a.detail.p);
      said = Math.round(Math.max(p, 1 - p) * 10) * 10;
      right = p === 0.5 ? false : (p > 0.5) === (Number(a.detail.outcome) === 1);
    } else continue;
    const t = tally.get(said) ?? { right: 0, count: 0 };
    t.count++;
    if (right) t.right++;
    tally.set(said, t);
  }
  return BUCKETS.filter((b) => tally.has(b)).map((b) => ({ said: b, right: Math.round((tally.get(b)!.right / tally.get(b)!.count) * 100), count: tally.get(b)!.count }));
}

async function finishedAttempts(db: Db): Promise<Attempt[]> {
  const rows = await db.select().from(attempts).where(isNotNull(attempts.finishedAt));
  return rows.map((r) => ({ type: r.type, difficulty: r.difficulty, topic: r.topic, score: r.score ?? 0, correct: r.correct ?? false, seconds: r.seconds ?? 0, detail: r.detail ?? {}, day: r.day, quality: r.quality, finishedAt: r.finishedAt! }));
}

const mean = (list: number[]): number | null => (list.length === 0 ? null : list.reduce((t, n) => t + n, 0) / list.length);
const percent = (list: number[]): number | null => (list.length === 0 ? null : Math.round((mean(list) as number) * 100));

// `types` defaults to every folder in /puzzles; tests pass their own list.
export async function puzzleStats(db: Db, now = new Date(), types?: PuzzleType[]): Promise<Stats> {
  const tz = (await getSettings(db)).timeZone;
  types ??= await listPuzzleTypes();
  const all = await finishedAttempts(db);
  const windowTotals = (list: Attempt[]) => Array.from({ length: WEEKS }, (_, i) => list.filter((a) => windowOf(a, now, tz) === WEEKS - 1 - i));
  // Finished attempts in the last 28 days, per area.
  const recent = new Map<Area, number>();
  const areas: AreaRow[] = AREAS.flatMap((area) => {
    const own = types.filter((t) => t.meta.area === area);
    if (own.length === 0) return [];
    const mine = all.filter((a) => own.some((t) => t.meta.name === a.type));
    const last28 = mine.filter((a) => windowOf(a, now, tz) < 4);
    recent.set(area, last28.length);
    const weekly = windowTotals(mine).map((w) => percent(w.map((a) => a.score)));
    const [last, before] = [weekly[WEEKS - 1], weekly[WEEKS - 2]];
    return [
      {
        area,
        score: percent(last28.map((a) => a.score)),
        weekly,
        trend: last === null || before === null ? null : Math.abs(last - before) <= 2 ? "flat" : last > before ? "up" : "down",
        minutes: windowTotals(mine).map((w) => Math.floor(w.reduce((t, a) => t + a.seconds, 0) / 60)),
        types: own.map((t): TypeRow => {
          const done = all.filter((a) => a.type === t.meta.name);
          const seconds = mean(done.map((a) => a.seconds));
          return { name: t.meta.name, title: t.meta.title, done: done.length, accuracy: pct(done), averageSeconds: seconds === null ? null : Math.round(seconds), metrics: t.stats(done).metrics };
        }),
      },
    ];
  });
  const counted = areas.filter((r) => (recent.get(r.area) ?? 0) >= AREA_MIN);
  const pick = (better: (a: number, b: number) => boolean) => {
    let best: AreaRow | null = null;
    for (const r of counted) if (!best || better(r.score!, best.score!)) best = r;
    return best && counted.length >= 2 ? { area: best.area, score: best.score! } : null;
  };
  return {
    done: all.length,
    minutesWeek: Math.floor(all.filter((a) => windowOf(a, now, tz) === 0).reduce((t, a) => t + a.seconds, 0) / 60),
    areas,
    strongest: pick((a, b) => a > b),
    weakest: pick((a, b) => a < b),
    curve: calibrationCurve(all.filter((a) => a.type === "calibration")),
  };
}

// Habits week by week against their weekly target. Weeks run Monday to Sunday in the owner's time zone; there is no
// streak. `weeks` holds WEEKS counts, oldest first; the last is this week.
type HabitRow = { id: string; name: string; size: Size; perWeek: number; thisWeek: number; weeks: number[]; met: number };

export async function habitStats(db: Db, now = new Date()): Promise<HabitRow[]> {
  const { timeZone } = await getSettings(db);
  const habits = await listHabits(db);
  const logs = await db.select({ at: events.occurredAt, meta: events.meta }).from(events).where(eq(events.type, "habit_done"));
  const thisMonday = mondayOf(dayKey(now, timeZone));
  const counts = new Map(habits.map((h) => [h.id, Array<number>(WEEKS).fill(0)]));
  for (const log of logs) {
    const weeks = counts.get(String(log.meta?.habitId));
    if (!weeks) continue;
    const back = Math.round((Date.parse(thisMonday) - Date.parse(mondayOf(dayKey(log.at, timeZone)))) / (7 * 86_400_000));
    if (back >= 0 && back < WEEKS) weeks[WEEKS - 1 - back]++;
  }
  return habits.map((h) => {
    const weeks = counts.get(h.id)!;
    return { id: h.id, name: h.name, size: h.size, perWeek: h.perWeek, thisWeek: weeks[WEEKS - 1], weeks, met: weeks.filter((c) => c >= h.perWeek).length };
  });
}

// Beats played and character days finished per Monday-to-Sunday week (owner-local), oldest first, WEEKS long; the
// last is this week. A character day counts in the week its next day opened (Day 1 is not a finished day). Season
// beats count as beats.
type StoryWeeks = { weeks: string[]; beats: number[]; days: number[] };
export function storyWeeks(moved: { at: Date }[], opened: { day: number; at: string }[], now: Date, timeZone: string): StoryWeeks {
  const thisMonday = mondayOf(dayKey(now, timeZone));
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(thisMonday, -7 * (WEEKS - 1 - i)));
  const slot = (at: Date) => weeks.indexOf(mondayOf(dayKey(at, timeZone)));
  const beats = Array<number>(WEEKS).fill(0);
  const days = Array<number>(WEEKS).fill(0);
  for (const m of moved) if (slot(m.at) >= 0) beats[slot(m.at)]++;
  for (const o of opened) if (o.day >= 2 && slot(new Date(o.at)) >= 0) days[slot(new Date(o.at))]++;
  return { weeks, beats, days };
}
