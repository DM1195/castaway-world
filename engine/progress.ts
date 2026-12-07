// The story's progress, computed on read from events (docs/story/00-game-rules.md).
//
// One rule: work earns stars (small 1, medium 2, big 3), and the story moves only when the owner takes a step (a
// `step_taken` event). Each step event plays the next beat, pays the price stored on it, and pays its gate's goods,
// taken even when short on replay (the stock goes below zero, as the purse can). A step event that finds no next beat
// (between Keeper seasons, or while a crew's choice is waited on) waits and plays the moment one exists. So a step
// once taken stays taken, whatever arrives later. Goods (engine/goods.ts) move in the same pass, because routing
// follows the gates.
import { isNotNull, notInArray } from "drizzle-orm";
import type { Db } from "./db";
import { getSettings } from "./db";
import { allyState, ALLIES, levelFor, silasBar, TRACKS, type AllyState, type Track } from "./allies";
import { CHOICES, choiceStates, validName, type ChoiceState, type CompanionType } from "./choices";
import { add, cap, dailyUse, emptyLedger, healerRestart, midnight, payable, pickJobs, playerShares, settle, settlerShares, settlersOn, started, take, type Entry, type Job, type Ledger } from "./goods";
import type { QuestMeta } from "./events";
import { awayFind, chestContents, pickRare, rollWork, type Find } from "./rewards";
import { seeded } from "./random";
import { branchOptions, choiceStage, clean, ENDING_GIFTS, eventOf, groupsOf, HELM_BONUS, lightsYear, NAMED, nextSeasonStart, SEASON_KEY, seasonChoices, seasonNeed, seasonSlot, shipOf, upper, VISITOR, visitorJob, type SeasonDone, type SeasonRun, type SeasonView } from "./seasons";
import { attempts, events } from "./schema";
import { addDays, collectionViews, combOptions, constellationsOn, FURNITURE, fishFrom, floatingItems, glassColour, haul, keepsakesFor, placeOn, shellFrom, mondayOf, weekOf, weekPrices, weekday, type CombOption, type CombPick, type CollectionView, type FloatingItem, type Haul, type Made, type Piece, type QuestPlace, type SellGood } from "./life";
import { STORY, tuning, unlockDay } from "./story";
import type { Amount, Good, Level, Need, Size, UnlockRow } from "./story/types";
import { GOODS } from "./story/types";
import { dayGap, dayKey, startOfDay } from "./time";

// One piece of work: a task done, a fixed-size event, or a habit.
export type Work = { id: string; at: Date; size: Size; project: string | null; habit: boolean };
type DealKind = "crafted" | "built" | "sold" | "bought" | "festival";
// One owner action that moves goods: what it paid and what it got, as stored in its event.
export type Deal = { id: string; at: Date; kind: DealKind; item: string; paid: Amount[]; got: Amount[]; place: { x: number; z: number; turn: number } | null };
type Comb = { id: string; at: Date; after: string; pick: CombPick; name: string };
type Furnish = { id: string; at: Date; piece: string; x: number; z: number; turn: number };
export type Move = { id: string; at: Date; settler: string; job: string };
export type ChoiceMade = { id: string; at: Date; key: string; value: string };
export type Posted = { id: string; at: Date; quest: QuestMeta };
export type Timeline = {
  work: Work[];
  deals: Deal[];
  moves: Move[];
  choices: ChoiceMade[];
  combs: Comb[];
  puzzles: { id: string; at: Date }[];
  furnished: Furnish[];
  quests: Posted[];
  drops: { id: string; at: Date; quest: string }[];
  solved: { id: string; at: Date; trial: string }[];
  visits: { id: string; at: Date; gap: number | null }[];
  // Story steps taken: the key they were taken as ("d12.3", "s2.1.4"), kept for history, and the stars they paid.
  steps: { id: string; at: Date; key: string; price: number }[];
  // The first task_done of each task, by `${source}\u0000${taskId}`.
  taskDone: Record<string, Date>;
  // The owner's time zone now, and the zones in force before it (owner_settings.time_zones).
  timeZone: string;
  zones: Zone[];
  companion: CompanionType;
};
// A time zone that held until `until` (an ISO moment).
export type Zone = { until: string; zone: string };
// The zone in force at `at`: the first earlier zone that held past it, else the current one. Only simulate uses it,
// so a change of zone settles the days ahead in the new zone and leaves the past as it was.
export function zoneAt(zones: Zone[], current: string, at: Date): string {
  return zones.find((z) => at.getTime() < Date.parse(z.until))?.zone ?? current;
}
// A timeline with only the given parts: the seed and the tests build theirs with this.
export const timeline = (parts: Partial<Timeline>): Timeline => ({ work: [], deals: [], moves: [], choices: [], combs: [], puzzles: [], furnished: [], quests: [], drops: [], solved: [], visits: [], steps: [], taskDone: {}, timeZone: "UTC", zones: [], companion: "dog", ...parts });

type QuestState = { id: string; at: Date; meta: QuestMeta; state: "open" | "done" | "missed" | "dropped"; endedAt: Date | null; endDay: number | null };

type GateRef = { day: number; beat: number; need: Need };
const GATES: GateRef[] = STORY.days.flatMap((d) => d.gates.map((g) => ({ day: d.day, beat: g.beat, need: g.need })));
const LAST_DAY = STORY.days.length;

