"use client";

// Small life on the island: smoke from the fire, the burst when a beat lands, birds overhead, fireflies at night.
// Every motion is slow; Reduce motion slows it further and keeps the burst to a soft glow.
import { useFrame } from "@react-three/fiber";
import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { heightAt, PLACES } from "../../../engine/island";
import { shared } from "./art";

function soft(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

const SMOKE = 22;

export function Smoke({ lit }: { lit: boolean }) {
  const [x, z] = PLACES.fire;
  const y0 = heightAt(x, z) + 1;
  const points = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SMOKE * 3), 3));
    return g;
  }, []);
  const map = useMemo(() => soft(), []);
  useFrame(() => {
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const t = shared.time.value;
    for (let i = 0; i < SMOKE; i++) {
      // Each puff rises 6 units over 11 seconds, drifting with the wind, then starts again at the fire.
      const age = (t * 0.09 + i / SMOKE) % 1;
      pos.setXYZ(i, x + age * 2.2 + Math.sin(i * 7.1 + t * 0.3) * 0.3 * age, y0 + age * 6, z - age * 0.8);
    }
    pos.needsUpdate = true;
  });
  if (!lit) return null;
  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <pointsMaterial map={map} size={1.6} color="#d9d6d0" transparent opacity={0.35} depthWrite={false} sizeAttenuation />
    </points>
  );
}

export type BurstHandle = { play: (at: THREE.Vector3) => void };
const SPARKS = 48;

// A ring of warm sparks rising from where a beat landed, gone in 1.6 seconds.
export const Burst = forwardRef<BurstHandle, { reduceMotion: boolean; onPlaying: (playing: boolean) => void }>(function Burst({ reduceMotion, onPlaying }, ref) {
  const start = useRef(-10);
  const origin = useRef(new THREE.Vector3());
  const material = useRef<THREE.PointsMaterial>(null);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    return g;
  }, []);
  const map = useMemo(() => soft(), []);
  useImperativeHandle(ref, () => ({
    play(at) {
      origin.current.copy(at);
      start.current = shared.time.value;
      onPlaying(true);
    },
  }));
  useFrame(() => {
    const age = (shared.time.value - start.current) / 1.6;
    if (!material.current) return;
    if (age > 1) {
      if (material.current.opacity > 0) {
        material.current.opacity = 0;
        onPlaying(false);
      }
      return;
    }
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const reach = reduceMotion ? 0.5 : 1.6;
    const ease = 1 - (1 - age) ** 3;
    for (let i = 0; i < SPARKS; i++) {
      const a = (i / SPARKS) * Math.PI * 2;
      const r = reach * ease * (0.6 + 0.4 * ((i * 37) % 11) / 11);
      pos.setXYZ(i, origin.current.x + Math.cos(a) * r, origin.current.y + 0.6 + ease * (reduceMotion ? 0.4 : 1.8) * (0.5 + ((i * 13) % 7) / 14), origin.current.z + Math.sin(a) * r);
    }
    pos.needsUpdate = true;
    material.current.opacity = (1 - age) * 0.95;
  });
  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial ref={material} map={map} size={0.35} color={new THREE.Color("#ffd27a").multiplyScalar(1.8)} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </points>
  );
});

// Gulls circling high and slow over the beach.
export function Birds({ hidden }: { hidden: boolean }) {
  const group = useRef<THREE.Group>(null);
  const wing = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0.12, 0, 0, -0.12, 0.9, 0.05, 0]), 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const birds = useMemo(() => [0, 1, 2, 3].map((i) => ({ radius: 26 + i * 7, height: 22 + i * 3, speed: 0.05 + i * 0.008, phase: i * 1.7 })), []);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const t = shared.time.value;
    g.children.forEach((b, i) => {
      const { radius, height, speed, phase } = birds[i];
      const a = t * speed + phase;
      b.position.set(PLACES.start[0] + Math.cos(a) * radius, height + Math.sin(t * 0.3 + phase), PLACES.start[1] - 10 + Math.sin(a) * radius);
      b.rotation.y = -a;
      const flap = Math.sin(t * 3 + phase) * 0.35;
      b.children[0].rotation.x = flap;
      b.children[1].rotation.x = -flap;
    });
  });
  if (hidden) return null;
  return (
    <group ref={group}>
      {birds.map((_, i) => (
        <group key={i}>
          <mesh geometry={wing} rotation-y={Math.PI / 2}>
            <meshBasicMaterial color="#f4f1ea" side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={wing} rotation-y={-Math.PI / 2}>
            <meshBasicMaterial color="#f4f1ea" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const FLIES = 40;

// Fireflies along the forest edge, blinking slowly. Night only.
export function Fireflies({ night }: { night: boolean }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(FLIES * 3);
    const phase = new Float32Array(FLIES);
    for (let i = 0; i < FLIES; i++) {
      const x = PLACES.forestEdge[0] + ((i * 53) % 60) - 30;
      const z = PLACES.forestEdge[1] + ((i * 29) % 14) - 4;
      pos.set([x, heightAt(x, z) + 0.8 + ((i * 7) % 10) / 6, z], i * 3);
      phase[i] = (i * 2.399) % (Math.PI * 2);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("phase", new THREE.BufferAttribute(phase, 1));
    return g;
  }, []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: shared.time },
        vertexShader: `
          uniform float uTime; attribute float phase; varying float vGlow;
          void main() {
            vec3 p = position + vec3(sin(uTime * 0.4 + phase) * 0.6, sin(uTime * 0.3 + phase * 2.0) * 0.3, cos(uTime * 0.35 + phase) * 0.6);
            vGlow = 0.5 + 0.5 * sin(uTime * 1.2 + phase * 3.0);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = 9.0 * (10.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          varying float vGlow;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(vec3(1.6, 1.5, 0.6) * vGlow, smoothstep(0.5, 0.0, d) * vGlow);
          }`,
      }),
    [],
  );
  if (!night) return null;
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
