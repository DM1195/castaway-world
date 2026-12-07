// Shapes made of unit squares joined edge to edge (polyominoes). Used by mental-rotation and tangram-fit.
import { shuffle } from "./kit";

export type Cell = [number, number]; // [x, y], x to the right, y down

// Shifted so the smallest x and y are 0, sorted by y then x.
export function normalize(cells: Cell[]): Cell[] {
  const minX = Math.min(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1]));
  return cells.map((c): Cell => [c[0] - minX, c[1] - minY]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

// `quarter` quarter turns clockwise (0..3); one turn maps (x, y) to (-y, x); the result is normalized.
export function rotate(cells: Cell[], quarter: number): Cell[] {
  let out = cells;
  for (let i = 0; i < quarter; i++) out = out.map((c): Cell => [-c[1], c[0]]);
  return normalize(out);
}

// Flipped left to right: (x, y) to (-x, y), normalized.
export function mirror(cells: Cell[]): Cell[] {
  return normalize(cells.map((c): Cell => [-c[0], c[1]]));
}

// The normalized cells as "x,y;x,y;...".
export function key(cells: Cell[]): string {
  return normalize(cells).map((c) => `${c[0]},${c[1]}`).join(";");
}

// True when some rotate(a, q) has the same key as b.
export function sameTurned(a: Cell[], b: Cell[]): boolean {
  const target = key(b);
  return [0, 1, 2, 3].some((q) => key(rotate(a, q)) === target);
}

// sameTurned(a, b) or sameTurned(mirror(a), b).
export function sameShape(a: Cell[], b: Cell[]): boolean {
  return sameTurned(a, b) || sameTurned(mirror(a), b);
}

// The empty squares next to `cells` (for each cell in order: right, left, down, up), without repeats, leaving out
// the squares in `skip` ("x,y" strings).
export function frontier(cells: Cell[], skip: string[] = []): Cell[] {
  const taken = new Set([...cells.map((c) => `${c[0]},${c[1]}`), ...skip]);
  const out: Cell[] = [];
  for (const [x, y] of cells) {
    for (const next of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Cell[]) {
      const k = `${next[0]},${next[1]}`;
      if (taken.has(k)) continue;
      taken.add(k);
      out.push(next);
    }
  }
  return out;
}

// A random shape of `size` squares: start [[0, 0]]; while smaller, add frontier(cells)[floor(rand() * length)].
// Normalized.
export function grow(size: number, rand: () => number): Cell[] {
  let cells: Cell[] = [[0, 0]];
  while (cells.length < size) {
    const edge = frontier(cells);
    cells = [...cells, edge[Math.floor(rand() * edge.length)]];
  }
  return normalize(cells);
}

function connected(cells: Cell[]): boolean {
  const left = new Set(cells.map((c) => `${c[0]},${c[1]}`));
  const stack = [cells[0]];
  left.delete(`${cells[0][0]},${cells[0][1]}`);
  while (stack.length > 0) {
    const [x, y] = stack.pop()!;
    for (const k of [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`]) {
      if (!left.delete(k)) continue;
      const [nx, ny] = k.split(",").map(Number);
      stack.push([nx, ny]);
    }
  }
  return left.size === 0;
}

// A near miss: for each index i in shuffle(indexes, rand): the shape without square i; skip it when that is not
// connected (up, down, left, right); otherwise add frontier(rest, [the removed square])[floor(rand() * length)]
// (skip when the frontier is empty) and return the normalized result when it is not sameShape with `cells`.
// Null when no index works.
export function moveOne(cells: Cell[], rand: () => number): Cell[] | null {
  for (const i of shuffle(cells.map((_, k) => k), rand)) {
    const rest = cells.filter((_, k) => k !== i);
    if (!connected(rest)) continue;
    const edge = frontier(rest, [`${cells[i][0]},${cells[i][1]}`]);
    if (edge.length === 0) continue;
    const moved = normalize([...rest, edge[Math.floor(rand() * edge.length)]]);
    if (!sameShape(moved, cells)) return moved;
  }
  return null;
}