type StoryState = {
  day: number;
  // Beats done in the current day.
  beats: number;
  // Stars earned and not spent; below zero when a step's price was more than the stars before it on replay.
  purse: number;
  // The step to take next and its price, as at `now` (null between seasons or while a choice is waited on).
  next: { key: string; price: number } | null;
  // Gates paid, as "day.beat".
  passed: Set<string>;
  finished: boolean;
  // When each character day opened (Day 1 opens with the first piece of work).
  opened: { day: number; at: Date }[];
  ledger: Ledger;
  jobs: Record<string, Job>;
  // Every step that played a beat, story or season, and when it played, for recaps.
  moved: { id: string; at: Date }[];
  // Clues found, in order: each when its character day was finished.
  found: { n: number; at: Date }[];
  // A clue that marks a chest marks it when found; a big task, or two medium ones, opens the oldest waiting chest.
  chests: { chest: number; clue: number; markedAt: Date; openedAt: Date | null; openedBy: string | null; contents: Find[] }[];
  // Companion treats found, to give the companion later.
  treats: number;
  // Owner-local days with bigDayTasks or more medium-or-bigger pieces of work.
  bigDays: Set<string>;
  // The first answer to each choice given inside its window, by key.
  answers: Record<string, string>;
  companion: CompanionType;
  // The moment simulate ran to, and the owner's time zone.
  now: Date;
  timeZone: string;
  // Each settler's job at the end of the last day before today that had jobs.
  jobsBefore: Record<string, string>;
  // Every unit a piece of work made, by player or settler.
  made: Made[];
  placed: { id: string; item: string; x: number; z: number; turn: number }[];
  festivals: { id: string; at: Date }[];
  // `${week}#${index}` of Floating Market items bought.
  bought: string[];
  // Collections found.
  shells: Set<string>;
  glass: Set<string>;
  fish: Set<string>;
  // Owner-local day -> the first small work or finished puzzle that day; and the days already beachcombed.
  combOpen: Map<string, string>;
  combed: Set<string>;
  // Furniture placed in your hut; owner-local days whose first finished puzzle gave the companion a treat.
  furnished: { id: string; piece: string; x: number; z: number; turn: number }[];
  treatDays: Set<string>;
  // Side quests by id; side quests done per level track; tracks whose next quest counts double (a festival).
  quests: Map<string, QuestState>;
  points: Record<string, number>;
  bonus: Set<string>;
  // Solve it yourself keys solved; the first task_done of each task.
  solved: string[];
  taskDone: Record<string, Date>;
  // The last coming-back visit (a gap of 2 or more real days) and what it found.
  away: { id: string; at: Date; gap: number; find: Find } | null;
  // Keeper seasons, oldest first; the last one is the current season.
  seasons: SeasonRun[];
  // Newcomers from season endings (23-spec.md, 4.0, 9).
  newcomers: number;
  // Festival of lights years given, each by the first visit in its window.
  lights: { year: number; at: Date }[];
};

// A Keeper season beat's price: the first of a stage 1, the last 3, the others 2, as a story day's.
export const seasonPrice = (beat: number) => (beat === 1 ? 1 : beat === tuning().stageBeats ? 3 : 2);
const beatsPerDay = (day: number) => STORY.acts[STORY.days[day - 1].act - 1].beatsPerDay;

// Only engine/autoplay.ts passes `play`: after each piece of work later than `after` and not later than `until`,
// simulate takes every step the purse and goods allow, 1 ms after that work, as a player would; `took` names each.
type Play = { after: number; until: number; took: (key: string, price: number, at: Date) => string };

