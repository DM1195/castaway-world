import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Db } from "./db";
import { getSettings } from "./db";
import { ingest, type WorldEvent } from "./events";
import { projects, tasks } from "./schema";
import type { Size } from "./event-types";
import { sizeOverridesSchema, taskSize, typeSize } from "./sizing";

export type Task = typeof tasks.$inferSelect;
type TaskEvent = Extract<WorldEvent, { type: "task_opened" | "task_done" | "task_dropped" | "task_sized" }>;

export const BUILTIN_SOURCE = "builtin";

// Applies one newly stored task event to its row. An event older than the row's last applied event changes nothing,
// so out-of-order delivery ends in the same state as in-order delivery.
// A new row gets its rules size and shows at once (engine/sizing.ts). A task_sized event changes the size once, and
// only of a task that was still open when the sync sized it; any other task_sized changes nothing.
export async function applyTaskEvent(db: Db, e: TaskEvent): Promise<void> {
  const at = new Date(e.occurredAt);
  if (e.type === "task_sized") {
    const [row] = await db.select().from(tasks).where(and(eq(tasks.source, e.meta.taskSource), eq(tasks.externalId, e.meta.taskId)));
    if (!row || row.sizedBy !== "rules" || (row.doneAt && row.doneAt <= at)) return;
    await db.update(tasks).set({ size: e.meta.size, sizedBy: "sync" }).where(eq(tasks.id, row.id));
    return;
  }
  const externalId = e.meta.taskId;
  const [row] = await db.select().from(tasks).where(and(eq(tasks.source, e.source), eq(tasks.externalId, externalId)));
  // A task set aside in its own tool (parked, deleted) leaves the open list. It never undoes a done task, and a
  // drop for a task World has never seen adds nothing. A newer task_opened brings it back.
  if (e.type === "task_dropped") {
    if (row && row.status === "open" && at >= row.lastEventAt) await db.update(tasks).set({ status: "dropped", lastEventAt: at }).where(eq(tasks.id, row.id));
    return;
  }
  const done = e.type === "task_done";
  if (!row) {
    const settings = await getSettings(db);
    const [p] = await db.select({ weight: projects.weight }).from(projects).where(eq(projects.key, e.project));
    const size = taskSize(e.meta, p?.weight, sizeOverridesSchema.parse(settings.sizeOverrides));
    await db.insert(tasks).values({ id: randomUUID(), source: e.source, externalId, project: e.project, title: e.meta.title, status: done ? "done" : "open", createdAt: at, doneAt: done ? at : null, size, sizedBy: "rules", shownAt: at, lastEventAt: at });
    return;
  }
  if (at < row.lastEventAt) return;
  await db
    .update(tasks)
    .set({
      project: e.project,
      title: e.meta.title,
      status: done ? "done" : "open",
      doneAt: done ? (row.status === "done" ? row.doneAt : at) : null,
      lastEventAt: at,
    })
    .where(eq(tasks.id, row.id));
}

export async function getTask(db: Db, id: string): Promise<Task | undefined> {
  const [row] = await db.select().from(tasks).where(eq(tasks.id, id));
  return row;
}

export async function createTask(db: Db, input: { project: string; title: string }, now = new Date()): Promise<Task> {
  const externalId = randomUUID();
  await ingest(db, [{ id: `builtin-${externalId}-opened`, type: "task_opened", project: input.project, occurredAt: now.toISOString(), source: BUILTIN_SOURCE, meta: { taskId: externalId, title: input.title } }]);
  const [row] = await db.select().from(tasks).where(and(eq(tasks.source, BUILTIN_SOURCE), eq(tasks.externalId, externalId)));
  return row;
}

// Only built-in tasks are completed here. A mirrored task is done when its own tool says so, because World never writes back to it.
export async function completeTask(db: Db, id: string, now = new Date()): Promise<Task> {
  const row = await getTask(db, id);
  if (!row) throw new Error(`task ${id} not found`);
  if (row.source !== BUILTIN_SOURCE) throw new Error(`task ${id} comes from ${row.source}; complete it there`);
  if (row.status === "done") return row;
  await ingest(db, [{ id: `builtin-${row.externalId}-done-${randomUUID()}`, type: "task_done", project: row.project, occurredAt: now.toISOString(), source: BUILTIN_SOURCE, meta: { taskId: row.externalId, title: row.title } }]);
  return (await getTask(db, id))!;
}

// Renames a built-in task or moves it to another project, by writing a newer task_opened event (events are the
// truth; the row follows). A done task stays done: the edit is refused.
export async function editTask(db: Db, id: string, change: { title?: string; project?: string }, now = new Date()): Promise<Task> {
  const row = await getTask(db, id);
  if (!row) throw new Error(`task ${id} not found`);
  if (row.source !== BUILTIN_SOURCE) throw new Error(`task ${id} comes from ${row.source}; change it there`);
  if (row.status === "done") throw new Error(`task ${id} is done`);
  const title = (change.title ?? row.title).trim();
  const project = (change.project ?? row.project).trim();
  if (title.length < 1 || title.length > 300) throw new Error("title must be 1 to 300 characters");
  if (project.length < 1 || project.length > 64) throw new Error("project must be 1 to 64 characters");
  if (title === row.title && project === row.project) return row;
  await ingest(db, [{ id: `builtin-${row.externalId}-edit-${randomUUID()}`, type: "task_opened", project, occurredAt: now.toISOString(), source: BUILTIN_SOURCE, meta: { taskId: row.externalId, title } }]);
  return (await getTask(db, id))!;
}

// Deletes an open built-in task. Its past events stay (events are append-only); they made nothing, because only
// task_done counts and an open task has none.
export async function deleteTask(db: Db, id: string): Promise<void> {
  const row = await getTask(db, id);
  if (!row) throw new Error(`task ${id} not found`);
  if (row.source !== BUILTIN_SOURCE) throw new Error(`task ${id} comes from ${row.source}; delete it there`);
  if (row.status === "done") throw new Error(`task ${id} is done; done tasks stay in your history`);
  await db.delete(tasks).where(eq(tasks.id, id));
}

// The size an event would count at, without storing it (POST /api/events?dryRun=1). A task_done counts at its task's
// size, or the rules size if the task is new; a fixed type at its size; a habit at its own. Null for anything that
// moves no story and makes no goods.
export async function previewSize(db: Db, e: WorldEvent): Promise<Size | null> {
  const overrides = sizeOverridesSchema.parse((await getSettings(db)).sizeOverrides);
  if (e.type === "habit_done") return e.meta.size;
  if (e.type !== "task_done") return typeSize(e.type, overrides);
  const [row] = await db.select().from(tasks).where(and(eq(tasks.source, e.source), eq(tasks.externalId, e.meta.taskId)));
  if (row) return row.size;
  const [p] = await db.select({ weight: projects.weight }).from(projects).where(eq(projects.key, e.project));
  return taskSize(e.meta, p?.weight, overrides);
}
