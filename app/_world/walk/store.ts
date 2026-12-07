// The island's shared state: the shell (WalkWorld.tsx, the HTML around the world) and the island (Island.tsx, the 3D
// world, loaded only on the World tab) both read and write it. Components pick one field each, so the twice-a-second
// "what am I near" updates redraw only what shows them. Code in timers and frame loops reads useWalk.getState().
// Types only from the 3D side, so the shell's first load pulls in no three code.
import { create } from "zustand";
import type { Cutscene } from "../../../engine/cutscenes";
import type { Door, DoorState, PlaceState, Rest, Use, Vec2 } from "../../../engine/island";
import type { Piece } from "../../../engine/life";
import type { Playable } from "../../../engine/scenes";
import { defaultSettings, type WalkSettings } from "./comfort";
import type { Place, Voyage } from "./places";
import type { Staging } from "./Scenes";
import type { StepRun } from "./StepPlay";

export type Panel = "settings" | "chart" | "map" | "workshop" | null;
export type Card = { label: string; lines: string[]; close?: string };
export type Preview = "now" | "day1" | "day4";
// What you are standing by: a thing you can use, or someone to talk to.
export type Handy = { key: string; use: Use; person: string | null };
export type Playing = { p: Playable; at: number; staging: Staging };
export type CutRun = { c: Cutscene; at: number };
export type Placing = { piece: Piece; turn: number; at: Vec2 };

// What the island can do, registered by Island.tsx when it mounts. Null until then: the buttons that need it are
// not shown (their toasts are set only by the island).
export type IslandActions = {
  goTo: (p: PlaceState, then?: () => void) => void;
  goIn: (d: Door, then?: () => void) => void;
  goOut: (then?: () => void) => void;
  sail: (to: Place) => void;
  watch: (p: Playable) => void;
  nextLine: () => void;
  endCut: () => void;
  endStep: () => void;
  act: (h: Handy) => void;
  walkUp: (to: Vec2, then?: (reached: boolean) => void) => void;
  you: () => Vec2 | null;
  // Stand at a point at once; the browser test's shortcut (useMoves.ts).
  placeAt: (at: Vec2) => void;
  // Where you stand and which way you face, for placing a build (the Workshop).
  spot: () => { x: number; z: number; turn: number } | null;
  savePhoto: () => void;
  showBeat: () => void;
  startPlacing: (piece: Piece) => void;
};

export type WalkState = {
  // Set by the shell.
  settings: WalkSettings;
  lowPower: boolean;
  sheet: boolean;
  panel: Panel;
  card: Card | null;
  requests: boolean;
  photo: boolean;
  preview: Preview;
  hourOverride: number | null;
  // The map labels every named point (?points=1).
  points: boolean;
  // Set by the island.
  actions: IslandActions | null;
  // You stand on ground (set by Lander, or the first frame with a player group).
  ready: boolean;
  faded: boolean;
  fading: boolean;
  stage: 1 | 2;
  at: string;
  voyage: Voyage | null;
  inside: Door | null;
  near: PlaceState | null;
  door: DoorState | null;
  handy: Handy | null;
  rest: Rest | null;
  byStep: boolean;
  byBottle: boolean;
  playing: Playing | null;
  cut: CutRun | null;
  stepRun: StepRun | null;
  placing: Placing | null;
  picked: string | null;
};

export const initialWalk: WalkState = {
  settings: defaultSettings(false),
  lowPower: false,
  sheet: false,
  panel: null,
  card: null,
  requests: false,
  photo: false,
  preview: "now",
  hourOverride: null,
  points: false,
  actions: null,
  ready: false,
  faded: false,
  fading: false,
  stage: 1,
  at: "home",
  voyage: null,
  inside: null,
  near: null,
  door: null,
  handy: null,
  rest: null,
  byStep: false,
  byBottle: false,
  playing: null,
  cut: null,
  stepRun: null,
  placing: null,
  picked: null,
};

export const useWalk = create<WalkState>()(() => initialWalk);

// The map remembers where you walked on the home island in cells this many units wide.
export const CELL = 8;
// The map's walked cells on the home island ("x,z" in map cells): filled as you walk, written to the World by the shell.
export const explored = new Set<string>();

// The fade every move uses: the world fades out, `fn` runs after `ms`. A second fade while one is pending is refused
// and returns false, so a double click on Go, Go in, Go out or Sail runs once. `fn` fades the world back in (or
// leaves that to the landing).
let fadeTimer: ReturnType<typeof setTimeout> | null = null;
export function fade(ms: number, fn: () => void): boolean {
  if (useWalk.getState().fading) return false;
  useWalk.setState({ faded: false, fading: true });
  fadeTimer = setTimeout(() => {
    fadeTimer = null;
    useWalk.setState({ fading: false });
    fn();
  }, ms);
  return true;
}

// The island is going away: a pending fade's move is dropped.
export function stopFade(): void {
  if (fadeTimer) clearTimeout(fadeTimer);
  fadeTimer = null;
  useWalk.setState({ fading: false });
}
