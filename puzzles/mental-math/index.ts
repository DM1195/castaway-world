import { z } from "zod";
import { AnswerError, clock, median, plain, rng, type PuzzleType } from "../_engine/kit";
import { how } from "./how";

// Arithmetic in five levels with exact answers made from the numbers in the problem, each with its worked steps.
// Answers are right within 1% (or 0.1, whichever is larger), so rounding to one decimal always counts. A right
// answer at the level's target time scores 1; slower right answers score down to 0.5 at the time limit.

type Question = { text: string; unit: string };
type Problem = { text: string; unit: string; answer: number; steps: string[] };
type Solution = { answer: number; steps: string[]; level: number };

// Target seconds for levels 1 to 5.
const TARGET = [10, 15, 25, 40, 60];
const TOPICS = ["sums", "products", "percent", "ratios", "growth"];
const LIMIT = 120;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function pickInt(rand: () => number, lo: number, hi: number, step = 1): number {
  return lo + step * Math.floor(rand() * (Math.floor((hi - lo) / step) + 1));
}

function oneOf<T>(rand: () => number, list: T[]): T {
  return list[Math.floor(rand() * list.length)];
}

const margin = (rand: () => number): Problem => {
  const price = pickInt(rand, 20, 200, 5);
  const cost = pickInt(rand, 5, price - 5, 1);
  const answer = ((price - cost) / price) * 100;
  return { text: `You sell for $${price} and it costs you $${cost}. What is your gross margin?`, unit: "%", answer, steps: ["Margin is (price - cost) / price.", `(${price} - ${cost}) / ${price} = ${plain(round1(answer))}%.`] };
};

// Level 1 to 5, each a list of templates the seed picks from.
const TEMPLATES: ((rand: () => number) => Problem)[][] = [
  [
    (rand) => {
      const a = pickInt(rand, 12, 99);
      const b = pickInt(rand, 12, 99);
      return { text: `What is ${a} + ${b}?`, unit: "", answer: a + b, steps: [`${a} + ${b} = ${a + b}.`] };
    },
    (rand) => {
      const a = pickInt(rand, 30, 99);
      const b = pickInt(rand, 12, a - 1);
      return { text: `What is ${a} - ${b}?`, unit: "", answer: a - b, steps: [`${a} - ${b} = ${a - b}.`] };
    },
  ],
  [
    (rand) => {
      const a = pickInt(rand, 12, 99);
      const b = pickInt(rand, 3, 9);
      const tens = Math.floor(a / 10) * 10;
      const ones = a - tens;
      return { text: `What is ${a} × ${b}?`, unit: "", answer: a * b, steps: [`Split ${a} into ${tens} and ${ones}.`, `${tens} × ${b} = ${tens * b} and ${ones} × ${b} = ${ones * b}.`, `${tens * b} + ${ones * b} = ${a * b}.`] };
    },
    (rand) => {
      const p = oneOf(rand, [10, 20, 25, 50]);
      const n = pickInt(rand, 40, 400, 20);
      return { text: `What is ${p}% of ${n}?`, unit: "", answer: (p / 100) * n, steps: [`${p}% is ${p} out of every 100, so ${n} × ${p} / 100.`, `${n} × ${p} / 100 = ${(p / 100) * n}.`] };
    },
  ],
  [
    (rand) => {
      const a = pickInt(rand, 40, 400, 20);
      let k = pickInt(rand, -50, 80, 5);
      if (k === 0) k = 5;
      const b = a * (1 + k / 100);
      return { text: `From ${a} to ${b}. What is the change in percent?`, unit: "%", answer: k, steps: [`The change is ${b} - ${a} = ${b - a}.`, `${b - a} / ${a} = ${plain(k / 100)}, so ${k}%.`] };
    },
    margin,
  ],
  [
    (rand) => {
      const customers = pickInt(rand, 10, 80, 5);
      const spend = customers * pickInt(rand, 20, 300, 10);
      const arpu = pickInt(rand, 10, 120, 5);
      const m = pickInt(rand, 50, 90, 10);
      const cac = spend / customers;
      return {
        text: `You spent $${plain(spend)} on ads and got ${customers} customers. Each pays $${arpu} a month at a ${m}% margin. How many months until a customer pays back what they cost to get?`,
        unit: "months",
        answer: cac / (arpu * (m / 100)),
        steps: [`Cost to get a customer: ${plain(spend)} / ${customers} = ${plain(cac)}.`, `Profit a month: ${arpu} × ${m}% = ${plain(arpu * (m / 100))}.`, `${plain(cac)} / ${plain(arpu * (m / 100))} = ${plain(round1(cac / (arpu * (m / 100))))} months.`],
      };
    },
    (rand) => {
      const cash = pickInt(rand, 40, 900, 10) * 1000;
      const costs = pickInt(rand, 15, 80, 1) * 1000;
      const revenue = pickInt(rand, 2, Math.floor(costs / 1000) - 5, 1) * 1000;
      return {
        text: `You have $${plain(cash)} in the bank. You spend $${plain(costs)} a month and earn $${plain(revenue)} a month. How many months of runway do you have?`,
        unit: "months",
        answer: cash / (costs - revenue),
        steps: [`You lose ${plain(costs)} - ${plain(revenue)} = ${plain(costs - revenue)} a month.`, `${plain(cash)} / ${plain(costs - revenue)} = ${plain(round1(cash / (costs - revenue)))} months.`],
      };
    },
    (rand) => {
      const a = pickInt(rand, 100, 999);
      const b = pickInt(rand, 3, 9);
      return { text: `What is ${a} ÷ ${b}, to one decimal?`, unit: "", answer: a / b, steps: [`${a} ÷ ${b} = ${plain(a / b)}.`, `To one decimal: ${plain(round1(a / b))}.`] };
    },
  ],
  [
    (rand) => {
      const start = pickInt(rand, 2, 60, 1) * 1000;
      const g = pickInt(rand, 3, 20, 1);
      const months = pickInt(rand, 2, 4, 1);
      const factor = 1 + g / 100;
      return {
        text: `Revenue is $${plain(start)} a month and grows ${g}% every month. What is it after ${months} months?`,
        unit: "$",
        answer: start * factor ** months,
        steps: [`Each month multiplies by ${plain(factor)}.`, `${plain(start)} × ${plain(factor)} for ${months} months = ${plain(round1(start * factor ** months))}.`],
      };
    },
    (rand) => {
      const price = pickInt(rand, 20, 400, 5);
      const d = oneOf(rand, [10, 15, 20, 25, 30]);
      const t = oneOf(rand, [5, 8, 10]);
      const sale = price * (1 - d / 100);
      return {
        text: `A $${price} item is ${d}% off, then ${t}% tax is added. What do you pay?`,
        unit: "$",
        answer: sale * (1 + t / 100),
        steps: [`${d}% off: ${price} × ${plain(1 - d / 100)} = ${plain(sale)}.`, `${t}% tax: ${plain(sale)} × ${plain(1 + t / 100)} = ${plain(round1(sale * (1 + t / 100)))}.`],
      };
    },
  ],
];

