"use client";

// Going inside: one small room per door, its floor tiles' size, drawn out at sea (ROOM_AT) while the island is
// hidden. Four walls and a ceiling, the door in the front wall: you see it at eye level from behind you,
// or from above with the ceiling off, and never anything outside. Walking back into the door takes you out.
// Furniture comes from the Kenney kits in public/models/rooms.glb; wall and flat things (chalk copies, the board,
// knots, papers, charts) are plain blocks in the kits' colors. What stands in each room is ROOMS in engine/island.ts.
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { StaticCollider, type BVHEcctrlApi } from "bvhecctrl";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { lookOf } from "../../../engine/avatar";
import { FOOTPRINT, LEVEL_RISE, levelOf, railsAround, rampOf, slabsAround, stepsOf, type Door, type Flight, type Rock, type RoomPerson, type RoomThing, type ThingKind, type Vec2 } from "../../../engine/island";
import { block, flat, partsOf } from "./art";
import type { InsideView, RoomBox, Sky, View } from "./comfort";
import { Character, type Shot } from "./Player";
import { lookFor } from "./World";

// Where every room stands: far out at sea to the south, past the fog, where no island reaches.
export const ROOM_AT: Vec2 = [0, 1000];
const WALL = 2.8;
const SKIN = 0.15;
// The lamp room's walls stop at waist height, with glass above them up to its ceiling.
const LOW = 0.9;
const GLASS_TOP = 2.6;
// The way in through the front wall: a door, or a cave's mouth.
const DOOR = { width: 1.1, height: 2.1 };
const MOUTH = { width: 3.4, height: 2 };

// Rooms are laid out with the door at +z. A point in the room, in world units.
export const inRoom = (p: Vec2, y = 0) => new THREE.Vector3(ROOM_AT[0] + p[0], y, ROOM_AT[1] + p[1]);

// Where you stand when you come in: a step inside the door, facing in.
export const entry = (door: Door) => inRoom([0, door.room.depth / 2 - 1.1], 1.2);

// The floor you stand on and the ceiling over it: the floor above (its underside), or the room's own ceiling on the
// top level, over the lamp room's glass.
export function boxOf(door: Door, glass: boolean, level: number): RoomBox {
  const levels = door.room.levels ?? 1;
  const top = (levels - 1) * LEVEL_RISE;
  const ceiling = level < levels - 1 ? (level + 1) * LEVEL_RISE - 0.1 : top + (glass ? GLASS_TOP : WALL);
  return { width: door.room.width, depth: door.room.depth, floor: level * LEVEL_RISE, ceiling };
}
// A view in the room's own frame, placed in the world.
export const shotOf = (v: View): Shot => ({ from: inRoom([v.from[0], v.from[2]], v.from[1]), look: inRoom([v.look[0], v.look[2]], v.look[1]) });

// A pane that shows the sky: its top the sky's zenith, its foot the horizon.
function skyPane(w: number, h: number, sky: Sky): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const top = new THREE.Color(sky.zenith);
  const low = new THREE.Color(sky.horizon);
  const pos = g.getAttribute("position");
  const colors: number[] = [];
  for (let i = 0; i < pos.count; i++) (pos.getY(i) > 0 ? top : low).toArray(colors, colors.length);
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return g;
}
const SKY_GLASS = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

const mid = (r: { x: [number, number]; z: [number, number] }): Vec2 => [(r.x[0] + r.x[1]) / 2, (r.z[0] + r.z[1]) / 2];
const size = (r: { x: [number, number]; z: [number, number] }) => [r.x[1] - r.x[0], r.z[1] - r.z[0]] as const;

