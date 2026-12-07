"use client";

// The rest of the world around the Day 1 beach: the home island's buildings on their unlock days, the people who
// live there, the other islands (in full only where you stand, simple shapes on the horizon everywhere else), fog
// over islands not yet found, milestone beacons, goods boats and the boat you sail.
import { Html, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { StaticCollider } from "bvhecctrl";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { defaultAvatar, lookOf, AVATAR_OPTIONS, AVATAR_COLORS, type AvatarChoice } from "../../../engine/avatar";
import { BOTTLE_AT, HOME_STRUCTURES, HOUSES, houseAt, houseTiles, obstaclesOn, PILLARS, PLACES, scatter, TILE, type Vec2 } from "../../../engine/island";
import type { StoryView } from "../../../engine/progress";
import { seeded } from "../../../engine/random";
import { block, flat, partsOf, shared } from "./art";
import { groundY } from "./ground";
import { settlerAt, SPEAKING } from "./actions";
import { Character, type Acting } from "./Player";
import { useWalk } from "./store";
import { Colliders, Many, One } from "./Props";
import { Tappable } from "./Scenes";

const HOME = "/models/home.glb";
const TOWN = "/models/town.glb";

// dy lifts a piece off the ground: a roof sits on top of its frame.
type Piece = { name: string; dx: number; dz: number; height: number; turn?: number; dy?: number };

// Each building is a few Kit pieces placed around its spot. Heights are in world units (you are 1.8 tall).
const BLUEPRINTS: Record<string, Piece[]> = {
  "lean-to": [],
  hut: [],
  "elias-hut": [{ name: "log_stack", dx: 3, dz: 0.5, height: 0.8 }],
  "elias-house": [],
  ruins: [
    { name: "statue_column", dx: -4, dz: 0, height: 4 },
    { name: "statue_columnDamaged", dx: 0, dz: -4, height: 2.6 },
    { name: "statue_column", dx: 4, dz: 0, height: 4 },
    { name: "statue_columnDamaged", dx: 0, dz: 4, height: 2 },
  ],
  garden: [
    ...[-1.5, 0, 1.5].flatMap((dx) => [-1, 1].map((dz) => ({ name: "crops_wheatStageB", dx, dz, height: 0.8 }))),
    { name: "fence_simple", dx: 0, dz: -2.4, height: 0.7 },
  ],
  tavern: [{ name: "flag", dx: 6, dz: 3, height: 3.5 }],
  colony: [],
  bunkhouse: [{ name: "log_stack", dx: 3, dz: 1, height: 0.8 }],
  // Nahla's herb garden round her hut (Day 114, 05).
  "nahla-hut": [-2.6, 2.6].flatMap((dx) => [-0.8, 0.8].map((dz) => ({ name: "crops_wheatStageB", dx, dz, height: 0.5 }))),
  workshop: [
    { name: "crate-bottles", dx: 3, dz: 1, height: 0.8 },
    { name: "log_stack", dx: -3, dz: 1, height: 0.9 },
  ],
  dock: [{ name: "structure-platform-dock", dx: 0, dz: 0, height: 1.6 }],
  market: [-4, 0, 4].map((dx) => ({ name: "tent_detailedOpen", dx, dz: 0, height: 2.4 })),
  "sea-caves": [{ name: "cliff_blockCave_stone", dx: 0, dz: 0, height: 7 }],
  "watchtower-south": [{ name: "tower-watch", dx: 0, dz: 0, height: 7 }],
  "watchtower-north": [{ name: "tower-watch", dx: 0, dz: 0, height: 7 }],
  "harbor-boom": [-6, -3, 0, 3, 6].map((dx) => ({ name: "log_stack", dx, dz: 0, height: 0.6 })),
  // 18 tall makes its base 6.4 wide, round the 6-wide rooms inside.
  lighthouse: [{ name: "tower-complete-large", dx: 0, dz: 0, height: 18 }],
};

function Building({ scene, at, turn, pieces }: { scene: THREE.Object3D; at: Vec2; turn: number; pieces: Piece[] }) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return (
    <>
      {pieces.map((p, i) => {
        const x = at[0] + p.dx * c + p.dz * s;
        const z = at[1] - p.dx * s + p.dz * c;
        return <One key={i} scene={scene} name={p.name} at={[x, z]} height={p.height} turn={turn + (p.turn ?? 0)} y={p.dy === undefined ? undefined : groundY(x, z) + p.dy} />;
      })}
    </>
  );
}

