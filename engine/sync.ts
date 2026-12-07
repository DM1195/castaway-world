// The daily sync (00-game-rules.md "The daily sync"): what it reads (a compact summary) and what it posts back.
// It never writes plot. Every line it posts is checked one by one and dropped, with the reason kept in sync_runs, when
// it names a character you have not met, a day past your current one, a task that is not open, or (for a factual
// puzzle item) lacks two sources. Everything it writes has a plain fallback in the app, so the world works without it.
import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, gte, inArray, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { AREAS } from "../puzzles/_engine/kit";
import { listPuzzleTypes } from "../puzzles/_engine/registry";
import { COMPANION_WORDS, forCompanion } from "./choices";
import type { Db } from "./db";
import { getSettings } from "./db";
import { SIZES } from "./event-types";
import { ingest } from "./events";
import { addDays, GIVERS, giversOn } from "./life";
import { planSchema } from "./puzzles";
import { getStory } from "./progress";
import { attempts, projects, puzzleItems, syncRuns, tasks } from "./schema";
import { STORY } from "./story";
import { dayKey } from "./time";

const MAX_SUMMARY_ATTEMPTS = 500;
const MAX_TO_SCORE = 20;
const MAX_TASKS = 100;
// Puzzle types answered now and scored by the sync overnight.
const SYNC_SCORED = ["edit-drill", "alternate-uses", "what-if"];
// Of those, the types whose sync score replaces the provisional score. Edit drills keep their length score.
const SYNC_REPLACES_SCORE = ["alternate-uses", "what-if"];
// Each brain area's share of tomorrow's puzzle mix (10-puzzles-tab.md "How the mix adapts").
export const AREA_MIN = 0.05;
const AREA_MAX = 0.3;
const AREA_DAYS = 14;

// Everyone the story can name: the people with voices and the people who post requests.
const CHARACTERS: string[] = [...new Set([...Object.keys(STORY.voices), ...GIVERS.map((g) => g.name)])];
const nameRe = (name: string) => new RegExp(`\\b${name}\\b`);
// The first character day each one appears in a day's title, scene or beats: that is when you meet them.
const MET_ON: Record<string, number> = Object.fromEntries(
  CHARACTERS.map((name) => [name, STORY.days.find((d) => nameRe(name).test([d.title, d.scene ?? "", ...d.beats].join(" ")))?.day ?? Infinity]),
);
export const metOn = (day: number): string[] => CHARACTERS.filter((name) => MET_ON[name] <= day);

// Why a line of text may not be used on character day `day`, or null when it may.
function textProblem(text: string, day: number): string | null {
  const unmet = CHARACTERS.filter((name) => MET_ON[name] > day && nameRe(name).test(text));
  if (unmet.length > 0) return `names ${unmet.join(", ")}, not met by Day ${day}`;
  const later = [...text.matchAll(/\bDay (\d+)\b/gi)].map((m) => Number(m[1])).filter((n) => n > day);
  if (later.length > 0) return `names Day ${later[0]}, past Day ${day}`;
  return null;
}

