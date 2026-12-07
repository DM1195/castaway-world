// Shared look for the walkable island: lighting baked into vertex colors once at load, unlit materials tinted by
// the time of day, and the gentle sway of palms and trees. Nothing here lights or shades per frame.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Where the baked light comes from: high and from the south-east, so most faces read lit and soft, like the target.
export const LIGHT = new THREE.Vector3(0.35, 0.85, 0.4).normalize();

// One clock and one sway strength for every swaying material; Reduce motion sets sway to 0. `focus` is the point
// the camera looks at: props in the line of sight between them fade out, so nothing ever blocks your view of you.
// `clear` is how far round the focus nothing fades: you, or the whole boat while you sail.
export const shared = { time: { value: 0 }, sway: { value: 1 }, focus: { value: new THREE.Vector3(0, -100, 0) }, clear: { value: 1.5 } };
const tint = new THREE.Color("#ffffff");
const tinted = new Set<THREE.Material & { color: THREE.Color }>();

export function setTint(hex: string): void {
  tint.set(hex);
  for (const m of tinted) m.color.copy(m.userData.base as THREE.Color).multiply(tint);
}

// Brightness of a face from its normal: never darker than 0.62, so shadows stay soft.
export function lightOf(normal: THREE.Vector3): number {
  return Math.min(1.12, 0.62 + 0.48 * Math.max(0, normal.dot(LIGHT)) + 0.06 * normal.y);
}

// A copy of the geometry with its light baked in as vertex colors. `matrix` places the geometry in its model, so
// the light hits it the way the model stands.
export function bake(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geometry.clone();
  const normals = g.getAttribute("normal");
  if (!normals) return g;
  const nm = new THREE.Matrix3().getNormalMatrix(matrix);
  const v = new THREE.Vector3();
  const colors = new Float32Array(normals.count * 3);
  for (let i = 0; i < normals.count; i++) {
    v.fromBufferAttribute(normals, i).applyMatrix3(nm).normalize();
    colors.fill(lightOf(v), i * 3, i * 3 + 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

const cache = new Map<string, THREE.MeshBasicMaterial>();

// The Pirate Kit is the base style. The Nature Kit's flat colors are moved onto its palette so both kits read as
// one set: its leaves are a cooler teal and its stone near white otherwise.
const PALETTE: Record<string, string> = {
  leafsGreen: "#4f9e4f",
  grass: "#7cb35a",
  stone: "#a7a198",
  woodBark: "#8c5638",
  woodInner: "#dcab72",
};

// The unlit, tinted twin of a model's material. `sway` bends the top of the mesh in a slow breeze.
export function unlit(source: THREE.Material, sway = false): THREE.MeshBasicMaterial {
  const key = `${source.uuid}:${sway}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = source as THREE.MeshStandardMaterial;
  const m = new THREE.MeshBasicMaterial({ map: s.map ?? null, vertexColors: true, side: s.side, transparent: s.transparent, alphaTest: s.alphaTest });
  m.userData.base = PALETTE[s.name] ? new THREE.Color(PALETTE[s.name]) : (s.color ?? new THREE.Color("#ffffff")).clone();
  m.color.copy(m.userData.base as THREE.Color).multiply(tint);
  tinted.add(m);
  m.customProgramCacheKey = () => (sway ? "prop-sway" : "prop");
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uSway = shared.sway;
    shader.uniforms.uFocus = shared.focus;
    shader.uniforms.uClear = shared.clear;
    const bend = sway
      ? `float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
        #endif
        float k = clamp((position.y + 1.0) * 0.5, 0.0, 1.0);
        transformed.x += sin(uTime * 0.8 + phase) * 0.05 * k * k * uSway;
        transformed.z += cos(uTime * 0.6 + phase) * 0.035 * k * k * uSway;`
      : "";
    shader.vertexShader = `uniform float uTime;\nuniform float uSway;\nvarying vec3 vWorld;\n${shader.vertexShader}`
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${bend}`)
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 world = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          world = instanceMatrix * world;
        #endif
        vWorld = (modelMatrix * world).xyz;`,
      );
    // Dithered fade for anything within a metre of the line from the camera to you.
    shader.fragmentShader = `uniform vec3 uFocus;\nuniform float uClear;\nvarying vec3 vWorld;\n${shader.fragmentShader}`.replace(
      "void main() {",
      `void main() {
        vec3 seg = uFocus - cameraPosition;
        float along = clamp(dot(vWorld - cameraPosition, seg) / dot(seg, seg), 0.0, 1.0);
        float off = distance(vWorld, cameraPosition + seg * along);
        float keep = along < 0.97 && distance(vWorld, uFocus) > uClear ? smoothstep(0.6, 1.4, off) : 1.0;
        float dither = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
        if (keep < 1.0 && dither > keep * 0.85) discard;`,
    );
  };
  cache.set(key, m);
  return m;
}

// A plain unlit material for shapes made in code, tinted with the rest.
export function flat(hex: string): THREE.MeshBasicMaterial {
  const key = `flat:${hex}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.userData.base = new THREE.Color(hex);
  m.color.copy(m.userData.base as THREE.Color).multiply(tint);
  tinted.add(m);
  cache.set(key, m);
  return m;
}

// A box with its light baked in, for the character, the turtle and anything else made of blocks.
export function block(w: number, h: number, d: number): THREE.BufferGeometry {
  return bake(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4());
}

// A box of a figure or a prop: its size, where its middle stands, and its colour.
export type BoxSpec = [w: number, h: number, d: number, x: number, y: number, z: number, color: string];

// Boxes in one piece: each box baked as block() makes it, moved to its place, its colours times its own colour.
// Drawn with flat("#ffffff"), it looks the same as each box drawn with flat(colour), in one draw call.
export function mergeBoxes(boxes: BoxSpec[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  return mergeGeometries(
    boxes.map(([w, h, d, x, y, z, color]) => {
      const g = block(w, h, d).translate(x, y, z);
      const colors = g.getAttribute("color") as THREE.BufferAttribute;
      c.set(color);
      for (let i = 0; i < colors.count; i++) colors.setXYZ(i, colors.getX(i) * c.r, colors.getY(i) * c.g, colors.getZ(i) * c.b);
      return g;
    }),
  );
}

// How much to scale a model so it stands `height` tall.
export function fitScale(object: THREE.Object3D, height: number): { scale: number; bottom: number } {
  const box = new THREE.Box3().setFromObject(object);
  const scale = height / Math.max(0.001, box.max.y - box.min.y);
  return { scale, bottom: box.min.y * scale };
}

// The meshes of one named model in a loaded bundle, each with its place inside the model, its baked geometry and
// its unlit material.
export type Part = { name: string; geometry: THREE.BufferGeometry; material: THREE.MeshBasicMaterial; local: THREE.Matrix4 };

export function partsOf(scene: THREE.Object3D, name: string, sway = false): { parts: Part[]; root: THREE.Object3D } {
  // Never the bundle's own scene, which can carry the first model's name.
  const root = scene.children.map((c) => (c.name === name ? c : c.getObjectByName(name))).find(Boolean);
  if (!root) throw new Error(`The model "${name}" is not in its bundle. Rebuild with scripts/models.mts.`);
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const parts: Part[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const local = inverse.clone().multiply(mesh.matrixWorld);
    parts.push({ name: mesh.name, geometry: bake(mesh.geometry, local), material: unlit(mesh.material as THREE.Material, sway), local });
  });
  return { parts, root };
}
