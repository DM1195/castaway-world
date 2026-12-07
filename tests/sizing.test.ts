import { and, eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { openDb } from "../engine/db";
import { ingest, type WorldEvent } from "../engine/events";
import { tasks } from "../engine/schema";
import { taskSize, typeSize, TYPE_SIZES } from "../engine/sizing";

const task = (id: string, type: "task_opened" | "task_done", title: string, at: string, extra: Record<string, unknown> = {}): WorldEvent => ({ id, type, project: "Shop", occurredAt: at, source: "todo", meta: { taskId: "t1", title, ...extra } });
const sized = (id: string, size: string, at: string): WorldEvent => ({ id, type: "task_sized", occurredAt: at, source: "sync", meta: { taskSource: "todo", taskId: "t1", size } }) as WorldEvent;

describe("sizing", () => {
  test("each event type has its size, and the owner's override wins", () => {
    expect(TYPE_SIZES).toEqual({ outreach_sent: "small", post_published: "medium", learning_done: "medium", interview_practice: "medium", article_written: "big", shipped: "big", sale_or_client: "big" });
    expect(typeSize("outreach_sent")).toBe("small");
    expect(typeSize("shipped")).toBe("big");
    expect(typeSize("outreach_sent", { outreach_sent: "medium" })).toBe("medium");
    for (const t of ["metric", "milestone", "task_opened", "task_done", "choice_made"]) expect(typeSize(t), t).toBeNull();
  });

  test("task rules: the source's size, then its estimate, then the first sizing word, then the fallback", () => {
    expect(taskSize({ title: "Email the launch list" })).toBe("small");
    expect(taskSize({ title: "Drafted the essay" })).toBe("medium");
    expect(taskSize({ title: "Shipping the beta" })).toBe("big");
    expect(taskSize({ title: "Call the bank" })).toBe("medium");
    expect(taskSize({ title: "Tidy the desk" })).toBe("medium");
    expect(taskSize({ title: "Tidy the desk" }, "normal", { task_done: "small" })).toBe("small");
    expect(taskSize({ title: "Email the launch list", minutes: 120 })).toBe("big");
    expect(taskSize({ title: "Ship it", minutes: 10 })).toBe("small");
    expect(taskSize({ title: "Ship it", minutes: 45, size: "small" })).toBe("small");
  });

  test("a project's weight moves a word or fallback size one step, never past the ends", () => {
    expect(taskSize({ title: "Draft the plan" }, "heavy")).toBe("big");
    expect(taskSize({ title: "Draft the plan" }, "light")).toBe("small");
    expect(taskSize({ title: "Ship it" }, "heavy")).toBe("big");
    expect(taskSize({ title: "Email Sam" }, "light")).toBe("small");
    // A size or estimate from the source is taken as it is.
    expect(taskSize({ title: "x", size: "medium" }, "heavy")).toBe("medium");
    expect(taskSize({ title: "x", minutes: 30 }, "light")).toBe("medium");
  });

  test("a task is sized when it arrives, and the sync may correct it once while it is open", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, [task("o1", "task_opened", "Email the printer", "2026-11-28T09:00:00Z")]);
    const row = async () => (await db.select().from(tasks).where(and(eq(tasks.source, "todo"), eq(tasks.externalId, "t1"))))[0];
    expect(await row()).toMatchObject({ size: "small", sizedBy: "rules", shownAt: new Date("2026-11-28T09:00:00Z") });
    // A rename never changes the size it showed with.
    await ingest(db, [task("o2", "task_opened", "Ship the printer order", "2026-11-28T10:00:00Z")]);
    expect((await row()).size).toBe("small");
    await ingest(db, [sized("s1", "medium", "2026-11-29T06:00:00Z")]);
    expect(await row()).toMatchObject({ size: "medium", sizedBy: "sync" });
    // Only once.
    await ingest(db, [sized("s2", "big", "2026-11-30T06:00:00Z")]);
    expect((await row()).size).toBe("medium");
  });

  test("a task done before any sync keeps its rules size", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, [task("o1", "task_opened", "Email the printer", "2026-11-28T09:00:00Z"), task("d1", "task_done", "Email the printer", "2026-11-28T11:00:00Z")]);
    await ingest(db, [sized("s1", "big", "2026-11-29T06:00:00Z")]);
    expect((await db.select().from(tasks))[0]).toMatchObject({ size: "small", sizedBy: "rules" });
  });
});
