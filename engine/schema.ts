import { sql } from "drizzle-orm";
import { boolean, check, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const ownerSettings = pgTable(
  "owner_settings",
  {
    id: integer("id").primaryKey().default(1),
    playerName: text("player_name").notNull().default(""),
    companionType: text("companion_type", { enum: ["dog", "cat", "parrot", "turtle"] }).notNull().default("dog"),
    timeZone: text("time_zone").notNull().default("UTC"),
    // The zones in force before the current one, oldest first: each held until `until` (an ISO moment). The story
    // settles every past day in the zone it had then (engine/progress.ts zoneAt), so a change counts from now on.
    timeZones: jsonb("time_zones").$type<{ until: string; zone: string }[]>().notNull().default([]),
    // Puzzle types the owner turned off. Every other folder in /puzzles is on, so a new type starts on.
    puzzlesOff: jsonb("puzzles_off").$type<string[]>().notNull().default([]),
    setupDone: boolean("setup_done").notNull().default(false),
    // The owner's size for an event type ("outreach_sent": "medium"), over engine/sizing.ts's defaults. For
    // task_done it is the size a task gets when no rule matches its title.
    sizeOverrides: jsonb("size_overrides").$type<Record<string, string>>().notNull().default({}),
    // The owner's avatar choice (engine/avatar.ts AvatarChoice). Null until saved: the default avatar shows.
    avatar: jsonb("avatar").$type<Record<string, unknown>>(),
    // An API key made in setup. WORLD_API_KEY from the environment keeps working too.
    apiKey: text("api_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("owner_settings_single_row", sql`${t.id} = 1`)],
);

// Projects named in setup. `key` is the name events use and never changes; `label` is what the app shows, so a
// rename never touches history. Archived projects keep their history.
// A project that only appears in events (no row here) shows with its key as its label.
export const projects = pgTable("projects", {
  key: text("key").primaryKey(),
  label: text("label").notNull(),
  // One line on what the project sells and to whom. The daily sync writes market questions from it.
  description: text("description").notNull().default(""),
  archived: boolean("archived").notNull().default(false),
  // Moves its tasks' rule size one step: "light" (big to medium, medium to small), "heavy" (the other way).
  weight: text("weight", { enum: ["light", "normal", "heavy"] }).notNull().default("normal"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const events = pgTable(
  "events",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    // Null for events that belong to no project: habits and the story's own events.
    project: text("project"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    source: text("source").notNull(),
    value: doublePrecision("value"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("events_type_occurred_at").on(t.type, t.occurredAt)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    externalId: text("external_id").notNull(),
    project: text("project").notNull(),
    title: text("title").notNull(),
    status: text("status", { enum: ["open", "done", "dropped"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    doneAt: timestamp("done_at", { withTimezone: true }),
    // engine/sizing.ts. Set by the rules when the task first arrives (and shows); a task_sized event from the
    // daily sync may change it once while the task is open. After that it is fixed.
    size: text("size", { enum: ["small", "medium", "big"] }).notNull(),
    sizedBy: text("sized_by", { enum: ["rules", "sync"] }).notNull(),
    shownAt: timestamp("shown_at", { withTimezone: true }).notNull(),
    lastEventAt: timestamp("last_event_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("tasks_source_external_id").on(t.source, t.externalId)],
);

// Habits the owner logs by hand (a run, 20 pages). Each log is a habit_done event: a task of the habit's size
// with no project, whose shares always go to food through the garden.
export const habits = pgTable("habits", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  size: text("size", { enum: ["small", "medium", "big"] }).notNull(),
  // How many times a week the owner means to do it (shown against the week's logs; never a streak).
  perWeek: integer("per_week").notNull().default(3),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One puzzle served on the Puzzles tab. The server keeps the solution; the browser only gets the question.
export const attempts = pgTable(
  "attempts",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    // YYYY-MM-DD in the owner's time zone, of startedAt.
    day: text("day").notNull(),
    difficulty: integer("difficulty").notNull(),
    seed: integer("seed").notNull(),
    itemId: text("item_id"),
    topic: text("topic"),
    fromWork: boolean("from_work").notNull(),
    question: jsonb("question").notNull(),
    solution: jsonb("solution").notNull(),
    answer: jsonb("answer"),
    score: doublePrecision("score"),
    correct: boolean("correct"),
    detail: jsonb("detail").$type<Record<string, string | number | boolean>>(),
    // Counted time, capped at the type's limit.
    seconds: integer("seconds"),
    // The daily sync's 0 to 1 score for a sync-scored answer (edit drill, alternate uses, what-if), set once.
    quality: doublePrecision("quality"),
    qualityNote: text("quality_note"),
    // Hints taken; each costs HINT_COST off the score.
    hints: integer("hints").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("attempts_day").on(t.day), index("attempts_type_started_at").on(t.type, t.startedAt)],
);

// What the daily sync posted for one owner-local day (engine/sync.ts): the lines that passed validation, and the ones
// it dropped with why. A second post the same day replaces the row.
export const syncRuns = pgTable("sync_runs", {
  day: text("day").primaryKey(),
  output: jsonb("output").$type<Record<string, unknown>>().notNull(),
  dropped: jsonb("dropped").$type<{ kind: string; line: string; reason: string }[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Puzzle items the daily sync posted: factual items with two sources, and paragraphs from the owner's drafts.
export const puzzleItems = pgTable("puzzle_items", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  topic: text("topic").notNull(),
  difficulty: integer("difficulty").notNull(),
  source: text("source", { enum: ["sync", "draft"] }).notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// A lesson served because the owner kept missing a type (engine/puzzles.ts `stuck`). `difficulty`: the level the type
// was at when it was served; the next puzzle after a finished lesson is one level lower.
export const lessonRuns = pgTable("lesson_runs", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  lesson: text("lesson").notNull(),
  difficulty: integer("difficulty").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

// What the owner has already seen in the World, on any device (engine/seen.ts): one row per key, merged on write.
export const seen = pgTable("seen", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
