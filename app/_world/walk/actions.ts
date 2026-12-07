// The things your hands do when a story step plays: each action is a short keyframe clip on the box
// character's pivots. Pure data and one sampler, no React or three, so the tests and story-build's check can read it.
// Rotations are in radians. Arms: [forward, out to the side]; legs: forward; torso: a bend forward at the hip;
// turn: the whole figure's yaw (search looks left and right); drop: how far the whole figure is lowered, in metres
// (negative lifts it: a hop). Every clip starts and ends at rest, so a loop never
// jumps and a clip starts from the walking figure without a snap.
import { secondsFor } from "../../../engine/cutscenes";
import { DOORS, heightAt, HOME_PLACES, HOME_SPOT, inHouse, JOB_SPOTS, PLACES, type Vec2 } from "../../../engine/island";
import type { Action } from "../../../engine/names";
import { STORY } from "../../../engine/story";
import type { Sound } from "./ambient";

export type PoseKey = { t: number; armL: [number, number]; armR: [number, number]; legL: number; legR: number; torso: number; turn: number; drop: number };
// `hold`: where the prop is held (the right hand, or out in front between both hands). `sound`: played on each loop.
export type Clip = { seconds: number; loops: number; keys: PoseKey[]; hold: "right" | "both" | null; sound: Sound | null };

const REST: Omit<PoseKey, "t"> = { armL: [0, 0], armR: [0, 0], legL: 0, legR: 0, torso: 0, turn: 0, drop: 0 };
const k = (t: number, p: Partial<Omit<PoseKey, "t">> = {}): PoseKey => ({ t, ...REST, ...p });
const both = (fwd: number, out = 0) => ({ armL: [fwd, out] as [number, number], armR: [fwd, out] as [number, number] });

const still: Clip = { seconds: 0, loops: 0, keys: [k(0), k(1)], hold: "right", sound: null };

