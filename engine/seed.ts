import { eq } from "drizzle-orm";
import type { Db } from "./db";
import { getSettings } from "./db";
import { ingest, type WorldEvent } from "./events";
import { playAlong } from "./autoplay";
import { simulate, timeline, type Timeline, type Work } from "./progress";
import { mulberry32 } from "./random";
import { ownerSettings, projects } from "./schema";
import { taskSize, typeSize } from "./sizing";
import { STORY } from "./story";
import { BUILTIN_SOURCE } from "./tasks";

// The demo world: three fake projects, played until the story reaches Day 23 (Act 2: The Hermit), with the food
// and water stores in daily use. Code Course goes quiet for the last week and a bit, so its island shows mist.
// Demo mode and tests only. Nothing personal.
const SEED_PROJECTS = ["Harbor Bakery", "Night Radio", "Code Course"] as const;
const SEED_SOURCE = "seed";
export const SEED_DAY = 23;
const QUIET_PROJECT = "Code Course";
const QUIET_DAYS = 8;
const PROJECT_WEIGHTS = [0.5, 0.3, 0.2];
const DAY_MS = 86_400_000;

// Titles the sizing rules read as small (email, reply, send), medium (draft, plan, fix, record) and big (ship, launch).
const TASK_TITLES = ["Email three suppliers", "Reply to the landlord", "Send the invoice", "Draft the weekly update", "Plan the next lesson", "Fix the sign-up form", "Record episode notes", "Price the spring menu", "Ship the new menu page", "Launch the spring sale"];
const ACTIVITY_TYPES = ["outreach_sent", "post_published", "learning_done", "shipped"] as const;
const OPEN_TASKS = 6;

