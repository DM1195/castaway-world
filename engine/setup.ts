import { randomBytes, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, OwnerSettings } from "./db";
import { getSettings } from "./db";
import { SIZES, type Size } from "./event-types";
import { CHOICES, validName } from "./choices";
import { eventSchema, ingest } from "./events";
import { getStory } from "./progress";
import { SEASON_KEY } from "./seasons";
import { listPuzzleTypes } from "../puzzles/_engine/registry";
import { attempts, events, habits, ownerSettings, projects, puzzleItems, syncRuns, tasks } from "./schema";
import { OVERRIDABLE, sizeOverridesSchema, TYPE_SIZES, DEFAULT_TASK_SIZE, type Weight } from "./sizing";
import { previewSize } from "./tasks";
import { AVATAR_COLORS, AVATAR_OPTIONS, type AvatarChoice } from "./avatar";
import { listProjects } from "./world";

// Everything the setup wizard, the avatar builder and settings change. Nothing personal lives in the repo: it is
// all in the owner's database. Each function refuses bad input with a SetupError whose message is for the owner.

export class SetupError extends Error {}

export const DELETE_PHRASE = "delete my world";
const ADAPTERS_DIR = path.join(process.cwd(), "adapters");

async function update(db: Db, values: Partial<OwnerSettings>): Promise<void> {
  await getSettings(db);
  await db.update(ownerSettings).set({ ...values, updatedAt: new Date() }).where(eq(ownerSettings.id, 1));
}

function validTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

// Step 2.
// A changed time zone counts from now on: the old one is kept with the moment it ended, so past days keep their keys
// (engine/progress.ts zoneAt). Before setup is done, the zone picked is the zone of all history.
export async function saveBasics(db: Db, input: { playerName: string; timeZone: string }, now = new Date()): Promise<void> {
  const playerName = input.playerName.trim();
  if (playerName.length < 1 || playerName.length > 40) throw new SetupError("Your name is 1 to 40 characters.");
  if (!validTimeZone(input.timeZone)) throw new SetupError(`"${input.timeZone}" is not a time zone.`);
  const settings = await getSettings(db);
  const moved = settings.setupDone && settings.timeZone !== input.timeZone;
  const timeZones = moved ? [...settings.timeZones, { until: now.toISOString(), zone: settings.timeZone }] : settings.timeZones;
  await update(db, { playerName, timeZone: input.timeZone, timeZones });
}

// Step 1: the companion you find on Day 4.
export async function setCompanionType(db: Db, type: string): Promise<void> {
  if (type !== "dog" && type !== "cat" && type !== "parrot" && type !== "turtle") throw new SetupError("Pick a dog, cat, parrot or sea turtle.");
  await update(db, { companionType: type });
}

// Answers the story's open choice `key`. The first answer counts; a second one is the same event id and changes nothing.
export async function makeChoice(db: Db, key: string, value: string, now = new Date()): Promise<void> {
  if (SEASON_KEY.test(key)) {
    const state = (await getStory(db, now)).season?.choices.find((c) => c.key === key);
    if (!state?.open) throw new SetupError("That choice is closed.");
    if (state.kind === "name" && !validName(value.trim())) throw new SetupError("A name is 1 to 30 letters.");
    if (state.kind === "pick" && !state.options.includes(value)) throw new SetupError("Pick one of the choices.");
    await ingest(db, [{ id: `builtin-choice-${key}`, type: "choice_made", occurredAt: now.toISOString(), source: "builtin", meta: { key, value: state.kind === "name" ? value.trim() : value } }]);
    return;
  }
  const choice = CHOICES.find((c) => c.key === key);
  if (!choice) throw new SetupError(`There is no choice called ${key}.`);
  const state = (await getStory(db, now)).choices.find((c) => c.key === key);
  if (!state?.open) throw new SetupError("That choice is closed.");
  if (choice.kind === "name" && !validName(value.trim())) throw new SetupError("A name is 1 to 30 letters.");
  if (choice.kind === "pick" && !choice.options.includes(value)) throw new SetupError("Pick one of the choices.");
  await ingest(db, [{ id: `builtin-choice-${key}`, type: "choice_made", occurredAt: now.toISOString(), source: "builtin", meta: { key, value: choice.kind === "name" ? value.trim() : value } }]);
}

// Step 3. A project's key is the name events use and never changes; renaming changes only its label.
function projectName(name: string): string {
  const n = name.trim();
  if (n.length < 1 || n.length > 64) throw new SetupError("A project name is 1 to 64 characters.");
  return n;
}

async function nameTaken(db: Db, name: string, except?: string): Promise<boolean> {
  const lower = name.toLowerCase();
  const rows = await db.select().from(projects);
  const live = await listProjects(db);
  return [...rows.map((r) => [r.key, r.label]), ...live.map((p) => [p.key, p.label])].some(([key, label]) => key !== except && (key.toLowerCase() === lower || label.toLowerCase() === lower));
}

