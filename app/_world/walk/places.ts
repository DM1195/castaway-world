// The islands you can stand on and where you step ashore. Pure: the shell and the island both read it.
import type { Vector3 } from "three";
import { PLACES, STORY_ISLANDS, type Vec2 } from "../../../engine/island";

export type Place = { id: string; name: string; at: Vec2; radius: number; reach: number; fog: boolean };
export type Voyage = { to: Place; from: Vector3; dest: Vector3; start: number; seconds: number };

// Every island in the world and where it stands on `day`: home first, then the story's islands (fogged until seen).
export function placesOf(islandName: string | null, day: number): Place[] {
  const home: Place = { id: "home", name: islandName ?? "Your island", at: [0, 0], radius: 62, reach: 1, fog: false };
  return [home, ...STORY_ISLANDS.map((s): Place => ({ id: s.id, name: s.name, at: s.at, radius: s.radius, reach: s.reach, fog: day < s.seen }))];
}

// Where you step ashore: on the island's side that faces home, a little inland.
export function landing(p: Place): Vec2 {
  if (p.id === "home") return PLACES.start;
  const toward = Math.atan2(-p.at[0], -p.at[1]);
  return [p.at[0] + Math.sin(toward) * p.radius * 0.55, p.at[1] + Math.cos(toward) * p.radius * 0.55];
}
