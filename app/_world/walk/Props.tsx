"use client";

// Everything standing on the island: palms, rocks and the wreck (the beach bundle, loaded first), trees and bushes
// along the forest edge (loaded after), and the Day 1 fire, which grows beat by beat.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { StaticCollider } from "bvhecctrl";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BUSHES, heightAt, obstaclesOn, PALMS, PLACES, ROCKS, TREES, type Obstacle, type Placement } from "../../../engine/island";
import { fitScale, partsOf, shared } from "./art";
import { groundY } from "./ground";

const BEACH = "/models/beach.glb";
const FOREST = "/models/forest.glb";

// One instanced mesh per part of a model, every placement drawn in one call per part.
export function Many({ scene, names, items, height, sway = false }: { scene: THREE.Object3D; names: string[]; items: Placement[]; height: number; sway?: boolean }) {
  const kinds = useMemo(
    () =>
      names.map((name, kind) => {
        const { parts, root } = partsOf(scene, name, sway);
        const fit = fitScale(root, height);
        return { parts, fit, items: items.filter((p) => p.kind === kind) };
      }),
    [scene, names, items, height, sway],
  );
  return (
    <>
      {kinds.flatMap((k, ki) => k.parts.map((part, pi) => <InstancedPart key={`${ki}.${pi}`} part={part} fit={k.fit} items={k.items} />))}
    </>
  );
}

function InstancedPart({ part, fit, items }: { part: ReturnType<typeof partsOf>["parts"][number]; fit: { scale: number; bottom: number }; items: Placement[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    items.forEach((p, i) => {
      const s = fit.scale * p.scale;
      m.compose(new THREE.Vector3(p.at[0], p.y - fit.bottom * p.scale - 0.12, p.at[1]), q.setFromAxisAngle(up, p.turn), new THREE.Vector3(s, s, s)).multiply(part.local);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, fit, part]);
  if (items.length === 0) return null;
  return <instancedMesh ref={ref} args={[part.geometry, part.material, items.length]} />;
}

// One model at one spot.
export function One({ scene, name, at, height, turn = 0, y }: { scene: THREE.Object3D; name: string; at: [number, number]; height: number; turn?: number; y?: number }) {
  const { parts, fit } = useMemo(() => {
    const { parts, root } = partsOf(scene, name);
    return { parts, fit: fitScale(root, height) };
  }, [scene, name, height]);
  const ground = y ?? groundY(at[0], at[1]);
  return (
    <group position={[at[0], ground - fit.bottom, at[1]]} rotation-y={turn} scale={fit.scale}>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} matrixAutoUpdate={false} matrix={p.local} />
      ))}
    </group>
  );
}

// How tall each kind of collider stands.
const HEIGHTS: Record<Obstacle["source"], number> = { palm: 3, rock: 1.5, tree: 3, fire: 1.2, structure: 4, house: 4 };

// Invisible colliders you walk around, not through: a post for a trunk, a boulder, the fire or an open structure,
// a box for a closed house. Put them inside a StaticCollider.
export function Colliders({ items }: { items: Obstacle[] }) {
  return (
    <>
      {items.map((o, i) => {
        const height = HEIGHTS[o.source];
        return o.kind === "post" ? (
          <mesh key={i} position={[o.at[0], groundY(...o.at) + height / 2 - 0.5, o.at[1]]} visible={false}>
            <cylinderGeometry args={[o.radius, o.radius, height, 8]} />
          </mesh>
        ) : (
          <mesh key={i} position={[o.at[0], groundY(...o.at) + 1.5, o.at[1]]} rotation-y={o.turn} visible={false}>
            <boxGeometry args={[o.width, height, o.length]} />
          </mesh>
        );
      })}
    </>
  );
}

// The colliders that stand every day (no structure stands before Day 1).
const STANDING = obstaclesOn(0);
const BEACH_POSTS = STANDING.filter((o) => o.source === "palm" || o.source === "rock");
const TREE_POSTS = STANDING.filter((o) => o.source === "tree");
const FIRE_POST = STANDING.filter((o) => o.source === "fire");

