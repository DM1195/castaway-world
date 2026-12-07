import { beforeAll, describe, expect, test } from "vitest";
import { POST as postBatch } from "../app/api/events/batch/route";
import { POST as postEvent } from "../app/api/events/route";
import { getDb } from "../engine/db";
import { existingIds } from "../engine/events";
import { getStory } from "../engine/progress";

const KEY = "test-key";
const auth = { authorization: `Bearer ${KEY}`, "content-type": "application/json" };
const at = new Date(Date.now() - 3600_000).toISOString();
const req = (path: string, body: unknown, headers: Record<string, string> = auth) =>
  new Request(`http://localhost:3005${path}`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });

beforeAll(() => {
  process.env.DEMO_MODE = "1";
  process.env.WORLD_API_KEY = KEY;
});

describe("events API", () => {
  test("refuses requests without the key or with a wrong key", async () => {
    const e = { id: "api-nokey", type: "learning_done", project: "Health", occurredAt: at, source: "strava" };
    for (const headers of [{ "content-type": "application/json" }, { ...auth, authorization: "Bearer wrong" }]) {
      expect((await postEvent(req("/api/events", e, headers))).status).toBe(401);
      expect((await postBatch(req("/api/events/batch", [e], headers))).status).toBe(401);
    }
    expect((await existingIds(await getDb(), ["api-nokey"])).size).toBe(0);
  });

  test("stores once, then reports duplicate", async () => {
    const e = { id: "api-run-1", type: "learning_done", project: "Health", occurredAt: at, source: "strava" };
    const first = await postEvent(req("/api/events", e));
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ status: "stored", id: "api-run-1" });
    const again = await postEvent(req("/api/events", e));
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ status: "duplicate", id: "api-run-1" });
  });

  test("dryRun returns the size the event would count at and stores nothing", async () => {
    const e = { id: "api-dry-1", type: "shipped", project: "Shop", occurredAt: at, source: "github" };
    const before = await getStory(await getDb());
    const res = await postEvent(req("/api/events?dryRun=1", e));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "dry_run", id: "api-dry-1", duplicate: false, size: "big" });
    const task = { id: "api-dry-2", type: "task_done", project: "Shop", occurredAt: at, source: "todo", meta: { taskId: "x", title: "Email the printer" } };
    expect((await (await postEvent(req("/api/events?dryRun=1", task))).json()).size).toBe("small");
    expect((await (await postEvent(req("/api/events?dryRun=1", { ...e, id: "api-dry-3", type: "metric", meta: { name: "CAC", value: 3, unit: "$" } }))).json()).size).toBeNull();
    expect((await existingIds(await getDb(), ["api-dry-1", "api-dry-2", "api-dry-3"])).size).toBe(0);
    expect(JSON.stringify(await getStory(await getDb()))).toBe(JSON.stringify(before));
  });

  test("bad input is rejected with reasons", async () => {
    expect((await postEvent(req("/api/events", "{not json"))).status).toBe(400);
    const bad = await postEvent(req("/api/events", { id: "x", type: "nap", project: "P", occurredAt: at, source: "s" }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("invalid");
    const builtin = await postEvent(req("/api/events", { id: "x2", type: "task_done", project: "P", occurredAt: at, source: "builtin", meta: { taskId: "1", title: "t" } }));
    expect(builtin.status).toBe(400);
    // The story's own events come only from World itself.
    const choice = await postEvent(req("/api/events", { id: "x3", type: "choice_made", occurredAt: at, source: "s", meta: { choice: "island", value: "Landfall" } }));
    expect(choice.status).toBe(400);
    expect((await choice.json()).issues[0].path).toBe("type");
    // The removed activity types are refused.
    expect((await postEvent(req("/api/events", { id: "x4", type: "run", project: "P", occurredAt: at, source: "s" }))).status).toBe(400);
  });

  test("batch is all or nothing, and counts duplicates", async () => {
    const good = { id: "api-b1", type: "outreach_sent", project: "Shop", occurredAt: at, source: "gmail" };
    const bad = await postBatch(req("/api/events/batch", [good, { ...good, id: "api-b2", occurredAt: "yesterday" }]));
    expect(bad.status).toBe(400);
    expect((await bad.json()).issues[0].path).toBe("1.occurredAt");
    expect((await existingIds(await getDb(), ["api-b1"])).size).toBe(0);
    const ok = await postBatch(req("/api/events/batch", [good, { ...good, id: "api-b2" }, good]));
    expect(await ok.json()).toEqual({ stored: 2, duplicates: 1 });
    expect((await postBatch(req("/api/events/batch", []))).status).toBe(400);
    const tooMany = Array.from({ length: 501 }, (_, i) => ({ ...good, id: `api-many-${i}` }));
    expect((await postBatch(req("/api/events/batch", tooMany))).status).toBe(400);
  });
});
