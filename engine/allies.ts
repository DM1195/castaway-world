// The five allies: when they join and which backstory chapters are open. Pure, no Node imports.
import { STORY, unlockDay } from "./story";

export const ALLIES = ["Elias", "Mira and Teo", "Bram", "Oona", "Nahla"] as const;
export type Ally = (typeof ALLIES)[number];

const JOIN_KEYS = { Elias: "eliasJoins", "Mira and Teo": "miraTeoJoin", Bram: "bramJoins", Oona: "oonaJoins", Nahla: "nahlaJoins" } as const;

export function joinDay(ally: Ally): number {
  return unlockDay(JOIN_KEYS[ally]) as number;
}

export type AllyState = { ally: Ally; joined: boolean; level: number; chapters: { level: number; title: string }[] };

// A backstory chapter for level L opens when (level >= L, or an act day the story has reached names "<ally> level L")
// and the story day is at or past its lock day. Level 1 has no chapter. The level itself waits for side quests.
export function allyState(ally: Ally, day: number, sideQuestLevel: number): AllyState {
  if (day < joinDay(ally)) return { ally, joined: false, level: 0, chapters: [] };
  const named = new Set<number>();
  for (const d of STORY.days.slice(0, day)) {
    for (const m of (d.unlocks ?? "").matchAll(/(Elias|Mira and Teo|Bram|Oona|Nahla) level (\d)/g)) if (m[1] === ally) named.add(Number(m[2]));
  }
  const chapters = (STORY.written.backstory[ally] ?? [])
    .filter((c) => {
      if (!(sideQuestLevel >= c.level || named.has(c.level))) return false;
      const lock = STORY.written.locks.find((l) => l.ally === ally && l.level === c.level);
      return !lock || day >= lock.day;
    })
    .map((c) => ({ level: c.level, title: c.title }));
  return { ally, joined: true, level: sideQuestLevel, chapters };
}

// Level tracks side quests fill: the five allies and Silas (his fake bar, Days 46 to 140).
export const TRACKS = [...ALLIES, "Silas"] as const;
export type Track = (typeof TRACKS)[number];

// The level track a giver's side quests fill: Mira's and Teo's fill "Mira and Teo"; Elias, Bram, Oona, Nahla and Silas
// their own; plain settlers and bottles none.
export function trackOf(giver: string): Track | null {
  if (giver === "Mira" || giver === "Teo") return "Mira and Teo";
  return (TRACKS as readonly string[]).includes(giver) ? (giver as Track) : null;
}

// The day a track starts counting side quests: an ally's join day; Silas's the raft's day.
export function trackFrom(track: Track): number {
  return track === "Silas" ? (unlockDay("raft") as number) : joinDay(track);
}

// About 4 side quests per level (08-unlock-table.md), never above 5.
export const levelFor = (points: number): number => Math.min(5, 1 + Math.floor(points / 4));

// Silas's fake bar: null before the raft; it cracks on unlockDay("silasCracks") and never changes again after.
export function silasBar(day: number, points: number): { level: number; cracked: boolean } | null {
  if (day < trackFrom("Silas")) return null;
  return { level: levelFor(points), cracked: day >= (unlockDay("silasCracks") as number) };
}