export async function syncSummary(db: Db, since: Date | null, now = new Date()) {
  const settings = await getSettings(db);
  const today = dayKey(now, settings.timeZone);
  const story = await getStory(db, now);
  const say = (text: string) => forCompanion(text, settings.companionType);
  const d = STORY.days[story.day - 1];
  const n = story.finished ? null : (STORY.days[story.day] ?? null);
  const types = await listPuzzleTypes();
  const typeArea = new Map(types.map((t) => [t.meta.name, t.meta.area]));
  const finished = await db
    .select()
    .from(attempts)
    .where(since ? and(isNotNull(attempts.finishedAt), gt(attempts.finishedAt, since)) : isNotNull(attempts.finishedAt))
    .orderBy(desc(attempts.finishedAt))
    .limit(MAX_SUMMARY_ATTEMPTS);
  const recent = await db.select().from(attempts).where(and(isNotNull(attempts.finishedAt), gte(attempts.day, addDays(today, -(AREA_DAYS - 1)))));
  const toScore = await db
    .select()
    .from(attempts)
    .where(and(inArray(attempts.type, SYNC_SCORED), isNotNull(attempts.finishedAt), isNull(attempts.quality)))
    .orderBy(attempts.finishedAt)
    .limit(MAX_TO_SCORE);
  const items = await db.select({ id: puzzleItems.id, type: puzzleItems.type, source: puzzleItems.source }).from(puzzleItems);
  const [last] = await db.select().from(syncRuns).orderBy(desc(syncRuns.day)).limit(1);
  const open = await db.select().from(tasks).where(eq(tasks.status, "open")).orderBy(tasks.createdAt, tasks.id);
  const held = new Set(story.quests.filter((q) => q.state === "open").flatMap((q) => q.tasks.map((x) => `${x.source}\u0000${x.taskId}`)));
  const task = (t: (typeof open)[number]) => ({ source: t.source, taskId: t.externalId, title: t.title, project: t.project, size: t.size });
  const weekAgo = now.getTime() - 7 * 86_400_000;
  return {
    now: now.toISOString(),
    today,
    timeZone: settings.timeZone,
    story: {
      day: story.day,
      title: d.title,
      beatsLeft: d.beats.slice(story.beatsDone).map(say),
      cliffhanger: say(d.cliffhanger),
      next: n ? { day: n.day, title: n.title, beats: n.beats.map(say) } : null,
      season: story.season ? { title: story.season.title, stage: story.season.stageTitle, step: story.season.step, cliffhanger: story.season.cliffhanger, ended: story.season.ended } : null,
      companion: { kind: COMPANION_WORDS[settings.companionType], name: story.companionName },
    },
    characters: metOn(story.day).map((name) => ({ name, voice: (STORY.voices as Record<string, string[]>)[name] ?? [] })),
    givers: giversOn(story.day),
    settlers: story.settlers.map((s) => ({ name: s.name, job: s.job })),
    // Open tasks the rules sized, new since the last run: the sync may correct each size once.
    newTasks: open.filter((t) => t.sizedBy === "rules" && (!since || t.createdAt > since)).slice(0, MAX_TASKS).map(task),
    // Every open task, oldest first, the ones no open request holds first: a request is posted once its tasks are free.
    openTasks: [...open.filter((t) => !held.has(`${t.source}\u0000${t.externalId}`)), ...open.filter((t) => held.has(`${t.source}\u0000${t.externalId}`))]
      .slice(0, MAX_TASKS)
      .map((t) => ({ ...task(t), held: held.has(`${t.source}\u0000${t.externalId}`) })),
    quests: story.quests
      .filter((q) => q.state === "open" || ((q.state === "missed" || q.state === "dropped") && Date.parse(q.endedAt!) >= weekAgo))
      .map((q) => ({ id: q.id, giver: q.giver, kind: q.kind, text: say(q.text), tasks: q.tasks.map((x) => x.title), state: q.state, hoursLeft: q.hoursLeft })),
    echoDue: story.echoDue.map((e) => ({ of: e.of, giver: e.giver })),
    projects: (await db.select().from(projects).where(eq(projects.archived, false))).map((p) => ({ key: p.key, label: p.label, description: p.description })),
    types: types.map((t) => ({ name: t.meta.name, title: t.meta.title, area: t.meta.area, on: !settings.puzzlesOff.includes(t.meta.name), takesItems: Boolean(t.itemSchema) })),
    // The last 14 days of puzzles by brain area.
    areas: AREAS.map((area) => {
      const mine = recent.filter((a) => typeArea.get(a.type) === area);
      return { area, attempts: mine.length, averageScore: mine.length > 0 ? Math.round((mine.reduce((t, a) => t + (a.score ?? 0), 0) / mine.length) * 100) / 100 : null, minutes: Math.round(mine.reduce((t, a) => t + (a.seconds ?? 0), 0) / 60) };
    }),
    last: last ? { day: last.day, plan: last.output.plan ?? null, areaWeights: last.output.areaWeights ?? null } : null,
    attempts: finished.map((a) => ({ id: a.id, type: a.type, day: a.day, difficulty: a.difficulty, topic: a.topic, itemId: a.itemId, fromWork: a.fromWork, score: a.score, correct: a.correct, seconds: a.seconds, detail: a.detail })),
    toScore: toScore.map((a) => ({ attemptId: a.id, type: a.type, question: String((a.question as { text?: unknown }).text ?? ""), answer: String((a.answer as { text?: unknown } | null)?.text ?? "") })),
    itemCounts: Object.fromEntries(types.map((t) => [t.meta.name, items.filter((i) => i.type === t.meta.name).length])),
    draftItemIds: items.filter((i) => i.source === "draft").map((i) => i.id),
  };
}

