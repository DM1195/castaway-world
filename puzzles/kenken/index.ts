import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";
import { lessons } from "./lessons";

// A generated KenKen: a Latin square, cut into cages, with a solver that proves the cages allow exactly one grid.

type Op = "+" | "-" | "x" | "/" | "=";
type Cage = { cells: number[]; op: Op; target: number };
type Question = { n: number; cages: Cage[] };
type Solution = { grid: number[][] };

export const LEVELS: Record<number, { n: number; ops: Op[]; max: number }> = {
  1: { n: 3, ops: ["+"], max: 2 },
  2: { n: 4, ops: ["+", "-"], max: 3 },
  3: { n: 4, ops: ["+", "-", "x", "/"], max: 3 },
  4: { n: 5, ops: ["+", "-", "x", "/"], max: 3 },
  5: { n: 6, ops: ["+", "-", "x", "/"], max: 4 },
};

// Does a full cage make its number?
function makes(cage: Cage, values: number[]): boolean {
  switch (cage.op) {
    case "=":
      return values[0] === cage.target;
    case "+":
      return values.reduce((a, b) => a + b, 0) === cage.target;
    case "x":
      return values.reduce((a, b) => a * b, 1) === cage.target;
    case "-":
      return Math.abs(values[0] - values[1]) === cage.target;
    case "/": {
      const hi = Math.max(...values);
      const lo = Math.min(...values);
      return hi % lo === 0 && hi / lo === cage.target;
    }
  }
}

// How many grids have every row and column holding 1..n once and every cage making its number, stopping at `limit`.
export function countKenKen(n: number, cages: Cage[], limit = 2): number {
  const cageOf: number[] = new Array(n * n).fill(0);
  cages.forEach((c, i) => c.cells.forEach((cell) => (cageOf[cell] = i)));
  const grid: number[] = new Array(n * n).fill(0);
  let found = 0;
  const walk = (at: number): void => {
    if (at === n * n) {
      found++;
      return;
    }
    const r = Math.floor(at / n);
    const c = at % n;
    const cage = cages[cageOf[at]];
    for (let v = 1; v <= n && found < limit; v++) {
      let clash = false;
      for (let k = 0; k < n; k++) if (grid[r * n + k] === v || grid[k * n + c] === v) clash = true;
      if (clash) continue;
      grid[at] = v;
      const filled = cage.cells.filter((cell) => grid[cell] > 0).map((cell) => grid[cell]);
      let ok: boolean;
      if (filled.length === cage.cells.length) ok = makes(cage, filled);
      else if (cage.op === "+") ok = filled.reduce((a, b) => a + b, 0) < cage.target;
      else if (cage.op === "x") ok = cage.target % filled.reduce((a, b) => a * b, 1) === 0;
      else ok = true;
      if (ok) walk(at + 1);
      grid[at] = 0;
    }
  };
  walk(0);
  return found;
}

function cut(n: number, ops: Op[], max: number, grid: number[][], rand: () => number): Cage[] {
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const owner: number[] = new Array(n * n).fill(-1);
  const cells: number[][] = [];
  for (const start of shuffle(Array.from({ length: n * n }, (_, i) => i), rand)) {
    if (owner[start] !== -1) continue;
    const size = int(1, max);
    const cage = [start];
    owner[start] = cells.length;
    while (cage.length < size) {
      const free: number[] = [];
      for (const cell of cage) {
        const r = Math.floor(cell / n);
        const c = cell % n;
        const around = [c + 1 < n ? cell + 1 : -1, c > 0 ? cell - 1 : -1, r + 1 < n ? cell + n : -1, r > 0 ? cell - n : -1];
        for (const next of around) if (next >= 0 && owner[next] === -1 && !free.includes(next)) free.push(next);
      }
      if (free.length === 0) break;
      const next = free[Math.floor(rand() * free.length)];
      owner[next] = cells.length;
      cage.push(next);
    }
    cells.push(cage);
  }
  return cells.map((list) => {
    const sorted = [...list].sort((a, b) => a - b);
    const values = sorted.map((cell) => grid[Math.floor(cell / n)][cell % n]);
    const hi = Math.max(...values);
    const lo = Math.min(...values);
    if (sorted.length === 1) return { cells: sorted, op: "=" as Op, target: values[0] };
    const allowed: Op[] = [];
    if (ops.includes("+")) allowed.push("+");
    if (ops.includes("x")) allowed.push("x");
    if (sorted.length === 2 && ops.includes("-")) allowed.push("-");
    if (sorted.length === 2 && ops.includes("/") && hi % lo === 0) allowed.push("/");
    const op = allowed[Math.floor(rand() * allowed.length)];
    const target = op === "+" ? values.reduce((a, b) => a + b, 0) : op === "x" ? values.reduce((a, b) => a * b, 1) : op === "-" ? hi - lo : hi / lo;
    return { cells: sorted, op, target };
  });
}

const gridSchema = (n: number, lo: number) => z.object({ grid: z.array(z.array(z.number().int().min(lo).max(n)).length(n)).length(n) });

const kenken: PuzzleType = {
  meta: { name: "kenken", title: "KenKen", description: "Fill the grid so every cage makes its number. Exactly one solution.", skill: "Trains arithmetic under rules", seconds: 600, area: "Math" },
  how,
  lessons,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const { n, ops, max } = LEVELS[difficulty];
    const rows = shuffle(Array.from({ length: n }, (_, i) => i), rand);
    const cols = shuffle(Array.from({ length: n }, (_, i) => i), rand);
    const syms = shuffle(Array.from({ length: n }, (_, i) => i + 1), rand);
    const grid = rows.map((r) => cols.map((c) => syms[(r + c) % n]));
    for (let tries = 0; tries < 200; tries++) {
      const cages = cut(n, ops, max, grid, rand);
      if (countKenKen(n, cages) !== 1) continue;
      const question: Question = { n, cages };
      const solution: Solution = { grid };
      return { itemId: null, topic: `${n}x${n}`, fromWork: false, question, solution };
    }
    throw new Error("kenken: no unique puzzle");
  },
  hint({ question, solution, partial }) {
    const q = question as Question;
    const s = solution as Solution;
    const p = gridSchema(q.n, 0).safeParse(partial);
    if (!p.success) throw new AnswerError("Fill the grid the puzzle shows.");
    for (let r = 0; r < q.n; r++) {
      for (let c = 0; c < q.n; c++) {
        if (p.data.grid[r][c] !== s.grid[r][c]) return { text: `Row ${r + 1}, column ${c + 1} is ${s.grid[r][c]}.` };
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
    const wrong: string[] = [];
    for (let r = 0; r < q.n; r++) {
      for (let c = 0; c < q.n; c++) {
        if (a.data.grid[r][c] === s.grid[r][c]) right++;
        else wrong.push(`Row ${r + 1}, column ${c + 1}: you wrote ${a.data.grid[r][c]}, it is ${s.grid[r][c]}.`);
      }
    }
    const total = q.n * q.n;
    const correct = right === total;
    return {
      score: right / total,
      correct,
      detail: { right, total },
      card: {
        yours: `${right} of ${total} squares right`,
        right: `All ${total}`,
        why: correct ? ["Solved."] : [...wrong.slice(0, 4), ...(wrong.length > 4 ? [`And ${wrong.length - 4} more.`] : []), "Each row and column holds every number once, and each cage makes its number. Only one grid does both."],
        source: null,
      },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default kenken;
