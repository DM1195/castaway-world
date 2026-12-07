"use client";

// The map of the island you stand on, like a game map: the ground drawn from the island's own heights, fog over
// everything you have not seen yet, and the places you know. Tap a place to go there; a locked one says why.
import { useEffect, useMemo, useRef } from "react";
import type { PlaceState, Vec2 } from "../../../engine/island";
import type { IslandSpec } from "./ground";
import type { NamedPoint } from "./points";
import { CloseX } from "../Icon";

const PX = 320;
const COLORS = { sea: [143, 211, 214], wet: [205, 185, 143], sand: [239, 220, 171], grass: [166, 199, 132], forest: [127, 166, 106], rock: [168, 159, 144] } as const;

// The map shows the island and a little sea round it: the home island's height map runs far out to sea.
const spanOf = (spec: IslandSpec) => (spec.id === "home" ? 180 : spec.size);

// Where a world point sits on the map, as fractions 0..1 from the top-left (north-west) corner.
function fractionOf(spec: IslandSpec, at: Vec2): [number, number] {
  return [(at[0] - spec.center[0]) / spanOf(spec) + 0.5, (at[1] - spec.center[1]) / spanOf(spec) + 0.5];
}

const onMap = ([x, z]: [number, number]) => ({ left: `${x * 100}%`, top: `${z * 100}%` });

// Pins as fractions 0..1 of the map. Any two closer than `min` are pushed apart along the line between them
// (along +x when they sit exactly on each other), 20 passes, each result clamped to 0.03..0.97. Same input, same output.
export function spreadPins(points: [number, number][], min: number): [number, number][] {
  const out = points.map(([x, z]) => [x, z] as [number, number]);
  const clamp = (v: number) => Math.min(0.97, Math.max(0.03, v));
  for (let pass = 0; pass < 20; pass++) {
    let moved = false;
    for (let a = 0; a < out.length; a++) {
      for (let b = a + 1; b < out.length; b++) {
        const dx = out[b][0] - out[a][0];
        const dz = out[b][1] - out[a][1];
        const d = Math.hypot(dx, dz);
        if (d >= min) continue;
        const [ux, uz] = d === 0 ? [1, 0] : [dx / d, dz / d];
        const push = (min - d) / 2;
        out[a] = [clamp(out[a][0] - ux * push), clamp(out[a][1] - uz * push)];
        out[b] = [clamp(out[b][0] + ux * push), clamp(out[b][1] + uz * push)];
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}

// `scene`: the place where a scene is waiting, ringed on the map. `points`: every named point, labelled, with no fog.
export default function IslandMap({ spec, name, places, explored, you, scene, points, onGo, onClose }: { spec: IslandSpec; name: string; places: PlaceState[]; explored: Vec2[]; you: Vec2 | null; scene: string | null; points: NamedPoint[] | null; onGo: (p: PlaceState) => void; onClose: () => void }) {
  const ground = useRef<HTMLCanvasElement>(null);
  const fog = useRef<HTMLCanvasElement>(null);
  // The ground, drawn once per island.
  const image = useMemo(() => {
    if (typeof document === "undefined") return null;
    const data = new ImageData(PX, PX);
    for (let r = 0; r < PX; r++) {
      for (let c = 0; c < PX; c++) {
        const x = (c / PX - 0.5) * spanOf(spec);
        const z = (r / PX - 0.5) * spanOf(spec);
        const h = spec.height(x, z);
        const rgb = h < 0 ? COLORS.sea : COLORS[spec.ground(x, z)];
        const shade = h < 0 ? 1 + Math.max(-0.25, h / 16) : 1;
        data.data.set([rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 255], (r * PX + c) * 4);
      }
    }
    return data;
  }, [spec]);
  useEffect(() => {
    if (image) ground.current?.getContext("2d")?.putImageData(image, 0, 0);
  }, [image]);
  // Fog over all of it, cleared where you have walked and round every place you have seen. A small island you have
  // landed on is seen whole.
  useEffect(() => {
    const g = fog.current?.getContext("2d");
    if (!g) return;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, PX, PX);
    if (spec.id !== "home" || points) return;
    g.fillStyle = "rgba(236, 240, 242, 0.96)";
    g.fillRect(0, 0, PX, PX);
    g.globalCompositeOperation = "destination-out";
    const clear = (at: Vec2, radius: number) => {
      const x = ((at[0] - spec.center[0]) / spanOf(spec) + 0.5) * PX;
      const y = ((at[1] - spec.center[1]) / spanOf(spec) + 0.5) * PX;
      const r = (radius / spanOf(spec)) * PX;
      const grad = g.createRadialGradient(x, y, r * 0.4, x, y, r);
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const p of places) clear(p.place.at, 18);
    for (const e of explored) clear(e, 14);
    if (you) clear(you, 14);
  }, [spec, places, explored, you, points]);
  // Each place is a numbered dot on the map, named in the list below it.
  const i = (p: PlaceState) => places.indexOf(p) + 1;
  const pins = spreadPins(places.map((p) => fractionOf(spec, p.place.at)), 0.08);
  return (
    <section className="walk-settings box walk-map" aria-label={`Map of ${name}`}>
      <CloseX onClose={onClose} />
      <h2 className="box-title">{name}</h2>
      <div className="map-frame">
        <canvas ref={ground} width={PX} height={PX} />
        <canvas ref={fog} width={PX} height={PX} />
        {places.map((p, index) => (
          <button key={p.place.key} type="button" className="map-place" data-locked={!p.open || undefined} data-scene={p.place.key === scene || undefined} style={onMap(pins[index])} onClick={() => onGo(p)} aria-label={`${p.place.name}${p.open ? "" : ", locked"}`}>
            {i(p)}
          </button>
        ))}
        {points &&
          spec.id === "home" &&
          points.map((p) => (
            <span key={p.name} className="map-point" data-kind={p.kind} style={onMap(fractionOf(spec, p.at))}>
              {p.name}
            </span>
          ))}
        {you && <span className="map-you" style={onMap(fractionOf(spec, you))} aria-label="You are here" />}
      </div>
      {places.length > 0 && (
        <ul className="rows">
          {places.map((p) => (
            <li key={p.place.key}>
              <span>
                <span className="map-key">{i(p)}</span> {p.place.name}
                {!p.open && <span className="muted map-why">{p.place.locked}</span>}
                {p.place.key === scene && <span className="muted map-why">A scene is waiting</span>}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onGo(p)}>
                Go
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted">Fog lifts where you walk.</p>
    </section>
  );
}