const line = z.string().trim().min(1).max(300);
const taskRef = z.object({ source: z.string().min(1).max(64), taskId: z.string().min(1).max(128) });
const sizeLine = z.object({ taskSource: z.string().min(1).max(64), taskId: z.string().min(1).max(128), size: z.enum(SIZES) });
const requestLine = z.object({ giver: z.string().min(1).max(32), text: line, tasks: z.array(taskRef).min(1).max(3) });
const echoLine = z.object({ of: z.string().min(1).max(128), text: line });
const chatterLine = z.object({ settler: z.string().min(1).max(32), text: line });
const itemInput = z.object({
  // Bank ids start with "bank-", so the sync can never collide with them.
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/).refine((id) => !id.startsWith("bank-"), "ids starting with bank- are reserved"),
  type: z.string(),
  topic: z.string().min(1).max(40),
  difficulty: z.number().int().min(1).max(5),
  source: z.enum(["sync", "draft"]),
  data: z.record(z.string(), z.unknown()),
});

type SyncRequest = z.infer<typeof requestLine>;
type SyncOutput = { plan?: z.infer<typeof planSchema>; areaWeights?: Record<string, number>; requests: SyncRequest[]; echoes: Record<string, string>; cliffhanger?: string; chatter: Record<string, string> };
type Dropped = { kind: string; line: string; reason: string };

export const syncPostSchema = z.object({
  plan: planSchema.optional(),
  // Each part below is checked line by line, so one bad line never blocks the rest.
  areaWeights: z.unknown().optional(),
  sizes: z.array(z.unknown()).max(MAX_TASKS).default([]),
  requests: z.array(z.unknown()).max(10).default([]),
  echoes: z.array(z.unknown()).max(10).default([]),
  cliffhanger: z.unknown().optional(),
  chatter: z.array(z.unknown()).max(20).default([]),
  items: z.array(z.unknown()).max(100).default([]),
  scores: z.array(z.object({ attemptId: z.string().min(1).max(64), quality: z.number().min(0).max(1), note: z.string().max(500).default("") })).max(50).default([]),
});

type SyncResult = {
  plan: boolean;
  areaWeights: boolean;
  sizes: number;
  requests: number;
  echoes: number;
  cliffhanger: boolean;
  chatter: number;
  items: { stored: number; duplicate: number };
  scores: { stored: number; skipped: number };
  dropped: Dropped[];
};

const issues = (e: z.ZodError) => e.issues.map((i) => `${i.path.join(".") || "line"}: ${i.message}`).join("; ");
const shown = (raw: unknown) => JSON.stringify(raw ?? null).slice(0, 300);

