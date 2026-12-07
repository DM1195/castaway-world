"use client";

// The ground, the sea and the sky of the home island.
import { useFrame, useThree } from "@react-three/fiber";
import { StaticCollider } from "bvhecctrl";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { heightMap, type Ground as GroundKind } from "../../../engine/island";
import { flat, lightOf, shared } from "./art";
import type { Sky } from "./comfort";
import type { IslandSpec } from "./ground";

const GROUND: Record<GroundKind, string> = { wet: "#cdb98f", sand: "#efdcab", grass: "#a6c784", forest: "#7fa66a", rock: "#a89f90" };
const SEABED = "#dcc897";
// Underwater ground deeper than this is a wall for walking: you can wade into the surf, not swim away.
const WADE = -0.55;

function plane(spec: IslandSpec): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(spec.size, spec.size, spec.cells, spec.cells);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function Ground({ spec, onTap }: { spec: IslandSpec; onTap?: (point: THREE.Vector3) => void }) {
  const { visual, collider } = useMemo(() => {
    const heights = heightMap(spec.height, spec.size, spec.cells);
    const visual = plane(spec);
    const pos = visual.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pos.setY(i, heights[i]);
    visual.computeVertexNormals();
    const normals = visual.getAttribute("normal");
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const n = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      c.set(heights[i] < 0 ? SEABED : GROUND[spec.ground(x, z)]);
      // A little grain so wide sand and grass are not one flat color.
      const grain = 0.96 + 0.08 * Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1);
      c.multiplyScalar(lightOf(n.fromBufferAttribute(normals, i)) * grain);
      c.toArray(colors, i * 3);
    }
    visual.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const collider = plane(spec);
    const cpos = collider.getAttribute("position");
    for (let i = 0; i < cpos.count; i++) cpos.setY(i, heights[i] < WADE ? 3 : heights[i]);
    collider.computeVertexNormals();
    return { visual, collider };
  }, [spec]);
  const material = flat("#ffffff");
  return (
    <>
      <mesh
        geometry={visual}
        material={material}
        position={[spec.center[0], 0, spec.center[1]]}
        name="ground"
        onPointerUp={
          onTap
            ? (e) => {
                if (e.delta < 6) onTap(e.point);
              }
            : undefined
        }
      />
      <StaticCollider key={spec.id} bvhName={spec.id} position={[spec.center[0], 0, spec.center[1]]}>
        <mesh geometry={collider} visible={false} />
      </StaticCollider>
    </>
  );
}

