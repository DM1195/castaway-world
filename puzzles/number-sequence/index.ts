import { z } from "zod";
import { AnswerError, levelStats, rng, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

// Six terms follow one of seven rule families. The generator checks the six against every family, so only one next
// term fits, and draws again when two families disagree about it.

type Family = "add" | "mul" | "quad" | "fib" | "inter" | "lin" | "cube";
type Question = { terms: number[] };
type Solution = { answer: number; family: Family; rule: string; calc: string };

const line = (n: number, at: (i: number) => number): number[] => Array.from({ length: n }, (_, i) => at(i));

// Each takes the 6 shown terms and returns its 7 predicted terms, or null when it cannot fit.
// Order: add, mul, quad, cube, fib, lin, inter.
export const FITTERS: ((t: number[]) => number[] | null)[] = [
  (t) => line(7, (i) => t[0] + i * (t[1] - t[0])),
  (t) => (t[0] === 0 || t[1] % t[0] !== 0 || Math.abs(t[1] / t[0]) < 2 ? null : line(7, (i) => t[0] * (t[1] / t[0]) ** i)),
  (t) => line(7, (i) => t[0] + i * (t[1] - t[0]) + ((t[2] - 2 * t[1] + t[0]) * i * (i - 1)) / 2),
  (t) => {
    const d1 = t[1] - t[0];
    const d2 = t[2] - 2 * t[1] + t[0];
    const d3 = t[3] - 3 * t[2] + 3 * t[1] - t[0];
    return line(7, (i) => t[0] + i * d1 + (d2 * i * (i - 1)) / 2 + (d3 * i * (i - 1) * (i - 2)) / 6);
  },
  (t) => {
    const out = [t[0], t[1]];
    for (let i = 2; i < 7; i++) out.push(out[i - 1] + out[i - 2]);
    return out;
  },
  (t) => {
    if (t[1] === t[0] || (t[2] - t[1]) % (t[1] - t[0]) !== 0) return null;
    const k = (t[2] - t[1]) / (t[1] - t[0]);
    const c = t[1] - k * t[0];
    const out = [t[0]];
    for (let i = 1; i < 7; i++) out.push(k * out[i - 1] + c);
    return out;
  },
  (t) => line(7, (i) => (i % 2 === 0 ? t[0] + (i / 2) * (t[2] - t[0]) : t[1] + ((i - 1) / 2) * (t[3] - t[1]))),
];

// Each family's own fitter in FITTERS.
const FAMILY_FITTER: Record<Family, number> = { add: 0, mul: 1, quad: 2, cube: 3, fib: 4, lin: 5, inter: 6 };

// True when some family fits the shown terms and predicts a next term other than `answer`.
export function ambiguous(terms: number[], answer: number): boolean {
  return FITTERS.some((fit) => {
    const out = fit(terms);
    return out !== null && out.slice(0, 6).every((v, i) => v === terms[i]) && out[6] !== answer;
  });
}

type Drawn = { terms: number[]; family: Family; rule: string; calc: string };

const add = (start: number, d: number): Drawn => {
  const t = line(7, (i) => start + i * d);
  return { terms: t, family: "add", rule: d > 0 ? `Each term adds ${d}.` : `Each term subtracts ${-d}.`, calc: d > 0 ? `${t[5]} + ${d} = ${t[6]}` : `${t[5]} - ${-d} = ${t[6]}` };
};

const lin = (start: number, k: number, c: number): Drawn => {
  const t = [start];
  for (let i = 1; i < 7; i++) t.push(k * t[i - 1] + c);
  return { terms: t, family: "lin", rule: `Each term is the one before times ${k}, ${c < 0 ? "minus" : "plus"} ${Math.abs(c)}.`, calc: `${t[5]} x ${k} ${c < 0 ? "-" : "+"} ${Math.abs(c)} = ${t[6]}` };
};

// One draw: `p` first, then the family's numbers in the order of the spec.
function draw(level: number, rand: () => number): Drawn {
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const p = rand();
  if (level === 1) return add(int(1, 20), int(2, 9));
  if (level === 2) {
    if (p < 0.5) return add(int(60, 99), -int(3, 9));
    const start = int(1, 5);
    const r = pick([2, 3]);
    const t = line(7, (i) => start * r ** i);
    return { terms: t, family: "mul", rule: `Each term is the one before times ${r}.`, calc: `${t[5]} x ${r} = ${t[6]}` };
  }
  if (level === 3) {
    if (p < 0.5) {
      const start = int(1, 10);
      const gap = int(1, 5);
      const c = int(1, 3);
      const t = [start];
      for (let i = 0; i < 6; i++) t.push(t[i] + gap + i * c);
      return { terms: t, family: "quad", rule: `The gaps grow by ${c} each time: ${line(5, (i) => gap + i * c).join(", ")}.`, calc: `${t[5]} + ${gap + 5 * c} = ${t[6]}` };
    }
    const t = [int(1, 6), int(1, 6)];
    for (let i = 2; i < 7; i++) t.push(t[i - 1] + t[i - 2]);
    return { terms: t, family: "fib", rule: "Each term is the sum of the two before.", calc: `${t[4]} + ${t[5]} = ${t[6]}` };
  }
  if (level === 4) {
    if (p < 0.5) {
      const a = int(1, 20);
      const b = int(1, 20);
      const d1 = int(2, 9);
      const d2 = -int(1, 5);
      const t = line(7, (i) => (i % 2 === 0 ? a + (i / 2) * d1 : b + ((i - 1) / 2) * d2));
      return { terms: t, family: "inter", rule: `Two sequences take turns: one adds ${d1}, the other ${d2 < 0 ? `subtracts ${-d2}` : `adds ${d2}`}.`, calc: `${t[4]} + ${d1} = ${t[6]}` };
    }
    const start = int(1, 5);
    return lin(start, 2, int(1, 5));
  }
  if (p < 0.5) {
    const start = int(2, 6);
    const k = pick([2, 3]);
    return lin(start, k, pick([-3, -2, -1, 1, 2, 3]));
  }
  const c = int(0, 10);
  const t = line(7, (i) => (i + 1) ** 3 + c);
  return { terms: t, family: "cube", rule: `Each term is a cube plus ${c}: 1, 8, 27, 64, 125, 216, each plus ${c}.`, calc: `7 x 7 x 7 + ${c} = ${t[6]}` };
}

const answerSchema = z.object({ value: z.number().int() });

const numberSequence: PuzzleType = {
  meta: { name: "number-sequence", title: "Number sequences", description: "Find the rule, then the next number.", skill: "Trains pattern finding", seconds: 90, area: "Math" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    for (let tries = 0; tries < 100; tries++) {
      const d = draw(difficulty, rand);
      const terms = d.terms.slice(0, 6);
      const solution: Solution = { answer: d.terms[6], family: d.family, rule: d.rule, calc: d.calc };
      const own = FITTERS[FAMILY_FITTER[d.family]](terms);
      if (ambiguous(terms, solution.answer) || own === null || own.some((v, i) => v !== d.terms[i])) continue;
      const question: Question = { terms };
      return { itemId: null, topic: d.family, fromWork: false, question, solution };
    }
    throw new Error("number-sequence: no clear sequence");
  },
  score({ solution, answer }): Scored {
    const s = solution as Solution;
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Type a whole number.");
    const correct = a.data.value === s.answer;
    return {
      score: correct ? 1 : 0,
      correct,
      detail: { family: s.family },
      card: { yours: `${a.data.value}`, right: `${s.answer}`, why: [s.rule, `So the next term is ${s.calc}.`], source: null },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default numberSequence;
