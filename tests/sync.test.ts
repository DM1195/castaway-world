import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { DATA_NOTE, claudeArgs, extractJson, paths, plist, runOnce, shouldRun, trimLog, type ClaudeRun, type Config } from "../scripts/sync.mts";

const config: Config = { worldUrl: "http://world.test", apiKey: "sw_test", timeZone: "America/Los_Angeles", draftsDir: null, claudePath: "claude" };
// 2026-11-30 09:00 in Los Angeles.
const NOW = new Date("2026-11-30T17:00:00Z");

function home(c: Config = config): string {
  const dir = mkdtempSync(path.join(tmpdir(), "sync-"));
  mkdirSync(paths(dir).dir, { recursive: true });
  writeFileSync(paths(dir).config, JSON.stringify(c));
  return dir;
}

const summary = (attempts: unknown[] = [{ id: "a1", type: "fermi", score: 0.2 }]) => ({ now: NOW.toISOString(), today: "2026-11-30", attempts, toScore: [] });

function fakeWorld(body = summary()) {
  const calls: { url: string; method: string; body?: string }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? "GET", body: init?.body as string | undefined });
    if ((init?.method ?? "GET") === "GET") return Response.json(body);
    return Response.json({ plan: true });
  }) as typeof fetch;
  return { f, calls };
}

const claudeSays = (result: string, code = 0): ClaudeRun => async () => ({ code, stdout: JSON.stringify({ result, is_error: false, num_turns: 3 }), stderr: "" });
const plan = '```json\n{"plan":{"day":"2026-11-30","types":{"fermi":{"difficulty":1}}}}\n```';