// Heights as an 8-bit texture for the sea: depth near the shore drives the shallows color and the foam.
const HEIGHT_RANGE = 4;
function heightTexture(spec: IslandSpec): THREE.DataTexture {
  const heights = heightMap(spec.height, spec.size, spec.cells);
  const data = new Uint8Array(heights.length);
  for (let i = 0; i < heights.length; i++) data[i] = Math.round(((Math.max(-HEIGHT_RANGE, Math.min(HEIGHT_RANGE, heights[i])) + HEIGHT_RANGE) / (2 * HEIGHT_RANGE)) * 255);
  const t = new THREE.DataTexture(data, spec.cells + 1, spec.cells + 1, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// The sea follows the camera; its shallows and foam come from the island you stand on.
export function Ocean({ sky, spec }: { sky: Sky; spec: IslandSpec }) {
  const camera = useThree((st) => st.camera);
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: true,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          { uHeight: { value: null }, uCenter: { value: new THREE.Vector2() }, uSize: { value: 1 }, uTint: { value: new THREE.Color() }, uShallow: { value: new THREE.Color("#46c9c6") }, uDeep: { value: new THREE.Color("#2f7fa8") }, uFoam: { value: new THREE.Color("#fbfaf2") } },
        ]),
        vertexShader: `
          uniform float uTime; uniform float uSway;
          varying vec2 vXZ;
          #include <fog_pars_vertex>
          void main() {
            vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
            p.y += (0.07 * sin(p.x * 0.11 + uTime * 0.5) + 0.05 * sin(p.z * 0.17 + uTime * 0.37)) * (0.3 + 0.7 * uSway);
            vXZ = p.xz;
            vec4 mvPosition = viewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uSway; uniform sampler2D uHeight; uniform vec2 uCenter; uniform float uSize;
          uniform vec3 uTint; uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uFoam;
          varying vec2 vXZ;
          #include <fog_pars_fragment>
          void main() {
            vec2 uv = (vXZ - uCenter) / uSize + 0.5;
            bool inside = uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0;
            float h = inside ? (texture2D(uHeight, uv).r * 2.0 - 1.0) * ${HEIGHT_RANGE.toFixed(1)} : -8.0;
            float depth = -h;
            vec3 col = mix(uShallow, uDeep, smoothstep(0.2, 3.5, depth));
            // A thin line of foam where the water meets the sand, washing in and out slowly.
            float wash = 0.12 + 0.08 * sin(uTime * (0.35 + 0.35 * uSway) + vXZ.x * 0.05);
            float foam = smoothstep(wash + 0.12, wash, depth) * smoothstep(0.0, 0.04, depth + 0.02);
            col = mix(col, uFoam, foam * 0.85);
            gl_FragColor = vec4(col * uTint, mix(0.62, 0.94, smoothstep(0.0, 2.0, depth)) + foam * 0.4);
            #include <fog_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useMemo(() => {
    material.uniforms.uTime = shared.time;
    material.uniforms.uSway = shared.sway;
  }, [material]);
  useMemo(() => {
    (material.uniforms.uHeight.value as THREE.Texture | null)?.dispose();
    material.uniforms.uHeight.value = heightTexture(spec);
    material.uniforms.uCenter.value.set(spec.center[0], spec.center[1]);
    material.uniforms.uSize.value = spec.size;
  }, [material, spec]);
  // Snapped to whole wave lengths so the waves never slide as the sea follows you.
  useFrame(() => mesh.current?.position.set(Math.round(camera.position.x / 60) * 60, 0.02, Math.round(camera.position.z / 60) * 60));
  material.uniforms.uTint.value.set(sky.tint);
  return (
    <mesh ref={mesh} material={material} position-y={0.02} renderOrder={1} frustumCulled={false}>
      <primitive object={SEA_PLANE} attach="geometry" />
    </mesh>
  );
}

const SEA_PLANE = new THREE.PlaneGeometry(900, 900, 150, 150).rotateX(-Math.PI / 2);

// A soft cloud drawn once on a canvas.
function cloudTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  const puffs = [
    [70, 80, 42],
    [120, 62, 52],
    [175, 78, 40],
    [100, 92, 34],
    [150, 94, 36],
  ];
  for (const [x, y, r] of puffs) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.6, "rgba(255,250,240,0.7)");
    grad.addColorStop(1, "rgba(255,245,230,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const CLOUDS: [number, number, number, number][] = [
  [-160, 70, -220, 90],
  [40, 85, -260, 120],
  [210, 60, -120, 80],
  [-240, 55, 40, 100],
  [180, 75, 160, 110],
  [-60, 90, 250, 95],
  [260, 65, -10, 70],
];

export function SkyDome({ sky, reduceMotion }: { sky: Sky; reduceMotion: boolean }) {
  const camera = useThree((s) => s.camera);
  const dome = useRef<THREE.Mesh>(null);
  const clouds = useRef<THREE.Group>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() }, uNight: { value: 0 } },
        vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uSunColor; uniform float uNight;
          varying vec3 vDir;
          float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          void main() {
            vec3 d = normalize(vDir);
            vec3 col = mix(uHorizon, uZenith, smoothstep(-0.02, 0.55, d.y));
            float s = max(dot(d, normalize(uSun)), 0.0);
            col += uSunColor * (pow(s, 900.0) * 1.2 + pow(s, 12.0) * 0.18);
            vec3 cell = floor(d * 220.0);
            float star = step(0.9965, hash(cell)) * uNight * smoothstep(0.05, 0.4, d.y);
            col += vec3(star * 0.85);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  const texture = useMemo(() => cloudTexture(), []);
  material.uniforms.uZenith.value.set(sky.zenith);
  material.uniforms.uHorizon.value.set(sky.horizon);
  material.uniforms.uSun.value.set(...sky.sun);
  material.uniforms.uSunColor.value.set(sky.sunColor);
  material.uniforms.uNight.value = sky.night ? 1 : 0;
  useFrame((_, delta) => {
    dome.current?.position.copy(camera.position);
    if (clouds.current) {
      clouds.current.position.set(camera.position.x, 0, camera.position.z);
      if (!reduceMotion) clouds.current.rotation.y += delta * 0.002;
    }
  });
  return (
    <>
      <mesh ref={dome} material={material} renderOrder={-1}>
        <sphereGeometry args={[480, 32, 16]} />
      </mesh>
      <group ref={clouds}>
        {CLOUDS.map(([x, y, z, w], i) => (
          <sprite key={i} position={[x, y, z]} scale={[w, w / 2, 1]}>
            <spriteMaterial map={texture} transparent depthWrite={false} fog={false} color={sky.night ? "#56607e" : sky.light < 0.8 ? "#ffe2c4" : "#ffffff"} opacity={sky.night ? 0.35 : 0.9} />
          </sprite>
        ))}
      </group>
    </>
  );
}