export async function addProject(db: Db, name: string): Promise<string> {
  const key = projectName(name);
  if (await nameTaken(db, key)) throw new SetupError(`You already have a project called ${key}.`);
  await db.insert(projects).values({ key, label: key });
  return key;
}

export async function renameProject(db: Db, key: string, label: string): Promise<void> {
  const name = projectName(label);
  if (await nameTaken(db, name, key)) throw new SetupError(`You already have a project called ${name}.`);
  await db.insert(projects).values({ key, label: name }).onConflictDoUpdate({ target: projects.key, set: { label: name } });
}

// Archived projects keep every event and task; they leave the task list and Stats.
export async function setArchived(db: Db, key: string, archived: boolean): Promise<void> {
  await db.insert(projects).values({ key, label: key, archived }).onConflictDoUpdate({ target: projects.key, set: { archived } });
}

// One line on what the project sells and to whom, for the daily sync's market questions. Empty clears it.
export async function setProjectDescription(db: Db, key: string, description: string): Promise<void> {
  const text = description.trim().replace(/\s+/g, " ");
  if (text.length > 200) throw new SetupError("Keep the description to 200 characters.");
  await db.insert(projects).values({ key, label: key, description: text }).onConflictDoUpdate({ target: projects.key, set: { description: text } });
}

export async function archivedProjects(db: Db): Promise<{ key: string; label: string }[]> {
  return db.select({ key: projects.key, label: projects.label }).from(projects).where(eq(projects.archived, true)).orderBy(projects.createdAt);
}

// How heavy a project's tasks are: "heavy" moves a task's rule size up a step, "light" down (engine/sizing.ts).
export async function setProjectWeight(db: Db, key: string, weight: Weight): Promise<void> {
  if (!["light", "normal", "heavy"].includes(weight)) throw new SetupError("A project is light, normal or heavy.");
  await db.insert(projects).values({ key, label: key, weight }).onConflictDoUpdate({ target: projects.key, set: { weight } });
}

// Step 4 (sizes of what arrives) and step 5 (habits). Each fixed event type's size (and for task_done, the size of a task no rule matches),
// over engine/sizing.ts's defaults.
export type SizeRow = { type: (typeof OVERRIDABLE)[number]; size: Size; defaultSize: Size };

export function sizeRows(overridesJson: unknown): SizeRow[] {
  const overrides = sizeOverridesSchema.parse(overridesJson);
  return OVERRIDABLE.map((type) => {
    const defaultSize: Size = type === "task_done" ? DEFAULT_TASK_SIZE : TYPE_SIZES[type];
    return { type, size: overrides[type] ?? defaultSize, defaultSize };
  });
}

export async function setTypeSize(db: Db, type: string, size: string): Promise<void> {
  const row = sizeRows({}).find((r) => r.type === type);
  if (!row) throw new SetupError(`${type} has no size to change.`);
  if (!(SIZES as readonly string[]).includes(size)) throw new SetupError("A size is small, medium or big.");
  const overrides = sizeOverridesSchema.parse((await getSettings(db)).sizeOverrides);
  if (size === row.defaultSize) delete overrides[row.type];
  else overrides[row.type] = size as Size;
  await update(db, { sizeOverrides: overrides });
}

// Habits: logged by hand, each log a task of the habit's size with no project. Its shares go to food (the garden).
export type Habit = typeof habits.$inferSelect;

export async function addHabit(db: Db, name: string, size: string, perWeek = 3): Promise<string> {
  const n = name.trim();
  if (n.length < 1 || n.length > 80) throw new SetupError("A habit name is 1 to 80 characters.");
  if (!(SIZES as readonly string[]).includes(size)) throw new SetupError("A size is small, medium or big.");
  if (!Number.isInteger(perWeek) || perWeek < 1 || perWeek > 14) throw new SetupError("A weekly target is 1 to 14 times.");
  if ((await db.select().from(habits)).some((h) => !h.archived && h.name.toLowerCase() === n.toLowerCase())) throw new SetupError(`You already have a habit called ${n}.`);
  const id = randomUUID();
  await db.insert(habits).values({ id, name: n, size: size as Size, perWeek });
  return id;
}

// An archived habit leaves the list; its logs stay in history.
export async function archiveHabit(db: Db, id: string): Promise<void> {
  await db.update(habits).set({ archived: true }).where(eq(habits.id, id));
}

export async function listHabits(db: Db): Promise<Habit[]> {
  return (await db.select().from(habits).where(eq(habits.archived, false))).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.name.localeCompare(b.name));
}

// Logs a habit once, at its size today. Changing the habit's size later never changes past logs.
const MANUAL_SOURCE = "manual";

export async function logHabit(db: Db, id: string, now = new Date()): Promise<string> {
  const [h] = await db.select().from(habits).where(eq(habits.id, id));
  if (!h || h.archived) throw new SetupError("That habit is gone.");
  const eventId = `${MANUAL_SOURCE}-habit-${randomUUID()}`;
  await ingest(db, [{ id: eventId, type: "habit_done", occurredAt: now.toISOString(), source: MANUAL_SOURCE, meta: { habitId: h.id, name: h.name, size: h.size } }]);
  return eventId;
}

