import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { grow, key, mirror, moveOne, rotate, sameShape, type Cell } from "../_engine/poly";
import { how } from "./how";

type Question = { w: number; h: number; gap: Cell[]; options: Cell[][] }; // gap: board squares left empty
type Solution = { pick: number; turn: { quarter: number; flip: boolean } }; // how the right option fits

const SIZES: Record<number, number> = { 1: 4, 2: 5, 3: 5, 4: 6, 5: 7 };
const answerSchema = z.object({ pick: z.number().int().min(0).max(3) });

const tangramFit: PuzzleType = {
  meta: { name: "tangram-fit", title: "Tangram fit", description: "Pick the piece that fills the gap. Pieces may be turned or flipped.", skill: "Trains fitting shapes together", seconds: 90, area: "Spatial" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    const size = SIZES[difficulty];
    const gap = grow(size, rand);
    const w = Math.max(...gap.map((c) => c[0])) + 3;
    const h = Math.max(...gap.map((c) => c[1])) + 3;
    const distractors: Cell[][] = [];
    if (difficulty >= 4) {
      const near = moveOne(gap, rand);
      if (near !== null) distractors.push(near);
    }
    for (let tries = 0; tries < 200 && distractors.length < 3; tries++) {
      const g = grow(size, rand);
      if (!sameShape(g, gap) && !distractors.some((d) => sameShape(g, d))) distractors.push(g);
    }
    if (distractors.length < 3) throw new Error("tangram-fit: no pieces");
    const show = (cells: Cell[], mustTurn: boolean): Cell[] => {
      if (difficulty === 1) return cells;
      if (difficulty === 2) return rotate(cells, mustTurn ? int(1, 3) : int(0, 3));
      const flip = rand() < 0.5;
      return rotate(flip ? mirror(cells) : cells, int(0, 3));
    };
    const shown = [show(gap, true), ...distractors.map((d) => show(d, false))];
    const order = shuffle([0, 1, 2, 3], rand);
    const options = order.map((i) => shown[i]);
    const pick = order.indexOf(0);
    let turn = { quarter: 0, flip: false };
    search: for (const flip of [false, true]) {
      for (let quarter = 0; quarter < 4; quarter++) {
        if (key(rotate(flip ? mirror(options[pick]) : options[pick], quarter)) === key(gap)) {
          turn = { quarter, flip };
          break search;
        }
      }
    }
    const question: Question = { w, h, gap: gap.map(([x, y]): Cell => [x + 1, y + 1]), options };
    return { itemId: null, topic: `${size} squares`, fromWork: false, question, solution: { pick, turn } satisfies Solution };
  },
  score({ question, solution, answer }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Pick a piece.");
    const correct = a.data.pick === s.pick;
    const letter = (i: number) => "ABCD"[i];
    const turned = `turn it ${s.turn.quarter * 90} degrees clockwise`;
    const how = s.turn.flip ? (s.turn.quarter === 0 ? "flip it over" : `flip it over, then ${turned}`) : s.turn.quarter === 0 ? "as it is" : turned;
    const why = [`${letter(s.pick)} fits: ${how}.`];
    q.options.forEach((_, i) => {
      if (i !== s.pick) why.push(`${letter(i)}: no turn or flip makes it match the gap.`);
    });
    return { score: correct ? 1 : 0, correct, detail: { size: q.gap.length }, card: { yours: `Piece ${letter(a.data.pick)}`, right: `Piece ${letter(s.pick)}`, why, source: null } };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default tangramFit;