// `view`: eye level, with the ceiling on, or from above, with the ceiling off and nothing above the floor `shown`
// drawn (the lighthouse's floors above, and the walls past that floor's height). `ghost`: a piece of furniture being placed, drawn where it would stand, with no collider.
// `cave`: stone walls, rocks against them, a rock mouth and no window. `flights`: stairs up to the levels above,
// each floor above with a hole over its flight and rails round the hole. `onLevel`: you stepped onto another level.
export function Room({ door, glass, cave, floor, things, rocks, flights, ghost, people, sky, player, view, shown, onLeave, onLevel }: { door: Door; glass: boolean; cave: boolean; floor: string; things: RoomThing[]; rocks: Rock[]; flights: Flight[]; ghost: RoomThing | null; people: RoomPerson[]; sky: Sky; player: React.RefObject<BVHEcctrlApi | null>; view: InsideView; shown: number; onLeave: () => void; onLevel: (level: number) => void }) {
  const { width: w, depth: d } = door.room;
  const levels = door.room.levels ?? 1;
  // Walls stand full height, or, in the lamp room, waist high with glass above all round. With levels, the walls
  // rise to the top level's floor first; the colliders reach above every level. From above, they stop at the
  // shown floor's own height.
  const top = (levels - 1) * LEVEL_RISE;
  const low = glass ? LOW : WALL;
  const tall = levels * LEVEL_RISE;
  const above = view === "above";
  const high = above ? Math.min(top + low, shown * LEVEL_RISE + WALL) : top + low;
  const panes = !above || shown === levels - 1;
  const lid = boxOf(door, glass, levels - 1).ceiling;
  const open = cave ? MOUTH : DOOR;
  const side = (w + SKIN * 2 - open.width) / 2;
  const pane = useMemo(() => skyPane(1, glass ? GLASS_TOP - LOW : 0.8, sky), [glass, sky]);
  const mouth = useMemo(() => skyPane(MOUTH.width, MOUTH.height, sky), [sky]);
  // Walking back into the doorway on the floor you came in on takes you out, once.
  const left = useRef(false);
  const level = useRef(0);
  useFrame(() => {
    const p = player.current?.group?.position;
    if (!p) return;
    const now = levelOf(p.y - 0.85, levels);
    if (now !== level.current) {
      level.current = now;
      onLevel(now);
    }
    if (left.current) return;
    if (p.y - 0.85 < 1 && p.z - ROOM_AT[1] > d / 2 - 0.45 && Math.abs(p.x - ROOM_AT[0]) < 0.7) {
      left.current = true;
      onLeave();
    }
  });
  // A dark room round the lit one: the scene's background while you are inside.
  const scene = useThree((st) => st.scene);
  useEffect(() => {
    const was = scene.background;
    scene.background = new THREE.Color("#2b2420");
    return () => void (scene.background = was);
  }, [scene]);
  const wood = flat("#8f6440");
  const wall = flat(cave ? "#6b645d" : "#e6d3b3");
  const rock = flat("#7a736b");
  const stone = flat("#9d978f");
  const beam = flat("#6e4e33");
  const shows = (level: number) => !above || level <= shown;
  return (
    <group>
      <mesh geometry={block(w + SKIN * 2, 0.1, d + SKIN * 2)} material={flat(floor)} position={inRoom([0, 0], -0.05)} />
      <mesh geometry={block(w + SKIN * 2, high, SKIN)} material={wall} position={inRoom([0, -d / 2 - SKIN / 2], high / 2)} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={block(SKIN, high, d)} material={wall} position={inRoom([s * (w / 2 + SKIN / 2), 0], high / 2)} />
      ))}
      {/* The front wall, either side of the way in and over it. */}
      {[-1, 1].map((s) => (
        <mesh key={`f${s}`} geometry={block(side, high, SKIN)} material={wall} position={inRoom([s * (open.width + side) / 2, d / 2 + SKIN / 2], high / 2)} />
      ))}
      <mesh geometry={block(open.width, high - open.height, SKIN)} material={wall} position={inRoom([0, d / 2 + SKIN / 2], (high + open.height) / 2)} />
      {cave ? (
        // The cave's mouth: daylight beyond, no island.
        <mesh geometry={mouth} material={SKY_GLASS} position={inRoom([0, d / 2 + SKIN], MOUTH.height / 2)} rotation-y={Math.PI} />
      ) : (
        <>
          {/* The door, shut, in its frame. */}
          <mesh geometry={block(DOOR.width, DOOR.height, 0.06)} material={beam} position={inRoom([0, d / 2 + SKIN * 0.7], DOOR.height / 2)} />
          {[-0.55, 0.55].map((x) => (
            <mesh key={x} geometry={block(0.12, 2.1, 0.12)} material={wood} position={inRoom([x, d / 2], 1.05)} />
          ))}
          <mesh geometry={block(1.22, 0.14, 0.12)} material={wood} position={inRoom([0, d / 2], 2.12)} />
        </>
      )}
      {/* The ceiling, at eye level only: beams under boards, rock in a cave, stone over the lamp room. */}
      {!above && (
        <>
          <mesh geometry={block(w + SKIN * 2, 0.1, d + SKIN * 2)} material={cave ? rock : glass ? stone : wood} position={inRoom([0, 0], lid + 0.05)} />
          {!cave && !glass && Array.from({ length: Math.floor(d / 1.5) }, (_, i) => <mesh key={`b${i}`} geometry={block(w, 0.16, 0.16)} material={beam} position={inRoom([0, -d / 2 + 0.75 + i * 1.5], lid - 0.08)} />)}
        </>
      )}
      {glass && panes ? (
        <>
          {[0, Math.PI].map((turn) => (
            <mesh key={turn} geometry={pane} material={SKY_GLASS} position={inRoom([0, turn ? d / 2 : -d / 2], top + low + (GLASS_TOP - LOW) / 2)} rotation-y={turn} scale={[w, 1, 1]} />
          ))}
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={pane} material={SKY_GLASS} position={inRoom([s * (w / 2), 0], top + low + (GLASS_TOP - LOW) / 2)} rotation-y={-s * (Math.PI / 2)} scale={[d, 1, 1]} />
          ))}
        </>
      ) : (
        !cave &&
        !glass && (
          <>
            {/* The window on the left wall shows the sky at your local time. */}
            <mesh geometry={pane} material={SKY_GLASS} position={inRoom([-w / 2 + 0.01, -d / 4], 1.6)} rotation-y={Math.PI / 2} />
            <mesh geometry={block(0.06, 0.08, 1.1)} material={wood} position={inRoom([-w / 2 + 0.04, -d / 4], 1.6)} />
            <mesh geometry={block(0.06, 0.9, 0.08)} material={wood} position={inRoom([-w / 2 + 0.04, -d / 4], 1.6)} />
          </>
        )
      )}
      {/* The floors above, the steps up to each and the rails round each stairwell. */}
      {flights.map((f, i) => (
        <group key={i} visible={shows(f.level)}>
          {shows(f.level + 1) && slabsAround(w, d, f).map((r, j) => (
            <mesh key={`s${j}`} geometry={block(size(r)[0], 0.1, size(r)[1])} material={flat(floor)} position={inRoom(mid(r), (f.level + 1) * LEVEL_RISE - 0.05)} />
          ))}
          {stepsOf(f).map((s, j) => (
            <mesh key={`t${j}`} geometry={block(size(s)[0], s.h, size(s)[1])} material={stone} position={inRoom(mid(s), f.level * LEVEL_RISE + s.h / 2)} />
          ))}
          {shows(f.level + 1) && railsAround(f).map((r, j) => (
            <mesh key={`r${j}`} geometry={block(size(r)[0], 1, size(r)[1])} material={wood} position={inRoom(mid(r), (f.level + 1) * LEVEL_RISE + 0.5)} />
          ))}
        </group>
      ))}
      {rocks.map(([x, z, rw, rh, rd], i) => (
        <mesh key={`k${i}`} geometry={block(rw, rh, rd)} material={rock} position={inRoom([x, z], rh / 2)} />
      ))}
      {[...things, ...(ghost ? [ghost] : [])].map((t, i) => (
        <group key={i} visible={shows(t.level ?? 0)} position={inRoom(t.at, (t.level ?? 0) * LEVEL_RISE + (t.y ?? 0))} rotation-y={t.turn ?? 0}>
          <Thing kind={t.kind} night={sky.night} />
        </group>
      ))}
      {people.map((p) => (
        <group key={p.name} visible={shows(p.level)} position={inRoom(p.at, p.level * LEVEL_RISE)} rotation-y={p.turn ?? Math.atan2(-p.at[0], d / 2 - p.at[1])}>
          <Character look={lookOf(lookFor(p.name))} speed={0} pose={p.sit ? "sit" : "walk"} />
        </group>
      ))}
      <StaticCollider bvhName="room">
        <mesh position={inRoom([0, 0], -0.25)} visible={false}>
          <boxGeometry args={[w + 2, 0.5, d + 2]} />
        </mesh>
        <mesh position={inRoom([0, -d / 2 - 0.5], tall / 2)} visible={false}>
          <boxGeometry args={[w + 2, tall, 1]} />
        </mesh>
        <mesh position={inRoom([0, d / 2 + 0.5], tall / 2)} visible={false}>
          <boxGeometry args={[w + 2, tall, 1]} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={inRoom([side * (w / 2 + 0.5), 0], tall / 2)} visible={false}>
            <boxGeometry args={[1, tall, d + 2]} />
          </mesh>
        ))}
        {things.flatMap((t, i) => {
          const f = FOOTPRINT[t.kind];
          return f
            ? [
                <mesh key={i} position={inRoom(t.at, (t.level ?? 0) * LEVEL_RISE + 0.75)} rotation-y={t.turn ?? 0} visible={false}>
                  <boxGeometry args={[f[0], 1.5, f[1]]} />
                </mesh>,
              ]
            : [];
        })}
        {rocks.map(([x, z, rw, rh, rd], i) => (
          <mesh key={`k${i}`} position={inRoom([x, z], rh / 2)} visible={false}>
            <boxGeometry args={[rw, rh, rd]} />
          </mesh>
        ))}
        {flights.flatMap((f, i) => {
          const ramp = rampOf(f);
          const [side, end] = railsAround(f);
          return [
            ...slabsAround(w, d, f).map((r, j) => (
              <mesh key={`s${i}${j}`} position={inRoom(mid(r), (f.level + 1) * LEVEL_RISE - 0.1)} visible={false}>
                <boxGeometry args={[size(r)[0], 0.2, size(r)[1]]} />
              </mesh>
            )),
            ...[side, end].map((r, j) => (
              <mesh key={`r${i}${j}`} position={inRoom(mid(r), (f.level + 1) * LEVEL_RISE + 0.6)} visible={false}>
                <boxGeometry args={[size(r)[0], 1.2, size(r)[1]]} />
              </mesh>
            )),
            // The flight's open side, on its own level: you step on at its foot, never from the side.
            <mesh key={`w${i}`} position={inRoom(mid(side), f.level * LEVEL_RISE + LEVEL_RISE / 2)} visible={false}>
              <boxGeometry args={[size(side)[0], LEVEL_RISE, size(side)[1]]} />
            </mesh>,
            <mesh key={`p${i}`} position={inRoom([ramp.x, ramp.z], ramp.y)} rotation-x={ramp.tilt} visible={false}>
              <boxGeometry args={[ramp.width, 0.3, ramp.length]} />
            </mesh>,
          ];
        })}
      </StaticCollider>
    </group>
  );
}

