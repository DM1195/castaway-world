"use client";

// Story scenes in the world. A talk scene stands you and the people
// speaking face to face and cuts, one line per tap, to over the listener's shoulder on whoever speaks; a told line
// is a wide view of you both. A read scene is your own view: the page fills the screen over a soft blur of where you
// stand. Every change of view is a cut, never a camera move.
import { useMemo } from "react";
import * as THREE from "three";
import { lookOf, type Look } from "../../../engine/avatar";
import type { Vec2 } from "../../../engine/island";
import type { Playable } from "../../../engine/scenes";
import type { SceneLine } from "../../../engine/story/types";
import { flat } from "./art";
import { SPEAKING } from "./actions";
import { Character, type Acting, type Shot } from "./Player";
import { lookFor } from "./World";

export type Actor = { name: string; at: THREE.Vector3 };
// Where everyone stands: you, the people you talk with, and (inside) the room's walls, which no shot passes.
export type Staging = { you: THREE.Vector3; actors: Actor[]; wide: Shot; bounds: THREE.Box3 | null };

const UP = new THREE.Vector3(0, 1, 0);
const EYE = 1.45;

// The people speaking, other than you: the one you talk with first, then anyone else with a line.
export function speakers(p: Playable): string[] {
  const names = new Set<string>(p.scene.with ? [p.scene.with] : []);
  for (const l of p.lines) if (l.speaker && l.speaker !== "You") names.add(l.speaker);
  return [...names];
}

// Out of doors: the one you talk with stands 1.7 in front of you, anyone else a little to each side.
export function standOutside(p: Playable, you: THREE.Vector3, facing: THREE.Vector3): Staging {
  const f = facing.clone().setY(0).normalize();
  const actors = speakers(p).map((name, i) => {
    const turn = i === 0 ? 0 : (i % 2 ? 1 : -1) * 0.75;
    return { name, at: you.clone().add(f.clone().applyAxisAngle(UP, turn).multiplyScalar(i === 0 ? 1.7 : 1.9)) };
  });
  const mid = actors.length > 0 ? you.clone().lerp(actors[0].at, 0.5) : you.clone().addScaledVector(f, 1);
  const side = new THREE.Vector3().crossVectors(f, UP).normalize();
  return { you, actors, wide: { from: mid.clone().addScaledVector(side, 3.6).setY(mid.y + 1.8), look: mid.clone().setY(mid.y + 1) }, bounds: null };
}

// The shot for one line: over your shoulder on whoever else speaks, over theirs on you, wide when it is told. Both
// over-the-shoulder shots stay on one side of the line between you, so the cut never flips who stands where.
export function shotFor(line: SceneLine, s: Staging): Shot {
  const other = s.actors[0];
  if (!line.speaker || !other) return s.wide;
  const speaker = line.speaker === "You" ? null : (s.actors.find((a) => a.name === line.speaker) ?? other);
  const from = speaker ? s.you : other.at;
  const to = speaker ? speaker.at : s.you;
  const back = from.clone().sub(to).setY(0).normalize();
  const side = new THREE.Vector3().crossVectors(other.at.clone().sub(s.you).setY(0).normalize(), UP).normalize();
  const cam = from.clone().addScaledVector(back, 1.05).addScaledVector(side, 0.75);
  cam.y = from.y + 1.75;
  if (s.bounds) s.bounds.clampPoint(cam, cam);
  return { from: cam, look: to.clone().setY(to.y + EYE - 0.1) };
}

// Your view for reading: at eye height, looking down at the page in your hands.
export function readShot(you: THREE.Vector3, facing: THREE.Vector3): Shot {
  const f = facing.clone().setY(0).normalize();
  return { from: you.clone().setY(you.y + 1.6), look: you.clone().addScaledVector(f, 1.2).setY(you.y + 0.9) };
}

// You and the people speaking, each turned to face the other.
// The gesture of whoever is speaking: the talk clip, looping while the line shows.
const GESTURE: Acting = { clip: SPEAKING, started: null };

// `speaking`: the speaker of the line showing ("You" for you), who gestures as they speak.
export function SceneActors({ staging, look, speaking }: { staging: Staging; look: Look; speaking: string | null }) {
  const looks = useMemo(() => new Map(staging.actors.map((a) => [a.name, lookOf(lookFor(a.name))])), [staging]);
  const faceTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z);
  const first = staging.actors[0]?.at;
  return (
    <>
      <group position={staging.you} rotation-y={first ? faceTo(staging.you, first) : 0}>
        <Character look={look} speed={0} action={speaking === "You" ? GESTURE : null} />
      </group>
      {staging.actors.map((a) => (
        <group key={a.name} position={a.at} rotation-y={faceTo(a.at, staging.you)}>
          <Character look={looks.get(a.name)!} speed={0} action={a.name === speaking ? GESTURE : null} />
        </group>
      ))}
    </>
  );
}

