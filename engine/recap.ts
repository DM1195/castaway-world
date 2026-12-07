// Recaps: what a week or a month added. Story progress, goods made, tasks per project, milestone beacons lit and puzzle
// progress. Every number comes from the same computation the map uses, so a recap always matches the world.
import { and, gte, isNotNull, lt } from "drizzle-orm";
import type { Db } from "./db";
import { getBeacons } from "./beacons";
import { settlersOn } from "./goods";
import { attempts } from "./schema";
import { GOODS, type Good } from "./story/types";
import { dayKey } from "./time";
import { getWorld } from "./world";

export type Period = "week" | "month";
type Range = { period: Period; label: string; start: Date; end: Date; startDay: string; endDay: string; partial: boolean };

type Recap = {
  period: Period;
  label: string;
  // Owner-local days: first day, and the day after the last.
  startDay: string;
  endDay: string;
  // True while the period is still running (the season page's current month).
  partial: boolean;
  // Character days: the day the period started on and the day it ended on, and the beats played in between.
  story: { dayFrom: number; dayTo: number; beats: number };
  // Clue numbers found in the period.
  clues: number[];
  // Units of each good made in the period (what deals paid or got, gates and daily use not counted).
  goods: Partial<Record<Good, number>>;
  // Names in settlersOn(dayTo) and not in settlersOn(dayFrom).
  settlers: string[];
  // Pieces of work done in the period, per project, most first. Projects with none are left out.
  projects: { project: string; label: string; tasks: number }[];
  beacons: { id: string; title: string; at: string; place: string }[];
  // minutes: the time spent on puzzles, rounded.
  puzzles: { done: number; right: number; minutes: number };
  text: string;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_MS = 86_400_000;

// The instant a local calendar day starts in a time zone (handles DST days).
export function startOfDay(day: string, timeZone: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  let guess = Date.UTC(y, m - 1, d);
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
    const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    guess -= asUtc - Date.UTC(y, m - 1, d);
  }
  return new Date(guess);
}

function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

function monthLabel(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

// "week": the 7 owner-local days ending yesterday. "month": the last finished calendar month, or `month`
// (YYYY-MM) when given; the current month is allowed and marked partial.
export class RecapError extends Error {}

export function periodRange(period: Period, now: Date, timeZone: string, month?: string): Range {
  const today = dayKey(now, timeZone);
  if (period === "week") {
    const startDay = addDays(today, -7);
    return { period, label: `${startDay} to ${addDays(today, -1)}`, start: startOfDay(startDay, timeZone), end: startOfDay(today, timeZone), startDay, endDay: today, partial: false };
  }
  const current = today.slice(0, 7);
  const prev = (m: string) => (m.endsWith("-01") ? `${Number(m.slice(0, 4)) - 1}-12` : `${m.slice(0, 4)}-${String(Number(m.slice(5)) - 1).padStart(2, "0")}`);
  const next = (m: string) => (m.endsWith("-12") ? `${Number(m.slice(0, 4)) + 1}-01` : `${m.slice(0, 4)}-${String(Number(m.slice(5)) + 1).padStart(2, "0")}`);
  if (month !== undefined && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > current)) throw new RecapError("month must be YYYY-MM and not in the future");
  const m = month ?? prev(current);
  const startDay = `${m}-01`;
  const endDay = `${next(m)}-01`;
  return { period, label: monthLabel(m), start: startOfDay(startDay, timeZone), end: startOfDay(endDay, timeZone), startDay, endDay, partial: m === current };
}

function sum(record: Partial<Record<string, number>>): number {
  return Object.values(record).reduce<number>((s, v) => s + (v ?? 0), 0);
}

export async function recap(db: Db, r: Range, now = new Date()): Promise<Recap> {
  const end = r.partial ? now : r.end;
  const [before, after] = await Promise.all([getWorld(db, r.start, r.start), getWorld(db, end, end)]);
  const inPeriod = (at: Date) => at.getTime() >= r.start.getTime() && at.getTime() < end.getTime();
  const goods: Partial<Record<Good, number>> = {};
  for (const e of after.story.entries) if (e.amount > 0 && inPeriod(e.at) && !e.cause.startsWith("spend:") && !e.cause.startsWith("got:")) goods[e.good] = (goods[e.good] ?? 0) + e.amount;
  const beats = after.story.moved.filter((m) => inPeriod(m.at)).length;
  const projects = after.projects
    .map((p) => ({ project: p.project, label: p.label, tasks: p.tasks - (before.projects.find((b) => b.project === p.project)?.tasks ?? 0) }))
    .filter((p) => p.tasks > 0)
    .sort((a, b) => b.tasks - a.tasks || a.project.localeCompare(b.project));
  const lit = (await getBeacons(db)).filter((l) => l.litAt && inPeriod(new Date(l.litAt))).map((l) => ({ id: l.id, title: l.title, at: l.litAt!, place: l.place }));
  const tried = await db.select().from(attempts).where(and(isNotNull(attempts.finishedAt), gte(attempts.finishedAt, r.start), lt(attempts.finishedAt, end)));
  const out: Omit<Recap, "text"> = {
    period: r.period,
    label: r.label,
    startDay: r.startDay,
    endDay: r.endDay,
    partial: r.partial,
    story: { dayFrom: before.story.day, dayTo: after.story.day, beats },
    clues: after.story.clues.filter((c) => inPeriod(new Date(c.at))).map((c) => c.n),
    goods: Object.fromEntries(GOODS.flatMap((g) => (goods[g] ? [[g, goods[g]]] : []))),
    settlers: settlersOn(after.story.day).filter((n) => !settlersOn(before.story.day).includes(n)),
    projects,
    beacons: lit,
    puzzles: { done: tried.length, right: tried.filter((a) => a.correct).length, minutes: Math.round(tried.reduce((t, a) => t + (a.seconds ?? 0), 0) / 60) },
  };
  return { ...out, text: recapText(out, after.story.islandName) };
}

function recapText(r: Omit<Recap, "text">, islandName: string | null): string {
  const lines = [`${r.label} on ${islandName ?? "your island"}${r.partial ? " (so far)" : ""}`];
  lines.push(r.story.beats === 0 ? `Story: still on Day ${r.story.dayTo}.` : `Story: ${r.story.beats} beats, Day ${r.story.dayFrom} to Day ${r.story.dayTo}.`);
  if (r.clues.length > 0) lines.push(`Clues: ${r.clues.join(", ")}.`);
  lines.push(sum(r.goods) === 0 ? "Made: nothing." : `Made: ${Object.entries(r.goods).map(([k, v]) => `${v} ${k}`).join(", ")}.`);
  if (r.settlers.length > 0) lines.push(`New settlers: ${r.settlers.join(", ")}.`);
  if (r.projects.length > 0) lines.push(`Tasks: ${r.projects.map((p) => `${p.label} ${p.tasks}`).join(", ")}.`);
  if (r.beacons.length > 0) lines.push(`Beacons lit: ${r.beacons.map((l) => l.title).join(", ")}.`);
  lines.push(r.puzzles.done === 0 ? "Puzzles: none." : `Puzzles: ${r.puzzles.done} done, ${Math.round((r.puzzles.right / r.puzzles.done) * 100)}% right, ${r.puzzles.minutes} minutes.`);
  return lines.join("\n");
}
