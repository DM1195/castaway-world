// The island you stand on. Only it is drawn in full, has colliders, and gives the ground height that the camera,
// the companion and the shadow follow. Every other island is a simple shape on the horizon.
import type { Place } from "./places";
import { groundAt, heightAt, MAP_CELLS, MAP_SIZE, smallIslandHeight, type Ground, type Vec2 } from "../../../engine/island";

export type IslandSpec = {
  id: string;
  center: Vec2;
  size: number;
  cells: number;
  // Heights and ground in the island's own coordinates (its center at 0, 0).
  height: (x: number, z: number) => number;
  ground: (x: number, z: number) => Ground;
};

export const HOME: IslandSpec = { id: "home", center: [0, 0], size: MAP_SIZE, cells: MAP_CELLS, height: heightAt, ground: groundAt };

export function smallIsland(id: string, center: Vec2, radius: number): IslandSpec {
  const height = (x: number, z: number) => smallIslandHeight(id, radius, x, z);
  return {
    id,
    center,
    size: Math.ceil(radius * 3.2),
    cells: 64,
    height,
    ground: (x, z) => {
      const h = height(x, z);
      return h < 0.35 ? "wet" : h < 1.25 ? "sand" : h > 3.5 ? "forest" : "grass";
    },
  };
}

// The ground of the island `p`: the home island's, else a small island's.
export function specOf(p: Place): IslandSpec {
  return p.id === "home" ? HOME : smallIsland(p.id, p.at, p.radius);
}

let active: IslandSpec = HOME;
export function setActiveIsland(spec: IslandSpec): void {
  active = spec;
}

// Ground height in world coordinates on the island you stand on; open sea elsewhere.
export function groundY(x: number, z: number): number {
  const lx = x - active.center[0];
  const lz = z - active.center[1];
  return Math.abs(lx) < active.size / 2 && Math.abs(lz) < active.size / 2 ? active.height(lx, lz) : -5;
}