export function Beach() {
  const { scene } = useGLTF(BEACH);
  return (
    <>
      <Many scene={scene} names={["palm-bend", "palm-straight", "palm-detailed-bend"]} items={PALMS} height={6.5} sway />
      <Many scene={scene} names={["rocks-sand-a", "rocks-sand-b", "rocks-a"]} items={ROCKS} height={1.4} />
      <One scene={scene} name="ship-wreck" at={PLACES.wreck} height={9} turn={0.7} y={-1.2} />
      <One scene={scene} name="barrel" at={[PLACES.start[0] + 6, PLACES.start[1] + 4]} height={0.9} turn={0.4} />
      <One scene={scene} name="crate" at={[PLACES.start[0] + 9, PLACES.start[1] + 2]} height={0.7} turn={1.1} />
      <StaticCollider>
        <Colliders items={BEACH_POSTS} />
      </StaticCollider>
    </>
  );
}

export function Forest() {
  const { scene } = useGLTF(FOREST);
  return (
    <>
      <Many scene={scene} names={["tree_default", "tree_oak", "tree_fat", "tree_detailed"]} items={TREES} height={6} sway />
      <Many scene={scene} names={["plant_bush", "plant_bushLarge"]} items={BUSHES} height={0.9} sway />
      <StaticCollider>
        <Colliders items={TREE_POSTS} />
      </StaticCollider>
    </>
  );
}

// Day 1 at the fire: flint shows from beat 3, driftwood from beat 4, sparks on beat 5, fire on beat 6.
export function Fire({ beatsDone, lit, night, reduceMotion }: { beatsDone: number; lit: boolean; night: boolean; reduceMotion: boolean }) {
  const { scene } = useGLTF(BEACH);
  const [x, z] = PLACES.fire;
  const y = heightAt(x, z);
  const flames = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const grow = useRef(lit ? 1 : 0);
  useFrame((_, delta) => {
    // The fire takes 2 seconds to catch when it lights while you watch.
    grow.current = lit ? Math.min(1, grow.current + delta / 2) : 0;
    const g = flames.current;
    if (!g) return;
    const t = shared.time.value * (reduceMotion ? 0.5 : 1);
    g.children.forEach((f, i) => {
      const flicker = 1 + 0.12 * Math.sin(t * 7 + i * 2.1) + 0.06 * Math.sin(t * 13 + i);
      f.scale.set(grow.current, grow.current * flicker, grow.current);
    });
    if (glow.current) (glow.current.material as THREE.MeshBasicMaterial).opacity = grow.current * (night ? 0.8 : 0.25) * (0.92 + 0.08 * Math.sin(t * 9));
  });
  const flameColors = useMemo(() => ["#ffd27a", "#ff9a3c", "#ff6a2a"].map((c) => new THREE.Color(c).multiplyScalar(2.2)), []);
  const glowTexture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,190,110,1)");
    grad.addColorStop(1, "rgba(255,140,60,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <group>
      <One scene={scene} name="campfire_stones" at={PLACES.fire} height={0.32} />
      {beatsDone >= 3 && (
        <>
          <One scene={scene} name="stone_smallFlatA" at={[x + 1.1, z + 0.6]} height={0.12} turn={0.5} />
          <One scene={scene} name="stone_smallFlatA" at={[x + 1.3, z + 0.2]} height={0.1} turn={2.1} />
        </>
      )}
      {beatsDone >= 4 && (
        <>
          <One scene={scene} name="log" at={PLACES.fire} height={0.3} turn={0.6} y={y + 0.05} />
          <One scene={scene} name="log" at={PLACES.fire} height={0.3} turn={2.2} y={y + 0.12} />
          <One scene={scene} name="log_large" at={[x - 1.6, z + 0.9]} height={0.45} turn={1.3} />
        </>
      )}
      <group ref={flames} position={[x, y + 0.15, z]} scale={1.5}>
        {flameColors.map((c, i) => (
          <mesh key={i} position={[(i - 1) * 0.12, 0.3 + i * 0.02, (i % 2) * 0.1 - 0.05]} scale={0}>
            <coneGeometry args={[0.28 - i * 0.05, 1 - i * 0.18, 6]} />
            <meshBasicMaterial color={c} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* Firelight on the sand: a soft disc lying on the ground. */}
      <mesh ref={glow} position={[x, y + 0.06, z]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[7, 7]} />
        <meshBasicMaterial map={glowTexture} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <StaticCollider>
        <Colliders items={FIRE_POST} />
      </StaticCollider>
    </group>
  );
}

useGLTF.preload(BEACH);
