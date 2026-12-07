// Coming back (00-game-rules.md "Re-engagement"). Opening the world writes one world_visited event per owner-local day,
// with the real days since the last visit. After 2 or more, the World page shows the coming-back card: a cliffhanger
// from the next unplayed beat (the daily sync's, or the script's own line), 3 quick tasks to come back with, the
// "while you were away" find (rolled in engine/progress.ts from the visit), and the open choice, if there is one.
// Server only.
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { COMPANION_WORDS, forCompanion, type CompanionType } from "./choices";
import type { Db } from "./db";
import { getSettings } from "./db";
import type { StoryView } from "./progress";
import type { Find } from "./rewards";
import { events, habits, tasks } from "./schema";
import { STORY } from "./story";
import { latestSync } from "./sync";
import { dayGap, dayKey } from "./time";

// Writes today's visit once. Under an advisory lock, so two pages loading at once write one.
export async function recordVisit(db: Db, now = new Date()): Promise<void> {
  const { timeZone } = await getSettings(db);
  const today = dayKey(now, timeZone);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7303)`);
    const [last] = await tx.select({ at: events.occurredAt }).from(events).where(eq(events.type, "world_visited")).orderBy(desc(events.occurredAt)).limit(1);
    const lastDay = last ? dayKey(last.at, timeZone) : null;
    if (lastDay !== null && lastDay >= today) return;
    await tx.insert(events).values({ id: `builtin-visit-${randomUUID()}`, type: "world_visited", project: null, occurredAt: now, source: "builtin", value: null, meta: { gap: lastDay === null ? null : dayGap(lastDay, today) } });
  });
}

export type Quick = { kind: "work" | "body" | "mind"; title: string; habitId: string | null; href: string | null };
export type ComingBack = { id: string; gap: number; cliffhanger: string; find: Find; quick: Quick[]; choice: string | null };

const BODY = /\b(run|runs|running|walk|walks|walking|yoga|gym|swim|swimming|bike|biking|cycling|ride|lift|lifting|workout|stretch|stretching|fitness|pilates|hike|hiking|dance|dancing|row|rowing)\b/i;
const MIND = /\b(read|reading|pages|book|books|meditate|meditation|journal|journaling|study|studying)\b/i;

// The script's hook into the day you are on: the day before's cliffhanger (Day 1's own on Day 1), with your
// companion's name for "your dog".
export function scriptCliffhanger(day: number, companion: CompanionType, name: string | null): string {
  const text = forCompanion(STORY.days[Math.max(0, day - 2)].cliffhanger, companion);
  return name ? text.replace(new RegExp(`\\b[Yy]our ${COMPANION_WORDS[companion]}\\b`, "g"), name) : text;
}

// The card for today, or null when today is not a coming-back day.
export async function comingBack(db: Db, story: StoryView, now = new Date()): Promise<ComingBack | null> {
  if (!story.away) return null;
  const settings = await getSettings(db);
  const sync = await latestSync(db, dayKey(now, settings.timeZone));
  const quick: Quick[] = [];
  const [small] = await db.select().from(tasks).where(and(eq(tasks.status, "open"), eq(tasks.size, "small"))).orderBy(asc(tasks.createdAt), asc(tasks.id)).limit(1);
  const [any] = small ? [small] : await db.select().from(tasks).where(eq(tasks.status, "open")).orderBy(asc(tasks.createdAt), asc(tasks.id)).limit(1);
  if (any) quick.push({ kind: "work", title: any.title, habitId: null, href: "/tasks" });
  const mine = await db.select().from(habits).where(eq(habits.archived, false)).orderBy(asc(habits.createdAt), asc(habits.id));
  const body = mine.find((h) => BODY.test(h.name));
  if (body) quick.push({ kind: "body", title: body.name, habitId: body.id, href: null });
  const mind = mine.find((h) => h !== body && MIND.test(h.name));
  quick.push(mind ? { kind: "mind", title: mind.name, habitId: mind.id, href: null } : { kind: "mind", title: "15 minutes of puzzles", habitId: null, href: "/puzzles" });
  return {
    id: story.away.id,
    gap: story.away.gap,
    cliffhanger: sync?.day === dayKey(now, settings.timeZone) && sync.cliffhanger ? sync.cliffhanger : scriptCliffhanger(story.day, settings.companionType, story.companionName),
    find: story.away.find,
    quick,
    choice: story.choices.find((c) => c.open)?.prompt ?? null,
  };
}
