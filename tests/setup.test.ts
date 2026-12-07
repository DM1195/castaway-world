import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { getSettings, openDb, type Db } from "../engine/db";
import { ingest } from "../engine/events";
import { getStory } from "../engine/progress";
import { seed } from "../engine/seed";
import {
  addHabit,
  addProject,
  archiveHabit,
  archivedProjects,
  deleteAll,
  dryRunTestEvent,
  exportAll,
  finishSetup,
  listAdapters,
  listHabits,
  logHabit,
  maskKey,
  parseAvatar,
  regenerateApiKey,
  renameProject,
  saveAvatar,
  saveBasics,
  setCompanionType,
  setArchived,
  setProjectWeight,
  SetupError,
  setTypeSize,
  sizeRows,
} from "../engine/setup";
import { habitSize } from "../engine/sizing";
import { createTask, getTask } from "../engine/tasks";
import { getWorld, listProjects } from "../engine/world";

const NOW = new Date("2026-11-29T12:00:00Z");
const fresh = () => openDb({ kind: "pglite-memory" });
const learn = (id: string, project: string, at = "2026-11-29T08:00:00Z") => ({ id, type: "learning_done" as const, project, occurredAt: at, source: "test" });

async function eventCount(db: Db): Promise<number> {
  return (await exportAll(db)).events.length;
}

