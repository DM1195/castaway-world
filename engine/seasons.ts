// The Keeper seasons after Day 180 (docs/story/07b-keeper-seasons.md), as pure rules. engine/progress.ts runs them
// inside simulate, on read, from the same events as the story.
import { forCompanion, type ChoiceState, type CompanionType } from "./choices";
import { JOBS, type Job } from "./goods";
import { addDays } from "./life";
import { seeded } from "./random";
import { STORY, tuning } from "./story";
import type { Good, Need, Season, SeasonStage } from "./story/types";
import { dayKey, startOfDay } from "./time";

// One season as simulate runs it.
export type SeasonRun = {
  n: number;
  // Which of 07b's events (1 to 8) this season plays, and 0 the first time through, 1 the first repeat.
  slot: number;
  round: number;
  startedAt: Date;
  // 1 to 3. Stays 3 once the event has ended.
  stage: number;
  // Beats done in the current stage, 0 to stageBeats.
  beats: number;
  // Stages whose need has been paid.
  paid: number[];
  // When stage 3's last beat played.
  endedAt: Date | null;
  // Index into STORY.seasons.helm; index into the branch options; the name given.
  helm: number | null;
  branch: number | null;
  name: string | null;
};

export type SeasonView = {
  n: number;
  slot: number;
  round: number;
  title: string;
  // The repeat table's variation, from the first repeat on.
  variation: string | null;
  ship: string;
  startedAt: string;
  stage: number;
  stageTitle: string;
  stageBeats: number;
  // The current group, 1 to 5, and the beats done in it, 0 to 8.
  group: number;
  groupBeatsDone: number;
  // Beats done in the stage, 0 to 40 (40 once ended).
  beatsDone: number;
  // Stage 1: the season's scene; stage 2 and 3: the stage before's cliffhanger; ended: the ending.
  opening: string;
  // The current group's line; null when ended or waiting on the crew's choice.
  step: string | null;
  // The current stage's own cliffhanger; null in stage 3 and once ended.
  cliffhanger: string | null;
  // The stage's need as it stands now (Turn it away and store caps applied); null when it has none or it is paid.
  need: Need | null;
  // The need the stage is waiting on right now, at its last beat.
  gate: { need: Need; missing: { good: Good; amount: number }[] } | null;
  waitingOnChoice: boolean;
  helm: { choice: string; bonus: string } | null;
  bonus: Bonus | null;
  visitor: { job: string } | null;
  ended: boolean;
  ending: string | null;
  reward: string | null;
  // YYYY-MM-DD, owner-local: the earliest the next season starts. Null until the event ends.
  nextStart: string | null;
  choices: ChoiceState[];
};

// A season whose event has ended, for the Journal.
export type SeasonDone = { n: number; title: string; round: number; variation: string | null; ending: string; reward: string; helm: string | null; branch: string | null; name: string | null; endedAt: string };

export const HELM_BONUS = ["in", "away", "saltcomb"] as const;
type Bonus = (typeof HELM_BONUS)[number];
export const SEASON_KEY = /^season:(\d+):(helm|branch|name)$/;
export const VISITOR = "Visitor";
// The order from season 9 on: slot 6 is yearly and slot 8's closure stories are not written yet (4.0, 10).
const REPEAT_SLOTS = [1, 2, 3, 4, 5, 7] as const;
// The events whose ending lets the owner name something (4.0, 8).
export const NAMED: Record<number, { prompt: string; fallback: string }> = {
  1: { prompt: "Name the new quarter", fallback: "The new quarter" },
  4: { prompt: "Name the new island", fallback: "The new island" },
};
// What an event's ending does in the game (4.0, 9). `branch`: only when that branch was chosen.
export const ENDING_GIFTS: Record<number, { newcomers: number; branch: number | null; rare: boolean }> = {
  1: { newcomers: 12, branch: null, rare: false },
  2: { newcomers: 10, branch: 0, rare: false },
  3: { newcomers: 0, branch: null, rare: true },
  4: { newcomers: 1, branch: null, rare: false },
  5: { newcomers: 0, branch: null, rare: true },
  6: { newcomers: 0, branch: null, rare: false },
  7: { newcomers: 0, branch: null, rare: false },
  8: { newcomers: 0, branch: null, rare: false },
};

export const eventOf = (slot: number): Season => STORY.seasons.events[slot - 1];
export const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
// Story text for the screen: no markdown stars ("The *Undertow*'s crew"), [companion] filled in.
export const clean = (text: string, companion: CompanionType): string => forCompanion(text.replaceAll("*", ""), companion);

