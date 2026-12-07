import { describe, expect, test } from "vitest";
import { openDb } from "../engine/db";
import { ingest, type WorldEvent } from "../engine/events";
import { events, tasks } from "../engine/schema";
import { completeTask, createTask } from "../engine/tasks";

const opened = (id: string, at: string, title = "Call the bank"): WorldEvent => ({ id, type: "task_opened", project: "Shop", occurredAt: at, source: "todo", meta: { taskId: "42", title } });
const done = (id: string, at: string): WorldEvent => ({ id, type: "task_done", project: "Shop", occurredAt: at, source: "todo", meta: { taskId: "42", title: "Call the bank" } });

describe("tasks", () => {
  test("task events dedupe on source + externalId", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, [opened("a", "2026-11-20T09:00:00Z")]);
    await ingest(db, [done("c", "2026-11-20T11:00:00Z"), opened("b", "2026-11-20T10:00:00Z", "Call the bank today")]);
    await ingest(db, [{ ...opened("d", "2026-11-20T09:00:00Z"), source: "other" }]);
    const rows = await db.select().from(tasks);
    expect(rows).toHaveLength(2);
    const todo = rows.find((r) => r.source === "todo")!;
    expect(todo).toMatchObject({ externalId: "42", title: "Call the bank", status: "done" });
    expect(todo.createdAt.toISOString()).toBe("2026-11-20T09:00:00.000Z");
    expect(todo.doneAt?.toISOString()).toBe("2026-11-20T11:00:00.000Z");
  });

  test("out-of-order delivery ends in the same state", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, [done("c", "2026-11-20T11:00:00Z")]);
    await ingest(db, [opened("a", "2026-11-20T09:00:00Z")]);
    const [row] = await db.select().from(tasks);
    expect(row.status).toBe("done");
    await ingest(db, [opened("r", "2026-11-21T09:00:00Z")]);
    const [reopened] = await db.select().from(tasks);
    expect(reopened).toMatchObject({ status: "open", doneAt: null });
  });

  test("task_dropped closes an open task, never a done one, and a newer task_opened brings it back", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    const dropped = (id: string, at: string): WorldEvent => ({ id, type: "task_dropped", project: "Shop", occurredAt: at, source: "todo", meta: { taskId: "42", title: "Call the bank" } });
    await ingest(db, [dropped("x0", "2026-11-20T08:00:00Z")]);
    expect(await db.select().from(tasks)).toHaveLength(0);
    await ingest(db, [opened("a", "2026-11-20T09:00:00Z"), dropped("x1", "2026-11-20T10:00:00Z")]);
    expect((await db.select().from(tasks))[0].status).toBe("dropped");
    await ingest(db, [opened("b", "2026-11-20T09:30:00Z")]);
    expect((await db.select().from(tasks))[0].status).toBe("dropped");
    await ingest(db, [opened("c", "2026-11-21T09:00:00Z"), done("d", "2026-11-21T10:00:00Z"), dropped("x2", "2026-11-21T11:00:00Z")]);
    expect((await db.select().from(tasks))[0]).toMatchObject({ status: "done" });
  });

  test("built-in tasks go through the same event pipeline", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    const t = await createTask(db, { project: "Shop", title: "Order flour" }, new Date("2026-11-20T09:00:00Z"));
    expect(t).toMatchObject({ source: "builtin", status: "open", title: "Order flour" });
    const d = await completeTask(db, t.id, new Date("2026-11-20T10:00:00Z"));
    expect(d.status).toBe("done");
    await completeTask(db, t.id);
    const log = await db.select().from(events);
    expect(log.map((e) => e.type).sort()).toEqual(["task_done", "task_opened"]);
    await ingest(db, [opened("a", "2026-11-20T09:00:00Z")]);
    const [mirror] = await db.select().from(tasks).where((await import("drizzle-orm")).eq(tasks.source, "todo"));
    await expect(completeTask(db, mirror.id)).rejects.toThrow("complete it there");
  });
});