describe("setup", () => {
  test("a fresh world starts unset and skipping every step still works", async () => {
    const db = await fresh();
    const s = await getSettings(db);
    expect(s).toMatchObject({ setupDone: false, playerName: "", companionType: "dog", timeZone: "UTC", sizeOverrides: {}, avatar: null, apiKey: null });
    await finishSetup(db);
    expect((await getSettings(db)).setupDone).toBe(true);
    const w = await getWorld(db, NOW);
    expect(w.projects).toEqual([]);
    expect(w.story).toMatchObject({ day: 1, beatsDone: 0, purse: 0, step: { key: "d1.1", price: 1, afford: false } });
  });

  test("name and time zone are checked", async () => {
    const db = await fresh();
    await saveBasics(db, { playerName: "  Harbor  ", timeZone: "Asia/Kolkata" });
    expect(await getSettings(db)).toMatchObject({ playerName: "Harbor", timeZone: "Asia/Kolkata" });
    await expect(saveBasics(db, { playerName: "", timeZone: "UTC" })).rejects.toBeInstanceOf(SetupError);
    await expect(saveBasics(db, { playerName: "x", timeZone: "Mars/Olympus" })).rejects.toThrow("not a time zone");
    await expect(saveBasics(db, { playerName: "x".repeat(41), timeZone: "UTC" })).rejects.toThrow("Your name is 1 to 40 characters.");
  });

  test("the companion type is one of four", async () => {
    const db = await fresh();
    for (const type of ["dog", "cat", "parrot", "turtle"]) {
      await setCompanionType(db, type);
      expect(await getSettings(db)).toMatchObject({ companionType: type });
    }
    await expect(setCompanionType(db, "horse")).rejects.toThrow("Pick a dog, cat, parrot or sea turtle.");
    expect(await getSettings(db)).toMatchObject({ companionType: "turtle" });
  });

  test("projects can be added, renamed and archived, and history stays", async () => {
    const db = await fresh();
    await addProject(db, "Bakery");
    await expect(addProject(db, "bakery")).rejects.toThrow("already have");
    // A project with no work yet is still in the fog.
    expect((await getWorld(db, NOW)).projects).toEqual([]);
    expect(await listProjects(db)).toEqual([{ key: "Bakery", label: "Bakery" }]);
    await ingest(db, [learn("r1", "Bakery"), learn("r2", "Radio")]);
    await renameProject(db, "Bakery", "Harbor Bakery");
    await renameProject(db, "Radio", "Night Radio");
    expect(await listProjects(db)).toEqual([
      { key: "Bakery", label: "Harbor Bakery" },
      { key: "Radio", label: "Night Radio" },
    ]);
    await expect(renameProject(db, "Radio", "harbor bakery")).rejects.toThrow("already have");
    await createTask(db, { project: "Radio", title: "Record" }, new Date("2026-11-20T10:00:00Z"));
    await setArchived(db, "Radio", true);
    // An archived project leaves the project list and the work per project; its events stay.
    expect(await listProjects(db)).toEqual([{ key: "Bakery", label: "Harbor Bakery" }]);
    expect((await getWorld(db, NOW)).projects.map((p) => p.project)).toEqual(["Bakery"]);
    expect(await archivedProjects(db)).toEqual([{ key: "Radio", label: "Night Radio" }]);
    expect(await eventCount(db)).toBe(3);
    await setArchived(db, "Radio", false);
    expect((await getWorld(db, NOW)).projects.map((p) => p.project)).toEqual(["Bakery", "Radio"]);
  });

  test("sizes per type change what later work counts as, never the past, and go back to the default", async () => {
    const db = await fresh();
    expect(sizeRows({}).find((r) => r.type === "outreach_sent")).toEqual({ type: "outreach_sent", size: "small", defaultSize: "small" });
    await ingest(db, [learn("l1", "A")]);
    expect((await getStory(db, NOW)).purse).toBe(2);
    await setTypeSize(db, "learning_done", "big");
    expect((await getStory(db, NOW)).purse).toBe(2);
    await ingest(db, [learn("l2", "A", "2026-11-29T09:00:00Z")]);
    expect((await getStory(db, NOW)).purse).toBe(5);
    expect(sizeRows((await getSettings(db)).sizeOverrides).find((r) => r.type === "learning_done")).toEqual({ type: "learning_done", size: "big", defaultSize: "medium" });
    await setTypeSize(db, "learning_done", "medium");
    expect((await getSettings(db)).sizeOverrides).toEqual({});
    await expect(setTypeSize(db, "milestone", "big")).rejects.toThrow("no size");
    await expect(setTypeSize(db, "shipped", "huge")).rejects.toThrow("small, medium or big");
  });

  test("a task with no clue in its name gets the owner's task size, and a heavy project moves it up", async () => {
    const db = await fresh();
    await setTypeSize(db, "task_done", "small");
    const a = await createTask(db, { project: "Shop", title: "Tidy the shelf" }, NOW);
    expect(a.size).toBe("small");
    await setProjectWeight(db, "Shop", "heavy");
    expect((await createTask(db, { project: "Shop", title: "Tidy the back room" }, NOW)).size).toBe("medium");
    // A task keeps the size it showed with.
    expect((await getTask(db, a.id))!.size).toBe("small");
  });

  test("a habit gets a suggested size and a weekly target of 1 to 14", async () => {
    expect(habitSize("30 minutes of Apple Fitness+")).toBe("medium");
    expect(habitSize("Sleep 8 hours")).toBe("big");
    expect(habitSize("Read 20 pages")).toBe("medium");
    expect(habitSize("Floss")).toBe("small");
    const db = await fresh();
    await expect(addHabit(db, "Yoga", "small", 15)).rejects.toThrow("1 to 14");
    await addHabit(db, "Yoga", "small", 4);
    expect((await listHabits(db)).find((h) => h.name === "Yoga")?.perWeek).toBe(4);
  });

  test("habits are added, logged at their size, and removed without losing their logs", async () => {
    const db = await fresh();
    const id = await addHabit(db, " A run ", "medium");
    await expect(addHabit(db, "a run", "small")).rejects.toThrow("already have");
    await expect(addHabit(db, "Swim", "huge")).rejects.toThrow("small, medium or big");
    expect((await listHabits(db)).map((h) => [h.name, h.size])).toEqual([["A run", "medium"]]);
    await logHabit(db, id, NOW);
    const story = await getStory(db, NOW);
    expect(story).toMatchObject({ purse: 2, beatsDone: 0 });
    // No project: no island rises from a habit.
    expect((await getWorld(db, NOW)).projects).toEqual([]);
    await archiveHabit(db, id);
    expect(await listHabits(db)).toEqual([]);
    await expect(logHabit(db, id, NOW)).rejects.toThrow("gone");
    expect((await getStory(db, NOW)).purse).toBe(2);
  });

  test("the avatar is saved, read back, and refused when malformed", async () => {
    const db = await fresh();
    const choice = { body: "curvy", hair: "hijab", facialHair: "none", outfit: "kurta", accessory: "bindi", skin: 3, hairColor: 0, outfitColor: 0 };
    await saveAvatar(db, choice);
    expect(parseAvatar((await getSettings(db)).avatar)).toEqual(choice);
    // An avatar saved before the companion moved to setup still reads, without it.
    expect(parseAvatar({ ...choice, companion: "dog" })).toEqual(choice);
    await expect(saveAvatar(db, { ...choice, hair: "mohawk" })).rejects.toBeInstanceOf(SetupError);
    await expect(saveAvatar(db, { ...choice, skin: 8 })).rejects.toBeInstanceOf(SetupError);
    await expect(saveAvatar(db, { ...choice, skin: -1 })).rejects.toBeInstanceOf(SetupError);
    await expect(saveAvatar(db, { ...choice, hair: "../x" })).rejects.toBeInstanceOf(SetupError);
    expect(parseAvatar(null)).toBeNull();
  });

  test("a new API key is made, stored and masked", async () => {
    const db = await fresh();
    const key = await regenerateApiKey(db);
    expect(key).toMatch(/^sw_[0-9a-f]{32}$/);
    expect((await getSettings(db)).apiKey).toBe(key);
    expect(maskKey(key)).toBe(`sw_••••••••${key.slice(-4)}`);
    expect(await regenerateApiKey(db)).not.toBe(key);
  });

  test("the test event is sized and never stored", async () => {
    const db = await fresh();
    await ingest(db, [learn("r1", "A")]);
    expect(await dryRunTestEvent(db, NOW)).toBe("big");
    expect(await eventCount(db)).toBe(1);
  });

  test("adapters are listed from their folders", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "adapters-"));
    await mkdir(path.join(dir, "todoist"));
    await mkdir(path.join(dir, "markdown"));
    await writeFile(path.join(dir, "markdown", "adapter.json"), JSON.stringify({ label: "Markdown tasks", description: "Reads - [ ] lines", run: "node sync.mts <folder>" }));
    expect(await listAdapters(dir)).toEqual([
      { name: "markdown", label: "Markdown tasks", description: "Reads - [ ] lines", run: "node sync.mts <folder>" },
      { name: "todoist", label: "todoist", description: "", run: null },
    ]);
    expect(await listAdapters(path.join(dir, "missing"))).toEqual([]);
  });

  test("export holds every table, and delete leaves an empty working world", async () => {
    const db = await fresh();
    await seed(db, NOW);
    await addHabit(db, "Read", "small");
    await regenerateApiKey(db);
    const dump = await exportAll(db);
    expect(Object.keys(dump).sort()).toEqual(["attempts", "events", "exportedAt", "habits", "projects", "puzzleItems", "settings", "syncRuns", "tasks"]);
    for (const k of ["events", "projects", "habits", "tasks"] as const) expect(dump[k].length, k).toBeGreaterThan(0);
    expect(JSON.stringify(dump)).not.toContain("apiKey");
    await expect(deleteAll(db, "delete it")).rejects.toThrow("delete my world");
    await deleteAll(db, "  Delete my world ");
    const after = await exportAll(db);
    for (const k of ["events", "projects", "habits", "tasks", "attempts", "syncRuns", "puzzleItems"] as const) expect(after[k], k).toEqual([]);
    expect(after.settings).toMatchObject({ setupDone: false, playerName: "" });
    await ingest(db, [learn("again", "A")]);
    expect((await getWorld(db, NOW)).projects).toHaveLength(1);
  });
});
