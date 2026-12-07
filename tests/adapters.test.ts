import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { parseCsv, toEvents } from "../adapters/csv/import.mts";
import { eventsIn, hash, pending } from "../adapters/json-file/watch.mts";
import { boxesIn, changes, markdownFiles, SOURCE } from "../adapters/markdown-tasks/sync.mts";
import { BATCH, postEvents, target, type Event } from "../adapters/_lib/post.mts";
import { batchSchema, eventSchema } from "../engine/events";
import { listAdapters } from "../engine/setup";

const NOW = new Date("2026-11-30T12:00:00Z");

describe("adapters", () => {
  test("the five adapters appear in the setup wizard; shared code does not", async () => {
    const list = await listAdapters();
    expect(list.map((a) => a.name)).toEqual(["csv", "github-issues", "json-file", "markdown-tasks", "webhook"]);
    expect(list.every((a) => a.label !== a.name && a.description.length > 0 && !!a.run)).toBe(true);
  });

  test("every example is a valid event", () => {
    expect(eventSchema.safeParse(JSON.parse(readFileSync("adapters/webhook/example.json", "utf8"))).success).toBe(true);
    expect(batchSchema.safeParse(eventsIn(readFileSync("adapters/json-file/example/events.json", "utf8"))).success).toBe(true);
    expect(batchSchema.safeParse(toEvents(parseCsv(readFileSync("adapters/csv/example.csv", "utf8")))).success).toBe(true);
  });

  test("csv: quotes, empty ids and meta columns", () => {
    const rows = parseCsv('id,type,project,occurredAt,source,value,meta.name,meta.value,meta.unit\r\n,metric,"Shop, the ""big"" one",2026-11-04T09:00:00Z,sheet,,CAC,95,$\n\n');
    expect(rows).toHaveLength(2);
    const [e] = toEvents(rows);
    expect(e).toMatchObject({ type: "metric", project: 'Shop, the "big" one', meta: { name: "CAC", value: 95, unit: "$" } });
    expect(e.id).toMatch(/^csv-[0-9a-f]{20}$/);
    expect(toEvents(rows)[0].id).toBe(e.id);
    expect(() => toEvents([["id", "type"]])).toThrow('The CSV needs a "project" column.');
  });

  test("markdown: boxes, projects and only changes are sent", () => {
    const text = "---\nproject: Bakery\n---\n- [ ] Price the menu\n* [x] Email suppliers\nplain line\n- [] not a box\n";
    const boxes = boxesIn(text, "notes/week.md", "/vault");
    expect(boxes.map((b) => [b.title, b.done, b.project])).toEqual([
      ["Price the menu", false, "Bakery"],
      ["Email suppliers", true, "Bakery"],
    ]);
    expect(boxesIn("- [ ] Call\n", "Shop/todo.md", "/vault")[0].project).toBe("Shop");
    expect(boxesIn("- [ ] Call\n", "todo.md", "/vault")[0].project).toBe("vault");
    const first = changes(boxes, {}, NOW);
    expect(first.events.map((e) => e.type)).toEqual(["task_opened", "task_opened", "task_done"]);
    expect(first.events.every((e) => e.source === SOURCE)).toBe(true);
    expect(batchSchema.safeParse(first.events).success).toBe(true);
    expect(changes(boxes, first.next, NOW).events).toEqual([]);
    const checked = boxesIn(text.replace("- [ ] Price", "- [x] Price"), "notes/week.md", "/vault");
    const second = changes(checked, first.next, NOW);
    expect(second.events.map((e) => [e.type, e.id.slice(-2)])).toEqual([["task_done", "-2"]]);
    const third = changes(boxes, second.next, NOW);
    expect(third.events.map((e) => [e.type, e.id.slice(-2)])).toEqual([["task_opened", "-3"]]);
  });

  test("markdown: hidden folders and node_modules are skipped", () => {
    expect(markdownFiles("adapters/markdown-tasks/example")).toEqual(["bakery.md"]);
  });

  test("json files: only new or changed files are sent", () => {
    const files = [{ name: "a.json", text: "[]" }, { name: "b.json", text: "{}" }];
    expect(pending(files, { "a.json": hash("[]") }).map((f) => f.name)).toEqual(["b.json"]);
    expect(eventsIn('{"id":"x"}')).toEqual([{ id: "x" }]);
  });

  test("posting goes in batches of 500 with the key, and a refused batch stops with the reason", async () => {
    const calls: { url: string; auth: string; n: number }[] = [];
    const ok = (async (url: string, init?: RequestInit) => {
      calls.push({ url, auth: String((init?.headers as Record<string, string>).authorization), n: JSON.parse(String(init?.body)).length });
      return Response.json({ stored: 1, duplicates: 2 });
    }) as typeof fetch;
    const list = Array.from({ length: BATCH + 10 }, (_, i) => ({ id: `e${i}` }) as Event);
    expect(await postEvents({ url: "http://w.test", key: "k" }, list, ok)).toEqual({ stored: 2, duplicate: 4 });
    expect(calls).toEqual([
      { url: "http://w.test/api/events/batch", auth: "Bearer k", n: 500 },
      { url: "http://w.test/api/events/batch", auth: "Bearer k", n: 10 },
    ]);
    const refuse = (async () => Response.json({ error: "invalid", issues: [{ path: "0.type", message: "bad" }] }, { status: 400 })) as unknown as typeof fetch;
    await expect(postEvents({ url: "http://w.test", key: "k" }, list.slice(0, 2), refuse)).rejects.toThrow("The world refused events 1 to 2 (400): 0.type bad");
    expect(target({ WORLD_URL: "http://w.test/", WORLD_API_KEY: "k" })).toEqual({ url: "http://w.test", key: "k" });
    expect(() => target({}, mkdtempSync(path.join(tmpdir(), "sw-home-")))).toThrow("Set WORLD_URL and WORLD_API_KEY");
  });
});
