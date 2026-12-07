"use client";

// One shot of a cutscene (engine/cutscenes.ts): the camera cuts to the shot's fixed view and holds it, you walk your
// path and the sloop sails its path, evenly over the shot's seconds; then `onEnd`. A new shot is a new component
// (WalkWorld keys it by the shot), so every shot starts from its own beginning.
// A shot's `act` loops its action's clip in place for the whole shot, with the prop in hand; `pet` walks your
// companion along its path; `people` stand (or lie, or sit) where the shot puts them. `onLoop` gets each loop of the
// action (sparks for a strike, the action's sound).
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { lookOf, type Look } from "../../../engine/avatar";
import type { CompanionType } from "../../../engine/choices";
import type { CutShot } from "../../../engine/cutscenes";
import type { Vec2 } from "../../../engine/island";
import { CLIPS, type Clip } from "./actions";
import type { Action, Prop } from "../../../engine/names";
import { groundY } from "./ground";
import { Character, PetFigure, type Shot } from "./Player";
import { Boat, lookFor } from "./World";

const above = (p: Vec2, up: number) => new THREE.Vector3(p[0], Math.max(0, groundY(p[0], p[1])) + up, p[1]);
const along = (path: [Vec2, Vec2], k: number): Vec2 => [path[0][0] + (path[1][0] - path[0][0]) * k, path[0][1] + (path[1][1] - path[0][1]) * k];
const heading = (path: [Vec2, Vec2]) => Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]);

const facing = (from: Vec2, to: Vec2) => Math.atan2(to[0] - from[0], to[1] - from[1]);

export function CutShotPlayer({ shot, look, companion, camera, onEnd, onLoop }: { shot: CutShot; look: Look; companion: CompanionType; camera: React.RefObject<Shot | null>; onEnd: () => void; onLoop: (action: Action, loop: number, hand: THREE.Vector3) => void }) {
  const you = useRef<THREE.Group>(null);
  const ship = useRef<THREE.Group>(null);
  const pet = useRef<THREE.Group>(null);
  const petSpeed = useRef(0);
  // The action loops for the whole shot: its clip repeated as often as the shot is long.
  const acting = useMemo(() => {
    if (!shot.act) return null;
    const c = CLIPS[shot.act.action as Action];
    const clip: Clip = c.seconds > 0 ? { ...c, loops: Math.ceil(shot.seconds / c.seconds) } : c;
    return { clip, started: null };
  }, [shot]);
  const start = useRef(0);
  const ended = useRef(false);
  useEffect(() => {
    camera.current = { from: above(shot.from, shot.high), look: above(shot.look, 1) };
  }, [shot, camera]);
  // The shot's clock starts on its first frame: a frame can be drawn before the effect above has run.
  useFrame(() => {
    if (start.current === 0) start.current = performance.now();
    const t = (performance.now() - start.current) / 1000;
    const k = Math.min(1, t / shot.seconds);
    if (shot.you && you.current) {
      const [x, z] = along(shot.you, k);
      you.current.position.set(x, Math.max(0, groundY(x, z)), z);
      you.current.rotation.y = heading(shot.you);
    }
    if (shot.pet && pet.current) {
      const [x, z] = along(shot.pet, k);
      pet.current.position.set(x, Math.max(0, groundY(x, z)), z);
      pet.current.rotation.y = heading(shot.pet);
      petSpeed.current = t < shot.seconds ? Math.hypot(shot.pet[1][0] - shot.pet[0][0], shot.pet[1][1] - shot.pet[0][1]) / shot.seconds : 0;
    }
    if (shot.ship && ship.current) {
      const [x, z] = along(shot.ship, k);
      ship.current.position.set(x, 0, z);
      ship.current.rotation.y = heading(shot.ship);
    }
    if (t >= shot.seconds && !ended.current) {
      ended.current = true;
      onEnd();
    }
  });
  const walked = shot.you ? Math.hypot(shot.you[1][0] - shot.you[0][0], shot.you[1][1] - shot.you[0][1]) : 0;
  return (
    <>
      {shot.you && (
        <group ref={you}>
          <Character look={look} speed={walked / shot.seconds} />
        </group>
      )}
      {shot.act && (
        <group position={above(shot.act.at, groundY(...shot.act.at) < 0 ? -0.4 : 0)} rotation-y={facing(shot.act.at, shot.act.face)}>
          <Character look={look} speed={0} action={acting} prop={shot.act.prop as Prop | null} onLoop={(i, hand) => onLoop(shot.act!.action as Action, i, hand)} />
        </group>
      )}
      {shot.pet && (
        <group ref={pet}>
          <Suspense fallback={null}>
            <PetFigure type={companion} speed={petSpeed} />
          </Suspense>
        </group>
      )}
      {shot.people.map((p) => (
        <People key={p.name} person={p} />
      ))}
      {shot.ship && (
        <Suspense fallback={null}>
          <Boat kind="sloop" boat={ship} />
        </Suspense>
      )}
    </>
  );
}

function People({ person }: { person: CutShot["people"][number] }) {
  const look = useMemo(() => lookOf(lookFor(person.name)), [person.name]);
  return (
    <group position={above(person.at, person.pose === "sit" ? 0.5 : 0)} rotation-y={facing(person.at, person.face)}>
      <Character look={look} speed={0} pose={person.pose} />
    </group>
  );
}