describe("sync runner", () => {
  test("the stamp file blocks a second run on the same owner-local day", async () => {
    const dir = home();
    const world = fakeWorld();
    expect(await runOnce({ home: dir, now: NOW, fetch: world.f, claude: claudeSays(plan) })).toBe("posted");
    expect(readFileSync(paths(dir).stamp, "utf8")).toBe("2026-11-30");
    expect(world.calls.map((c) => c.method)).toEqual(["GET", "POST"]);
    const later = new Date(NOW.getTime() + 3 * 3600_000);
    expect(await runOnce({ home: dir, now: later, fetch: world.f, claude: claudeSays(plan) })).toBe("done-today");
    expect(world.calls).toHaveLength(2);
    // 00:30 the next day in Los Angeles: runs again, asking only for attempts since the last run.
    expect(await runOnce({ home: dir, now: new Date("2026-12-01T08:30:00Z"), fetch: world.f, claude: claudeSays(plan) })).toBe("posted");
    expect(world.calls[2].url).toBe(`http://world.test/api/sync?since=${encodeURIComponent(NOW.toISOString())}`);
  });

  test("a notes folder is read at every check, sends only changes, and never blocks the daily run", async () => {
    const notes = mkdtempSync(path.join(tmpdir(), "notes-"));
    mkdirSync(path.join(notes, "Bakery"));
    writeFileSync(path.join(notes, "Bakery", "todo.md"), "- [ ] Call the mill\n- [x] Order flour\n");
    const dir = home({ ...config, notesDir: notes });
    const world = fakeWorld();
    expect(await runOnce({ home: dir, now: NOW, fetch: world.f, claude: claudeSays(plan) })).toBe("posted");
    const batches = () => world.calls.filter((c) => c.url.endsWith("/api/events/batch"));
    expect(batches()).toHaveLength(1);
    expect(JSON.parse(batches()[0].body!).map((e: { type: string; project: string }) => `${e.type} ${e.project}`)).toEqual(["task_opened Bakery", "task_opened Bakery", "task_done Bakery"]);
    // An hour later the daily run is done, but the notes are still read: only the newly ticked box is sent.
    writeFileSync(path.join(notes, "Bakery", "todo.md"), "- [x] Call the mill\n- [x] Order flour\n");
    const later = new Date(NOW.getTime() + 3600_000);
    expect(await runOnce({ home: dir, now: later, fetch: world.f, claude: claudeSays(plan) })).toBe("done-today");
    expect(batches()).toHaveLength(2);
    expect(JSON.parse(batches()[1].body!).map((e: { type: string }) => e.type)).toEqual(["task_done"]);
    // Nothing changed: nothing is sent.
    expect(await runOnce({ home: dir, now: new Date(later.getTime() + 3600_000), fetch: world.f, claude: claudeSays(plan) })).toBe("done-today");
    expect(batches()).toHaveLength(2);
    // A folder that is gone is logged, and the daily run still happens.
    const gone = home({ ...config, notesDir: path.join(notes, "missing") });
    expect(await runOnce({ home: gone, now: NOW, fetch: fakeWorld().f, claude: claudeSays(plan) })).toBe("posted");
    expect(readFileSync(paths(gone).log, "utf8")).toContain("is not a folder");
  });

  test("shouldRun uses the owner's time zone", () => {
    expect(shouldRun("2026-11-30", new Date("2026-12-01T07:00:00Z"), "America/Los_Angeles")).toBe(false);
    expect(shouldRun("2026-11-30", new Date("2026-12-01T07:00:00Z"), "UTC")).toBe(true);
    expect(shouldRun(null, NOW, "UTC")).toBe(true);
  });

  test("offline or Claude Code signed out: logs it and retries at the next check", async () => {
    const dir = home();
    const down = (async () => {
      throw new Error("ENOTFOUND");
    }) as unknown as typeof fetch;
    expect(await runOnce({ home: dir, now: NOW, fetch: down, claude: claudeSays(plan) })).toBe("offline");
    expect(existsSync(paths(dir).stamp)).toBe(false);
    const signedOut: ClaudeRun = async () => ({ code: 1, stdout: "", stderr: "Invalid API key. Please run /login" });
    expect(await runOnce({ home: dir, now: NOW, fetch: fakeWorld().f, claude: signedOut })).toBe("claude-failed");
    expect(existsSync(paths(dir).stamp)).toBe(false);
    const text = readFileSync(paths(dir).log, "utf8");
    expect(text).toContain("offline (ENOTFOUND); will retry at the next check");
    expect(text).toContain("Claude Code is not signed in");
  });

  test("a reply without JSON posts nothing", async () => {
    const dir = home();
    const world = fakeWorld();
    expect(await runOnce({ home: dir, now: NOW, fetch: world.f, claude: claudeSays("I could not find sources.") })).toBe("no-json");
    expect(world.calls.map((c) => c.method)).toEqual(["GET"]);
  });

  test("Claude runs headless with read and web tools only, capped turns", () => {
    const args = claudeArgs({ ...config, draftsDir: "/drafts" });
    expect(args.slice(0, 3)).toEqual(["-p", "--model", "sonnet"]);
    expect(args).toContain("--max-turns");
    expect(args[args.indexOf("--tools") + 1]).toBe("Read,Glob,Grep,WebFetch,WebSearch");
    expect(args.slice(-2)).toEqual(["--add-dir", "/drafts"]);
    expect(args.join(" ")).not.toMatch(/Bash|Write|Edit/);
    const opus = claudeArgs({ ...config, model: "opus" });
    expect(opus[opus.indexOf("--model") + 1]).toBe("opus");
    const noWeb = claudeArgs({ ...config, web: false });
    expect(noWeb[noWeb.indexOf("--tools") + 1]).toBe("Read,Glob,Grep");
    expect(noWeb[noWeb.indexOf("--allowedTools") + 1]).toBe("Read,Glob,Grep");
  });

  test("Claude runs at most 3 times a day, an hour apart", async () => {
    const dir = home();
    let calls = 0;
    const failing: ClaudeRun = async () => {
      calls++;
      return { code: 1, stdout: "", stderr: "boom" };
    };
    const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
    const outcomes = [];
    for (const m of [0, 15, 60, 120, 180, 195]) outcomes.push(await runOnce({ home: dir, now: at(m), fetch: fakeWorld().f, claude: failing }));
    expect(outcomes).toEqual(["claude-failed", "waiting", "claude-failed", "claude-failed", "gave-up", "gave-up"]);
    expect(calls).toBe(3);
    expect(readFileSync(paths(dir).log, "utf8").split("failed 3 times today")).toHaveLength(2);
    expect(await runOnce({ home: dir, now: at(24 * 60), fetch: fakeWorld().f, claude: failing })).toBe("claude-failed");
    expect(calls).toBe(4);
  });

  test("a second check while one runs is skipped", async () => {
    const dir = home();
    const world = fakeWorld();
    writeFileSync(paths(dir).lock, new Date(NOW.getTime() - 10 * 60_000).toISOString());
    expect(await runOnce({ home: dir, now: NOW, fetch: world.f, claude: claudeSays(plan) })).toBe("busy");
    expect(world.calls).toHaveLength(0);
    writeFileSync(paths(dir).lock, new Date(NOW.getTime() - 41 * 60_000).toISOString());
    expect(await runOnce({ home: dir, now: NOW, fetch: world.f, claude: claudeSays(plan) })).toBe("posted");
    expect(existsSync(paths(dir).lock)).toBe(false);
  });

  test("the prompt marks the input as data", async () => {
    const seen: string[] = [];
    const listening: ClaudeRun = async (_args, prompt) => {
      seen.push(prompt);
      return { code: 0, stdout: JSON.stringify({ result: plan, is_error: false, num_turns: 1 }), stderr: "" };
    };
    await runOnce({ home: home(), now: NOW, fetch: fakeWorld().f, claude: listening });
    await runOnce({ home: home({ ...config, web: false }), now: NOW, fetch: fakeWorld().f, claude: listening });
    expect(seen[0]).toContain(DATA_NOTE);
    expect(seen[0]).toContain("Web tools: on");
    expect(seen[1]).toContain("Web tools: off");
  });

  test("passes run at every check, and one that throws is logged", async () => {
    const make = (name: string, body: string) => {
      const folder = path.join(mkdtempSync(path.join(tmpdir(), "pass-")), name);
      mkdirSync(folder);
      const file = path.join(folder, "pass.mjs");
      writeFileSync(file, `export async function pass() { ${body} }\n`);
      return file;
    };
    const ok = make("one", 'return ["one: ok"];');
    const bad = make("two", 'throw new Error("boom");');
    const dir = home({ ...config, passes: [ok, bad] });
    writeFileSync(paths(dir).stamp, "2026-11-30");
    expect(await runOnce({ home: dir, now: NOW, fetch: fakeWorld().f, claude: claudeSays(plan) })).toBe("done-today");
    const text = readFileSync(paths(dir).log, "utf8");
    expect(text).toContain("one: ok");
    expect(text).toContain("two: boom; will retry at the next check");
  });

  test("log keeps 30 days", () => {
    const text = "2026-10-01T00:00:00.000Z old\n2026-11-29T00:00:00.000Z new\n";
    expect(trimLog(text, NOW)).toBe("2026-11-29T00:00:00.000Z new\n");
  });

  test("extractJson takes the last json block", () => {
    expect(extractJson('notes\n```json\n{"a":1}\n```\nmore\n```json\n{"b":2}\n```')).toEqual({ b: 2 });
    expect(extractJson('{"plan":null}')).toEqual({ plan: null });
    expect(extractJson("no json here")).toBeNull();
  });

  test("the launchd agent checks at login and every 15 minutes", () => {
    const xml = plist("/usr/local/bin/node", "/repo/scripts/sync.mts", "/home/owner", "/usr/local/bin/claude");
    expect(xml).toContain("<key>RunAtLoad</key><true/>");
    expect(xml).toContain("<integer>900</integer>");
    expect(xml).toContain("<string>/repo/scripts/sync.mts</string><string>run</string>");
  });
});