const answerSchema = z.object({ value: z.number() });

// "%" directly after, "$" before, any other unit after a space.
function withUnit(value: number, unit: string): string {
  if (unit === "%") return `${plain(value)}%`;
  if (unit === "$") return `$${plain(value)}`;
  return unit ? `${plain(value)} ${unit}` : plain(value);
}

const mentalMath: PuzzleType = {
  meta: { name: "mental-math", title: "Mental math", description: "Mixed arithmetic in five levels, timed. Faster right answers score more.", skill: "Trains number sense", seconds: LIMIT, area: "Math" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const p = oneOf(rand, TEMPLATES[difficulty - 1])(rand);
    const question: Question = { text: p.text, unit: p.unit };
    const solution: Solution = { answer: round1(p.answer), steps: p.steps, level: difficulty };
    return { itemId: null, topic: TOPICS[difficulty - 1], fromWork: false, question, solution };
  },
  score({ question, solution, answer, seconds }) {
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Enter a number.");
    const s = solution as Solution;
    const unit = (question as Question).unit;
    const target = TARGET[s.level - 1];
    const ok = Math.abs(a.data.value - s.answer) <= Math.max(0.1, Math.abs(s.answer) * 0.01);
    const score = !ok ? 0 : seconds <= target ? 1 : Math.max(0.5, 1 - (0.5 * (seconds - target)) / (LIMIT - target));
    return {
      score,
      correct: ok,
      detail: { seconds, level: s.level },
      card: { yours: withUnit(a.data.value, unit), right: withUnit(s.answer, unit), why: [...s.steps, `Target at level ${s.level}: ${target} seconds. You took ${seconds}.`], source: null },
    };
  },
  stats(attempts) {
    const right = attempts.filter((a) => a.correct);
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const fastest = right.length > 0 ? Math.min(...right.map((a) => a.seconds)) : null;
    return {
      headline: fastest === null ? "None right yet" : `${clock(fastest)} best`,
      metrics: [
        { label: "Right", value: `${Math.round((right.length / attempts.length) * 100)}%` },
        { label: "Median time when right", value: right.length > 0 ? clock(median(right.map((a) => a.seconds))!) : "-" },
      ],
    };
  },
  hasWork: () => false,
};

export default mentalMath;
