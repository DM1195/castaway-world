"use client";

// A story step you just took, played on the island. WalkWorld runs it: you walk (or, from far away,
// fade) to 2 m short of the step's place, facing it; then you do the step's action with its prop in hand while its
// line shows at the foot; then the prop is set down where you stood for 10 seconds and you have control again.
// This file holds the pieces drawn: the figure doing it, the prop set down and the caption (where a step plays and
// how long it lasts are in actions.ts).
import { useMemo } from "react";
import type * as THREE from "three";
import type { Look } from "../../../engine/avatar";
import type { Vec2 } from "../../../engine/island";
import type { BeatTag } from "../../../engine/story/types";
import { groundY } from "./ground";
import type { Action, Prop } from "../../../engine/names";
import type { Listener } from "./actions";
import { Held } from "./Held";
import { Character, type Acting } from "./Player";

// `phase`: walking there (the walker moves you), or doing it (your figure is drawn here, the walker waits). `does`: the
// clip played (clipFor). `with`: the settler who comes over for a talk step.
export type StepRun = { day: number; beat: number; tag: BeatTag; line: string; phase: "walk" | "act"; at: Vec2; face: Vec2; acting: Acting | null; does: Action; with: Listener | null };

const yawTo = (from: Vec2, to: Vec2) => Math.atan2(to[0] - from[0], to[1] - from[1]);

// You doing the step. Standing in the sea (wading), you are 0.4 into the water.
export function StepActor({ run, look, onLoop }: { run: StepRun; look: Look; onLoop: (loop: number, hand: THREE.Vector3) => void }) {
  const y = groundY(...run.at) < 0 ? -0.4 : groundY(...run.at);
  return (
    <group position={[run.at[0], y, run.at[1]]} rotation-y={yawTo(run.at, run.face)}>
      <Character look={look} speed={0} action={run.acting} prop={run.tag.prop as Prop | null} onLoop={onLoop} />
    </group>
  );
}

// The prop where you set it down, on the ground in front of where you stood.
export function SetDown({ prop, at, face }: { prop: Prop; at: Vec2; face: Vec2 }) {
  const spot = useMemo<Vec2>(() => {
    const a = yawTo(at, face);
    return [at[0] + Math.sin(a) * 0.6, at[1] + Math.cos(a) * 0.6];
  }, [at, face]);
  return (
    <group position={[spot[0], Math.max(0, groundY(...spot)), spot[1]]} rotation-y={yawTo(at, face) + Math.PI / 2}>
      <Held prop={prop} down />
    </group>
  );
}