// Step 4: the API key.
export type AdapterInfo = { name: string; label: string; description: string; run: string | null };

// Every folder in /adapters except ones starting with "_" (shared code). An optional adapter.json gives
// { "label", "description", "run" } ("run" is the line to start it); without it the folder name shows.
export async function listAdapters(dir = ADAPTERS_DIR): Promise<AdapterInfo[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const out: AdapterInfo[] = [];
  for (const e of entries.filter((x) => x.isDirectory() && !x.name.startsWith("_")).sort((a, b) => a.name.localeCompare(b.name))) {
    const info = await readFile(path.join(dir, e.name, "adapter.json"), "utf8")
      .then((t) => JSON.parse(t) as { label?: unknown; description?: unknown; run?: unknown })
      .catch(() => ({}) as { label?: unknown; description?: unknown; run?: unknown });
    out.push({ name: e.name, label: typeof info.label === "string" ? info.label : e.name, description: typeof info.description === "string" ? info.description : "", run: typeof info.run === "string" ? info.run : null });
  }
  return out;
}

function newApiKey(): string {
  return `sw_${randomBytes(16).toString("hex")}`;
}

export function maskKey(key: string): string {
  return key.length <= 8 ? "••••" : `${key.slice(0, 3)}••••••••${key.slice(-4)}`;
}

export async function regenerateApiKey(db: Db): Promise<string> {
  const key = newApiKey();
  await update(db, { apiKey: key });
  return key;
}

// Fix F3: the test event is validated and sized exactly as POST /api/events?dryRun=1 does, and never stored.
export async function dryRunTestEvent(db: Db, now = new Date()): Promise<Size | null> {
  const project = (await listProjects(db))[0]?.key ?? "Test";
  return previewSize(db, eventSchema.parse({ id: `test-${randomBytes(6).toString("hex")}`, type: "shipped", project, occurredAt: now.toISOString(), source: "test" }));
}

// Step 7. Types are listed from /puzzles, so a new type appears here with no code change.
// One puzzle type, or a whole brain area at once.
export async function setPuzzleOn(db: Db, types: string[], on: boolean): Promise<void> {
  const known = new Set((await listPuzzleTypes()).map((t) => t.meta.name));
  if (types.length === 0 || types.some((t) => !known.has(t))) throw new SetupError("That puzzle type does not exist.");
  const off = new Set((await getSettings(db)).puzzlesOff);
  for (const t of types) {
    if (on) off.delete(t);
    else off.add(t);
  }
  await update(db, { puzzlesOff: [...off].sort() });
}

// Step 1. Each option must be one the avatar builder offers. An older saved avatar also carries a
// `companion` key; it is dropped (the companion is chosen in setup now).
const option = (g: keyof typeof AVATAR_OPTIONS) => z.enum(AVATAR_OPTIONS[g]);
const colorIndex = (list: string[]) => z.number().int().min(0).max(list.length - 1);
const avatarSchema = z.object({
  body: option("body"),
  hair: option("hair"),
  facialHair: option("facialHair"),
  outfit: option("outfit"),
  accessory: option("accessory"),
  skin: colorIndex(AVATAR_COLORS.skin),
  hairColor: colorIndex(AVATAR_COLORS.hair),
  outfitColor: colorIndex(AVATAR_COLORS.outfit),
});

export function parseAvatar(value: unknown): AvatarChoice | null {
  const r = avatarSchema.safeParse(value);
  return r.success ? r.data : null;
}

export async function saveAvatar(db: Db, choice: unknown): Promise<void> {
  const parsed = parseAvatar(choice);
  if (!parsed) throw new SetupError("That avatar has an option this app does not know.");
  await update(db, { avatar: parsed });
}

export async function finishSetup(db: Db): Promise<void> {
  await update(db, { setupDone: true });
}

// Settings. The export holds every table; the API key stays out of it.
export async function exportAll(db: Db) {
  const { apiKey: _key, ...settings } = await getSettings(db);
  return {
    exportedAt: new Date().toISOString(),
    settings,
    projects: await db.select().from(projects),
    events: await db.select().from(events),
    tasks: await db.select().from(tasks),
    habits: await db.select().from(habits),
    attempts: await db.select().from(attempts),
    syncRuns: await db.select().from(syncRuns),
    puzzleItems: await db.select().from(puzzleItems),
  };
}

// Wipes every row and resets settings, leaving an empty working world. TRUNCATE is the one statement the
// append-only triggers allow, and only this owner-confirmed wipe uses it.
export async function deleteAll(db: Db, typed: string): Promise<void> {
  if (typed.trim().toLowerCase() !== DELETE_PHRASE) throw new SetupError(`Type "${DELETE_PHRASE}" to delete everything.`);
  await db.transaction(async (tx) => {
    await tx.execute(sql`truncate table events, tasks, habits, projects, attempts, sync_runs, puzzle_items, lesson_runs`);
    await tx.delete(ownerSettings);
  });
}