// Events for whole days ending yesterday (owner time UTC), stopping the day the story reaches `target` (SEED_DAY
// unless demo mode asks for another day with DEMO_DAY). DEMO_DAY 181 plays past Day 180 into the first Keeper
// season, 20 beats in. The owner takes every step the stars and goods allow, 1 ms after the work that allows it
// (engine/autoplay.ts).
export function seedEvents(now: Date, rand = mulberry32(42), target = SEED_DAY): WorldEvent[] {
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  const project = (quiet: boolean) => {
    let r = rand();
    let i = 0;
    while (i < PROJECT_WEIGHTS.length - 1 && r >= PROJECT_WEIGHTS[i]) r -= PROJECT_WEIGHTS[i++];
    return quiet && SEED_PROJECTS[i] === QUIET_PROJECT ? SEED_PROJECTS[0] : SEED_PROJECTS[i];
  };
  // Days are numbered from 0 and moved onto the calendar at the end, once their count is known.
  const all: { events: WorldEvent[]; work: Work[] }[] = [];
  let taskNo = 0;
  for (let d = 0; d < target * 4; d++) {
    const events: WorldEvent[] = [];
    const work: Work[] = [];
    const at = (h: number) => new Date(d * DAY_MS + h * 3_600_000).toISOString();
    for (let i = 0, n = 3 + Math.floor(rand() * 3); i < n; i++) {
      const id = `t${++taskNo}`;
      const title = pick(TASK_TITLES);
      const p = project(false);
      events.push({ id: `seed-${id}-opened`, type: "task_opened", project: p, occurredAt: at(8 + i), source: BUILTIN_SOURCE, meta: { taskId: id, title } });
      events.push({ id: `seed-${id}-done`, type: "task_done", project: p, occurredAt: at(9 + i), source: BUILTIN_SOURCE, meta: { taskId: id, title } });
      work.push({ id: `seed-${id}-done`, at: new Date(at(9 + i)), size: taskSize({ title }), project: p, habit: false });
    }
    if (rand() < 0.5) {
      const type = pick(ACTIVITY_TYPES);
      const p = project(false);
      events.push({ id: `seed-d${d}-${type}`, type, project: p, occurredAt: at(17), source: SEED_SOURCE });
      work.push({ id: `seed-d${d}-${type}`, at: new Date(at(17)), size: typeSize(type)!, project: p, habit: false });
    }
    all.push({ events, work });
  }
  // Every day is played along at once (steps depend only on the past), then the days stop at the first whose end
  // reaches the target, found by halving.
  const everything = playAlong(timeline({ work: all.flatMap((x) => x.work) }), new Date(all.length * DAY_MS));
  const upTo = (n: number): Timeline => {
    const end = n * DAY_MS;
    return { ...everything, work: everything.work.filter((w) => w.at.getTime() < end), steps: everything.steps.filter((x) => x.at.getTime() < end) };
  };
  const reached = (n: number) => {
    const st = simulate(upTo(n), new Date(n * DAY_MS));
    return target > STORY.days.length ? st.seasons.length > 0 && (st.seasons[0].stage > 1 || st.seasons[0].beats >= 20) : st.day >= target;
  };
  let lo = 1;
  let hi = all.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (reached(mid)) hi = mid;
    else lo = mid + 1;
  }
  const days = all.slice(0, lo);
  const played = upTo(lo);
  // The two names the demo owner chose, one minute after Day 4 and Day 10 opened (when the story got that far).
  const opened = simulate(played, new Date(days.length * DAY_MS)).opened;
  const answers = [
    { key: "companion", day: 4, value: "Biscuit" },
    { key: "island", day: 10, value: "Saltwind" },
  ];
  // Move the days so the last one is yesterday, and keep the quiet project quiet for its last QUIET_DAYS.
  const yesterday = Math.floor(now.getTime() / DAY_MS) - 1;
  const shift = (yesterday - (days.length - 1)) * DAY_MS;
  const out: WorldEvent[] = [];
  days.forEach((day, d) => {
    const quiet = d >= days.length - QUIET_DAYS;
    for (const e of day.events) {
      const moved = { ...e, occurredAt: new Date(Date.parse(e.occurredAt) + shift).toISOString() };
      out.push(quiet && "project" in moved && moved.project === QUIET_PROJECT ? { ...moved, project: SEED_PROJECTS[0] } : moved);
    }
  });
  for (const x of played.steps) {
    out.push({ id: `seed-step-${x.id.slice(5)}`, type: "step_taken", occurredAt: new Date(x.at.getTime() + shift).toISOString(), source: SEED_SOURCE, meta: { key: x.key, price: x.price } });
  }
  for (const a of answers) {
    const day = opened.find((o) => o.day === a.day);
    if (!day) continue;
    const at = day.at.getTime() + 60_000 + shift;
    out.push({ id: `seed-choice-${a.key}`, type: "choice_made", occurredAt: new Date(at).toISOString(), source: SEED_SOURCE, meta: { key: a.key, value: a.value } });
  }
  // A few tasks still open, a weekly metric and one milestone.
  const recent = (h: number) => new Date(yesterday * DAY_MS + h * 3_600_000).toISOString();
  for (let i = 0; i < OPEN_TASKS; i++) {
    const id = `open${i + 1}`;
    out.push({ id: `seed-${id}-opened`, type: "task_opened", project: SEED_PROJECTS[i % 2], occurredAt: recent(10 + i), source: BUILTIN_SOURCE, meta: { taskId: id, title: TASK_TITLES[(i * 3) % TASK_TITLES.length] } });
  }
  for (let w = 0; w * 7 < days.length; w++) {
    out.push({ id: `seed-w${w}-metric`, type: "metric", project: "Harbor Bakery", occurredAt: new Date((yesterday - w * 7) * DAY_MS + 12 * 3_600_000).toISOString(), source: SEED_SOURCE, meta: { name: "margin", value: 20 + Math.floor(rand() * 15), unit: "%" } });
  }
  out.push({ id: "seed-milestone", type: "milestone", project: "Night Radio", occurredAt: recent(15), source: SEED_SOURCE, meta: { title: "First sponsor" } });
  return out;
}

export async function seed(db: Db, now = new Date(), target = SEED_DAY): Promise<WorldEvent[]> {
  await getSettings(db);
  // Demo mode's own fake setup: a world name and the fake projects. Nothing personal.
  await db.update(ownerSettings).set({ playerName: "Demo", setupDone: true, updatedAt: now }).where(eq(ownerSettings.id, 1));
  const list = seedEvents(now, mulberry32(42), target);
  const first = Math.min(...list.map((e) => Date.parse(e.occurredAt)));
  await db.insert(projects).values(SEED_PROJECTS.map((key, i) => ({ key, label: key, createdAt: new Date(first - (i + 1) * DAY_MS) }))).onConflictDoNothing();
  await ingest(db, list);
  return list;
}
