import { describe, expect, test } from "vitest";
import { routeTo } from "../app/_world/walk/path";
import { BUSHES, DOORS, heightAt, HOME_STRUCTURES, inHouse, obstaclesOn, PALMS, PLACES, ROCKS, TREES, type Obstacle, type Vec2 } from "../engine/island";

const hut = HOME_STRUCTURES.find((s) => s.key === "hut")!;

// Inside an obstacle itself (no clearance).
const inside = (o: Obstacle, x: number, z: number) => {
  const dx = x - o.at[0];
  const dz = z - o.at[1];
  if (o.kind === "post") return Math.hypot(dx, dz) < o.radius;
  const c = Math.cos(o.turn);
  const s = Math.sin(o.turn);
  return Math.abs(dx * c - dz * s) < o.width / 2 && Math.abs(dx * s + dz * c) < o.length / 2;
};

describe("path", () => {
  test("obstacles: every palm, rock and tree, the fire, and the structures standing on the day", () => {
    const all = obstaclesOn(1);
    const count = (s: Obstacle["source"]) => all.filter((o) => o.source === s).length;
    expect(count("palm")).toBe(PALMS.length);
    expect(count("rock")).toBe(ROCKS.length);
    expect(count("tree")).toBe(TREES.length);
    expect(count("fire")).toBe(1);
    expect(BUSHES.length).toBeGreaterThan(0);
    const nearHut = (day: number) => obstaclesOn(day).filter((o) => (o.source === "structure" || o.source === "house") && Math.hypot(o.at[0] - hut.at[0], o.at[1] - hut.at[1]) < 3);
    expect(nearHut(10)).toHaveLength(0);
    expect(nearHut(11).length).toBeGreaterThan(0);
  });

  test("a walk goes around a house", () => {
    const day = 40;
    // Either side of the hut, 5 m from its middle, the straight line through it.
    let pair: [Vec2, Vec2] | null = null;
    for (let a = 0; a < Math.PI && !pair; a += 0.1) {
      const from: Vec2 = [hut.at[0] + Math.cos(a) * 5, hut.at[1] + Math.sin(a) * 5];
      const to: Vec2 = [hut.at[0] - Math.cos(a) * 5, hut.at[1] - Math.sin(a) * 5];
      const free = (p: Vec2) => obstaclesOn(day).every((o) => !inside(o, p[0], p[1])) && !inHouse(p[0], p[1], 0.6);
      if (free(from) && free(to)) pair = [from, to];
    }
    expect(pair).not.toBeNull();
    const [from, to] = pair!;
    expect(inHouse((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0)).toBe(true);
    const route = routeTo(from, to, day)!;
    expect(route).not.toBeNull();
    expect(route.length).toBeGreaterThan(1);
    const obstacles = obstaclesOn(day);
    let at = from;
    for (const w of route) {
      expect(heightAt(...w)).toBeGreaterThan(-0.8);
      const n = Math.ceil(Math.hypot(w[0] - at[0], w[1] - at[1]) / 0.25);
      for (let i = 0; i <= n; i++) {
        const x = at[0] + ((w[0] - at[0]) * i) / n;
        const z = at[1] + ((w[1] - at[1]) * i) / n;
        for (const o of obstacles) expect(inside(o, x, z), `${o.source} at ${o.at}`).toBe(false);
      }
      at = w;
    }
  });

  test("a walk ends at the target, or the nearest walkable cell within 6 m", () => {
    const sand: Vec2 = [PLACES.start[0] + 2, PLACES.start[1] - 2];
    const route = routeTo(PLACES.start, sand, 1)!;
    expect(route[route.length - 1]).toEqual(sand);
    // 3 m past the water's edge where the sea is 2 deep already, walking out from the beach in some direction.
    let sea: Vec2 | null = null;
    for (let a = 0; a < Math.PI * 2 && !sea; a += 0.05) {
      let d = 0;
      while (heightAt(PLACES.start[0] + Math.sin(a) * d, PLACES.start[1] + Math.cos(a) * d) > -0.8 && d < 200) d += 0.25;
      const p: Vec2 = [PLACES.start[0] + Math.sin(a) * (d + 3), PLACES.start[1] + Math.cos(a) * (d + 3)];
      if (heightAt(...p) <= -2) sea = p;
    }
    expect(sea).not.toBeNull();
    const wet = routeTo(PLACES.start, sea!, 1)!;
    expect(wet).not.toBeNull();
    const end = wet[wet.length - 1];
    expect(heightAt(...end)).toBeGreaterThan(-0.8);
    expect(Math.hypot(end[0] - sea![0], end[1] - sea![1])).toBeLessThanOrEqual(6);
    const out = Math.hypot(sea![0] - PLACES.start[0], sea![1] - PLACES.start[1]);
    const far: Vec2 = [sea![0] + ((sea![0] - PLACES.start[0]) / out) * 40, sea![1] + ((sea![1] - PLACES.start[1]) / out) * 40];
    expect(routeTo(PLACES.start, far, 1)).toBeNull();
  });

  test("a walk keeps few waypoints", () => {
    expect(routeTo(PLACES.start, [PLACES.start[0] + 2, PLACES.start[1] - 2], 1)).toHaveLength(1);
  });

  test("a walk is quick", () => {
    const door = DOORS.find((d) => d.key === "lighthouse")!;
    expect(routeTo(PLACES.start, door.at, 30)).not.toBeNull();
    const t = performance.now();
    expect(routeTo(PLACES.start, door.at, 30)).not.toBeNull();
    expect(performance.now() - t).toBeLessThan(50);
  });
});