// A house from the Fantasy Town Kit's tiles (houseTiles in engine/island.ts).
function Kit({ scene, name }: { scene: THREE.Object3D; name: string }) {
  const parts = useMemo(() => partsOf(scene, name).parts, [scene, name]);
  return (
    <>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} matrixAutoUpdate={false} matrix={p.local} />
      ))}
    </>
  );
}

function House({ scene, at, turn, length, width, chimney, open }: { scene: THREE.Object3D; at: Vec2; turn: number; length: number; width: number; chimney: boolean; open: boolean }) {
  const tiles = useMemo(() => houseTiles(length, chimney, open, width), [length, chimney, open, width]);
  // The floor sits on the highest ground under the house, so no corner is buried; a stone footing fills down to the
  // lowest corner, so no corner floats.
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => groundY(at[0] + sx * TILE * width * 0.5, at[1] + sz * TILE * length * 0.5)));
  const y = Math.max(...corners, groundY(...at));
  const low = Math.min(...corners);
  return (
    <>
      <group position={[at[0], y + 0.05, at[1]]} rotation-y={turn} scale={TILE}>
        {tiles.map((t, i) => (
          <group key={i} position={[t.x, t.y, t.z]} rotation-y={t.turn}>
            <Kit scene={scene} name={t.name} />
          </group>
        ))}
      </group>
      {y - low > 0.05 && <mesh geometry={block(TILE * width, y + 0.35 - low, TILE * length)} material={flat("#8c857c")} position={[at[0], (y + 0.05 + low - 0.3) / 2, at[1]]} rotation-y={turn} />}
    </>
  );
}

// The home island's places and buildings that have opened by `day`, the Spring's pool from Day 5, and the
// lighthouse's lamp once it is lit on Day 28.
export function Buildings({ day }: { day: number }) {
  const { scene } = useGLTF(HOME);
  const { scene: town } = useGLTF(TOWN);
  const open = HOME_STRUCTURES.filter((h) => h.day <= day);
  const lamp = HOME_STRUCTURES.find((h) => h.key === "lighthouse")!;
  const built = useMemo(() => obstaclesOn(day).filter((o) => o.source === "structure" || o.source === "house"), [day]);
  return (
    <>
      {open.map((h) => (
        <Building key={h.key} scene={scene} at={h.at} turn={h.turn} pieces={BLUEPRINTS[h.key]} />
      ))}
      {open.flatMap((h) =>
        (HOUSES[h.key] ?? []).map((house, i) => <House key={`${h.key}${i}`} scene={town} at={houseAt(h, house)} turn={h.turn} length={house.length} width={house.width ?? 1} chimney={house.chimney} open={house.open ?? false} />),
      )}
      {day >= 5 && (
        <mesh position={[PLACES.spring[0], groundY(...PLACES.spring) + 0.9, PLACES.spring[1]]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[3.2, 20]} />
          <meshBasicMaterial color="#5cc4c4" transparent opacity={0.85} />
        </mesh>
      )}
      {day >= 28 && (
        <mesh position={[lamp.at[0], groundY(...lamp.at) + 17, lamp.at[1]]}>
          <sphereGeometry args={[0.7, 10, 8]} />
          <meshBasicMaterial color={new THREE.Color("#ffe2a0").multiplyScalar(2.4)} toneMapped={false} />
        </mesh>
      )}
      <StaticCollider>
        <Colliders items={built} />
      </StaticCollider>
    </>
  );
}

export function lookFor(name: string): AvatarChoice {
  const r = seeded(name, "look");
  const pick = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  return {
    ...defaultAvatar(),
    body: pick(AVATAR_OPTIONS.body),
    hair: pick(AVATAR_OPTIONS.hair),
    facialHair: pick(AVATAR_OPTIONS.facialHair),
    outfit: pick(AVATAR_OPTIONS.outfit),
    accessory: pick(AVATAR_OPTIONS.accessory),
    skin: Math.floor(r() * AVATAR_COLORS.skin.length),
    hairColor: Math.floor(r() * AVATAR_COLORS.hair.length),
    outfitColor: Math.floor(r() * AVATAR_COLORS.outfit.length),
  };
}

// The gesture of someone spoken to or speaking: the talk clip, looping while the line shows.
const GESTURE: Acting = { clip: SPEAKING, started: null };