export const CLIPS: Record<Action, Clip> = {
  // Bend at the torso, the right arm reaches down, and back up.
  pick: { seconds: 1.2, loops: 1, hold: "right", sound: null, keys: [k(0), k(0.4, { torso: 0.7, armR: [0.5, 0] }), k(0.6, { torso: 0.7, armR: [0.6, 0] }), k(1)] },
  // Both arms forward, walking legs.
  carry: {
    seconds: 2,
    loops: 1,
    hold: "both",
    sound: null,
    keys: [k(0), k(0.12, both(1)), k(0.3, { ...both(1), legL: 0.4, legR: -0.4 }), k(0.5, { ...both(1), legL: -0.4, legR: 0.4 }), k(0.7, { ...both(1), legL: 0.4, legR: -0.4 }), k(0.88, both(1)), k(1)],
  },
  // Bend, both arms down and forward into the ground, and back.
  dig: { seconds: 0.9, loops: 3, hold: "both", sound: "dig", keys: [k(0), k(0.4, { torso: 0.5, ...both(1.2) }), k(0.7, { torso: 0.3, ...both(0.4) }), k(1)] },
  // The right arm up high, then down hard, a little bend.
  chop: { seconds: 0.8, loops: 3, hold: "right", sound: "chop", keys: [k(0), k(0.5, { armR: [2.4, 0], torso: -0.1 }), k(0.75, { armR: [0.2, 0], torso: 0.2 }), k(1)] },
  // Short strokes of the right arm.
  hammer: { seconds: 0.5, loops: 4, hold: "right", sound: "knock", keys: [k(0), k(0.35, { armR: [1.4, 0], torso: 0.15 }), k(0.65, { armR: [0.6, 0], torso: 0.15 }), k(1)] },
  // Both hands together in front, a sharp knock of one stone on the other. Sparks fly on the last loop.
  strike: {
    seconds: 0.6,
    loops: 3,
    hold: "right",
    sound: "strike",
    keys: [k(0), k(0.4, { torso: 0.35, armL: [1.1, -0.3], armR: [1.3, -0.3] }), k(0.55, { torso: 0.35, armL: [1.1, -0.3], armR: [0.9, -0.35] }), k(1)],
  },
  // Both arms forward holding the rod, a slow lift at the end.
  fish: { seconds: 3, loops: 1, hold: "right", sound: "splash", keys: [k(0), k(0.15, both(0.9)), k(0.75, both(0.9)), k(0.88, both(1.5)), k(1)] },
  // Both arms forward and in, a slight bow over the page.
  read: { seconds: 3, loops: 1, hold: "both", sound: "page", keys: [k(0), k(0.15, { ...both(1.2, -0.3), torso: 0.15 }), k(0.85, { ...both(1.2, -0.3), torso: 0.15 }), k(1)] },
  // Small gestures of the right arm.
  talk: { seconds: 2.5, loops: 1, hold: null, sound: null, keys: [k(0), k(0.2, { armR: [0.3, 0.1] }), k(0.4, { armR: [0.6, 0.2] }), k(0.6, { armR: [0.3, 0.1] }), k(0.8, { armR: [0.6, 0.15] }), k(1)] },
  // Lean forward and look left, then right.
  search: { seconds: 2, loops: 1, hold: null, sound: null, keys: [k(0), k(0.25, { torso: 0.4, turn: 0.6 }), k(0.6, { torso: 0.4, turn: -0.6 }), k(1)] },
  // The walk there is the action.
  walk: still,
  // As walk; the figure is lowered 0.4 while it stands in water (StepPlay).
  wade: { ...still, sound: "splash" },
  // Sit down on the ground, legs out in front, a while, and up again.
  sit: { seconds: 4, loops: 1, hold: null, sound: null, keys: [k(0), k(0.2, { legL: 1.5, legR: 1.5, drop: 0.5, torso: -0.1 }), k(0.85, { legL: 1.5, legR: 1.5, drop: 0.5, torso: -0.1 }), k(1)] },
  // Down on one knee, the right hand to the ground.
  kneel: { seconds: 3, loops: 1, hold: "right", sound: null, keys: [k(0), k(0.25, { drop: 0.35, legL: 1.4, legR: -0.5, torso: 0.45, armR: [0.9, 0] }), k(0.8, { drop: 0.35, legL: 1.4, legR: -0.5, torso: 0.45, armR: [0.9, 0] }), k(1)] },
  // The right arm high, waved side to side twice.
  wave: { seconds: 2, loops: 1, hold: null, sound: null, keys: [k(0), k(0.2, { armR: [2.6, 0.4] }), k(0.4, { armR: [2.6, 0.9] }), k(0.6, { armR: [2.6, 0.4] }), k(0.8, { armR: [2.6, 0.9] }), k(1)] },
  // The right arm out straight, the body turned a little toward it.
  point: { seconds: 2.5, loops: 1, hold: null, sound: null, keys: [k(0), k(0.25, { armR: [1.5, 0.1], turn: 0.3 }), k(0.8, { armR: [1.5, 0.1], turn: 0.3 }), k(1)] },
  // Both hands out in front, holding something out to someone.
  give: { seconds: 2.5, loops: 1, hold: "both", sound: null, keys: [k(0), k(0.3, { ...both(1.2), torso: 0.15 }), k(0.7, { ...both(1.2), torso: 0.15 }), k(1)] },
  // Both arms up and a small hop, twice.
  cheer: { seconds: 1.2, loops: 2, hold: null, sound: null, keys: [k(0), k(0.3, { ...both(2.8, 0.5), drop: -0.15 }), k(0.5, { ...both(2.8, 0.5), drop: -0.15 }), k(1)] },
};

// A talk scene's speaker gestures for as long as the line shows.
export const SPEAKING: Clip = { ...CLIPS.talk, loops: 1000 };

// The clip's full length in seconds.
export const lengthOf = (c: Clip) => c.seconds * c.loops;

const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, f: number) => a + (b - a) * f;