export function simulate(t: Timeline, now: Date, play?: Play): StoryState {
  const s: StoryState = { day: 1, beats: 0, purse: 0, next: null, passed: new Set(), finished: false, opened: [], ledger: emptyLedger(), jobs: {}, moved: [], found: [], chests: [], treats: 0, bigDays: new Set(), answers: {}, companion: t.companion, now, timeZone: t.timeZone, jobsBefore: {}, made: [], placed: [], festivals: [], bought: [], shells: new Set(), glass: new Set(), fish: new Set(), combOpen: new Map(), combed: new Set(), furnished: [], treatDays: new Set(), quests: new Map(), points: {}, bonus: new Set(), solved: [], taskDone: t.taskDone, away: null, seasons: [], newcomers: 0, lights: [] };
  const l = s.ledger;
  const passed = s.passed;
  const moves = new Map<string, Record<string, string>>();
  let today: string | null = null;
  let worked = false;
  let jobsFor: string | null = null;
  let mediums = 0;
  const heavy = new Map<string, number>();
  // Step events that found no next beat, oldest first: they play the moment one exists.
  const waiting: { id: string; price: number }[] = [];
  // The owner-local day of a moment, in the zone in force then.
  const zone = (at: Date) => zoneAt(t.zones, t.timeZone, at);
  const dk = (at: Date) => dayKey(at, zone(at));

  const beat = () => s.beats + 1;
  const gateHere = () => (s.finished ? null : (GATES.find((g) => g.day === s.day && g.beat === beat() && !passed.has(`${g.day}.${g.beat}`)) ?? null));
  const gateNext = () => GATES.find((g) => (g.day > s.day || (g.day === s.day && g.beat > beat())) && !passed.has(`${g.day}.${g.beat}`)) ?? null;
  // The current season's need at its last beat (current), and the first unpaid need after that (next).
  const seasonGates = (): { current: Need | null; next: Need | null } => {
    const r = s.seasons[s.seasons.length - 1];
    if (!r || r.endedAt) return { current: null, next: null };
    const needOf = (stage: number) => (r.paid.includes(stage) ? null : seasonNeed(r.slot, stage, r.helm === 1, (g) => cap(l, g, s.day)));
    const atGate = r.beats + 1 === tuning().stageBeats;
    let next: Need | null = null;
    for (let st = atGate ? r.stage + 1 : r.stage; st <= 3 && !next; st++) next = needOf(st);
    return { current: atGate ? needOf(r.stage) : null, next };
  };
  const gates = () => (s.finished ? seasonGates() : { current: gateHere()?.need ?? null, next: gateNext()?.need ?? null });

  const startSeason = (at: Date) => {
    const n = s.seasons.length + 1;
    s.seasons.push({ n, ...seasonSlot(n), startedAt: at, stage: 1, beats: 0, paid: [], endedAt: null, helm: null, branch: null, name: null });
  };
  const endSeason = (r: SeasonRun, at: Date) => {
    r.endedAt = at;
    const gift = ENDING_GIFTS[r.slot];
    if (gift.branch === null || gift.branch === r.branch) s.newcomers += gift.newcomers;
    if (gift.rare) rare(`season-${r.n}`, "reward", at, `season:${r.n}`);
  };
  // One season beat: the stage's need is paid as its last beat plays.
  const seasonBeat = (r: SeasonRun, at: Date) => {
    if (r.beats + 1 === tuning().stageBeats && !r.paid.includes(r.stage)) {
      const need = seasonNeed(r.slot, r.stage, r.helm === 1, (g) => cap(l, g, s.day));
      if (need) settle(l, need, s.day, at, `season:${r.n}.${r.stage}`);
      r.paid.push(r.stage);
    }
    r.beats++;
    if (r.beats === tuning().stageBeats) {
      if (r.stage === 3) endSeason(r, at);
      else {
        r.stage++;
        r.beats = 0;
      }
    }
  };
  // Starts the next season once its moment has come (4.0, 1). Called before every item and at `now`.
  const seasonTick = (at: Date) => {
    const r = s.seasons[s.seasons.length - 1];
    if (!r || !r.endedAt) return;
    const start = nextSeasonStart(r.startedAt, r.endedAt, zone(r.endedAt));
    if (at.getTime() < start.getTime()) return;
    startSeason(start);
    playWaiting(start);
  };
  // A season answer: only for the current season, only the first answer of each kind.
  const seasonChoice = (n: number, kind: string, value: string, at: Date) => {
    const r = s.seasons[s.seasons.length - 1];
    if (!r || r.n !== n) return;
    const e = eventOf(r.slot);
    if (kind === "helm") {
      const i = STORY.seasons.helm.findIndex((h) => h.choice === value);
      if (r.helm === null && i >= 0) r.helm = i;
    } else if (kind === "branch") {
      const c = choiceStage(e);
      const i = branchOptions(e).indexOf(value);
      if (c !== null && r.stage >= c && r.branch === null && !r.endedAt && i >= 0) {
        r.branch = i;
        playWaiting(at);
      }
    } else if (NAMED[r.slot] && r.endedAt && r.name === null && validName(value)) r.name = value;
  };

  // One story beat: its gate's goods are paid as it plays.
  const playBeat = (at: Date) => {
    const g = gateHere();
    if (g) {
      settle(l, g.need, s.day, at, `gate:${g.day}.${g.beat}`);
      passed.add(`${g.day}.${g.beat}`);
    }
    s.beats++;
    if (s.beats === beatsPerDay(s.day)) {
      for (const c of STORY.days[s.day - 1].clues) {
        s.found.push({ n: c.n, at });
        const chest = STORY.clues[c.n - 1].chest;
        if (chest !== null) s.chests.push({ chest, clue: c.n, markedAt: at, openedAt: null, openedBy: null, contents: [] });
      }
      if (s.day === unlockDay("festival")) festival("day73", at);
      if (s.day === LAST_DAY) {
        s.finished = true;
        startSeason(at);
      } else {
        s.day++;
        s.beats = 0;
        s.opened.push({ day: s.day, at });
      }
    }
  };

  // The step the owner takes next, and its price: the current day's next beat, or after Day 180 the current season's
  // next beat. Null between seasons and while a season waits on its crew's choice.
  const nextStep = (): { key: string; price: number } | null => {
    if (!s.finished) return { key: `d${s.day}.${beat()}`, price: STORY.days[s.day - 1].prices[beat() - 1] };
    const r = s.seasons[s.seasons.length - 1];
    if (!r || r.endedAt) return null;
    const c = choiceStage(eventOf(r.slot));
    if (c !== null && r.stage === c + 1 && r.branch === null) return null;
    const b = r.beats + 1;
    return { key: `s${r.n}.${r.stage}.${b}`, price: seasonPrice(b) };
  };
  // A step event plays the next beat, whatever key it was taken as, and pays its stored price. Stars and goods were
  // checked when it was taken (engine/deals.ts takeStep); replay never undoes it. With no next beat it waits.
  const takeStep = (step: { id: string; price: number }, at: Date) => {
    if (!nextStep()) {
      waiting.push(step);
      return;
    }
    if (!s.finished) playBeat(at);
    else seasonBeat(s.seasons[s.seasons.length - 1], at);
    s.purse -= step.price;
    s.moved.push({ id: step.id, at });
  };
  // Plays the waiting step events, oldest first, while a next beat exists.
  const playWaiting = (at: Date) => {
    while (waiting.length > 0 && nextStep()) takeStep(waiting.shift()!, at);
  };
  // The player's steps (play only): every next step whose price the purse covers and whose goods are there.
  let due = null as Date | null;
  const playNow = (at: Date) => {
    for (let next = nextStep(); next && s.purse >= next.price; next = nextStep()) {
      const r = s.seasons[s.seasons.length - 1];
      const need = s.finished
        ? r.beats + 1 === tuning().stageBeats && !r.paid.includes(r.stage) ? seasonNeed(r.slot, r.stage, r.helm === 1, (g) => cap(l, g, s.day)) : null
        : (gateHere()?.need ?? null);
      if (need && !payable(l, need)) return;
      takeStep({ id: play!.took(next.key, next.price, at), price: next.price }, at);
    }
  };

  const ensureJobs = (key: string) => {
    const roster = settlersOn(s.day);
    const id = `${key}|${s.day >= tuning().life.settlers.from ? roster.join(",") : ""}|${JSON.stringify(moves.get(key) ?? {})}`;
    if (jobsFor === id) return;
    jobsFor = id;
    s.jobs = s.day >= tuning().life.settlers.from ? pickJobs(l, roster, gates(), s.day, moves.get(key) ?? {}) : {};
  };

  // Each midnight passed is settled at that midnight, never at the time it is computed, so the same events always
  // give the same story. Midnights are settled zone by zone: up to a zone change in the old zone, and a day the new
  // zone has already reached at the change counts from the change (a move east); a day key that goes back settles
  // nothing. So a zone change never alters the past.
  let settled = -Infinity;
  const settleTo = (key: string, stamp: (day: string) => Date) => {
    if (dayGap(today!, key) > 0) s.jobsBefore = Object.fromEntries(Object.entries(s.jobs).map(([settler, job]) => [settler, job.name]));
    for (let gap = dayGap(today!, key); gap > 0; gap--) {
      const ended = today!;
      today = new Date(Date.parse(ended) + 86_400_000).toISOString().slice(0, 10);
      midnight(l, s.day, ended, worked, stamp(today));
      worked = false;
    }
  };
  const toDay = (at: Date) => {
    if (today === null) today = dk(at);
    for (const z of t.zones) {
      const u = Date.parse(z.until);
      if (u <= settled || u > at.getTime()) continue;
      settleTo(dayKey(new Date(u - 1), z.zone), (day) => startOfDay(day, z.zone));
      settleTo(dk(new Date(u)), () => new Date(u));
    }
    const tz = zone(at);
    settleTo(dayKey(at, tz), (day) => startOfDay(day, tz));
    settled = Math.max(settled, at.getTime());
  };

  const scholar = () => s.jobs.Elias?.name === "Scholar";
  const apply = (finds: Find[], at: Date, cause: string) => {
    for (const f of finds) {
      if ("treat" in f) s.treats += f.treat;
      else {
        add(l, f.good, f.amount, s.day, at, cause);
        if (f.good === "seaGlass") s.glass.add(glassColour(cause));
      }
    }
  };
  // One rare find, seeded from `seed` and `salt`.
  const rare = (seed: string, salt: string, at: Date, cause: string) => {
    const good = pickRare(seeded(seed, salt), scholar());
    add(l, good, 1, s.day, at, cause);
    if (good === "seaGlass") s.glass.add(glassColour(cause));
  };
  // A side quest done in time: its reward, and its track's level progress (double after a festival).
  const finishQuest = (id: string, at: Date) => {
    const q = s.quests.get(id);
    if (!q || q.state !== "open" || at.getTime() > Date.parse(q.meta.until)) return;
    q.state = "done";
    q.endedAt = at;
    q.endDay = s.day;
    const cause = `quest:${id}`;
    const r = q.meta.reward;
    for (const g of r.goods) add(l, g.good, g.amount, s.day, at, cause);
    if (r.rare) rare(id, "golden", at, cause);
    if (r.chest) {
      apply(chestContents(0, id, s.day, false, scholar()), at, cause);
      s.shells.add(shellFrom(cause));
    }
    if (r.level) {
      const twice = s.bonus.delete(r.level);
      s.points[r.level] = (s.points[r.level] ?? 0) + (twice ? 2 : 1);
    }
  };
  const endQuest = (id: string, state: "missed" | "dropped", at: Date) => {
    const q = s.quests.get(id);
    if (!q || q.state !== "open") return;
    q.state = state;
    q.endedAt = at;
    q.endDay = s.day;
  };
  // A festival: a chest opens at once, and a shell comes with it.
  const festival = (id: string, at: Date) => {
    s.festivals.push({ id, at });
    apply(chestContents(0, id, s.day, false, scholar()), at, `festival:${id}`);
    s.shells.add(shellFrom(`festival:${id}`));
    s.bonus = new Set(TRACKS);
  };
  // Records `n0` onwards of the ledger's new units as made, by a settler or (null) the player's project.
  const madeSince = (n0: number, at: Date, settler: string | null, project: string | null) => {
    for (const e of l.entries.slice(n0)) if (e.amount > 0) s.made.push({ at, good: e.good, amount: e.amount, settler, project });
  };

  type Item = { at: Date; id: string; run: () => void };
  const items: Item[] = [
    ...t.work.map((w) => ({
      at: w.at,
      id: w.id,
      run: () => {
        if (s.opened.length === 0) s.opened.push({ day: 1, at: w.at });
        worked = true;
        const key = dk(w.at);
        const n0 = l.entries.length;
        playerShares(l, w.size, w.habit, gates(), s.day, w.at, w.id);
        madeSince(n0, w.at, null, w.project);
        if (w.size === "small" && !s.combOpen.has(key)) s.combOpen.set(key, w.id);
        if (s.day >= tuning().life.settlers.from) {
          ensureJobs(key);
          healerRestart(l, s.day, s.jobs);
          if (!l.stopped) {
            for (const [settler, job] of Object.entries(s.jobs)) {
              const n1 = l.entries.length;
              settlerShares(l, settler, job, s.day, w.at, w.id);
              madeSince(n1, w.at, settler, null);
            }
            const run = s.seasons[s.seasons.length - 1];
            if (run && run.helm === 0) {
              const n1 = l.entries.length;
              settlerShares(l, VISITOR, visitorJob(run.n), s.day, w.at, w.id);
              madeSince(n1, w.at, VISITOR, null);
            }
            if (Object.values(s.jobs).some((job) => job.name === "Fisher")) s.fish.add(fishFrom(w.id));
          }
          healerRestart(l, s.day, s.jobs);
        }
        const found = rollWork(w.id, w.size, s.day, scholar());
        if (found) apply([found], w.at, `roll:${w.id}`);
        if (w.size !== "small") {
          const n = (heavy.get(key) ?? 0) + 1;
          heavy.set(key, n);
          if (n >= tuning().bigDayTasks) s.bigDays.add(key);
        }
        const waiting = s.chests.find((c) => c.openedAt === null);
        if (waiting && (w.size === "big" || (w.size === "medium" && ++mediums === 2))) {
          mediums = 0;
          waiting.openedAt = w.at;
          waiting.openedBy = w.id;
          waiting.contents = chestContents(waiting.chest, w.id, s.day, s.bigDays.has(key), scholar());
          apply(waiting.contents, w.at, `chest:${waiting.chest}`);
          s.shells.add(shellFrom(`chest:${waiting.chest}`));
        }
        s.purse += STORY.sizes[w.size].stars;
        if (play && w.at.getTime() > play.after && w.at.getTime() <= play.until) due = new Date(w.at.getTime() + 1);
      },
    })),
    ...t.deals.map((d) => ({
      at: d.at,
      id: d.id,
      run: () => {
        take(l, d.paid, d.at, `spend:${d.id}`);
        for (const g of d.got) add(l, g.good, g.amount, s.day, d.at, `got:${d.id}`);
        if (d.kind === "crafted" && !l.crafted.includes(d.item)) l.crafted.push(d.item);
        if (d.got.some((g) => g.good === "seaGlass")) s.glass.add(glassColour(`got:${d.id}`));
        if (d.kind === "built") s.placed.push({ id: d.id, item: d.item, ...d.place! });
        if (d.kind === "bought") s.bought.push(d.item);
        if (d.kind === "festival") festival(d.id, d.at);
        if (d.kind === "sold" && d.item.startsWith("contract:")) finishQuest(d.item.slice(9), d.at);
      },
    })),
    ...t.quests.flatMap((q) => {
      const until = new Date(q.quest.until);
      const keys = q.quest.tasks.map((x) => `${x.source}\u0000${x.taskId}`);
      const doneAt = keys.length > 0 && keys.every((k) => t.taskDone[k]) ? new Date(Math.max(q.at.getTime(), ...keys.map((k) => t.taskDone[k].getTime()))) : null;
      return [
        { at: q.at, id: q.id, run: () => void s.quests.set(q.id, { id: q.id, at: q.at, meta: q.quest, state: "open", endedAt: null, endDay: null }) },
        ...(doneAt && doneAt <= until ? [{ at: doneAt, id: `${q.id}:done`, run: () => finishQuest(q.id, doneAt) }] : []),
        ...(until <= now ? [{ at: until, id: `${q.id}:until`, run: () => endQuest(q.id, "missed", until) }] : []),
      ];
    }),
    // Keyed after the quest's own id, so a drop at the very moment of posting still finds the quest.
    ...t.drops.map((d) => ({ at: d.at, id: `${d.quest}:drop:${d.id}`, run: () => endQuest(d.quest, "dropped", d.at) })),
    ...t.solved.map((x) => ({
      at: x.at,
      id: x.id,
      run: () => {
        if (s.solved.includes(x.trial)) return;
        s.solved.push(x.trial);
        rare(x.id, "solve", x.at, `solve:${x.id}`);
      },
    })),
    ...t.choices.map((c) => ({
      at: c.at,
      id: c.id,
      run: () => {
        const m = SEASON_KEY.exec(c.key);
        if (m) {
          seasonChoice(Number(m[1]), m[2], c.value, c.at);
          return;
        }
        // A choice counts only while the story is on its day, and only its first answer.
        const ch = CHOICES.find((x) => x.key === c.key);
        if (ch && ch.day === s.day && s.opened.length > 0 && !(c.key in s.answers)) s.answers[c.key] = c.value;
      },
    })),
    ...t.puzzles.map((p) => ({
      at: p.at,
      id: p.id,
      run: () => {
        const key = dk(p.at);
        if (!s.combOpen.has(key)) s.combOpen.set(key, p.id);
        // The day's first finished puzzle gives the companion its treat.
        if (!s.treatDays.has(key)) {
          s.treatDays.add(key);
          s.treats++;
        }
      },
    })),
    ...t.visits.map((v) => ({
      at: v.at,
      id: v.id,
      run: () => {
        const six = s.seasons.find((r) => r.slot === 6 && r.endedAt !== null);
        const year = six ? lightsYear(six.endedAt!, zone(v.at), dk(v.at)) : null;
        if (year !== null && !s.lights.some((x) => x.year === year)) s.lights.push({ year, at: v.at });
        if (v.gap === null || v.gap < 2) return;
        const find = awayFind(v.id, s.day, scholar());
        apply([find], v.at, `away:${v.id}`);
        s.away = { id: v.id, at: v.at, gap: v.gap, find };
      },
    })),
    ...t.steps.map((x) => ({
      at: x.at,
      id: x.id,
      run: () => takeStep(x, x.at),
    })),
    ...t.furnished.map((f) => ({ at: f.at, id: f.id, run: () => void s.furnished.push({ id: f.id, piece: f.piece, x: f.x, z: f.z, turn: f.turn }) })),
    ...t.combs.map((c) => ({
      at: c.at,
      id: c.id,
      run: () => {
        const key = dk(c.at);
        if (s.combed.has(key)) return;
        s.combed.add(key);
        if (c.pick === "shell") s.shells.add(c.name);
        else if (c.pick === "seaGlass") {
          add(l, "seaGlass", 1, s.day, c.at, `comb:${c.id}`);
          s.glass.add(c.name);
        } else s.treats++;
      },
    })),
    ...t.moves.map((m) => ({
      at: m.at,
      id: m.id,
      run: () => {
        const key = dk(m.at);
        moves.set(key, { ...moves.get(key), [m.settler]: m.job });
      },
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  for (const item of items) {
    if (due && item.at.getTime() >= due.getTime()) {
      playNow(due);
      due = null;
    }
    toDay(item.at);
    seasonTick(item.at);
    item.run();
  }
  if (due) playNow(due);
  if (today !== null) toDay(now);
  seasonTick(now);
  s.next = nextStep();
  if (s.day >= tuning().life.settlers.from && today !== null) ensureJobs(today);
  return s;
}

// Everything the app shows about the story and the island's goods.
// `missing`: goods the step still needs. `afford`: the purse covers the price and nothing is missing.
export type Step = { key: string; text: string; price: number; missing: Amount[]; afford: boolean };

export type StoryView = {
  day: number;
  act: number;
  actTitle: string;
  title: string;
  beatsPerDay: number;
  beatsDone: number;
  // The beat the story is waiting on, and what it still needs (the side that shares can fill).
  gate: { beat: number; need: Need; missing: Amount[] } | null;
  // Stars to spend; below zero when work a step was paid with was undone.
  purse: number;
  // The step to take next (a story beat or a season beat); null between seasons or while a choice is waited on.
  step: Step | null;
  // The next gate ahead in the script: where shares go once the current gate (if any) is paid.
  nextGate: { day: number; beat: number; need: Need } | null;
  finished: boolean;
  levels: Level[];
  unlocks: UnlockRow[];
  goods: Record<Good, number>;
  caps: Partial<Record<Good, number>>;
  stopped: boolean;
  settlers: { name: string; job: string | null; before: string | null }[];
  // What the colony uses tonight, for the stores that are open.
  use: Amount[];
  crafted: string[];
  opened: { day: number; at: string }[];
  entries: Entry[];
  moved: { id: string; at: Date }[];
  clues: { n: number; day: number; text: string; at: string }[];
  chests: { chest: number; clue: number; opened: boolean }[];
  treats: number;
  choices: ChoiceState[];
  islandName: string | null;
  companionName: string | null;
  allies: AllyState[];
  placed: { id: string; item: string; x: number; z: number; turn: number }[];
  festival: { last: string | null; next: string | null; open: boolean };
  market: { today: string; sunday: boolean; open: boolean; square: boolean; week: string; prices: Record<SellGood, number>; floating: (FloatingItem & { bought: boolean })[] };
  haul: Haul | null;
  beachcomb: { after: string; options: CombOption[] } | null;
  collections: CollectionView[];
  furnished: { id: string; piece: string; x: number; z: number; turn: number }[];
  // The furniture set's five pieces, once it is made.
  furniture: { piece: Piece; label: string; placed: boolean }[];
  // The day's first finished puzzle has given the companion its treat.
  treatToday: boolean;
  // Where side quests are posted today: null before the bottle quests.
  questPlace: QuestPlace | null;
  // Every side quest, newest posted first.
  quests: QuestView[];
  // Ally quests missed or let go 2 or more character days ago and not echoed yet, oldest ended first.
  echoDue: { of: string; giver: string; tasks: number; hours: number; level: Track }[];
  // The next part of each chain whose last part is done.
  chainDue: { chain: string; giver: string; part: number }[];
  solved: string[];
  silas: { level: number; cracked: boolean } | null;
  // Today's coming-back visit and its "while you were away" find; null on any other day.
  away: { id: string; gap: number; find: Find } | null;
  // The current Keeper season; null before Day 180 is finished.
  season: SeasonView | null;
  // Seasons whose event has ended, oldest first.
  seasons: SeasonDone[];
  newcomers: number;
  // Today's festival of lights year (null on any other day), and every year given.
  lights: { today: number | null; years: number[] };
  // Goods made from this Monday 00:00 (owner-local) to now.
  weekHaul: Haul;
};

export type QuestView = {
  id: string;
  postedAt: string;
  giver: string;
  place: QuestPlace;
  kind: QuestMeta["kind"];
  text: string;
  tasks: (QuestMeta["tasks"][number] & { done: boolean })[];
  deliver: Amount | null;
  coins: number;
  until: string;
  reward: QuestMeta["reward"];
  chain: QuestMeta["chain"];
  echoOf: string | null;
  state: "open" | "done" | "missed" | "dropped";
  endedAt: string | null;
  // endedAt's owner-local day is today.
  endedToday: boolean;
  hoursLeft: number;
};

export function view(s: StoryState): StoryView {
  const d = STORY.days[s.day - 1];
  const a = STORY.acts[d.act - 1];
  const g = s.finished ? null : (d.gates.find((x) => x.beat === s.beats + 1 && !s.passed.has(`${s.day}.${x.beat}`)) ?? null);
  const waiting = g && !payable(s.ledger, g.need) ? g : null;
  const choices = choiceStates(s.day, s.answers, s.companion);
  const tz = s.timeZone;
  const today = dayKey(s.now, tz);
  const week = weekOf(today);
  const allies = ALLIES.map((a) => allyState(a, s.day, levelFor(s.points[a] ?? 0)));
  const quests = [...s.quests.values()];
  const echoed = new Set(quests.flatMap((q) => (q.meta.echoOf ? [q.meta.echoOf] : [])));
  const parts = new Set(quests.flatMap((q) => (q.meta.chain ? [`${q.meta.chain.id}#${q.meta.chain.part}`] : [])));
  const last = s.festivals.length > 0 ? s.festivals[s.festivals.length - 1].at : null;
  const next = last ? addDays(dayKey(last, tz), tuning().festival.everyDays) : null;
  const sunday = weekday(today) === 0;
  const marketOpen = sunday && s.day >= (unlockDay("marketDay") as number);
  const after = s.combOpen.get(today);
  const missing = (side: Amount[]) => side.filter((x) => s.ledger.stock[x.good] < x.amount).map((x) => ({ good: x.good, amount: x.amount - s.ledger.stock[x.good] }));
  return {
    day: s.day,
    act: a.n,
    actTitle: a.title,
    title: d.title,
    beatsPerDay: a.beatsPerDay,
    beatsDone: s.beats,
    gate: waiting ? { beat: waiting.beat, need: waiting.need, missing: missing(waiting.need.all) } : null,
    purse: s.purse,
    step: stepOf(s, waiting ? missing(waiting.need.all) : [], missing),
    nextGate: s.finished ? null : (GATES.find((x) => x.day > s.day || (x.day === s.day && x.beat > s.beats + 1)) ?? null),
    finished: s.finished,
    levels: STORY.levels.filter((x) => x.day <= s.day),
    unlocks: STORY.unlocks.filter((u) => u.day === "setup" || u.day <= s.day),
    goods: s.ledger.stock,
    caps: Object.fromEntries(GOODS.flatMap((x) => {
      const c = cap(s.ledger, x, s.day);
      return c === null ? [] : [[x, c]];
    })),
    stopped: s.ledger.stopped && s.day >= tuning().life.settlers.from,
    settlers: settlersOn(s.day).map((name) => ({ name, job: s.jobs[name]?.name ?? null, before: s.jobsBefore[name] ?? null })),
    use: dailyUse(s.day).filter((u) => started(u.good, s.day) && u.amount > 0),
    crafted: s.ledger.crafted,
    opened: s.opened.map((o) => ({ day: o.day, at: o.at.toISOString() })),
    entries: s.ledger.entries,
    moved: s.moved,
    clues: s.found.map((f) => ({ n: f.n, day: STORY.clues[f.n - 1].day, text: STORY.clues[f.n - 1].text, at: f.at.toISOString() })),
    chests: s.chests.map((c) => ({ chest: c.chest, clue: c.clue, opened: c.openedAt !== null })),
    treats: s.treats,
    choices,
    islandName: choices.find((c) => c.key === "island")?.value ?? null,
    companionName: choices.find((c) => c.key === "companion")?.value ?? null,
    allies,
    placed: s.placed,
    festival: { last: last ? last.toISOString() : null, next, open: next !== null && today >= next },
    market: {
      today,
      sunday,
      open: marketOpen,
      square: s.day >= (unlockDay("marketSquare") as number),
      week,
      prices: weekPrices(week),
      floating: floatingItems(week).map((f) => ({ ...f, bought: s.bought.includes(`${week}#${f.index}`) })),
    },
    haul: marketOpen ? haul(s.made, startOfDay(addDays(week, -6), tz), s.now) : null,
    beachcomb: after && !s.combed.has(today) ? { after, options: combOptions(after) } : null,
    collections: collectionViews({ Shells: [...s.shells], Fish: [...s.fish], "Sea glass colors": [...s.glass], Constellations: constellationsOn(s.day, s.finished), "Ally keepsakes": keepsakesFor(allies) }),
    furnished: s.furnished,
    furniture: s.ledger.crafted.includes("Furniture set") ? FURNITURE.map((f) => ({ piece: f.key, label: f.label, placed: s.furnished.some((x) => x.piece === f.key) })) : [],
    treatToday: s.treatDays.has(today),
    questPlace: s.day < (unlockDay("bottleQuests") as number) ? null : placeOn(s.day),
    quests: [...quests]
      .sort((x, y) => y.at.getTime() - x.at.getTime() || (x.id < y.id ? 1 : -1))
      .map((q) => ({
        id: q.id,
        postedAt: q.at.toISOString(),
        giver: q.meta.giver,
        place: q.meta.place,
        kind: q.meta.kind,
        text: q.meta.text,
        tasks: q.meta.tasks.map((x) => ({ ...x, done: !!s.taskDone[`${x.source}\u0000${x.taskId}`] })),
        deliver: q.meta.deliver,
        coins: q.meta.coins,
        until: q.meta.until,
        reward: q.meta.reward,
        chain: q.meta.chain,
        echoOf: q.meta.echoOf,
        state: q.state,
        endedAt: q.endedAt ? q.endedAt.toISOString() : null,
        endedToday: q.endedAt !== null && dayKey(q.endedAt, tz) === today,
        hoursLeft: q.state === "open" ? Math.max(0, Math.ceil((Date.parse(q.meta.until) - s.now.getTime()) / 3_600_000)) : 0,
      })),
    echoDue: quests
      .filter((q) => (q.state === "missed" || q.state === "dropped") && (ALLIES as readonly string[]).includes(q.meta.reward.level ?? "") && s.day >= q.endDay! + 2 && !echoed.has(q.id))
      .sort((x, y) => x.endedAt!.getTime() - y.endedAt!.getTime() || (x.id < y.id ? -1 : 1))
      .map((q) => ({ of: q.id, giver: q.meta.giver, tasks: q.meta.tasks.length, hours: (Date.parse(q.meta.until) - q.at.getTime()) / 3_600_000, level: q.meta.reward.level as Track })),
    chainDue: quests
      .filter((q) => q.meta.chain && q.state === "done" && q.meta.chain.part < 3 && !parts.has(`${q.meta.chain.id}#${q.meta.chain.part + 1}`))
      .map((q) => ({ chain: q.meta.chain!.id, giver: q.meta.giver, part: q.meta.chain!.part + 1 })),
    solved: s.solved,
    silas: silasBar(s.day, s.points.Silas ?? 0),
    away: s.away && dayKey(s.away.at, tz) === today ? { id: s.away.id, gap: s.away.gap, find: s.away.find } : null,
    season: s.seasons.length > 0 ? seasonView(s.seasons[s.seasons.length - 1], s, missing) : null,
    seasons: s.seasons
      .filter((r) => r.endedAt !== null)
      .map((r) => {
        const e = eventOf(r.slot);
        const say = (text: string) => clean(text, s.companion);
        return {
          n: r.n,
          title: say(e.title),
          round: r.round,
          variation: r.round === 0 ? null : STORY.seasons.repeats[r.slot - 1].variation,
          ending: say(e.ending),
          reward: say(e.reward),
          helm: r.helm === null ? null : STORY.seasons.helm[r.helm].choice,
          branch: r.branch === null ? null : branchOptions(e)[r.branch],
          name: NAMED[r.slot] ? (r.name ?? NAMED[r.slot].fallback) : null,
          endedAt: r.endedAt!.toISOString(),
        };
      }),
    newcomers: s.newcomers,
    lights: { today: s.lights.find((x) => dayKey(x.at, tz) === today)?.year ?? null, years: s.lights.map((x) => x.year) },
    weekHaul: haul(s.made, startOfDay(mondayOf(today), tz), s.now),
  };
}

function stepOf(s: StoryState, gateMissing: Amount[], missing: (side: Amount[]) => Amount[]): Step | null {
  if (!s.next) return null;
  const { key, price } = s.next;
  let text: string;
  let short: Amount[];
  if (!s.finished) {
    text = clean(STORY.days[s.day - 1].beats[s.beats], s.companion);
    short = gateMissing;
  } else {
    const sv = seasonView(s.seasons[s.seasons.length - 1], s, missing);
    text = sv.step ?? "";
    short = sv.gate?.missing ?? [];
  }
  return { key, text, price, missing: short, afford: s.purse >= price && short.length === 0 };
}

function seasonView(r: SeasonRun, s: StoryState, missing: (side: Amount[]) => Amount[]): SeasonView {
  const e = eventOf(r.slot);
  const say = (text: string) => clean(text, s.companion);
  const { stageBeats, groupBeats } = tuning();
  const ended = r.endedAt !== null;
  const st = e.stages[r.stage - 1];
  const c = choiceStage(e);
  const waitingOnChoice = !ended && c !== null && r.stage === c + 1 && r.branch === null;
  const need = ended || r.paid.includes(r.stage) ? null : seasonNeed(r.slot, r.stage, r.helm === 1, (g) => cap(s.ledger, g, s.day));
  const beatsDone = ended ? stageBeats : r.beats;
  const group = Math.min(4, Math.floor(beatsDone / groupBeats));
  return {
    n: r.n,
    slot: r.slot,
    round: r.round,
    title: say(e.title),
    variation: r.round === 0 ? null : STORY.seasons.repeats[r.slot - 1].variation,
    ship: shipOf(r.n),
    startedAt: r.startedAt.toISOString(),
    stage: r.stage,
    stageTitle: say(st.title),
    stageBeats,
    group: group + 1,
    groupBeatsDone: beatsDone - group * groupBeats,
    beatsDone,
    opening: say(ended ? e.ending : r.stage === 1 ? e.scene : e.stages[r.stage - 2].cliffhanger!),
    step: ended || waitingOnChoice ? null : upper(say(groupsOf(st, r.branch)[group])),
    cliffhanger: ended || !st.cliffhanger ? null : say(st.cliffhanger),
    need,
    gate: need && r.beats === stageBeats - 1 ? { need, missing: missing(need.all) } : null,
    waitingOnChoice,
    helm: r.helm === null ? null : STORY.seasons.helm[r.helm],
    bonus: r.helm === null ? null : HELM_BONUS[r.helm],
    visitor: r.helm === 0 ? { job: visitorJob(r.n).name } : null,
    ended,
    ending: ended ? say(e.ending) : null,
    reward: ended ? say(e.reward) : null,
    nextStart: ended ? dayKey(nextSeasonStart(r.startedAt, r.endedAt!, s.timeZone), s.timeZone) : null,
    choices: seasonChoices(r),
  };
}

// The timeline from the database: every piece of work, deal, settler move, choice, beachcomb and finished puzzle, up to `until` (default: all).
export async function loadTimeline(db: Db, until?: Date): Promise<Timeline> {
  const settings = await getSettings(db);
  const before = (at: Date) => !until || at.getTime() < until.getTime();
  const rows = await db
    .select({ id: events.id, type: events.type, project: events.project, occurredAt: events.occurredAt, source: events.source, meta: events.meta })
    .from(events)
    .where(notInArray(events.type, ["task_opened", "task_dropped", "task_sized", "metric", "milestone"]));
  // Work counts at the size stamped on it when it arrived (engine/events.ts stampSizes), so a later change to sizes
  // never rewrites the past.
  const sizeOf = (meta: Record<string, unknown>): Size | null => (meta.size === "small" || meta.size === "medium" || meta.size === "big" ? meta.size : null);

  const work: Work[] = [];
  const moves: Move[] = [];
  const choices: ChoiceMade[] = [];
  const deals: Deal[] = [];
  const combs: Comb[] = [];
  const furnished: Furnish[] = [];
  const quests: Posted[] = [];
  const drops: Timeline["drops"] = [];
  const solved: Timeline["solved"] = [];
  const visits: Timeline["visits"] = [];
  const steps: Timeline["steps"] = [];
  const taskDone: Record<string, Date> = {};
  const counted = new Set<string>();
  for (const e of [...rows].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime() || (a.id < b.id ? -1 : 1))) {
    if (!before(e.occurredAt)) continue;
    const meta = e.meta ?? {};
    if (e.type === "task_done") {
      // A task counts once: only its first task_done, even if it is reopened and done again.
      const key = `${e.source}\u0000${String(meta.taskId)}`;
      if (counted.has(key)) continue;
      counted.add(key);
      taskDone[key] = e.occurredAt;
      const size = sizeOf(meta);
      if (size) work.push({ id: e.id, at: e.occurredAt, size, project: e.project, habit: false });
    } else if (e.type === "habit_done") {
      const size = sizeOf(meta);
      if (size) work.push({ id: e.id, at: e.occurredAt, size, project: null, habit: true });
    } else if (e.type === "choice_made") {
      choices.push({ id: e.id, at: e.occurredAt, key: String(meta.key), value: String(meta.value) });
    } else if (e.type === "settler_moved") {
      moves.push({ id: e.id, at: e.occurredAt, settler: String(meta.settler), job: String(meta.job) });
    } else if (e.type === "crafted" || e.type === "built" || e.type === "sold" || e.type === "bought" || e.type === "festival_held") {
      const m = meta as any;
      const deal = { id: e.id, at: e.occurredAt };
      if (e.type === "crafted") deals.push({ ...deal, kind: "crafted", item: m.item, paid: m.paid, got: [], place: null });
      else if (e.type === "built") deals.push({ ...deal, kind: "built", item: m.item, paid: m.paid, got: [], place: { x: m.x, z: m.z, turn: m.turn } });
      else if (e.type === "sold") deals.push({ ...deal, kind: "sold", item: m.where, paid: [{ good: m.good, amount: m.amount }], got: [{ good: "coins", amount: m.coins }], place: null });
      else if (e.type === "bought") deals.push({ ...deal, kind: "bought", item: `${m.week}#${m.index}`, paid: m.paid, got: [{ good: m.good, amount: 1 }], place: null });
      else deals.push({ ...deal, kind: "festival", item: "festival", paid: m.paid, got: [], place: null });
    } else if (e.type === "beachcombed") {
      combs.push({ id: e.id, at: e.occurredAt, after: String(meta.after), pick: meta.pick as CombPick, name: String(meta.name) });
    } else if (e.type === "side_quest_posted") {
      quests.push({ id: e.id, at: e.occurredAt, quest: meta as QuestMeta });
    } else if (e.type === "side_quest_dropped") {
      drops.push({ id: e.id, at: e.occurredAt, quest: String(meta.quest) });
    } else if (e.type === "trial_solved") {
      solved.push({ id: e.id, at: e.occurredAt, trial: String(meta.trial) });
    } else if (e.type === "world_visited") {
      visits.push({ id: e.id, at: e.occurredAt, gap: (meta.gap as number | null) ?? null });
    } else if (e.type === "puzzles_done") {
      work.push({ id: e.id, at: e.occurredAt, size: "medium", project: null, habit: false });
    } else if (e.type === "step_taken") {
      steps.push({ id: e.id, at: e.occurredAt, key: String(meta.key), price: Number(meta.price) });
    } else if (e.type === "furnished") {
      furnished.push({ id: e.id, at: e.occurredAt, piece: String(meta.piece), x: Number(meta.x), z: Number(meta.z), turn: Number(meta.turn) });
    } else {
      const size = sizeOf(meta);
      if (size) work.push({ id: e.id, at: e.occurredAt, size, project: e.project, habit: false });
    }
  }
  const puzzles = (await db.select({ id: attempts.id, at: attempts.finishedAt }).from(attempts).where(isNotNull(attempts.finishedAt)))
    .flatMap((r) => (r.at && before(r.at) ? [{ id: r.id, at: r.at }] : []));
  return { work, deals, moves, choices, combs, puzzles, furnished, quests, drops, solved, visits, steps, taskDone, timeZone: settings.timeZone, zones: settings.timeZones, companion: settings.companionType };
}

// The story and goods as they stand at `now`, from everything stored before `until` (default: everything).
export async function getStory(db: Db, now = new Date(), until?: Date): Promise<StoryView> {
  return view(simulate(await loadTimeline(db, until), until && until < now ? until : now));
}
