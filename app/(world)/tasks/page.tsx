import { asc, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { getSettings } from "../../../engine/db";
import { tasks } from "../../../engine/schema";
import { giverLabel } from "../../../engine/life";
import { daily } from "../../../engine/puzzles";
import { habitStats } from "../../../engine/stats";
import { BUILTIN_SOURCE } from "../../../engine/tasks";
import { daysBetween } from "../../../engine/time";
import { listProjects } from "../../../engine/world";
import { dotFor } from "../../_world/format";
import TaskBoard, { type BoardGroup } from "../../_world/TaskBoard";
import { requireOwner } from "../../_lib/owner";
import { worldNow } from "../../_lib/world-now";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  await requireOwner("/tasks");
  const { db, now, world } = await worldNow();
  const story = world.story;
  const settings = await getSettings(db);
  const [projects, open, habits, linked, today] = await Promise.all([
    listProjects(db),
    db.select().from(tasks).where(eq(tasks.status, "open")).orderBy(asc(tasks.createdAt), asc(tasks.id)),
    habitStats(db, now),
    db.select({ id: tasks.id }).from(tasks).where(ne(tasks.source, BUILTIN_SOURCE)).limit(1),
    daily(db, now),
  ]);
  // A task from a connected tool turns World's quick-add off: tasks are added there.
  const connected = linked.length > 0;
  // Each open side quest's tasks, labelled with who asked.
  const inQuest = new Map(story.quests.filter((q) => q.state === "open").flatMap((q) => q.tasks.map((x) => [`${x.source}\u0000${x.taskId}`, `Side quest: ${giverLabel(q.giver)}`] as const)));
  const groups: BoardGroup[] = projects
    .map((p, i) => ({
      key: p.key,
      label: p.label,
      dot: dotFor(i),
      tasks: open
        .filter((t) => t.project === p.key)
        .map((t) => ({ id: t.id, title: t.title, source: t.source, builtin: t.source === BUILTIN_SOURCE, daysOpen: daysBetween(t.createdAt, now, settings.timeZone), size: t.size, quest: inQuest.get(`${t.source}\u0000${t.externalId}`) ?? null })),
    }))
    .filter((g) => g.tasks.length > 0);

  return (
    <main className="shell">
      <header className="page-head">
        <p className="label">
          Castaway World · Tasks · {open.length} open
        </p>
        <h1 className="page-h1">Tasks</h1>
        <p className="lede">Every task you finish earns stars: a small one 1, a medium one 2, a big one 3. Spend them on the story's next step.</p>
      </header>
      <section className="box">
        <h2 className="box-title">Every day</h2>
        <ul className="rows">
          <li>
            <span>
              15 minutes of puzzles <span className="muted">{today.done ? "Done today" : `${Math.floor(today.seconds / 60)} of 15 minutes`}</span> <span className="tag tag-sm">medium</span>
            </span>
            <Link href="/puzzles" className="btn btn-secondary btn-sm">
              {today.done ? "Play more" : "Start"}
            </Link>
          </li>
        </ul>
      </section>
      <TaskBoard groups={groups} projects={projects} habits={habits.map((h) => ({ id: h.id, name: h.name, size: h.size, thisWeek: h.thisWeek, perWeek: h.perWeek }))} canAdd={!connected} />
      <p className="muted">{connected ? "Tasks come from your connected tools: add and finish them there. Each task counts once." : "Tasks from other tools are done in those tools. Done there or here, each task counts once."}</p>
    </main>
  );
}
