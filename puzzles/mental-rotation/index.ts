import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { grow, key, mirror, moveOne, rotate, sameTurned, type Cell } from "../_engine/poly";
import { how } from "./how";

type Kind = "turned" | "mirror" | "moved";
type Question = { shape: Cell[]; options: Cell[][] };
type Solution = { pick: number; quarter: number; kinds: Kind[]; size: number };

const SIZES: Record<number, number> = { 1: 5, 2: 6, 3: 7, 4: 8, 5: 9 };
const answerSchema = z.object({ pick: z.number().int().min(0).max(3) });

const mentalRotation: PuzzleType = {
  meta: { name: "mental-rotation", title: "Mental rotation", description: "Which option is the same shape, only turned?", skill: "Trains turning shapes in your head", seconds: 60, area: "Spatial" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    const size = SIZES[difficulty];
    for (let draw = 0; draw < 200; draw++) {
      const shape = grow(size, rand);
      if (sameTurned(shape, mirror(shape))) continue;
      const quarter = int(1, 3);
      const options: Cell[][] = [rotate(shape, quarter)];
      const kinds: Kind[] = ["turned"];
      const add = (cells: Cell[], kind: Kind) => {
        if (options.some((o) => key(o) === key(cells))) return;
        options.push(cells);
        kinds.push(kind);
      };
      const wantMirror = difficulty <= 3 ? 3 : 2;
      for (const q of shuffle([0, 1, 2, 3], rand)) {
        if (kinds.length - 1 >= wantMirror) break;
        add(rotate(mirror(shape), q), "mirror");
      }
      for (let tries = 0; tries < 20 && options.length < 4; tries++) {
        const m = moveOne(shape, rand);
        if (m === null) break;
        add(rotate(m, int(0, 3)), "moved");
      }
      if (options.length < 4) continue;
      const order = shuffle([0, 1, 2, 3], rand);
      const question: Question = { shape, options: order.map((i) => options[i]) };
      const solution: Solution = { pick: order.indexOf(0), quarter, kinds: order.map((i) => kinds[i]), size };
      return { itemId: null, topic: `${size} squares`, fromWork: false, question, solution };
    }
    throw new Error("mental-rotation: no puzzle");
  },
  score({ solution, answer }): Scored {
    const s = solution as Solution;
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Pick an option.");
    const correct = a.data.pick === s.pick;
    const letter = (i: number) => "ABCD"[i];
    const why = [`${letter(s.pick)} is the shape turned ${s.quarter * 90} degrees clockwise.`];
    s.kinds.forEach((k, i) => {
      if (i === s.pick) return;
      why.push(k === "mirror" ? `${letter(i)} is its mirror image. No turn makes it match; it would have to be flipped over.` : `${letter(i)} has one square in a different place.`);
    });
    return { score: correct ? 1 : 0, correct, detail: { size: s.size }, card: { yours: `Option ${letter(a.data.pick)}`, right: `Option ${letter(s.pick)}`, why, source: null } };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default mentalRotation;