export function seasonSlot(n: number): { slot: number; round: number } {
  if (n <= 8) return { slot: n, round: 0 };
  const k = n - 9;
  return { slot: REPEAT_SLOTS[k % REPEAT_SLOTS.length], round: 1 + Math.floor(k / REPEAT_SLOTS.length) };
}

export const shipOf = (n: number): string => STORY.seasons.ships[(n - 1) % STORY.seasons.ships.length];

// The stage (1 to 3) whose `Choice:` picks the next stage's branch, or null.
export function choiceStage(e: Season): number | null {
  const i = e.stages.findIndex((st) => st.choice !== null);
  return i < 0 ? null : i + 1;
}

// The branch options, in the order of the next stage's groups: the `Choice:` line split at ", or ".
export function branchOptions(e: Season): string[] {
  const c = choiceStage(e);
  if (c === null) return [];
  return e.stages[c - 1].choice!.replace(/\.$/, "").split(", or ").map((x) => upper(x.trim()));
}

// The group lines a stage plays: one list, or the chosen branch's.
export const groupsOf = (st: SeasonStage, branch: number | null): string[] => (st.groups.length > 1 ? st.groups[branch ?? 0].items : st.groups[0].items);

// A stage's need with Turn it away (`away`) and the store caps applied; null when the stage has none.
export function seasonNeed(slot: number, stage: number, away: boolean, capOf: (good: Good) => number | null): Need | null {
  const need = eventOf(slot).stages[stage - 1].need;
  if (!need) return null;
  return {
    all: need.all.map((a) => {
      const wanted = away ? Math.ceil((a.amount * 4) / 5) : a.amount;
      const c = capOf(a.good);
      return { good: a.good, amount: c === null ? wanted : Math.min(wanted, c) };
    }),
    or: null,
  };
}

// The Let it in visitor's job for season n: one of the jobs that make goods, by seed.
export function visitorJob(n: number): Job {
  const makers = JOBS.filter((j) => j.goods.length > 0);
  return makers[Math.floor(seeded(`season-${n}`, "visitor")() * makers.length)];
}

// The moment the season after this one starts (4.0, 1).
export function nextSeasonStart(startedAt: Date, endedAt: Date, timeZone: string): Date {
  const day28 = startOfDay(addDays(dayKey(startedAt, timeZone), tuning().seasonDays), timeZone);
  return new Date(Math.max(day28.getTime(), endedAt.getTime()));
}

// The year of the festival of lights whose window holds `day` (YYYY-MM-DD, owner-local), or null (4.0, 11).
export function lightsYear(ended: Date, timeZone: string, day: string): number | null {
  const base = dayKey(ended, timeZone);
  const years = Number(day.slice(0, 4)) - Number(base.slice(0, 4));
  for (const k of [years, years - 1]) {
    if (k < 1) continue;
    const y = Number(base.slice(0, 4)) + k;
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const md = base.slice(5) === "02-29" && !leap ? "02-28" : base.slice(5);
    const date = `${y}-${md}`;
    if (day >= date && day <= addDays(date, 6)) return k;
  }
  return null;
}

// The choices of the current season, for the story panel's ChoiceCard.
export function seasonChoices(r: SeasonRun): ChoiceState[] {
  const e = eventOf(r.slot);
  const base = { day: STORY.days.length, defaulted: false };
  const helm = STORY.seasons.helm.map((h) => h.choice);
  const out: ChoiceState[] = [
    { ...base, key: `season:${r.n}:helm`, prompt: `A lost ship asks to come in: ${shipOf(r.n)}`, kind: "pick", options: helm, value: r.helm === null ? null : helm[r.helm], open: r.helm === null },
  ];
  const c = choiceStage(e);
  if (c !== null && r.stage >= c) {
    const options = branchOptions(e);
    out.push({ ...base, key: `season:${r.n}:branch`, prompt: e.stages[c - 1].choice!.replace(/\.$/, ""), kind: "pick", options, value: r.branch === null ? null : options[r.branch], open: r.branch === null && r.endedAt === null });
  }
  const named = NAMED[r.slot];
  if (named && r.endedAt !== null) out.push({ ...base, key: `season:${r.n}:name`, prompt: named.prompt, kind: "name", options: [], value: r.name, open: r.name === null });
  return out;
}
