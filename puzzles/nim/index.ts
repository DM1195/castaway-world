import { z } from "zod";
import { AnswerError, levelStats, rng, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";
import { lessons } from "./lessons";

// Nim by Bouton's rule. The generator keeps positions where the player to move can win and at least one move does not.

const LEVELS: Record<number, { heaps: number; max: number; misere: boolean }> = { 1: { heaps: 2, max: 7, misere: false }, 2: { heaps: 3, max: 7, misere: false }, 3: { heaps: 3, max: 15, misere: false }, 4: { heaps: 4, max: 15, misere: false }, 5: { heaps: 4, max: 15, misere: true } };

type Question = { heaps: number[]; misere: boolean };
type Solution = { heap: number; take: number };

const xor = (heaps: number[]) => heaps.reduce((a, b) => a ^ b, 0);

// True when the player to move loses with best play on both sides.
export function isLosing(heaps: number[], misere: boolean): boolean {
  if (misere && heaps.every((h) => h <= 1)) return heaps.filter((h) => h === 1).length % 2 === 1;
  return xor(heaps) === 0;
}

const after = (heaps: number[], heap: number, take: number) => heaps.map((h, i) => (i === heap ? h - take : h));

// Every move, heaps in order then take from 1 up.
function moves(heaps: number[]): { heap: number; take: number }[] {
  return heaps.flatMap((h, heap) => Array.from({ length: h }, (_, t) => ({ heap, take: t + 1 })));
}

const nim: PuzzleType = {
  meta: { name: "nim", title: "Nim", description: "Heaps of counters. Find the move that wins with best play.", skill: "Trains game thinking", seconds: 120, area: "Strategy" },
  how,
  lessons,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const { heaps: count, max, misere } = LEVELS[difficulty];
    for (let tries = 0; tries < 100; tries++) {
      const heaps = Array.from({ length: count }, () => 1 + Math.floor(rand() * max));
      if (isLosing(heaps, misere)) continue;
      const all = moves(heaps);
      const winning = all.filter((m) => isLosing(after(heaps, m.heap, m.take), misere));
      if (winning.length === all.length) continue;
      const question: Question = { heaps, misere };
      const solution: Solution = winning[0];
      return { itemId: null, topic: misere ? "last loses" : "normal", fromWork: false, question, solution };
    }
    throw new Error("nim: no position");
  },
  score({ question, solution, answer }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = z.object({ heap: z.number().int().min(0).max(q.heaps.length - 1), take: z.number().int().min(1) }).safeParse(answer);
    if (!a.success || a.data.take > q.heaps[a.data.heap]) throw new AnswerError("Pick a heap and how many to take.");
    const { heap, take } = a.data;
    const left = after(q.heaps, heap, take);
    const correct = isLosing(left, q.misere);
    const width = Math.max(...q.heaps).toString(2).length;
    const bin = (n: number) => n.toString(2).padStart(width, "0");
    const why = [`Heaps in binary: ${q.heaps.map((h) => `${h} = ${bin(h)}`).join(", ")}.`];
    why.push(q.misere ? "Last one to take loses: play as in normal Nim, except when your move would leave only heaps of 1. Then leave an odd number of them." : `XOR of the heaps: ${bin(xor(q.heaps))}. Not zero, so the player to move can win.`);
    if (correct) why.push(q.misere ? "Your move leaves them a losing position." : "Your move leaves XOR 0: whatever they take, you can answer and bring it back to 0.");
    else why.push(q.misere ? "Your move leaves them a way to win." : `Your move leaves XOR ${bin(xor(left))}, not 0, so they can win from there.`, `Take ${s.take} from heap ${s.heap + 1} wins.`);
    return {
      score: correct ? 1 : 0,
      correct,
      detail: { misere: q.misere },
      card: { yours: `Take ${take} from heap ${heap + 1}`, right: correct ? `Take ${take} from heap ${heap + 1}` : `Take ${s.take} from heap ${s.heap + 1}`, why, source: null },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default nim;
