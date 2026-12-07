// The compiled story: what scripts/story-build.mts makes from docs/story/*.md into engine/story/script.json.
// No Node imports: the browser uses these types too.
import type { Action, PlaceKey, Prop } from "../names";
import type { UnlockKey } from "./unlock-keys";

export const GOODS = [
  "food",
  "water",
  "firewood",
  "timber",
  "stone",
  "fibre",
  "iron",
  "coins",
  "pearls",
  "seaGlass",
  "tidewrightTokens",
  "starCharts",
] as const;
export type Good = (typeof GOODS)[number];
export type Amount = { good: Good; amount: number };
// A cost or a need: all of `all`, or instead all of `or` when it is given ("1 pearl (or 30 coins)").
export type Need = { all: Amount[]; or: Amount[] | null };

export type Size = "small" | "medium" | "big";
export type SizeRule = { stars: number; shares: number; chest: boolean };

export type Act = { n: number; title: string; from: number; to: number; beatsPerDay: number; beats: number };

export type TrialKind = "puzzle" | "find" | "do";
export type Trial = { ally: string; kind: TrialKind; reverse: boolean; part: number | null; of: number | null; complete: boolean; text: string };
export type Gate = { beat: number; need: Need };

// How a beat plays on the island: what your hands do, where (a place key, or "here") and what you hold (or null).
// The names are in engine/names.ts; story-build refuses any other.
export type BeatTag = { action: Action; place: PlaceKey | "here"; prop: Prop | null };
export type Day = {
  day: number;
  act: number;
  title: string;
  scene: string | null;
  beats: string[];
  // Each beat's price in stars, 1 to 3.
  prices: number[];
  // Each beat's tag: how the step plays on the island.
  tags: BeatTag[];
  gates: Gate[];
  trials: Trial[];
  puzzle: string | null;
  clues: { n: number; text: string }[];
  unlocks: string | null;
  choice: string | null;
  cliffhanger: string;
  notes: string[];
};

export type Clue = { n: number; day: number; text: string; chest: number | null };
export type Level = { name: string; day: number; ability: string };
export type Tool = { name: string; day: number; does: string };
export type UnlockRow = { day: number | "setup"; text: string };

export type Job = { job: string; goods: string; best: string };
export type Craft = { item: string; cost: Need; effect: string };
export type TradeIsland = { island: string; opens: string; buys: string; sells: string };
export type Collection = { name: string; size: number; fills: string; reward: string; items: string[] };

export type Tuning = {
  shareUnits: number;
  roll: { base: number; big: number };
  bigDayTasks: number;
  goodStarts: Partial<Record<Good, number>>;
  festival: { everyDays: number; cost: Need };
  // Island life numbers from 09-island-life.md. "one share" and "double" are words there, read as 1 and 2.
  life: {
    eat: { food: number; water: number };
    lighthouse: { from: number; firewood: number };
    colonyFirewood: { from: number; firewood: number; perPeople: number };
    settlers: { from: number; shares: number; bestFactor: number };
    workshop: { from: number; bonus: number; goods: Good[] };
    net: { from: number; fisherFactor: number };
    healerFrom: number;
  };
  seasonDays: number;
  stageBeats: number;
  groupBeats: number;
};

export type SeasonStage = {
  n: number;
  title: string;
  // One list of groups, or one per branch ("settlers", "Gull Rock") after a stage choice.
  groups: { branch: string | null; items: string[] }[];
  need: Need | null;
  choice: string | null;
  cliffhanger: string | null;
};
export type Season = { n: number; title: string; scene: string; stages: SeasonStage[]; ending: string; reward: string };
export type Seasons = {
  helm: { choice: string; bonus: string }[];
  // The Helm's ships in order, from "Each season the ship is different (a trader, a family, ...)".
  ships: string[];
  events: Season[];
  repeats: { repeat: string; variation: string }[];
};

// A staged scene (11-written-content.md, section 6). A talk scene cuts between the people speaking; a read scene
// shows a page in your own view. `beat` is the day's beat a line comes from (1-based; the cliffhanger is beats + 1;
// 0 for a backstory chapter's lines). `speaker` null: the line is told, in a wide view.
export type SceneLine = { beat: number; speaker: string | null; text: string };
export type Scene = {
  key: string;
  kind: "talk" | "read";
  day: number | null;
  chapter: { ally: string; level: number } | null;
  // The person you talk with; null for a read scene.
  with: string | null;
  // A place key from engine/island.ts HOME_PLACES or a door, or "here" (wherever you stand).
  place: string;
  lines: SceneLine[];
};

export type Written = {
  // Each trial puzzle's section from 11-written-content.md: its tables (header row first) and its paragraphs. A
  // paragraph is a run of non-blank lines that are not table rows and not "---", joined with one space; a line
  // starting "1. " (any number) or "- " always starts a new paragraph.
  trials: { title: string; tables: string[][][]; paragraphs: string[] }[];
  verbs: string[][];
  phrases: string[][];
  jobLines: Record<string, string[]>;
  backstory: Record<string, { level: number; title: string; text: string }[]>;
  locks: { ally: string; level: number; day: number }[];
  keepsakes: { person: string; keepsake: string }[];
  corvinLines: string[];
  scenes: Scene[];
  // Section 7: "Bottles" and each giver's request lines (list items, quotes kept), each chain's 3 lines (quotes
  // kept), and the Missed line per place.
  requests: Record<string, string[]>;
  chains: Record<string, string[]>;
  missed: { bottle: string; door: string; board: string };
};

export type Story = {
  sizes: Record<Size, SizeRule>;
  acts: Act[];
  days: Day[];
  clues: Clue[];
  levels: Level[];
  tools: Tool[];
  unlocks: UnlockRow[];
  // Each unlock key's day, resolved by the build (each key's phrase matches exactly one row).
  unlockDays: Record<UnlockKey, number | "setup">;
  jobs: Job[];
  crafting: Craft[];
  trade: TradeIsland[];
  collections: Collection[];
  tuning: Tuning;
  seasons: Seasons;
  // What each person says, in their own voice (the bible's Characters, "Voice").
  voices: Record<string, string[]>;
  written: Written;
};