// The kit model for a thing, and how much it is scaled to stand at a person's size (a table top at hip height).
const ROOMS_GLB = "/models/rooms.glb";
useGLTF.preload(ROOMS_GLB);
const KIT: Partial<Record<ThingKind, [string, number]>> = {
  bed: ["bedSingle", 1.7],
  bunk: ["bedBunk", 1.8],
  shelf: ["bookcaseOpen", 2],
  table: ["table", 2.1],
  "chart-table": ["tableCross", 2.1],
  "cloth-table": ["tableCloth", 2.1],
  chair: ["chair", 2],
  rug: ["rugRectangle", 1.2],
  plant: ["pottedPlant", 1.6],
  "sea-chest": ["chest", 0.5],
  barrel: ["barrel", 0.45],
  crate: ["crate", 0.5],
  firewood: ["log_stack", 1.8],
  "fire-pit": ["campfire_stones", 2.4],
  "standing-lantern": ["lantern", 1],
  bottle: ["bottle", 0.35],
};

// A kit model standing on the floor, centred on its spot.
function Model({ name, scale }: { name: string; scale: number }) {
  const { scene } = useGLTF(ROOMS_GLB);
  const { parts, offset } = useMemo(() => {
    const { parts } = partsOf(scene, name);
    const box = new THREE.Box3();
    for (const p of parts) {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox!.clone().applyMatrix4(p.local));
    }
    const c = box.getCenter(new THREE.Vector3());
    return { parts, offset: new THREE.Vector3(-c.x, -box.min.y, -c.z) };
  }, [scene, name]);
  return (
    <group scale={scale}>
      <group position={offset}>
        {parts.map((p, i) => (
          <mesh key={i} geometry={p.geometry} material={p.material} matrixAutoUpdate={false} matrix={p.local} />
        ))}
      </group>
    </group>
  );
}

