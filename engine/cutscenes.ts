// Cutscenes: a story moment played as a short film the first time you open the world
// after it happens, as in a video game. The moments: the start of Acts 2 to 6, a Keeper season's ship
// coming in, and the same ship leaving when the season ends. Gates do not play one: a gate opens every few days and
// the beat burst already marks it. Each shot is a fixed camera (a cut, never a camera move: some players get motion
// headaches) while you walk and a ship sails by themselves, with a caption from the story's own words.
// Pure, no Node imports: the World tab uses it in the browser.
import { DOORS, HOME_STRUCTURES, PLACES, type Vec2 } from "./island";
import type { Action, Prop } from "./names";
import { STORY } from "./story";

// The camera stands `high` above the ground (or the sea) at `from` and looks at the point 1 above the ground at
// `look`. `you`: you walk from the first point to the second, evenly over the shot. `ship`: the sloop sails from the
// first point to the second, evenly over the shot.
// `act`: you stand at `at` facing `face` doing an action (app/_world/walk/actions.ts) holding a prop
// (app/_world/walk/Held.tsx) or none, the clip looping for the shot. `pet`: your companion walks its path. `people`:
// others standing (or lying, or sitting) at `at`, facing `face`; looks come from their names as on the island.
export type CutPerson = { name: string; at: Vec2; face: Vec2; pose: "walk" | "lie" | "sit" };
export type CutShot = {
  from: Vec2;
  high: number;
  look: Vec2;
  you: [Vec2, Vec2] | null;
  ship: [Vec2, Vec2] | null;
  act: { action: Action; prop: Prop | null; at: Vec2; face: Vec2 } | null;
  pet: [Vec2, Vec2] | null;
  people: CutPerson[];
  caption: string;
  seconds: number;
};
// `rest`: where you stand when it ends (or is skipped), facing `toward`, with open ground ahead, so the first key you
// press walks you somewhere.
export type Cutscene = { key: string; shots: CutShot[]; rest: { at: Vec2; toward: Vec2 } };
export type CutInput = {
  // The story is past Day 180 (StoryView.finished): its day stays 180, so the day cannot say it.
  finished: boolean;
  act: number;
  season: { n: number; title: string; opening: string; ended: boolean } | null;
  lastEnded: { n: number; ending: string; reward: string } | null;
};

// Long enough to read the caption at three words a second, plus two seconds, and never under four.
export function secondsFor(caption: string): number {
  const words = caption.split(/\s+/).filter(Boolean).length;
  return Math.max(4, Math.ceil(words / 3) + 2);
}

const add = (a: Vec2, b: Vec2, k = 1): Vec2 => [a[0] + b[0] * k, a[1] + b[1] * k];
const shot = (s: Omit<CutShot, "seconds" | "act" | "pet" | "people">): CutShot => ({ ...s, act: null, pet: null, people: [], seconds: secondsFor(s.caption) });

// An act opens: the island from the sea as you walk up the beach; you step out of your hut and along its front (away
// from the lean-to); you come to the fire.
function actShots(n: number): CutShot[] {
  const act = STORY.acts.find((a) => a.n === n)!;
  const hut = DOORS.find((d) => d.key === "hut")!;
  const out: Vec2 = [Math.sin(hut.out), Math.cos(hut.out)];
  const side: Vec2 = [Math.cos(hut.out), -Math.sin(hut.out)];
  const [fx, fz] = PLACES.fire;
  return [
    shot({ from: [-30, 78], high: 16, look: [-6, 40], you: [PLACES.start, [-6, 48]], ship: null, caption: `Act ${n}` }),
    shot({ from: add(add(hut.at, out, 7), side, 2.5), high: 4, look: add(hut.at, side, 2.5), you: [hut.at, add(hut.at, side, 5)], ship: null, caption: act.title }),
    shot({ from: [fx, fz - 4.5], high: 2.6, look: [fx, fz + 3.5], you: [[fx - 3, fz + 3.5], [fx + 3, fz + 3.5]], ship: null, caption: `Day ${act.from}. ${STORY.days[act.from - 1].title}` }),
  ];
}

// The dock, the way out to sea from it (U) and across it (S).
const DOCK = HOME_STRUCTURES.find((s) => s.key === "dock")!.at;
const U: Vec2 = [DOCK[0] / Math.hypot(...DOCK), DOCK[1] / Math.hypot(...DOCK)];
const S: Vec2 = [U[1], -U[0]];
const SEA_VIEW = { from: add(DOCK, U, -4), high: 3, look: add(DOCK, U, 20) };
// From along the shore, far enough back to hold both your walk (DOCK - 9U to - 3U) and the moored ship (+14U).
const DOCK_VIEW = { from: add(add(DOCK, S, 16), U, 2.5), high: 4, look: add(DOCK, U, 2.5) };

// After an act: past the fire, facing along the beach toward the tavern's door. After a season: on the shore by the
// dock, facing back up the beach to the fire.
const BY_FIRE = { at: [PLACES.fire[0] + 3, PLACES.fire[1] + 3.5] as Vec2, toward: [PLACES.fire[0] + 10, PLACES.fire[1] + 3.5] as Vec2 };
const AT_DOCK = { at: add(DOCK, U, -3), toward: PLACES.fire };

// A season starts: the ship comes in to the dock; you walk down to meet it.
function seasonStart(s: NonNullable<CutInput["season"]>): CutShot[] {
  return [
    shot({ ...SEA_VIEW, you: null, ship: [add(DOCK, U, 60), add(DOCK, U, 14)], caption: s.title }),
    shot({ ...DOCK_VIEW, you: [add(DOCK, U, -9), add(DOCK, U, -3)], ship: [add(DOCK, U, 15), add(DOCK, U, 14)], caption: s.opening }),
  ];
}

// A season ends: the ship sails away; you stand on the shore by the dock.
function seasonEnd(e: NonNullable<CutInput["lastEnded"]>): CutShot[] {
  return [
    shot({ ...SEA_VIEW, you: null, ship: [add(DOCK, U, 14), add(DOCK, U, 60)], caption: e.ending }),
    shot({ ...DOCK_VIEW, you: [add(DOCK, U, -3.5), add(DOCK, U, -3)], ship: null, caption: e.reward }),
  ];
}

// The cutscene to play now, or null: the last season's ending, then the current season's start, then the current
// act's opening, each only if its key is not in `seen`. Only the current act plays: an act you passed while away
// is not played late.
export function cutsceneNow(v: CutInput, seen: string[]): Cutscene | null {
  const fresh = (key: string, shots: () => CutShot[], rest: Cutscene["rest"]): Cutscene | null => (seen.includes(key) ? null : { key, shots: shots(), rest });
  const ended = v.lastEnded;
  const end = ended && fresh(`season-${ended.n}-end`, () => seasonEnd(ended), AT_DOCK);
  if (end) return end;
  const season = v.season;
  const start = season && !season.ended ? fresh(`season-${season.n}-start`, () => seasonStart(season), AT_DOCK) : null;
  if (start) return start;
  return v.act >= 2 && !v.finished ? fresh(`act-${v.act}`, () => actShots(v.act), BY_FIRE) : null;
}
