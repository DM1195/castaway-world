"use client";

// You, your companion and the calm follow camera.
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import BVHEcctrl, { characterStatus, useEcctrlStore, type BVHEcctrlApi } from "bvhecctrl";
import { forwardRef, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { heightAt, PLACES, type Vec2 } from "../../../engine/island";
import type { Look } from "../../../engine/avatar";
import type { CompanionType } from "../../../engine/choices";
import { poseAt, type Clip } from "./actions";
import { fitScale, partsOf, shared, type BoxSpec } from "./art";
import { groundY } from "./ground";
import type { Prop } from "../../../engine/names";
import { Boxes, Held } from "./Held";
import { Tappable } from "./Scenes";
import { CAMERA_DISTANCE, CAMERA_PITCH, eyeView, followFactor, PACES, strideRate, WALK_SPEED, type Pace, type RoomBox, type WalkSettings } from "./comfort";


const shade = (hex: string, f: number) => `#${new THREE.Color(hex).multiplyScalar(f).getHexString()}`;

// The character in blocks, the Cube Pets style: feet at y 0, facing +z. Every builder option has its own shape.
function characterBoxes(l: Look): { body: BoxSpec[]; armL: BoxSpec[]; armR: BoxSpec[]; legL: BoxSpec[]; legR: BoxSpec[] } {
  const w = { slim: 0.4, curvy: 0.44, broad: 0.54, round: 0.5 }[l.body] ?? 0.44;
  const d = l.body === "round" ? 0.34 : 0.26;
  const longTop = l.outfit === "dress" || l.outfit === "kurta";
  const legColor = l.outfit === "trousers" ? shade(l.outfitColor, 0.7) : l.outfit === "kurta" ? "#e9e2d3" : l.skin;
  const body: BoxSpec[] = [
    [w, 0.55, d, 0, 0.98, 0, l.outfitColor],
    [0.4, 0.4, 0.38, 0, 1.47, 0, l.skin],
    [0.06, 0.06, 0.02, -0.09, 1.5, 0.195, "#2b2420"],
    [0.06, 0.06, 0.02, 0.09, 1.5, 0.195, "#2b2420"],
  ];
  if (l.body === "curvy") body.push([w + 0.08, 0.16, d + 0.02, 0, 0.76, 0, l.outfitColor]);
  if (l.outfit === "skirt") body.push([w + 0.12, 0.26, d + 0.08, 0, 0.6, 0, shade(l.outfitColor, 0.85)]);
  if (longTop) body.push([w + (l.outfit === "dress" ? 0.14 : 0.04), 0.42, d + 0.06, 0, 0.52, 0, l.outfitColor]);
  // Hair or head covering.
  const hc = l.hairColor;
  const hair: Record<string, BoxSpec[]> = {
    short: [[0.44, 0.12, 0.42, 0, 1.71, 0, hc], [0.44, 0.22, 0.08, 0, 1.58, -0.19, hc]],
    long: [[0.44, 0.12, 0.42, 0, 1.71, 0, hc], [0.46, 0.55, 0.1, 0, 1.42, -0.2, hc]],
    bun: [[0.44, 0.1, 0.42, 0, 1.7, 0, hc], [0.2, 0.18, 0.18, 0, 1.82, -0.12, hc]],
    curly: [[0.5, 0.18, 0.48, 0, 1.73, -0.01, hc], [0.5, 0.3, 0.14, 0, 1.55, -0.18, hc], [0.1, 0.12, 0.1, -0.2, 1.62, 0.12, hc], [0.1, 0.12, 0.1, 0.2, 1.62, 0.12, hc]],
    coily: [[0.58, 0.3, 0.54, 0, 1.76, -0.03, hc], [0.58, 0.3, 0.16, 0, 1.55, -0.2, hc]],
    braids: [[0.44, 0.1, 0.42, 0, 1.7, 0, hc], [0.08, 0.6, 0.08, -0.12, 1.25, -0.2, hc], [0.08, 0.6, 0.08, 0.12, 1.25, -0.2, hc]],
    locs: [[0.46, 0.12, 0.44, 0, 1.71, 0, hc], ...[-0.18, -0.06, 0.06, 0.18].map((x): BoxSpec => [0.07, 0.5, 0.07, x, 1.38, -0.21, hc])],
    shaved: [[0.41, 0.03, 0.39, 0, 1.68, 0, shade(hc, 1.1)]],
    hijab: [[0.5, 0.5, 0.46, 0, 1.52, -0.03, hc], [0.52, 0.18, 0.4, 0, 1.18, 0, hc], [0.3, 0.3, 0.02, 0, 1.47, 0.215, l.skin]],
    none: [],
  };
  body.push(...(hair[l.hair] ?? []));
  const facial: Record<string, BoxSpec[]> = {
    stubble: [[0.36, 0.12, 0.02, 0, 1.34, 0.195, shade(hc, 1.25)]],
    beard: [[0.38, 0.2, 0.08, 0, 1.31, 0.19, hc]],
    moustache: [[0.18, 0.04, 0.03, 0, 1.4, 0.2, hc]],
    none: [],
  };
  body.push(...(facial[l.facialHair] ?? []));
  const extra: Record<string, BoxSpec[]> = {
    glasses: [[0.36, 0.03, 0.02, 0, 1.53, 0.205, "#2b2420"], [0.12, 0.1, 0.02, -0.09, 1.5, 0.205, "#3a3330"], [0.12, 0.1, 0.02, 0.09, 1.5, 0.205, "#3a3330"]],
    headset: [[0.46, 0.05, 0.08, 0, 1.75, 0, "#3d4450"], [0.06, 0.14, 0.12, -0.23, 1.48, 0, "#3d4450"], [0.06, 0.14, 0.12, 0.23, 1.48, 0, "#3d4450"]],
    bindi: [[0.04, 0.04, 0.02, 0, 1.6, 0.2, "#c0303a"]],
    earrings: [[0.04, 0.06, 0.04, -0.21, 1.38, 0.02, "#e2b84a"], [0.04, 0.06, 0.04, 0.21, 1.38, 0.02, "#e2b84a"]],
    turban: [[0.48, 0.24, 0.46, 0, 1.74, -0.01, shade(l.outfitColor, 0.9)], [0.12, 0.1, 0.04, 0, 1.7, 0.23, shade(l.outfitColor, 0.75)]],
    none: [],
  };
  body.push(...(extra[l.accessory] ?? []));
  const sleeve = longTop ? l.outfitColor : shade(l.outfitColor, 0.95);
  const arm = (x: number): BoxSpec[] => [
    [0.13, 0.26, 0.15, x, -0.13, 0, sleeve],
    [0.11, 0.26, 0.13, x, -0.38, 0, l.skin],
  ];
  const leg = (x: number): BoxSpec[] => [
    [0.16, 0.6, 0.18, x, -0.3, 0, legColor],
    [0.17, 0.08, 0.24, x, -0.62, 0.03, "#6d5340"],
  ];
  return { body, armL: arm(-(w / 2 + 0.07)), armR: arm(w / 2 + 0.07), legL: leg(-0.1), legR: leg(0.1) };
}

// Limbs swing at a stride matched to the ground covered: your speed, or the speed a settler strolls at. No bob: the
// body never moves up and down. `pose`: "sit" is on a bench or chair, legs straight out in front, hips at bench
// height (0.5), arms down. "lie" is on your back on a bed, arms and legs straight, the head toward -z: the figure's
// middle is at its origin and its back rests on y 0.
// `action`: a clip from actions.ts playing since `started` (performance.now() ms, or null: from its first frame) sets every pivot instead of
// the walking swing: the torso bends at the hip (0.68), the arms swing forward and out, the whole figure turns.
// `prop` is held at the right hand (or out in front between both hands, as the clip says). `onLoop` is called as
// each loop of the clip begins, with the hand's place in the world (sparks fly from it).
export type Pose = "walk" | "sit" | "lie";
export type Acting = { clip: Clip; started: number | null };
const HIP = 0.68;
const SHOULDER = 1.22;
export function Character({ look, speed: fixed, pose = "walk", action = null, prop = null, onLoop }: { look: Look; speed?: number; pose?: Pose; action?: Acting | null; prop?: Prop | null; onLoop?: (loop: number, hand: THREE.Vector3) => void }) {
  const parts = useMemo(() => characterBoxes(look), [look]);
  const limbs = useRef<(THREE.Group | null)[]>([]);
  const torso = useRef<THREE.Group>(null);
  const whole = useRef<THREE.Group>(null);
  const hand = useRef<THREE.Group>(null);
  const phase = useRef(0);
  const loop = useRef(-1);
  // The action this figure is playing, and when it started (its own start, or this figure's first frame of it).
  const playing = useRef<{ action: Acting | null; from: number }>({ action: null, from: 0 });
  useFrame((_, delta) => {
    const [armL, armR, legL, legR] = limbs.current;
    if (playing.current.action !== action) {
      playing.current = { action, from: action?.started ?? performance.now() };
      loop.current = -1;
    }
    if (action) {
      const t = (performance.now() - playing.current.from) / 1000;
      const p = poseAt(action.clip, t);
      if (armL) armL.rotation.set(-p.armL[0], 0, -p.armL[1]);
      if (armR) armR.rotation.set(-p.armR[0], 0, p.armR[1]);
      if (legL) legL.rotation.x = -p.legL;
      if (legR) legR.rotation.x = -p.legR;
      if (torso.current) torso.current.rotation.x = p.torso;
      if (whole.current) {
        whole.current.rotation.y = p.turn;
        whole.current.position.y = -p.drop;
      }
      const i = action.clip.seconds > 0 ? Math.floor(t / action.clip.seconds) : 0;
      if (i !== loop.current && i < action.clip.loops) {
        loop.current = i;
        if (onLoop && hand.current) onLoop(i, hand.current.getWorldPosition(new THREE.Vector3()));
      }
      return;
    }
    if (torso.current) torso.current.rotation.x = 0;
    if (whole.current) {
      whole.current.rotation.y = 0;
      whole.current.position.y = 0;
    }
    for (const arm of [armL, armR]) arm?.rotation.set(arm.rotation.x, 0, 0);
    if (pose !== "walk") {
      limbs.current.forEach((limb, i) => limb && (limb.rotation.x = i >= 2 && pose === "sit" ? -Math.PI / 2 : 0));
      return;
    }
    const speed = fixed ?? Math.hypot(characterStatus.linvel.x, characterStatus.linvel.z);
    phase.current += delta * strideRate(speed, WALK_SPEED);
    const swing = Math.min(1, speed / 0.6) * 0.5 * Math.sin(phase.current);
    if (armL) armL.rotation.x = swing;
    if (armR) armR.rotation.x = -swing;
    if (legL) legL.rotation.x = -swing;
    if (legR) legR.rotation.x = swing;
  });
  const pivot = (i: number, y: number, boxes: BoxSpec[], child?: React.ReactNode) => (
    <group ref={(g) => void (limbs.current[i] = g)} position-y={y}>
      <Boxes boxes={boxes} />
      {child}
    </group>
  );
  const hold = action?.clip.hold ?? "right";
  const armX = parts.armR[0][3];
  return (
    <group position={pose === "lie" ? [0, 0.12, 0.85] : [0, pose === "sit" ? -0.18 : 0, 0]} rotation-x={pose === "lie" ? -Math.PI / 2 : 0}>
      <group ref={whole}>
        <group ref={torso} position-y={HIP}>
          <group position-y={-HIP}>
            <Boxes boxes={parts.body} />
          </group>
          {pivot(0, SHOULDER - HIP, parts.armL)}
          {pivot(
            1,
            SHOULDER - HIP,
            parts.armR,
            <group ref={hand} position={[armX, -0.52, 0.02]}>
              {prop && hold !== "both" && <Held prop={prop} />}
            </group>,
          )}
          {prop && hold === "both" && (
            <group position={[0, 0.25, 0.42]}>
              <Held prop={prop} />
            </group>
          )}
        </group>
        {pivot(2, HIP, parts.legL)}
        {pivot(3, HIP, parts.legR)}
      </group>
    </group>
  );
}

// The turtle is made here in the same block style: no CC0 pack has one.
const SHELL = "#6f8f4e";
const SKIN = "#a9b77a";
const TURTLE: BoxSpec[] = [
  [0.5, 0.2, 0.6, 0, 0.22, 0, SHELL],
  [0.4, 0.08, 0.5, 0, 0.36, 0, shade(SHELL, 0.85)],
  [0.18, 0.14, 0.2, 0, 0.2, 0.38, SKIN],
  ...[[-0.26, 0.2], [0.26, 0.2], [-0.24, -0.22], [0.24, -0.22]].map(([x, z]): BoxSpec => [0.14, 0.06, 0.18, x, 0.1, z, SKIN]),
];

function Turtle() {
  return (
    <group>
      <Boxes boxes={TURTLE} />
    </group>
  );
}

const PET_HEIGHT: Record<Exclude<CompanionType, "turtle">, number> = { dog: 0.75, cat: 0.6, parrot: 0.55 };

// A pet's legs swing (and a parrot's wings beat) at a stride matched to how fast it actually moves.
function Pet({ type, speed }: { type: Exclude<CompanionType, "turtle">; speed: React.RefObject<number> }) {
  const { scene } = useGLTF("/models/pets.glb");
  const { parts, fit } = useMemo(() => {
    const { parts, root } = partsOf(scene, `animal-${type}`);
    return { parts, fit: fitScale(root, PET_HEIGHT[type]) };
  }, [scene, type]);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const phase = useRef(0);
  useFrame((_, delta) => {
    const v = speed.current;
    phase.current += delta * strideRate(v, 1.2);
    const swing = Math.min(1, v / 0.4) * 0.5 * Math.sin(phase.current);
    const turn = new THREE.Matrix4();
    parts.forEach((p, i) => {
      const m = meshes.current[i];
      if (!m) return;
      const side = p.name.includes("left") ? 1 : -1;
      const front = p.name.includes("front") ? 1 : -1;
      if (p.name.startsWith("leg-")) turn.makeRotationX(swing * side * front);
      else if (p.name.startsWith("wing-")) turn.makeRotationZ(side * (0.3 + 0.3 * Math.sin(phase.current * 2)));
      else return;
      m.matrix.copy(p.local).multiply(turn);
    });
  });
  return (
    <group scale={fit.scale} position-y={-fit.bottom}>
      {parts.map((p, i) => (
        <mesh key={i} ref={(m) => void (meshes.current[i] = m)} geometry={p.geometry} material={p.material} matrixAutoUpdate={false} matrix={p.local} castShadow />
      ))}
    </group>
  );
}

// Follows a step behind and to the side, at walking pace, and waits when you stop. The parrot flies at shoulder
// height. Its top speed is your Shift speed at your pace. `onFloor`: inside a room it stands at your feet' height
// (a room's floors are not the island's ground).
export function Companion({ type, player, pace, onFloor, onTap }: { type: CompanionType; player: React.RefObject<BVHEcctrlApi | null>; pace: Pace; onFloor: boolean; onTap: (point: Vec2) => void }) {
  const ref = useRef<THREE.Group>(null);
  const placed = useRef(false);
  const speed = useRef(0);
  useFrame((_, delta) => {
    const g = ref.current;
    const p = player.current?.group?.position;
    if (!g || !p) return;
    speed.current = 0;
    const target = new THREE.Vector3(p.x + 1.1, 0, p.z + 0.9);
    if (!placed.current) {
      g.position.set(target.x, groundY(target.x, target.z), target.z);
      placed.current = true;
    }
    const gap = Math.hypot(target.x - g.position.x, target.z - g.position.z);
    if (gap > 0.6) {
      const step = Math.min(gap - 0.5, delta * Math.min(PACES[pace].run, gap * 1.6));
      speed.current = delta > 0 ? step / delta : 0;
      const dx = (target.x - g.position.x) / gap;
      const dz = (target.z - g.position.z) / gap;
      g.position.x += dx * step;
      g.position.z += dz * step;
      const want = Math.atan2(dx, dz);
      const turn = ((want - g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      g.rotation.y += Math.max(-delta * 4, Math.min(delta * 4, turn));
    }
    g.position.y = (onFloor ? p.y - 0.85 : Math.max(0, groundY(g.position.x, g.position.z))) + (type === "parrot" ? 1.3 : 0);
  });
  return (
    <group ref={ref}>
      <Tappable onTap={onTap}>
        <PetFigure type={type} speed={speed} />
      </Tappable>
    </group>
  );
}

// The companion's figure alone (a cutscene walks it by itself).
export function PetFigure({ type, speed }: { type: CompanionType; speed: React.RefObject<number> }) {
  return type === "turtle" ? <Turtle /> : <Pet type={type} speed={speed} />;
}

// You wake facing the fire pit and the forest edge, the sea at your back.
export const START_YAW = -0.9;

// The follow camera: raised, at a set distance, easing toward you without overshoot. It turns only when you turn
// it (drag, or Q and E); walking sideways never swings it round.
// `shot` set: a fixed view (from above in a room, or a scene's shot) that the camera cuts to and holds, never flies to.
// `room` set (and no shot): you are inside at eye level (eyeView in comfort.ts), with the same smoothing as outside;
// when the camera is right behind your head your own figure (`body`) is not drawn.
export type Shot = { from: THREE.Vector3; look: THREE.Vector3 };
export type InsideAt = { origin: THREE.Vector3; box: RoomBox };
export function CameraRig({ settings, target, yaw, shot, room, body }: { settings: WalkSettings; target: () => THREE.Vector3 | undefined; yaw: React.RefObject<number>; shot: React.RefObject<Shot | null>; room: React.RefObject<InsideAt | null>; body: React.RefObject<THREE.Group | null> }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const focus = useRef<THREE.Vector3 | null>(null);
  const eye = useRef<Shot | null>(null);
  useEffect(() => {
    camera.fov = settings.fov;
    camera.updateProjectionMatrix();
  }, [camera, settings.fov]);
  useFrame((_, delta) => {
    const fixed = shot.current;
    const inside = room.current;
    const p = target();
    if (body.current) body.current.visible = true;
    if (fixed || (inside && p)) {
      let view = fixed;
      if (!view && inside && p) {
        const o = inside.origin;
        const v = eyeView([p.x - o.x, p.y - 0.85 - o.y, p.z - o.z], yaw.current, inside.box);
        const from = new THREE.Vector3(...v.from).add(o);
        const look = new THREE.Vector3(...v.look).add(o);
        if (!eye.current) eye.current = { from, look };
        else {
          const k = followFactor(settings.smoothing, delta);
          eye.current.from.lerp(from, k);
          eye.current.look.lerp(look, k);
        }
        view = eye.current;
        if (body.current) body.current.visible = !v.close;
      } else eye.current = null;
      camera.position.copy(view!.from);
      camera.lookAt(view!.look);
      shared.focus.value.set(0, -100, 0);
      // Leaving a shot or a room cuts back behind you.
      focus.current = null;
      return;
    }
    eye.current = null;
    if (!p) return;
    const want = new THREE.Vector3(p.x, p.y + 0.9, p.z);
    // A jump of more than 40 units is a landing on another island: cut there under the fade, never swoop.
    if (!focus.current || focus.current.distanceTo(want) > 40) focus.current = want.clone();
    else focus.current.lerp(want, followFactor(settings.smoothing, delta));
    const d = CAMERA_DISTANCE[settings.distance];
    const f = focus.current;
    const x = f.x + Math.sin(yaw.current) * Math.cos(CAMERA_PITCH) * d;
    const z = f.z + Math.cos(yaw.current) * Math.cos(CAMERA_PITCH) * d;
    const y = Math.max(f.y + Math.sin(CAMERA_PITCH) * d, groundY(x, z) + 1, 1);
    camera.position.set(x, y, z);
    camera.lookAt(f);
    shared.focus.value.copy(f);
  });
  return null;
}

// The one live shadow: the sun's, cast by you and your companion onto a small patch of ground that moves with you.
export function SunShadow({ player, sun, soft }: { player: React.RefObject<BVHEcctrlApi | null>; sun: [number, number, number]; soft: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const patch = useRef<THREE.Mesh>(null);
  const last = useRef(new THREE.Vector3(Infinity, 0, 0));
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(8, 8, 16, 16);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const dir = useMemo(() => new THREE.Vector3(...sun).normalize(), [sun]);
  useFrame(() => {
    const p = player.current?.group?.position;
    const l = light.current;
    if (!p || !l || !patch.current) return;
    l.position.set(p.x + dir.x * 12, p.y + dir.y * 12, p.z + dir.z * 12);
    l.target.position.copy(p);
    l.target.updateMatrixWorld();
    if (last.current.distanceToSquared(p) > 0.04) {
      last.current.copy(p);
      const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
      const base = new THREE.Vector3(Math.round(p.x * 4) / 4, 0, Math.round(p.z * 4) / 4);
      patch.current.position.set(base.x, 0, base.z);
      const src = (geometry.userData.flat ??= Float32Array.from(pos.array)) as Float32Array;
      for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(0.03, groundY(base.x + src[i * 3], base.z + src[i * 3 + 2]) + 0.03));
      pos.needsUpdate = true;
    }
  });
  return (
    <>
      <directionalLight ref={light} castShadow intensity={0} shadow-mapSize={soft ? [1024, 1024] : [512, 512]} shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3} shadow-camera-near={1} shadow-camera-far={30} shadow-bias={-0.0005} shadow-radius={soft ? 4 : 1} />
      <mesh ref={patch} geometry={geometry} receiveShadow renderOrder={2}>
        <shadowMaterial transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </>
  );
}

// You. Gentle acceleration (full walking pace in about a sixth of a second, so a short tap moves you), a capped turn,
// no jumping. The walker steps its physics at most 1/45 of a second a frame; at 30 frames a second (`rate`) each
// step is scaled up so you still walk at full speed.
// While you sail, you are on the boat: the walker is hidden and paused.
// On another tab you are paused where you stand.
export const Player = forwardRef<BVHEcctrlApi, { look: Look; pace: Pace; hidden?: boolean; paused?: boolean; rate?: number; body: React.RefObject<THREE.Group | null> }>(function Player({ look, pace, hidden = false, paused = false, rate = 60, body }, ref) {
  const [x, z] = PLACES.start;
  // bvhecctrl 0.0.18 reads its collider list when it renders and never subscribes to it, so a collider added later
  // (the ground of an island you land on) is ignored until it renders again. Subscribing here re-renders it, and the
  // count in its name changes the props it sees.
  const colliders = useEcctrlStore((st) => st.colliderMeshesArray.length);
  return (
    <BVHEcctrl ref={ref} name={`you-${colliders}`} position={[x, heightAt(x, z) + 1.2, z]} maxWalkSpeed={PACES[pace].walk} maxRunSpeed={PACES[pace].run} acceleration={14} deceleration={14} turnSpeed={7} jumpVel={0} colliderCapsuleArgs={[0.3, 0.7, 4, 8]} delay={0.4} sleepTimeout={4} slowMotionFactor={Math.max(1, 45 / rate)} paused={hidden || paused} visible={!hidden}>
      <group ref={body} position-y={-0.85}>
        <Character look={look} />
      </group>
    </BVHEcctrl>
  );
});