// The pose at t (0 to 1 of one loop): between the two keys around t, eased at each key.
export function sample(clip: Clip, t: number): PoseKey {
  const keys = clip.keys;
  const x = Math.min(1, Math.max(0, t));
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= x) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const f = b.t === a.t ? 1 : ease(Math.min(1, Math.max(0, (x - a.t) / (b.t - a.t))));
  return {
    t: x,
    armL: [mix(a.armL[0], b.armL[0], f), mix(a.armL[1], b.armL[1], f)],
    armR: [mix(a.armR[0], b.armR[0], f), mix(a.armR[1], b.armR[1], f)],
    legL: mix(a.legL, b.legL, f),
    legR: mix(a.legR, b.legR, f),
    torso: mix(a.torso, b.torso, f),
    turn: mix(a.turn, b.turn, f),
    drop: mix(a.drop, b.drop, f),
  };
}

// The pose `seconds` into a clip that loops `loops` times; at rest once it is over.
export function poseAt(clip: Clip, seconds: number): PoseKey {
  if (clip.seconds <= 0 || seconds >= lengthOf(clip)) return k(1);
  return sample(clip, (seconds % clip.seconds) / clip.seconds);
}

// Where and how long a taken step plays (StepPlay.tsx draws it).
// Further than this, you fade there instead of walking.
export const WALK_UP_TO = 30;
// How far short of the place you stop.
export const SHORT_OF = 2;
// How long a set-down prop stays, in ms.
export const SET_DOWN_MS = 10_000;

// Where the step's place is on the home island on this day: its door if it has one (with the way the door faces),
// else the place itself. Null for "here", or a place not yet open: the step plays where you stand.
export type StepPlace = { at: Vec2; out: number | null };
export function placeOf(key: string, day: number): StepPlace | null {
  if (key === "here") return null;
  const door = DOORS.find((d) => d.key === key && d.open <= day);
  if (door) return { at: door.at, out: door.out };
  const place = HOME_PLACES.find((p) => p.key === key && p.open <= day);
  return place ? { at: place.at, out: null } : null;
}

// The spot 2 m short of the place: out in front of a door; else on your side of it, moved further out (up to 14 m)
// until it is clear of any house's walls, of the wreck's hull, and no deeper in the sea than wading.
const clear = (p: Vec2) => !inHouse(p[0], p[1], 0.6) && Math.hypot(p[0] - PLACES.wreck[0], p[1] - PLACES.wreck[1]) > 9 && heightAt(...p) > -0.8;
export function spotBefore(place: StepPlace, you: Vec2): Vec2 {
  const [x, z] = place.at;
  if (place.out !== null) return [x + Math.sin(place.out) * SHORT_OF, z + Math.cos(place.out) * SHORT_OF];
  const d = Math.hypot(you[0] - x, you[1] - z);
  const dir: Vec2 = d < 0.01 ? [0, 1] : [(you[0] - x) / d, (you[1] - z) / d];
  const at = (k: number): Vec2 => [x + dir[0] * k, z + dir[1] * k];
  for (let k = SHORT_OF; k <= 14; k++) if (clear(at(k))) return at(k);
  return at(SHORT_OF);
}

// Where the next step's marker stands: for a day's step (`d<day>.<beat>`) whose place is open, the spot it is done
// from (so walking to the marker leaves nothing more to walk); otherwise today's scene place, else the fire.
export function stepSpot(key: string, day: number, sceneAt: Vec2 | null): Vec2 {
  const m = key.match(/^d(\d+)\.(\d+)$/);
  const tag = m ? STORY.days[Number(m[1]) - 1]?.tags[Number(m[2]) - 1] : undefined;
  const place = tag ? placeOf(tag.place, day) : null;
  return place ? spotBefore(place, PLACES.fire) : (sceneAt ?? PLACES.fire);
}

// How long the doing lasts: the clip, or long enough to read the line, whichever is longer.
export function actSeconds(action: Action, line: string): number {
  return Math.max(lengthOf(CLIPS[action]), secondsFor(line));
}


