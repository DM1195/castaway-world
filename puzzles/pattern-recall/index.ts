import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

// Squares light up in the browser for a moment, then the owner picks them again. The lit squares travel in the
// question so the browser can show them; the check stays on the server.

const LEVELS: Record<number, { size: number; k: number; ms: number }> = { 1: { size: 3, k: 3, ms: 2000 }, 2: { size: 4, k: 5, ms: 2000 }, 3: { size: 4, k: 6, ms: 1500 }, 4: { size: 5, k: 8, ms: 1500 }, 5: { size: 5, k: 10, ms: 1500 } };

type Question = { size: number; cells: number[]; ms: number };
type Solution = { cells: number[] };

const pattern: PuzzleType = {
  meta: { name: "pattern-recall", title: "Pattern recall", description: "Squares light up for a moment. Pick them again from memory.", skill: "Trains visual memory", seconds: 60, area: "Memory" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const { size, k, ms } = LEVELS[difficulty];
    const cells = shuffle(Array.from({ length: size * size }, (_, i) => i), rand).slice(0, k).sort((a, b) => a - b);
    const question: Question = { size, cells, ms };
    const solution: Solution = { cells };
    return { itemId: null, topic: `${k} squares`, fromWork: false, question, solution };
  },
  score({ question, solution, answer }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const k = s.cells.length;
    const a = z.object({ cells: z.array(z.number().int().min(0).max(q.size * q.size - 1)) }).safeParse(answer);
    if (!a.success || new Set(a.data.cells).size !== k || a.data.cells.length !== k) throw new AnswerError(`Pick exactly ${k} squares.`);
    const hits = a.data.cells.filter((c) => s.cells.includes(c)).length;
    const correct = hits === k;
    return {
      score: hits / k,
      correct,
      detail: { hits, k },
      card: {
        yours: `${hits} of ${k} squares right`,
        right: `All ${k}`,
        why: correct ? ["Every square right."] : ["Missed squares are dashed. Squares you picked that were not lit are red.", "Try to see the lit squares as one shape, not one square at a time."],
        source: null,
        show: { size: q.size, cells: s.cells, picked: [...a.data.cells].sort((x, y) => x - y) },
      },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default pattern;