// Checks the area weights: every area named once, each from 5% to 30%, adding up to 100% (within 1%).
function weightsProblem(raw: unknown): string | null {
  const parsed = z.record(z.string(), z.number()).safeParse(raw);
  if (!parsed.success) return "must map each area to a number";
  const w = parsed.data;
  const unknown = Object.keys(w).filter((a) => !(AREAS as readonly string[]).includes(a));
  if (unknown.length > 0) return `unknown areas: ${unknown.join(", ")}`;
  const missing = AREAS.filter((a) => !(a in w));
  if (missing.length > 0) return `missing areas: ${missing.join(", ")}`;
  const out = AREAS.filter((a) => w[a] < AREA_MIN || w[a] > AREA_MAX);
  if (out.length > 0) return `outside 0.05 to 0.30: ${out.join(", ")}`;
  const sum = AREAS.reduce((t, a) => t + w[a], 0);
  if (Math.abs(sum - 1) > 0.01) return `adds up to ${sum.toFixed(2)}, not 1`;
  return null;
}

export async function applySync(db: Db, body: z.infer<typeof syncPostSchema>, now = new Date()): Promise<SyncResult> {
  const types = new Map((await listPuzzleTypes()).map((t) => [t.meta.name, t]));
  const settings = await getSettings(db);
  const today = dayKey(now, settings.timeZone);
  const story = await getStory(db, now);
  const { day } = story;
  const result: SyncResult = { plan: false, areaWeights: false, sizes: 0, requests: 0, echoes: 0, cliffhanger: false, chatter: 0, items: { stored: 0, duplicate: 0 }, scores: { stored: 0, skipped: 0 }, dropped: [] };
  const drop = (kind: string, raw: unknown, reason: string) => result.dropped.push({ kind, line: shown(raw), reason });
  const output: SyncOutput = { requests: [], echoes: {}, chatter: {} };

  if (body.plan) {
    const unknown = [...Object.keys(body.plan.types), ...Object.keys(body.plan.focus), ...Object.keys(body.plan.mix)].filter((n) => !types.has(n));
    if (unknown.length > 0) throw new SyncInputError(`plan names unknown puzzle types: ${[...new Set(unknown)].join(", ")}`);
    output.plan = body.plan;
    result.plan = true;
  }
  if (body.areaWeights !== undefined) {
    const problem = weightsProblem(body.areaWeights);
    if (problem) drop("areaWeights", body.areaWeights, problem);
    else {
      output.areaWeights = body.areaWeights as Record<string, number>;
      result.areaWeights = true;
    }
  }

  const open = await db.select({ source: tasks.source, externalId: tasks.externalId, sizedBy: tasks.sizedBy }).from(tasks).where(eq(tasks.status, "open"));
  const openKeys = new Map(open.map((t) => [`${t.source}\u0000${t.externalId}`, t]));
  const sized: z.infer<typeof sizeLine>[] = [];
  for (const raw of body.sizes) {
    const p = sizeLine.safeParse(raw);
    if (!p.success) drop("size", raw, issues(p.error));
    else if (!openKeys.has(`${p.data.taskSource}\u0000${p.data.taskId}`)) drop("size", raw, "the task is not open");
    else if (openKeys.get(`${p.data.taskSource}\u0000${p.data.taskId}`)!.sizedBy !== "rules") drop("size", raw, "the task was sized already");
    else sized.push(p.data);
  }
  if (sized.length > 0) {
    await ingest(db, sized.map((s) => ({ id: `sync-size-${randomUUID()}`, type: "task_sized" as const, occurredAt: now.toISOString(), source: "sync", meta: s })));
    result.sizes = sized.length;
  }

  const givers = giversOn(day);
  for (const raw of body.requests) {
    const p = requestLine.safeParse(raw);
    const problem = !p.success ? issues(p.error)
      : !givers.includes(p.data.giver) ? `${p.data.giver} cannot post a request on Day ${day}`
      : new Set(p.data.tasks.map((x) => `${x.source}\u0000${x.taskId}`)).size < p.data.tasks.length ? "a task is named twice"
      : (textProblem(p.data.text, day) ?? (p.data.tasks.some((x) => !openKeys.has(`${x.source}\u0000${x.taskId}`)) ? "a task is not open" : null));
    if (problem) drop("request", raw, problem);
    else output.requests.push(p.data!);
  }
  const due = new Set(story.echoDue.map((e) => e.of));
  for (const raw of body.echoes) {
    const p = echoLine.safeParse(raw);
    const problem = !p.success ? issues(p.error) : !due.has(p.data.of) ? "no echo is due for that quest" : textProblem(p.data.text, day);
    if (problem) drop("echo", raw, problem);
    else output.echoes[p.data!.of] = p.data!.text;
  }
  if (body.cliffhanger !== undefined) {
    const p = line.safeParse(body.cliffhanger);
    const problem = !p.success ? issues(p.error) : textProblem(p.data, day);
    if (problem) drop("cliffhanger", body.cliffhanger, problem);
    else output.cliffhanger = p.data;
  }
  const present = new Set(story.settlers.map((s) => s.name));
  for (const raw of body.chatter) {
    const p = chatterLine.safeParse(raw);
    const problem = !p.success ? issues(p.error) : !present.has(p.data.settler) ? `${p.data.settler} is not on the island on Day ${day}` : textProblem(p.data.text, day);
    if (problem) drop("chatter", raw, problem);
    else output.chatter[p.data!.settler] = p.data!.text;
  }

  for (const raw of body.items) {
    const parsed = itemInput.safeParse(raw);
    if (!parsed.success) {
      drop("item", raw, issues(parsed.error));
      continue;
    }
    const item = parsed.data;
    const schema = types.get(item.type)?.itemSchema;
    if (!schema) {
      drop("item", raw, `puzzle type "${item.type}" takes no items`);
      continue;
    }
    const data = schema.safeParse(item.data);
    if (!data.success) {
      drop("item", raw, issues(data.error));
      continue;
    }
    const stored = await db.insert(puzzleItems).values({ id: item.id, type: item.type, topic: item.topic, difficulty: item.difficulty, source: item.source, data: data.data }).onConflictDoNothing().returning({ id: puzzleItems.id });
    if (stored.length > 0) result.items.stored++;
    else result.items.duplicate++;
  }
  for (const s of body.scores) {
    const [row] = await db
      .select({ type: attempts.type })
      .from(attempts)
      .where(and(eq(attempts.id, s.attemptId), inArray(attempts.type, SYNC_SCORED), isNotNull(attempts.finishedAt), isNull(attempts.quality)));
    if (!row) {
      result.scores.skipped++;
      continue;
    }
    const quality = { quality: s.quality, qualityNote: s.note };
    await db
      .update(attempts)
      .set(SYNC_REPLACES_SCORE.includes(row.type) ? { ...quality, score: s.quality, correct: s.quality >= 0.5 } : quality)
      .where(eq(attempts.id, s.attemptId));
    result.scores.stored++;
  }

  result.requests = output.requests.length;
  result.echoes = Object.keys(output.echoes).length;
  result.cliffhanger = output.cliffhanger !== undefined;
  result.chatter = Object.keys(output.chatter).length;
  await db
    .insert(syncRuns)
    .values({ day: today, output, dropped: result.dropped })
    .onConflictDoUpdate({ target: syncRuns.day, set: { output, dropped: result.dropped, createdAt: now } });
  return result;
}

// What the newest sync posted, if it ran today or yesterday (owner-local); null otherwise, and the app's own lines
// are used.
export async function latestSync(db: Db, today: string): Promise<(SyncOutput & { day: string }) | null> {
  const [row] = await db.select().from(syncRuns).where(gte(syncRuns.day, addDays(today, -1))).orderBy(desc(syncRuns.day)).limit(1);
  return row ? { ...(row.output as SyncOutput), day: row.day } : null;
}

export class SyncInputError extends Error {}
