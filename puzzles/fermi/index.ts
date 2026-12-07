import { z } from "zod";
import { AnswerError, pickItem, plain, rng, type Item, type PuzzleType } from "../_engine/kit";
import bank from "./bank.json";
import { how } from "./how";

// Estimate a quantity. Scored by how many times off the guess is: full marks within 10%, right within 1.5x, zero at 3x.

const https = z.url({ protocol: /^https$/ });
const bankItem = z.object({ id: z.string(), question: z.string().min(10).max(300), answer: z.number().positive(), unit: z.string().min(1).max(20), topic: z.string().min(1).max(40), difficulty: z.number().int().min(1).max(5), sourceUrl: https, breakdown: z.array(z.string().min(1).max(200)).min(1).max(6).optional() });
// Sync items also carry a second source on a different site, found by a separate check.
const itemSchema = bankItem
  .omit({ id: true, topic: true, difficulty: true })
  .extend({ checkUrl: https, project: z.string().max(80).optional() })
  .refine((i) => new URL(i.sourceUrl).hostname !== new URL(i.checkUrl).hostname, "checkUrl must be on a different site than sourceUrl");

type Question = { question: string; unit: string };
type Solution = { answer: number; sourceUrl: string; breakdown: string[] };

const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }));

const answerSchema = z.object({ value: z.number().positive() });

const fermi: PuzzleType = {
  meta: { name: "fermi", title: "Fermi estimates", description: "Estimate a real quantity in under 2 minutes.", skill: "Trains sizing markets", seconds: 120, area: "Analytics" },
  how,
  generate(difficulty, seed, context) {
    const item = pickItem([...context.items, ...BANK], difficulty, context, rng(seed))!;
    const question: Question = { question: String(item.question), unit: String(item.unit) };
    const solution: Solution = { answer: Number(item.answer), sourceUrl: String(item.sourceUrl), breakdown: Array.isArray(item.breakdown) ? (item.breakdown as string[]) : [] };
    return { itemId: item.id, topic: item.topic, fromWork: item.fromWork, question, solution };
  },
  score({ question, solution, answer }) {
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Enter a number above zero.");
    const s = solution as Solution;
    const unit = (question as Question).unit;
    const guess = a.data.value;
    const factor = Math.max(guess / s.answer, s.answer / guess);
    const score = factor <= 1.1 ? 1 : factor >= 3 ? 0 : 1 - Math.log(factor / 1.1) / Math.log(3 / 1.1);
    return {
      score,
      correct: factor <= 1.5,
      detail: { factor: Math.round(factor * 10) / 10 },
      card: {
        yours: `${plain(guess)} ${unit}`,
        right: `${plain(s.answer)} ${unit}`,
        why: [
          factor <= 1.1 ? "Within 10% of the answer: full marks." : `${factor.toFixed(1)}x too ${guess < s.answer ? "low" : "high"}.`,
          "Full marks within 10%. Counts as right within 1.5x. Scores zero at 3x or more.",
          ...(s.breakdown.length > 0 ? ["One way to estimate it:", ...s.breakdown] : []),
        ],
        source: { label: new URL(s.sourceUrl).hostname, url: s.sourceUrl },
        show: { guess, answer: s.answer, unit },
      },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const factors = attempts.map((a) => Number(a.detail.factor));
    const best = Math.min(...factors);
    const within = factors.filter((f) => f <= 1.5).length;
    return {
      headline: `Within ${best.toFixed(1)}x best`,
      metrics: [{ label: "Within 1.5x", value: `${Math.round((within / attempts.length) * 100)}%` }],
    };
  },
  hasWork: (context) => context.items.some((i) => i.fromWork),
  itemSchema,
};

export default fermi;
