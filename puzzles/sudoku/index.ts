import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

// A generated sudoku: a solver fills an empty grid, then the generator empties squares one by one and puts a square
// back whenever the solver finds more than one solution.

export const SIZES: Record<number, { n: number; boxW: number; boxH: number; givens: number; diagonal: boolean }> = {
  1: { n: 4, boxW: 2, boxH: 2, givens: 6, diagonal: false },
  2: { n: 6, boxW: 3, boxH: 2, givens: 14, diagonal: false },
  3: { n: 9, boxW: 3, boxH: 3, givens: 34, diagonal: false },
  4: { n: 9, boxW: 3, boxH: 3, givens: 28, diagonal: false },
  5: { n: 9, boxW: 3, boxH: 3, givens: 24, diagonal: true },
};

type Question = { n: number; boxW: number; boxH: number; diagonal: boolean; givens: number[][] };
type Solution = { grid: number[][] };

// For each square, every other square that shares a row, column, box or (with `diagonal`) long diagonal.
function peersOf(level: number): number[][] {
  const { n, boxW, boxH, diagonal } = SIZES[level];
  const units: number[][] = [];
  for (let r = 0; r < n; r++) units.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) units.push(Array.from({ length: n }, (_, r) => r * n + c));
  for (let br = 0; br < n; br += boxH) {
    for (let bc = 0; bc < n; bc += boxW) {
      const box: number[] = [];
      for (let r = br; r < br + boxH; r++) for (let c = bc; c < bc + boxW; c++) box.push(r * n + c);
      units.push(box);
    }
  }
  if (diagonal) {
    units.push(Array.from({ length: n }, (_, i) => i * n + i));
    units.push(Array.from({ length: n }, (_, i) => i * n + (n - 1 - i)));
  }
  const peers: Set<number>[] = Array.from({ length: n * n }, () => new Set<number>());
  for (const unit of units) for (const a of unit) for (const b of unit) if (a !== b) peers[a].add(b);
  return peers.map((s) => [...s]);
}

function solve(cells: number[], level: number, limit: number, order?: (values: number[]) => number[]): { count: number; first: number[] | null } {
  const { n } = SIZES[level];
  const peers = peersOf(level);
  const grid = [...cells];
  let count = 0;
  let first: number[] | null = null;
  const walk = (): void => {
    let best = -1;
    let bestValues: number[] = [];
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] !== 0) continue;
      const taken = new Set(peers[i].map((p) => grid[p]));
      const values: number[] = [];
      for (let v = 1; v <= n; v++) if (!taken.has(v)) values.push(v);
      if (values.length === 0) return;
      if (best === -1 || values.length < bestValues.length) {
        best = i;
        bestValues = values;
        if (values.length === 1) break;
      }
    }
    if (best === -1) {
      count++;
      first ??= [...grid];
      return;
    }
    for (const v of order ? order(bestValues) : bestValues) {
      grid[best] = v;
      walk();
      if (count >= limit) break;
    }
    grid[best] = 0;
  };
  walk();
  return { count, first };
}

// How many solutions the puzzle has, stopping at `limit`. `cells` is row by row, 0 for empty.
export function countSudoku(cells: number[], level: number, limit = 2): number {
  return solve(cells, level, limit).count;
}

const gridSchema = (n: number, lo: number) => z.object({ grid: z.array(z.array(z.number().int().min(lo).max(n)).length(n)).length(n) });

const sudoku: PuzzleType = {
  meta: { name: "sudoku", title: "Sudoku", description: "4x4, 6x6 and 9x9 grids, and a diagonal variant. Each has exactly one solution.", skill: "Trains systematic elimination", seconds: 600, area: "Problem solving" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const { n, boxW, boxH, givens, diagonal } = SIZES[difficulty];
    const full = solve(new Array(n * n).fill(0), difficulty, 1, (v) => shuffle(v, rand)).first!;
    const cells = [...full];
    let left = n * n;
    for (const square of shuffle(Array.from({ length: n * n }, (_, i) => i), rand)) {
      if (left === givens) break;
      cells[square] = 0;
      if (countSudoku(cells, difficulty) === 1) left--;
      else cells[square] = full[square];
    }
    const rows = (list: number[]) => Array.from({ length: n }, (_, r) => list.slice(r * n, r * n + n));
    const question: Question = { n, boxW, boxH, diagonal, givens: rows(cells) };
    const solution: Solution = { grid: rows(full) };
    return { itemId: null, topic: diagonal ? "diagonal" : `${n}x${n}`, fromWork: false, question, solution };
  },
  hint({ question, solution, partial }) {
    const q = question as Question;
    const s = solution as Solution;
    const p = gridSchema(q.n, 0).safeParse(partial);
    if (!p.success) throw new AnswerError("Fill the grid the puzzle shows.");
    for (let r = 0; r < q.n; r++) {
      for (let c = 0; c < q.n; c++) {
        if (q.givens[r][c] === 0 && p.data.grid[r][c] !== s.grid[r][c]) return { text: `Row ${r + 1}, column ${c + 1} is ${s.grid[r][c]}.` };
      }
    }
    return null;
  },
  score({ question, solution, answer }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = gridSchema(q.n, 1).safeParse(answer);
    if (!a.success) throw new AnswerError("Fill every square first.");
    let right = 0;
    let total = 0;
    const wrong: string[] = [];
    for (let r = 0; r < q.n; r++) {
      for (let c = 0; c < q.n; c++) {
        if (q.givens[r][c] !== 0) continue;
        total++;
        if (a.data.grid[r][c] === s.grid[r][c]) right++;
        else wrong.push(`Row ${r + 1}, column ${c + 1}: you wrote ${a.data.grid[r][c]}, it is ${s.grid[r][c]}.`);
      }
    }
    const correct = right === total;
    const rule = q.diagonal ? "Each row, column, box and long diagonal holds every number once, so each empty square has exactly one possible value." : "Each row, column and box holds every number once, so each empty square has exactly one possible value.";
    return {
      score: right / total,
      correct,
      detail: { right, total },
      card: {
        yours: `${right} of ${total} squares right`,
        right: `All ${total}`,
        why: correct ? ["Solved."] : [...wrong.slice(0, 4), ...(wrong.length > 4 ? [`And ${wrong.length - 4} more.`] : []), rule],
        source: null,
      },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default sudoku;