// People on the island: allies and plain settlers, each walking slowly to and fro at the spot of their job.
function Settler({ name, job, index, line, bubble, onPick }: { name: string; job: string | null; index: number; line: string; bubble: boolean; onPick: (name: string, point: Vec2) => void }) {
  const ref = useRef<THREE.Group>(null);
  const look = useMemo(() => lookOf(lookFor(name)), [name]);
  const run = useWalk((s) => s.stepRun);
  const mine = run?.with?.name === name;
  // Strolling; going to the talk step's meeting point (and stopped there once within 0.05); or back to the stroll.
  const mode = useRef<"stroll" | "going" | "back">("stroll");
  const [stopped, setStopped] = useState(false);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const stroll = settlerAt(job, index, shared.time.value);
    if (mine) mode.current = "going";
    else if (mode.current === "going") mode.current = "back";
    const step = (to: Vec2, within: number) => {
      const dx = to[0] - g.position.x;
      const dz = to[1] - g.position.z;
      const d = Math.hypot(dx, dz);
      if (d <= within) return true;
      const k = Math.min(1, (1.6 * Math.min(dt, 0.1)) / d);
      const x = g.position.x + dx * k;
      const z = g.position.z + dz * k;
      g.position.set(x, Math.max(0, groundY(x, z)), z);
      g.rotation.y = Math.atan2(dx, dz);
      return false;
    };
    if (mode.current === "going" && run?.with) {
      const there = step(run.with.meet, 0.05);
      if (there) g.rotation.y = Math.atan2(run.with.to[0] - g.position.x, run.with.to[1] - g.position.z);
      if (there !== stopped) setStopped(there);
      return;
    }
    if (stopped) setStopped(false);
    if (mode.current === "back") {
      if (!step(stroll, 0.1)) return;
      mode.current = "stroll";
    }
    // Six units out and back at a stroll (0.75 a second), turning at each end.
    const there = (shared.time.value / 16 + index * 0.37) % 1 < 0.5;
    g.position.set(stroll[0], Math.max(0, groundY(...stroll)), stroll[1]);
    g.rotation.y = there ? Math.PI / 2 : -Math.PI / 2;
  });
  return (
    <group ref={ref}>
      <Tappable onTap={(point) => onPick(name, point)}>
        <Character look={look} speed={stopped ? 0 : 0.75} action={mine && stopped && run?.phase === "act" ? GESTURE : null} />
      </Tappable>
      {bubble && (
        <Html position={[0, 2.6, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <p className="bubble">
            <strong>{name}</strong> {line}
          </p>
        </Html>
      )}
    </group>
  );
}

// Settlers walking at their jobs; a tap on one picks them, and a bubble shows their line.
export function Settlers({ settlers, lines, bubbles, onPick }: { settlers: { name: string; job: string | null }[]; lines: Record<string, string>; bubbles: Set<string>; onPick: (name: string, point: Vec2) => void }) {
  return (
    <>
      {settlers.map((s, i) => (
        <Settler key={s.name} name={s.name} job={s.job} index={i} line={lines[s.name] ?? ""} bubble={bubbles.has(s.name)} onPick={onPick} />
      ))}
    </>
  );
}

const GLASS_GLOW = new THREE.Color("#5cc4c4").multiplyScalar(1.6);
const BEACH_GLB = "/models/beach.glb";
const FOREST_GLB = "/models/forest.glb";

// The owner's builds (engine/life.ts BUILDS), each where it was placed, facing the way it was placed. No colliders.
export function Placed({ items }: { items: StoryView["placed"] }) {
  const { scene: home } = useGLTF(HOME);
  const { scene: town } = useGLTF(TOWN);
  const { scene: beach } = useGLTF(BEACH_GLB);
  const { scene: forest } = useGLTF(FOREST_GLB);
  return (
    <>
      {items.map((p) => {
        const at: Vec2 = [p.x, p.z];
        const y = groundY(p.x, p.z);
        const row = (dxs: number[]) => dxs.map((dx) => [p.x + dx * Math.cos(p.turn), p.z - dx * Math.sin(p.turn)] as Vec2);
        switch (p.item) {
          case "path":
            return <Building key={p.id} scene={beach} at={at} turn={p.turn} pieces={[-1.2, 0, 1.2].map((dx) => ({ name: "stone_smallFlatA", dx, dz: 0, height: 0.15 }))} />;
          case "fence":
            return <Building key={p.id} scene={home} at={at} turn={p.turn} pieces={[{ name: "fence_simple", dx: 0, dz: 0, height: 0.7 }]} />;
          case "bench":
            return <Building key={p.id} scene={beach} at={at} turn={p.turn} pieces={[{ name: "log", dx: 0, dz: 0, height: 0.5 }]} />;
          case "flower-bed":
            return <Building key={p.id} scene={forest} at={at} turn={p.turn} pieces={[-0.6, 0.6].map((dx) => ({ name: "plant_bush", dx, dz: 0, height: 0.6 }))} />;
          case "bathhouse":
            return <House key={p.id} scene={town} at={at} turn={p.turn} length={1} width={1} chimney open={false} />;
          case "bell-tower":
            return <Building key={p.id} scene={home} at={at} turn={p.turn} pieces={[{ name: "tower-watch", dx: 0, dz: 0, height: 7 }]} />;
          case "statue":
            return <Building key={p.id} scene={home} at={at} turn={p.turn} pieces={[{ name: "statue_column", dx: 0, dz: 0, height: 3.5 }]} />;
          case "banner":
            return <Building key={p.id} scene={home} at={at} turn={p.turn} pieces={[{ name: "flag", dx: 0, dz: 0, height: 3 }]} />;
          case "well":
            return (
              <mesh key={p.id} material={flat("#9d978f")} position={[p.x, y + 0.45, p.z]}>
                <cylinderGeometry args={[0.9, 0.9, 0.9, 10]} />
              </mesh>
            );
          case "glass-window":
            return (
              <group key={p.id} position={[p.x, y, p.z]} rotation-y={p.turn}>
                <mesh geometry={block(0.2, 1.4, 0.2)} material={flat("#8a6a48")} position-y={0.7} />
                <mesh geometry={block(1.2, 1.2, 0.12)} position-y={2}>
                  <meshBasicMaterial color={GLASS_GLOW} toneMapped={false} />
                </mesh>
              </group>
            );
          case "glass-mosaic":
            return (
              <mesh key={p.id} material={flat("#5cc4c4")} position={[p.x, y + 0.05, p.z]} rotation-x={-Math.PI / 2}>
                <circleGeometry args={[1.2, 16]} />
              </mesh>
            );
          case "glass-path":
            return (
              <group key={p.id}>
                {row([-1.2, 0, 1.2]).map(([x, z], i) => (
                  <mesh key={i} geometry={block(0.8, 0.06, 0.8)} material={flat("#5cc4c4")} position={[x, groundY(x, z) + 0.03, z]} rotation-y={p.turn} />
                ))}
              </group>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

// A finished collection's reward, where 09 puts it.
export function CollectionRewards({ done }: { done: string[] }) {
  const hut = HOME_STRUCTURES.find((h) => h.key === "hut")!.at;
  const tavern = HOME_STRUCTURES.find((h) => h.key === "tavern")!.at;
  const lighthouse = HOME_STRUCTURES.find((h) => h.key === "lighthouse")!.at;
  const g = (at: Vec2) => groundY(...at);
  return (
    <>
      {done.includes("Shells") &&
        Array.from({ length: 8 }, (_, i) => {
          const k = i / 7;
          const x = PLACES.start[0] + (hut[0] - PLACES.start[0]) * k;
          const z = PLACES.start[1] + (hut[1] - PLACES.start[1]) * k;
          return (
            <mesh key={`shell${i}`} material={flat("#f4efe6")} position={[x, groundY(x, z) + 0.05, z]} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[0.45, 10]} />
            </mesh>
          );
        })}
      {done.includes("Fish") && <mesh geometry={block(0.9, 0.35, 0.12)} material={flat("#7fa7b5")} position={[tavern[0], g(tavern) + 2.2, tavern[1]]} />}
      {done.includes("Sea glass colors") && (
        <mesh geometry={block(1.2, 1.6, 0.15)} position={[lighthouse[0] - 2.9, g(lighthouse) + 11.6, lighthouse[1]]}>
          <meshBasicMaterial color={GLASS_GLOW} toneMapped={false} />
        </mesh>
      )}
      {done.includes("Constellations") && <mesh geometry={block(3, 0.05, 3)} material={flat("#24305e")} position={[tavern[0], g(tavern) + 4.3, tavern[1]]} />}
      {done.includes("Ally keepsakes") && <mesh geometry={block(1.4, 0.2, 0.4)} material={flat("#8a6a48")} position={[hut[0], g(hut) + 1.2, hut[1]]} />}
    </>
  );
}

const LANTERN_GLOW = new THREE.Color("#ffd27a").multiplyScalar(2);
const LIT = ["hut", "elias-hut", "elias-house", "tavern", "colony", "workshop"];
// The lanterns from the workshop: one by each home that stands, lit at night.
export function Lanterns({ day, night }: { day: number; night: boolean }) {
  if (!night) return null;
  return (
    <>
      {HOME_STRUCTURES.filter((h) => LIT.includes(h.key) && day >= h.day).map((h) => (
        <mesh key={h.key} position={[h.at[0] + 1.8, groundY(...h.at) + 2.2, h.at[1]]}>
          <sphereGeometry args={[0.25, 8, 6]} />
          <meshBasicMaterial color={LANTERN_GLOW} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

// A story island while you stand on it: palms on its own seeded ground.
export function IslandDressing({ id, center, radius }: { id: string; center: Vec2; radius: number }) {
  const palms = useMemo(() => {
    const local = scatter(`${id}-palms`, 120, 1, (x, z) => Math.hypot(x, z) < radius * 0.75 && Math.hypot(x, z) > 5, 5);
    return local.map((p) => ({ ...p, at: [p.at[0] + center[0], p.at[1] + center[1]] as Vec2, y: groundY(p.at[0] + center[0], p.at[1] + center[1]) }));
  }, [id, center, radius]);
  const { scene: beach } = useGLTF("/models/beach.glb");
  return <Many scene={beach} names={["palm-straight"]} items={palms} height={6} sway />;
}

// A milestone beacon: a stone post with a fire basket that never goes out.
export function Beacon({ at }: { at: Vec2 }) {
  const y = groundY(...at);
  const glow = useMemo(() => new THREE.Color("#ffc46b").multiplyScalar(2.2), []);
  return (
    <group position={[at[0], y, at[1]]}>
      <mesh geometry={block(0.5, 2.2, 0.5)} material={flat("#9d978f")} position-y={1.1} />
      <mesh position-y={2.45}>
        <coneGeometry args={[0.35, 0.7, 6]} />
        <meshBasicMaterial color={glow} toneMapped={false} />
      </mesh>
    </group>
  );
}

export type Distant = { id: string; at: Vec2; radius: number; fog: boolean };

// Every island you are not standing on: a low green hill with a sand ring, or a bank of fog if not yet found.
// The Pillar Ring shows its pillars once the Drowned Temple is seen.
export function Horizon({ islands, pillars }: { islands: Distant[]; pillars: boolean }) {
  const hill = useMemo(() => new THREE.ConeGeometry(1, 1, 9, 1).translate(0, 0.5, 0), []);
  const sand = useMemo(() => new THREE.CylinderGeometry(1, 1.1, 0.6, 12), []);
  const fog = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(240,244,246,0.95)");
    grad.addColorStop(1, "rgba(240,244,246,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }, []);
  return (
    <>
      {islands.map((i) =>
        i.fog ? (
          <group key={i.id} position={[i.at[0], 4, i.at[1]]}>
            {[-1, 0, 1].map((k) => (
              <sprite key={k} position={[k * i.radius * 0.7, k === 0 ? 3 : 0, 0]} scale={[i.radius * 2.6, i.radius * 1.1, 1]}>
                <spriteMaterial map={fog} transparent depthWrite={false} opacity={0.85} />
              </sprite>
            ))}
          </group>
        ) : (
          <group key={i.id} position={[i.at[0], 0, i.at[1]]}>
            <mesh geometry={sand} material={flat("#efdcab")} scale={[i.radius, 1, i.radius]} />
            <mesh geometry={hill} material={flat("#86b46a")} scale={[i.radius * 0.8, 3 + i.radius * 0.15, i.radius * 0.8]} />
          </group>
        ),
      )}
      {pillars &&
        PILLARS.map((p, i) => (
          <mesh key={i} geometry={block(1.6, 7, 1.6)} material={flat("#a39b8c")} position={[p[0], 2, p[1]]} />
        ))}
    </>
  );
}

// The boat you sail: the raft (a plank platform) or the sloop.
export function Boat({ kind, boat }: { kind: "raft" | "sloop"; boat: React.RefObject<THREE.Group | null> }) {
  const { scene } = useGLTF(HOME);
  return (
    <group ref={boat}>
      <One scene={scene} name={kind === "sloop" ? "ship-small" : "platform-planks"} at={[0, 0]} height={kind === "sloop" ? 7 : 0.5} y={kind === "sloop" ? -1.2 : 0.05} />
    </group>
  );
}

// A bottle with a note in it, lying on the sand while a bottle request is open (before Elias's door, Day 20).
const GLASS_GREEN = "#6fa58a";
const CORK = "#a87b52";
export function Bottle() {
  const y = groundY(...BOTTLE_AT) + 0.12;
  return (
    <group position={[BOTTLE_AT[0], y, BOTTLE_AT[1]]} rotation={[0, 0.6, Math.PI / 2]}>
      <mesh>
        <cylinderGeometry args={[0.12, 0.12, 0.42, 12]} />
        <meshStandardMaterial color={GLASS_GREEN} transparent opacity={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.27, 0]}>
        <cylinderGeometry args={[0.05, 0.1, 0.14, 10]} />
        <meshStandardMaterial color={GLASS_GREEN} transparent opacity={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.37, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.07, 8]} />
        <meshStandardMaterial color={CORK} />
      </mesh>
    </group>
  );
}
