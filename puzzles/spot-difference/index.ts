import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, speedFactor, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

type Item = { shape: number; color: number } | null; // shape 0..3: circle, square, triangle, diamond; color 0..5
type Kind = "color" | "shape" | "gone" | "added";
type Question = { cols: number; rows: number; left: Item[]; right: Item[] }; // row by row
type Solution = { cells: number[]; kinds: Kind[]; target: number };

const LEVELS: Record<number, { cols: number; rows: number; k: number; target: number }> = {
  1: { cols: 5, rows: 4, k: 3, target: 30 },
  2: { cols: 6, rows: 4, k: 4, target: 40 },
  3: { cols: 6, rows: 5, k: 5, target: 50 },
  4: { cols: 7, rows: 5, k: 5, target: 60 },
  5: { cols: 8, rows: 6, k: 6, target: 75 },
};
const SHAPES = ["circle", "square", "triangle", "diamond"];

const spotDifference: PuzzleType = {
  meta: { name: "spot-difference", title: "Spot the difference", description: "Two pictures, a few changes. Mark them fast.", skill: "Trains careful looking", seconds: 120, area: "Attention and speed" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    const { cols, rows, k, target } = LEVELS[difficulty];
    const left: Item[] = [];
    for (let i = 0; i < cols * rows; i++) left.push(rand() < 0.7 ? { shape: int(0, 3), color: int(0, 5) } : null);
    const cells = shuffle(left.map((_, i) => i), rand).slice(0, k).sort((a, b) => a - b);
    const right: Item[] = left.map((item) => (item ? { ...item } : null));
    const kinds: Kind[] = [];
    for (const i of cells) {
      const was = left[i];
      if (was === null) {
        right[i] = { shape: int(0, 3), color: int(0, 5) };
        kinds.push("added");
        continue;
      }
      const kind = (["color", "shape", "gone"] as const)[Math.floor(rand() * 3)];
      kinds.push(kind);
      right[i] = kind === "color" ? { shape: was.shape, color: (was.color + int(1, 5)) % 6 } : kind === "shape" ? { shape: (was.shape + int(1, 3)) % 4, color: was.color } : null;
    }
    const question: Question = { cols, rows, left, right };
    const solution: Solution = { cells, kinds, target };
    return { itemId: null, topic: `${k} differences`, fromWork: false, question, solution };
  },
  score({ question, solution, answer, seconds }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = z.object({ cells: z.array(z.number().int().min(0).max(q.cols * q.rows - 1)) }).refine((v) => new Set(v.cells).size === v.cells.length).safeParse(answer);
    if (!a.success) throw new AnswerError("Mark the differences on the right picture.");
    const k = s.cells.length;
    const hits = a.data.cells.filter((c) => s.cells.includes(c)).length;
    const wrong = a.data.cells.length - hits;
    const correct = hits === k && wrong === 0;
    const missed = s.cells
      .map((c, n) => ({ c, kind: s.kinds[n] }))
      .filter((m) => !a.data.cells.includes(m.c))
      .slice(0, 4)
      .map(({ c, kind }) => {
        const was = q.left[c];
        const now = q.right[c];
        const what = kind === "color" ? `the ${SHAPES[was!.shape]} changed colour` : kind === "shape" ? `the ${SHAPES[was!.shape]} became a ${SHAPES[now!.shape]}` : kind === "gone" ? `the ${SHAPES[was!.shape]} is gone` : `a ${SHAPES[now!.shape]} appeared`;
        return `Missed: row ${Math.floor(c / q.cols) + 1}, column ${(c % q.cols) + 1}, ${what}.`;
      });
    const why = [...(hits === k ? ["You found them all."] : missed)];
    if (wrong > 0) why.push(`${wrong} marked square${wrong === 1 ? " was" : "s were"} the same in both.`);
    why.push(`Full speed marks up to ${s.target} seconds. You took ${seconds}.`);
    return {
      score: Math.max(0, (hits - wrong) / k) * speedFactor(seconds, s.target, 120),
      correct,
      detail: { hits, wrong, k },
      card: { yours: `${hits} of ${k} found, ${wrong} wrong marks`, right: `${k} differences`, why, source: null },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default spotDifference;