const C = { wood: "#8f6440", light: "#c99a66", dark: "#5e4330", iron: "#5b5f66", stone: "#9d978f", cloth: "#d9cbb0", paper: "#efe6cf", chalk: "#f4f1ea", rope: "#cdb68a", tarp: "#7c8a6a", red: "#a8553f" };

// One thing, as a few blocks on the floor at its own origin (or flat on the wall behind it for the wall things).
function Thing({ kind, night }: { kind: ThingKind; night: boolean }) {
  const b = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, key = `${x},${y},${z}`) => <mesh key={key} geometry={block(w, h, d)} material={flat(color)} position={[x, y + h / 2, z]} />;
  const glow = useMemo(() => new THREE.Color("#ffd38a").multiplyScalar(night ? 2.6 : 1.6), [night]);
  const flame = (x: number, y: number, z: number, r = 0.08) => (
    <mesh key={`f${x},${y},${z}`} position={[x, y, z]}>
      <sphereGeometry args={[r, 8, 6]} />
      <meshBasicMaterial color={glow} toneMapped={false} />
    </mesh>
  );
  const kit = KIT[kind];
  if (kit) {
    return (
      <>
        <Model name={kit[0]} scale={kit[1]} />
        {kind === "fire-pit" && flame(0, 0.25, 0, 0.22)}
        {kind === "standing-lantern" && flame(0, 1.3, 0, 0.07)}
      </>
    );
  }
  switch (kind) {
    case "chart-tube":
      return <mesh geometry={block(0.12, 0.12, 0.8)} material={flat(C.dark)} position={[0, 0.06, 0]} rotation-y={0.5} />;
    case "star-chart":
      return <>{[b(0.7, 0.02, 0.5, C.paper), b(0.08, 0.08, 0.5, C.paper, -0.35, 0)]}</>;
    case "chalk-wall":
      // Chalk copies of the carvings, rows of marks across the back wall.
      return <>{Array.from({ length: 12 }, (_, i) => b(0.28, 0.22, 0.02, C.chalk, -1.1 + (i % 4) * 0.72, 0.8 + Math.floor(i / 4) * 0.5, 0, `c${i}`))}</>;
    case "papers":
      return <>{[-0.3, 0.1, 0.35].map((x, i) => b(0.32, 0.01, 0.42, C.paper, x, 0, i * 0.15 - 0.1, `p${i}`))}</>;
    case "pinned":
      return <>{[b(0.4, 0.5, 0.02, C.paper, -0.25, 1.1), b(0.4, 0.5, 0.02, C.paper, 0.22, 1.16)]}</>;
    case "board":
      // A board on the wall, papers pinned to it.
      return <>{[b(0.8, 0.6, 0.04, C.light, 0, 1.2), b(0.22, 0.28, 0.02, C.paper, -0.18, 1.32, 0.03), b(0.22, 0.2, 0.02, C.paper, 0.16, 1.24, 0.03)]}</>;
    case "bench":
      return <>{[b(0.35, 0.06, 1.6, C.light, 0, 0.42), b(0.3, 0.42, 0.06, C.wood, 0, 0, -0.7), b(0.3, 0.42, 0.06, C.wood, 0, 0, 0.7)]}</>;
    case "lantern":
      return <>{[b(0.14, 0.04, 0.14, C.iron, 0, 0.8), flame(0, 0.9, 0, 0.06)]}</>;
    case "forge":
      return <>{[b(1, 0.9, 0.9, C.stone), b(0.5, 0.12, 0.4, C.dark, 0, 0.9), flame(0, 1.02, 0, 0.12)]}</>;
    case "workbench":
      return <>{[b(0.7, 0.08, 1.6, C.light, 0, 0.8), b(0.6, 0.8, 0.08, C.wood, 0, 0, -0.7), b(0.6, 0.8, 0.08, C.wood, 0, 0, 0.7), b(0.2, 0.1, 0.4, C.iron, 0, 0.88, 0.2)]}</>;
    case "tool-rack":
      return <>{[b(1, 0.08, 0.06, C.wood, 0, 1.6), ...[-0.35, -0.1, 0.15, 0.4].map((x, i) => b(0.06, 0.5, 0.03, i % 2 ? C.iron : C.wood, x, 1.1, 0.03, `t${i}`))]}</>;
    case "knots":
      // A hundred knots: rows of short rope ends on the back wall.
      return <>{Array.from({ length: 20 }, (_, i) => b(0.05, 0.22, 0.03, C.rope, -1.15 + (i % 10) * 0.25, 1.1 + Math.floor(i / 10) * 0.45, 0, `k${i}`))}</>;
    case "boat-tarp":
      return <>{[b(1.2, 0.7, 3, C.tarp), b(0.9, 0.2, 2.6, C.tarp, 0, 0.7)]}</>;
    case "case":
      return <>{[b(0.5, 0.25, 0.9, C.dark), b(0.08, 0.06, 0.06, C.iron, 0, 0.25, 0.3)]}</>;
    case "cradle":
      return <>{[b(1.1, 0.5, 1.1, C.stone), b(0.8, 0.12, 0.8, C.dark, 0, 0.5)]}</>;
    case "lamp":
      return <>{[b(0.6, 0.18, 0.6, C.iron, 0, 0.62), flame(0, 0.95, 0, 0.22)]}</>;
    case "herbs":
      // Bundles of drying herbs hung from a rope along the wall.
      return <>{[b(1.5, 0.04, 0.04, C.rope, 0, 1.68, 0.02), ...[-0.6, -0.3, 0, 0.3, 0.6].map((x, i) => b(0.14, 0.35, 0.08, i % 2 ? C.tarp : "#6f8f4e", x, 1.3, 0.04, `h${i}`))]}</>;
    case "logbook":
      return <>{[b(0.36, 0.06, 0.26, C.red), b(0.32, 0.02, 0.22, C.paper, 0, 0.06)]}</>;
    case "telescope":
      // A brass tube on three legs, tipped up toward the sea.
      return (
        <>
          {[b(0.05, 1.1, 0.05, C.wood, -0.2, 0, -0.1, "l1"), b(0.05, 1.1, 0.05, C.wood, 0.2, 0, -0.1, "l2"), b(0.05, 1.1, 0.05, C.wood, 0, 0, 0.2, "l3")]}
          <mesh geometry={block(0.14, 0.14, 0.9)} material={flat("#b08d4a")} position={[0, 1.2, 0.1]} rotation-x={-0.25} />
        </>
      );
    case "bedroll":
      return <>{[b(0.7, 0.08, 1.7, C.cloth), b(0.5, 0.1, 0.3, C.paper, 0, 0.08, -0.62)]}</>;
    case "mugs":
      return <>{[-0.12, 0.12].map((x, i) => b(0.1, 0.12, 0.1, C.light, x, 0, i * 0.08, `m${i}`))}</>;
  }
}
