// A walk around what is in the way on the home island: a grid of 1 m cells over the island, each walkable when the
// ground is no deeper than wading depth and nothing stands on it (engine/island.ts obstaclesOn, the same list the
// colliders are drawn from), then A* from cell to cell and the corners cut wherever a straight line stays walkable.
// Pure, so the tests run it without a browser.
import { heightAt, obstaclesOn, type Vec2 } from "../../../engine/island";

const MIN = -90;
const SIZE = 180;
// Wading depth, as spotBefore (actions.ts) reads it.
const WADE = -0.8;
// How far a post or a house keeps you off it, besides its own size.
const CLEAR = 0.5;
// From or to a cell nobody can stand on: the nearest one that can, this far at most.
const STAND_IN = 6;

const grids = new Map<number, Uint8Array>();

const cellOf = (v: number) => Math.floor(v - MIN);
const centre = (i: number) => MIN + i + 0.5;

// 1 where you can stand on `day`, 0 where you cannot. Built once per day.
function gridOn(day: number): Uint8Array {
  const hit = grids.get(day);
  if (hit) return hit;
  const g = new Uint8Array(SIZE * SIZE);
  for (let iz = 0; iz < SIZE; iz++) for (let ix = 0; ix < SIZE; ix++) g[iz * SIZE + ix] = heightAt(centre(ix), centre(iz)) > WADE ? 1 : 0;
  for (const o of obstaclesOn(day)) {
    const reach = o.kind === "post" ? o.radius + CLEAR : Math.hypot(o.width, o.length) / 2 + CLEAR;
    const c = o.kind === "box" ? Math.cos(o.turn) : 0;
    const s = o.kind === "box" ? Math.sin(o.turn) : 0;
    for (let iz = Math.max(0, cellOf(o.at[1] - reach)); iz <= Math.min(SIZE - 1, cellOf(o.at[1] + reach)); iz++) {
      for (let ix = Math.max(0, cellOf(o.at[0] - reach)); ix <= Math.min(SIZE - 1, cellOf(o.at[0] + reach)); ix++) {
        const dx = centre(ix) - o.at[0];
        const dz = centre(iz) - o.at[1];
        const blocked = o.kind === "post" ? Math.hypot(dx, dz) <= reach : Math.abs(dx * c - dz * s) <= o.width / 2 + CLEAR && Math.abs(dx * s + dz * c) <= o.length / 2 + CLEAR;
        if (blocked) g[iz * SIZE + ix] = 0;
      }
    }
  }
  grids.set(day, g);
  return g;
}

const walkable = (g: Uint8Array, x: number, z: number) => {
  const ix = cellOf(x);
  const iz = cellOf(z);
  return ix >= 0 && iz >= 0 && ix < SIZE && iz < SIZE && g[iz * SIZE + ix] === 1;
};

// The cell at `p`, or the nearest walkable cell within STAND_IN; -1 when there is none.
function standIn(g: Uint8Array, p: Vec2): number {
  if (walkable(g, p[0], p[1])) return cellOf(p[1]) * SIZE + cellOf(p[0]);
  let best = -1;
  let bestD = Infinity;
  const r = Math.ceil(STAND_IN);
  for (let iz = cellOf(p[1]) - r; iz <= cellOf(p[1]) + r; iz++) {
    for (let ix = cellOf(p[0]) - r; ix <= cellOf(p[0]) + r; ix++) {
      if (ix < 0 || iz < 0 || ix >= SIZE || iz >= SIZE || g[iz * SIZE + ix] !== 1) continue;
      const d = Math.hypot(centre(ix) - p[0], centre(iz) - p[1]);
      if (d <= STAND_IN && d < bestD) {
        bestD = d;
        best = iz * SIZE + ix;
      }
    }
  }
  return best;
}

const pointOf = (cell: number): Vec2 => [centre(cell % SIZE), centre(Math.floor(cell / SIZE))];

// A straight line stays on walkable cells, checked every 0.5 m.
function clear(g: Uint8Array, a: Vec2, b: Vec2): boolean {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5);
  for (let i = 1; i <= n; i++) if (!walkable(g, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
  return true;
}

// A* over the cells, 8 neighbours, straight-line distance as the estimate. The cells from start to goal, or null.
function search(g: Uint8Array, start: number, goal: number): number[] | null {
  const gx = goal % SIZE;
  const gz = Math.floor(goal / SIZE);
  const estimate = (c: number) => Math.hypot((c % SIZE) - gx, Math.floor(c / SIZE) - gz);
  const cost = new Float64Array(SIZE * SIZE).fill(Infinity);
  const from = new Int32Array(SIZE * SIZE).fill(-1);
  const done = new Uint8Array(SIZE * SIZE);
  // A binary heap of [score, cell].
  const heap: [number, number][] = [];
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  cost[start] = 0;
  push([estimate(start), start]);
  while (heap.length > 0) {
    const [, c] = pop();
    if (done[c]) continue;
    if (c === goal) {
      const cells = [c];
      while (from[cells[0]] !== -1) cells.unshift(from[cells[0]]);
      return cells;
    }
    done[c] = 1;
    const cx = c % SIZE;
    const cz = Math.floor(c / SIZE);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= SIZE || nz >= SIZE) continue;
        const n = nz * SIZE + nx;
        // A diagonal step never cuts the corner of a blocked cell.
        if (!g[n] || done[n] || (dx && dz && (!g[cz * SIZE + nx] || !g[nz * SIZE + cx]))) continue;
        const next = cost[c] + (dx && dz ? 1.414 : 1);
        if (next >= cost[n]) continue;
        cost[n] = next;
        from[n] = c;
        push([next + estimate(n), n]);
      }
    }
  }
  return null;
}

// A walk from `from` to `to` on the home island on `day` that goes around every obstacle: waypoints after
// `from`, ending at `to` (or at the walkable cell nearest to it). Null when no walk exists.
export function routeTo(from: Vec2, to: Vec2, day: number): Vec2[] | null {
  const g = gridOn(day);
  const start = standIn(g, from);
  const goal = standIn(g, to);
  if (start < 0 || goal < 0) return null;
  const cells = search(g, start, goal);
  if (!cells) return null;
  const points = cells.map(pointOf);
  points[points.length - 1] = walkable(g, to[0], to[1]) ? to : points[points.length - 1];
  // From a spot nobody can stand on (by a trunk), the first step is to the cell that stands in for it.
  const out: Vec2[] = walkable(g, from[0], from[1]) ? [] : [points[0]];
  let at: Vec2 = out[0] ?? from;
  let i = out.length > 0 ? 1 : 0;
  while (i < points.length) {
    let j = points.length - 1;
    while (j > i && !clear(g, at, points[j])) j--;
    at = points[j];
    out.push(at);
    i = j + 1;
  }
  return out;
}