const TALKS: Action[] = ["talk", "point", "wave", "talk", "give"];
const SEARCHES: Action[] = ["search", "kneel", "search", "point"];
// The clip a step plays: talk and search vary by day and beat (the same step always looks the same); others as tagged.
export function clipFor(action: Action, day: number, beat: number): Action {
  const i = day * 7 + beat;
  if (action === "talk") return TALKS[i % TALKS.length];
  if (action === "search") return SEARCHES[i % SEARCHES.length];
  return action;
}

// Where a settler strolls from, and where they are at `time` (art.ts shared.time): six metres out and back.
export function settlerHome(job: string | null, index: number): Vec2 {
  const spot = (job && JOB_SPOTS[job]) || HOME_SPOT;
  return [spot[0] + ((index * 7) % 5) - 2, spot[1] + ((index * 3) % 5) - 2];
}
export function settlerAt(job: string | null, index: number, time: number): Vec2 {
  const at = settlerHome(job, index);
  const t = (time / 16 + index * 0.37) % 1;
  const k = t < 0.5 ? t * 2 : (1 - t) * 2;
  return [at[0] + k * 6, at[1]];
}

// The settler a talk step is said to: they walk to `meet` and face `to` (where you stand).
export type Listener = { name: string; meet: Vec2; to: Vec2 };
// For a talk step done at `spot`: the nearest settler within 16 m comes to 1.4 m from you, on their side.
export function listenerFor(settlers: { name: string; job: string | null }[], spot: Vec2, time: number): Listener | null {
  let best: { name: string; at: Vec2; d: number } | null = null;
  settlers.forEach((x, i) => {
    const at = settlerAt(x.job, i, time);
    const d = Math.hypot(at[0] - spot[0], at[1] - spot[1]);
    if (d <= 16 && (!best || d < best.d)) best = { name: x.name, at, d };
  });
  if (!best) return null;
  const { name, at, d } = best as { name: string; at: Vec2; d: number };
  const meet: Vec2 = d < 0.01 ? [spot[0], spot[1] + 1.4] : [spot[0] + ((at[0] - spot[0]) / d) * 1.4, spot[1] + ((at[1] - spot[1]) / d) * 1.4];
  return { name, meet, to: spot };
}

// A Keeper season step's action, from its words (docs/story/07b-keeper-seasons.md gives none). First match wins.
const SEASON_ACTIONS: [RegExp, Action][] = [
  [/\b(sits|sleeps|seat)\b/, "sit"],
  [/\b(plant|plants)\b/, "kneel"],
  [/\b(feast|parade|festival|sings|glows|opens|bless|congratulations|unveiled|lit)\b/, "cheer"],
  [/^light\b/, "strike"],
  [/\b(says|speak|speaks|talk|talks|tells|council|offers|refuse|decide|knows|wants|dinner|smiles|fumes|plan|agree|names|name)\b/, "talk"],
  [/^"|\b(read|reads|reading|copy|learn|corrects|carvings|drawing|written|chart|designs)\b/, "read"],
  [/\b(give|gives|feed|trade)\b/, "give"],
  [/\b(cut|timber)\b/, "chop"],
  [/\b(quarry|well)\b/, "dig"],
  [/\b(build|builds|frame|roof|roofs|fix|refit|walls|shelves|bench|jetty|outpost|bunkhouse|lighthouse|statue|stage|tents|lanterns|garden|ceiling)\b/, "hammer"],
  [/\b(line|deep water)\b/, "fish"],
  [/\b(sail|rows|land)\b/, "wave"],
  [/\b(follow|find|count|mark|test|route)\b/, "point"],
  [/\b(carry|bring|brings|fill|moved)\b/, "carry"],
];
export function seasonAction(line: string): Action {
  const l = line.toLowerCase();
  return SEASON_ACTIONS.find(([r]) => r.test(l))?.[1] ?? "search";
}