describe("the daily sync's lines", () => {
  const SUNDAY = new Date("2026-11-29T12:00:00Z");
  const seeded86 = async () => {
    const { openDb } = await import("../engine/db");
    const { seed } = await import("../engine/seed");
    const db = await openDb({ kind: "pglite-memory" });
    await seed(db, SUNDAY, 86);
    return db;
  };

  test("validation drops each kind of bad line and keeps the rest", async () => {
    const { applySync, syncPostSchema, syncSummary, metOn } = await import("../engine/sync");
    const { syncRuns } = await import("../engine/schema");
    const db = await seeded86();
    const sum = await syncSummary(db, null, SUNDAY);
    expect(sum.story.day).toBeGreaterThanOrEqual(80);
    expect(metOn(sum.story.day)).not.toContain("Corvin");
    const [t0, t1] = sum.openTasks.filter((x) => !x.held);
    const ref = (t: typeof t0) => ({ source: t.source, taskId: t.taskId });
    const giver = sum.givers.find((g) => g !== "bottle")!;
    const settler = sum.settlers[0].name;
    const res = await applySync(
      db,
      syncPostSchema.parse({
        sizes: [{ taskSource: "todo", taskId: "not-a-task", size: "big" }],
        requests: [
          { giver, text: "Bring me two coils of rope before dark.", tasks: [ref(t0)] },
          { giver, text: "Corvin is watching the reef.", tasks: [ref(t1)] },
          { giver, text: "Meet me on Day 200.", tasks: [ref(t1)] },
          { giver, text: "Help me with the nets.", tasks: [{ source: "todo", taskId: "not-a-task" }] },
          { giver: "Corvin", text: "Bring me the lens.", tasks: [ref(t1)] },
        ],
        cliffhanger: "Corvin's ship is on the horizon.",
        chatter: [
          { settler, text: "The tide is low today." },
          { settler: "Nobody", text: "Hello." },
        ],
        areaWeights: { Math: 0.5 },
        items: [{ id: "sync-no-source", type: "fermi", topic: "x", difficulty: 2, source: "sync", data: { question: "How many?", answer: 5, unit: "things" } }],
      }),
      SUNDAY,
    );
    expect(res).toMatchObject({ sizes: 0, requests: 1, cliffhanger: false, chatter: 1, areaWeights: false, items: { stored: 0 } });
    const reasons = res.dropped.map((d) => [d.kind, d.reason]);
    expect(reasons).toEqual([
      ["areaWeights", expect.stringContaining("missing areas: Problem solving")],
      ["size", "the task is not open"],
      ["request", expect.stringContaining("names Corvin")],
      ["request", expect.stringContaining("names Day 200")],
      ["request", "a task is not open"],
      ["request", expect.stringContaining("Corvin cannot post")],
      ["cliffhanger", expect.stringContaining("names Corvin")],
      ["chatter", expect.stringContaining("Nobody is not on the island")],
      ["item", expect.any(String)],
    ]);
    const [row] = await db.select().from(syncRuns);
    expect(row.day).toBe("2026-11-29");
    expect(row.dropped).toHaveLength(9);
    expect((row.output as { requests: unknown[] }).requests).toHaveLength(1);
  });

  test("a size corrects an open task once; the sync's request becomes a side quest", async () => {
    const { applySync, syncPostSchema, syncSummary } = await import("../engine/sync");
    const { postSideQuests } = await import("../engine/quests");
    const { getStory } = await import("../engine/progress");
    const db = await seeded86();
    const sum = await syncSummary(db, null, SUNDAY);
    const t = sum.openTasks.filter((x) => !x.held)[0];
    const other = sum.newTasks.find((x) => x.size !== "big")!;
    const size = { taskSource: other.source, taskId: other.taskId, size: "big" };
    const res = await applySync(db, syncPostSchema.parse({ sizes: [size], requests: [{ giver: sum.givers[0], text: "The net is torn and the fish are running.", tasks: [{ source: t.source, taskId: t.taskId }] }] }), SUNDAY);
    expect(res.sizes).toBe(1);
    expect(await postSideQuests(db, SUNDAY)).toBeGreaterThan(0);
    const all = (await getStory(db, SUNDAY)).quests;
    const q = all.find((x) => x.text === "The net is torn and the fish are running.");
    expect(q?.tasks.map((x) => x.taskId)).toEqual([t.taskId]);
    expect(q?.giver).toBe(sum.givers[0]);
    // A second post the same day replaces the first; the size stays as corrected and cannot change again.
    expect((await applySync(db, syncPostSchema.parse({ sizes: [size] }), SUNDAY)).dropped[0].reason).toBe("the task was sized already");
  });

  test("the world works with no sync ever run", async () => {
    const { latestSync, syncSummary } = await import("../engine/sync");
    const { postSideQuests } = await import("../engine/quests");
    const { getStory } = await import("../engine/progress");
    const { comingBack, recordVisit } = await import("../engine/away");
    const { STORY } = await import("../engine/story");
    const db = await seeded86();
    expect(await latestSync(db, "2026-11-29")).toBeNull();
    expect(await postSideQuests(db, SUNDAY)).toBeGreaterThan(0);
    const written = Object.values(STORY.written.requests).flat().concat(Object.values(STORY.written.chains).flat());
    const story = await getStory(db, SUNDAY);
    for (const q of story.quests) expect(q.kind === "contract" || written.includes(q.text)).toBe(true);
    await recordVisit(db, SUNDAY);
    expect(await comingBack(db, await getStory(db, SUNDAY), SUNDAY)).toBeNull();
    expect((await syncSummary(db, null, SUNDAY)).last).toBeNull();
  });

  test("coming back: one visit a day, a find that is the same on every reload, the sync's cliffhanger first", async () => {
    const { comingBack, recordVisit, scriptCliffhanger } = await import("../engine/away");
    const { applySync, syncPostSchema } = await import("../engine/sync");
    const { getStory } = await import("../engine/progress");
    const { events } = await import("../engine/schema");
    const { eq } = await import("drizzle-orm");
    const db = await seeded86();
    const visits = async () => (await db.select().from(events).where(eq(events.type, "world_visited"))).map((e) => e.meta);
    await recordVisit(db, SUNDAY);
    await recordVisit(db, new Date(SUNDAY.getTime() + 3600_000));
    expect(await visits()).toEqual([{ gap: null }]);
    const tomorrow = new Date(SUNDAY.getTime() + 86_400_000);
    await recordVisit(db, tomorrow);
    expect((await getStory(db, tomorrow)).away).toBeNull();
    const back = new Date(SUNDAY.getTime() + 4 * 86_400_000);
    await recordVisit(db, back);
    await recordVisit(db, new Date(back.getTime() + 60_000));
    expect(await visits()).toEqual([{ gap: null }, { gap: 1 }, { gap: 3 }]);
    const one = await getStory(db, back);
    const two = await getStory(db, new Date(back.getTime() + 3600_000));
    expect(one.away).not.toBeNull();
    expect(two.away).toEqual(one.away);
    const card = await comingBack(db, one, back);
    expect(card).toMatchObject({ gap: 3, find: one.away!.find, cliffhanger: scriptCliffhanger(one.day, "dog", one.companionName) });
    expect(card!.quick.map((q) => q.kind)).toContain("mind");
    await applySync(db, syncPostSchema.parse({ cliffhanger: "The tide pulled something shiny onto the rocks." }), back);
    expect((await comingBack(db, one, back))!.cliffhanger).toBe("The tide pulled something shiny onto the rocks.");
  });
});
