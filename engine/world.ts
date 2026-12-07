import { asc, sql } from "drizzle-orm";
import type { Db } from "./db";
import { loadTimeline, simulate, view, type StoryView, type Work } from "./progress";
import { events, projects } from "./schema";
import { daysBetween } from "./time";

// Everything the World tab shows, computed on read from events. The world does not split by project: every task
// feeds the one story. `projects` is the owner's own view of where the work went (the recap and Stats).

const DAY_MS = 86_400_000;
// The island's weather: a week with at least this many pieces of work is sunny, a quieter one overcast. A look only.
const SUNNY_AT_WEEKLY_WORK = 10;
// Cursors are Postgres timestamps as text, which keep microseconds (a JS Date would cut them to milliseconds and
// return the newest event again).
const EMPTY_CURSOR = "1970-01-01 00:00:00+00";
const CURSOR = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?([+-]\d{2}(:?\d{2})?|Z)$/;

// A project's work so far: pieces of work done, the last one, and whole owner-local days since it. Archived
// projects are left out.
type ProjectWork = { project: string; label: string; tasks: number; lastWorkAt: string; quietDays: number };
export type WorldState = {
  story: StoryView;
  projects: ProjectWork[];
  sunny: boolean;
  // receivedAt of the newest stored event; the feed returns events received after it.
  cursor: string;
  timeZone: string;
};
export type Feed = { events: { id: string; type: string; project: string | null }[]; cursor: string };

function projectsFrom(work: Work[], named: Map<string, { label: string; archived: boolean }>, now: Date, timeZone: string): ProjectWork[] {
  const byProject = new Map<string, Work[]>();
  for (const w of work) if (w.project) byProject.set(w.project, [...(byProject.get(w.project) ?? []), w]);
  const out: ProjectWork[] = [];
  for (const [project, list] of byProject) {
    if (named.get(project)?.archived) continue;
    const last = list.at(-1)!.at;
    out.push({ project, label: named.get(project)?.label ?? project, tasks: list.length, lastWorkAt: last.toISOString(), quietDays: daysBetween(last, now, timeZone) });
  }
  // The first project worked on comes first.
  const first = (p: string) => byProject.get(p)![0].at.getTime();
  return out.sort((a, b) => first(a.project) - first(b.project) || a.project.localeCompare(b.project));
}

async function names(db: Db) {
  return new Map((await db.select().from(projects)).map((r) => [r.key, { label: r.label, archived: r.archived }]));
}

// The world as it stood just before `until` (default: everything). Recaps pass the end of their period.
export async function getWorld(db: Db, now = new Date(), until?: Date): Promise<WorldState> {
  const t = await loadTimeline(db, until);
  const at = until && until < now ? until : now;
  const [received] = await db.select({ at: sql<string | null>`max(${events.receivedAt})::text` }).from(events);
  const weekAgo = at.getTime() - 7 * DAY_MS;
  return {
    story: view(simulate(t, at)),
    projects: projectsFrom(t.work, await names(db), at, t.timeZone),
    sunny: t.work.filter((w) => w.at.getTime() >= weekAgo && w.at.getTime() <= at.getTime()).length >= SUNNY_AT_WEEKLY_WORK,
    cursor: received?.at ?? EMPTY_CURSOR,
    timeZone: t.timeZone,
  };
}

// Events received after `cursor`, oldest first. The map reloads its data when there are any.
export async function feedSince(db: Db, cursor: string, limit = 50): Promise<Feed> {
  if (!CURSOR.test(cursor)) throw new Error("bad cursor");
  const rows = await db
    .select({ id: events.id, type: events.type, project: events.project, receivedAt: sql<string>`${events.receivedAt}::text` })
    .from(events)
    .where(sql`${events.receivedAt} > ${cursor}::timestamptz`)
    .orderBy(asc(events.receivedAt), asc(events.id))
    .limit(limit);
  return { events: rows.map(({ id, type, project }) => ({ id, type, project })), cursor: rows.at(-1)?.receivedAt ?? cursor };
}

// Every project in setup and events, oldest first, minus archived ones: the task list and setup use this.
export type ProjectRef = { key: string; label: string };

export async function listProjects(db: Db): Promise<ProjectRef[]> {
  const fromEvents = await db
    .select({ project: events.project, first: sql<Date>`min(${events.occurredAt})`.mapWith(events.occurredAt) })
    .from(events)
    .where(sql`${events.project} is not null`)
    .groupBy(events.project);
  const rows = await db.select().from(projects);
  const named = new Map(rows.map((r) => [r.key, r]));
  const seen = new Set(fromEvents.map((p) => p.project!));
  const all = [
    ...fromEvents.map((p) => ({ key: p.project!, label: named.get(p.project!)?.label ?? p.project!, first: p.first })),
    ...rows.filter((r) => !seen.has(r.key)).map((r) => ({ key: r.key, label: r.label, first: r.createdAt })),
  ];
  return all
    .filter((p) => !named.get(p.key)?.archived)
    .sort((a, b) => a.first.getTime() - b.first.getTime() || a.key.localeCompare(b.key))
    .map(({ key, label }) => ({ key, label }));
}
