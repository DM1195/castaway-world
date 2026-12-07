import { z } from "zod";
import { AnswerError, pickItem, rng, type Item, type PuzzleType } from "../_engine/kit";
import bank from "./bank.json";
import { how } from "./how";
import { lessons } from "./lessons";
import { percent } from "./parse";

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

const bankItem = z
  .object({
    id: z.string().regex(/^bank-[a-z0-9-]+$/),
    topic: z.string().min(1).max(40),
    difficulty: z.number().int().min(1).max(5),
    question: z.string().min(20).max(400),
    num: z.number().int().min(1),
    den: z.number().int().min(1),
    steps: z.array(z.string().min(10).max(300)).min(1).max(5),
  })
  .refine((i) => i.num <= i.den && gcd(i.num, i.den) === 1, "num/den must be a fraction in lowest terms, at most 1");

type Question = { text: string };
type Solution = { num: number; den: number; steps: string[] };

const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }));
const answerSchema = z.object({ value: z.number().min(0).max(1) });

const odds: PuzzleType = {
  meta: { name: "odds", title: "Odds", description: "Work out an exact chance: dice, coins, cards, draws and tests.", skill: "Trains reasoning about chance", area: "Analytics", seconds: 180 },
  how,
  lessons,
  hasWork: () => false,
  generate(difficulty, seed, context) {
    const item = pickItem(BANK, difficulty, context, rng(seed))!;
    const question: Question = { text: String(item.question) };
    const solution: Solution = { num: Number(item.num), den: Number(item.den), steps: item.steps as string[] };
    return { itemId: item.id, topic: item.topic, fromWork: false, question, solution };
  },
  score({ solution, answer }) {
    const { num, den, steps } = solution as Solution;
    const parsed = answerSchema.safeParse(answer);
    if (!parsed.success) throw new AnswerError("Enter a chance as a fraction (3/28), a percent (10.7%) or a decimal (0.107).");
    const { value } = parsed.data;
    const p = num / den;
    const rel = Math.abs(value - p) / p;
    return {
      score: rel <= 0.03 ? 1 : rel <= 0.15 ? 0.5 : 0,
      correct: rel <= 0.03,
      detail: { rel: Math.round(rel * 1000) / 1000 },
      card: { yours: percent(value), right: `${num}/${den} (${percent(p)})`, why: [...steps, "Counts as right within 3% of the exact answer, so a rounded percent is fine."], source: null },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const pct = Math.round((attempts.filter((a) => a.correct).length / attempts.length) * 100);
    return { headline: `${pct}% right`, metrics: [{ label: "Right", value: `${pct}%` }] };
  },
};

export default odds;