// The soft marker over the place where a scene is waiting: a faint column of light you can see from afar.
export function SceneMarker({ at }: { at: THREE.Vector3 }) {
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe3a3"), transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }), []);
  return (
    <group position={at}>
      <mesh material={glow} position-y={4}>
        <cylinderGeometry args={[0.5, 0.9, 8, 12, 1, true]} />
      </mesh>
      <mesh material={flat("#ffe3a3")} position-y={0.05} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.8, 1, 24]} />
      </mesh>
    </group>
  );
}

// The next story step: the same column of light, with its price on a small sign over it that always faces you.
export function StepMarker({ at, label }: { at: THREE.Vector3; label: string }) {
  const sign = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 96;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#FBF8F2";
    c.fillRect(0, 0, 256, 96);
    c.strokeStyle = "#1A2741";
    c.lineWidth = 8;
    c.strokeRect(4, 4, 248, 88);
    c.fillStyle = "#1A2741";
    c.font = "700 44px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(label, 128, 50);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map, depthTest: false, toneMapped: false });
  }, [label]);
  return (
    <group position={at}>
      <SceneMarker at={new THREE.Vector3()} />
      <sprite material={sign} position-y={2.4} scale={[1.6, 0.6, 1]} renderOrder={10} />
    </group>
  );
}

// Inside a room: the one you talk with where they are in the room (or by the back wall), anyone else beside them,
// you where you stand; the wide view is the room's own view, and no shot leaves the room: every camera stays inside
// the four walls and under the ceiling. Someone seated (the tavern) gets up: the people speaking stand
// at the room's `stage` instead. `origin` is the middle of the floor the scene plays on (its level), and you stand on
// it too; `ceiling` is how high the ceiling is over that floor.
// `wide`: the room's view from above, or null at eye level, where the wide view is from the front corner on the right.
export function standInside(p: Playable, room: { width: number; depth: number }, origin: THREE.Vector3, ceiling: number, people: { name: string; at: [number, number]; sit: boolean }[], stage: [number, number] | null, wide: Shot | null): Staging {
  const spot = (x: number, z: number) => new THREE.Vector3(origin.x + x, origin.y, origin.z + z);
  const names = speakers(p);
  const own = (name: string) => people.find((q) => q.name === name && !q.sit);
  const first = own(names[0]);
  const base = first ? spot(...first.at) : stage ? spot(...stage) : spot(0, -room.depth / 2 + 0.9);
  const actors = names.map((name, i) => {
    const o = own(name);
    if (o) return { name, at: spot(...o.at) };
    return { name, at: base.clone().add(new THREE.Vector3((i % 2 ? 1 : -1) * 0.9 * Math.ceil(i / 2), 0, 0)) };
  });
  const inset = 0.25;
  const bounds = new THREE.Box3(spot(-room.width / 2 + inset, -room.depth / 2 + inset).setY(origin.y + 0.5), spot(room.width / 2 - inset, room.depth / 2 - inset).setY(origin.y + ceiling - inset));
  // You stand 1.5 from the one you talk with, toward the door, so both shots have room.
  const toDoor = spot(0, room.depth / 2).sub(base).setY(0).normalize();
  const stand = base.clone().addScaledVector(toDoor, 1.5);
  stand.x = Math.min(Math.max(stand.x, origin.x - room.width / 2 + 0.4), origin.x + room.width / 2 - 0.4);
  stand.z = Math.min(stand.z, origin.z + room.depth / 2 - 0.4);
  stand.y = origin.y;
  const mid = actors.length > 0 ? stand.clone().lerp(actors[0].at, 0.5) : stand.clone();
  const corner = { from: bounds.max.clone().setY(Math.min(origin.y + 2.2, bounds.max.y)), look: mid.setY(origin.y + 1) };
  return { you: stand, actors, wide: wide ?? corner, bounds };
}

// Something on the island you can tap: the step's marker, the bottle, a door, a settler, your companion, the fire,
// the wreck. A tap (not a drag) calls `onTap` with the spot it hit; the pointer shows over it. Without `onTap` (the
// fire before it is lit) taps pass through.
export function Tappable({ onTap, children }: { onTap?: (point: Vec2) => void; children: React.ReactNode }) {
  if (!onTap) return <group>{children}</group>;
  return (
    <group
      onClick={(e) => {
        if (e.delta > 6) return;
        e.stopPropagation();
        onTap([e.point.x, e.point.z]);
      }}
      onPointerOver={() => void (document.body.style.cursor = "pointer")}
      onPointerOut={() => void (document.body.style.cursor = "")}
    >
      {children}
    </group>
  );
}
