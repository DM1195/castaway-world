import { z } from "zod";
import { AnswerError, pickItem, plain, rng, type FinishedAttempt, type Item, type PuzzleType, type Scored } from "../_engine/kit";
import bank from "./bank.json";
import { how } from "./how";

// Two kinds. A range item asks for a 90% range: a miss scores 0, and a hit scores 1 when both ends are within 10% of
// the answer (10 years for a year), less for wider ranges. A statement asks how likely it is to be true: it scores 1
// minus the Brier score, and counts as right at 70% or more on a true statement, 30% or less on a false one.

const https = z.url({ protocol: /^https$/ });
const common = { id: z.string(), question: z.string().min(10).max(300), topic: z.string().min(1).max(40), difficulty: z.number().int().min(1).max(5), sourceUrl: https };
const rangeItem = z.object({ ...common, kind: z.literal("range"), answer: z.number(), unit: z.string().min(1).max(20) });
const statementItem = z.object({ ...common, kind: z.literal("statement"), answer: z.boolean() });
const bankItem = z.discriminatedUnion("kind", [rangeItem, statementItem]);
const syncExtra = { checkUrl: https, project: z.string().max(80).optional() };
const itemSchema = z
  .discriminatedUnion("kind", [rangeItem.omit({ id: true, topic: true, difficulty: true }).extend(syncExtra), statementItem.omit({ id: true, topic: true, difficulty: true }).extend(syncExtra)])
  .refine((i) => new URL(i.sourceUrl).hostname !== new URL(i.checkUrl).hostname, "checkUrl must be on a different site than sourceUrl");

export type Question = { kind: "range"; question: string; unit: string } | { kind: "statement"; question: string };
type Solution = { kind: "range"; answer: number; sourceUrl: string } | { kind: "statement"; answer: boolean; sourceUrl: string };

const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }));

const rangeAnswer = z.object({ low: z.number(), high: z.number() }).refine((a) => a.low <= a.high);
// Probability the statement is true, 0 to 1.
const statementAnswer = z.object({ p: z.number().min(0).max(1) });

const calibration: PuzzleType = {
  meta: { name: "calibration", title: "Calibration", description: "Give a 90% range or a probability. Scored on how often you're right when you say you're sure.", skill: "Trains judgment", seconds: 60, area: "Analytics" },
  how,
  generate(difficulty, seed, context) {
    const item = pickItem([...context.items, ...BANK], difficulty, context, rng(seed))!;
    const question: Question = item.kind === "range" ? { kind: "range", question: String(item.question), unit: String(item.unit) } : { kind: "statement", question: String(item.question) };
    const solution = { kind: item.kind, answer: item.answer, sourceUrl: String(item.sourceUrl) } as Solution;
    return { itemId: item.id, topic: item.topic, fromWork: item.fromWork, question, solution };
  },
  score({ question, solution, answer }): Scored {
    const s = solution as Solution;
    const source = { label: new URL(s.sourceUrl).hostname, url: s.sourceUrl };
    if (s.kind === "range") {
      const a = rangeAnswer.safeParse(answer);
      if (!a.success) throw new AnswerError("Enter a low and a high number, low first.");
      const unit = (question as { unit: string }).unit;
      const hit = s.answer >= a.data.low && s.answer <= a.data.high;
      const spread = Math.max(a.data.high - s.answer, s.answer - a.data.low);
      const h = unit === "year" ? spread / 100 : spread / Math.max(Math.abs(s.answer), 1);
      return {
        score: !hit ? 0 : h <= 0.1 ? 1 : Math.max(0.1, 1 - (h - 0.1) / 0.9),
        correct: hit && h <= 0.25,
        detail: { kind: "range", hit, h: Math.round(h * 100) / 100 },
        card: {
          yours: `${plain(a.data.low)} to ${plain(a.data.high)} ${unit}`,
          right: `${plain(s.answer)} ${unit}`,
          why: [
            hit ? "Inside your range." : "Outside your range: a miss scores zero.",
            unit === "year" ? "Full marks when both ends are within 10 years of the answer. Wider ranges score less." : "Full marks when both ends are within 10% of the answer. Wider ranges score less.",
          ],
          source,
        },
      };
    }
    const a = statementAnswer.safeParse(answer);
    if (!a.success) throw new AnswerError("Pick how likely it is to be true.");
    const p = a.data.p;
    const outcome = s.answer ? 1 : 0;
    const brier = (p - outcome) ** 2;
    return {
      score: 1 - brier,
      correct: s.answer ? p >= 0.7 : p <= 0.3,
      detail: { kind: "statement", p, outcome, brier: Math.round(brier * 1000) / 1000 },
      card: {
        yours: `${Math.round(p * 100)}% likely true`,
        right: s.answer ? "True" : "False",
        why: ["Counts as right when you say 70% or more on a true statement, or 30% or less on a false one.", `Score: 1 minus the square of the gap between what you said and the truth (${p.toFixed(2)} against ${outcome}).`],
        source,
      },
    };
  },
  stats(attempts) {
    const ranges = attempts.filter((a) => a.detail.kind === "range");
    const statements = attempts.filter((a) => a.detail.kind === "statement");
    const metrics: { label: string; value: string }[] = [];
    if (ranges.length > 0) metrics.push({ label: "90% ranges hit", value: `${hitRate(ranges)}%` });
    if (statements.length > 0) metrics.push({ label: "Brier score", value: (statements.reduce((s, a) => s + Number(a.detail.brier), 0) / statements.length).toFixed(2) });
    return { headline: ranges.length > 0 ? `${hitRate(ranges)}% hit rate` : statements.length > 0 ? `${metrics[0].value} Brier` : null, metrics };
  },
  hasWork: (context) => context.items.some((i) => i.fromWork),
  itemSchema,
};

function hitRate(list: FinishedAttempt[]): number {
  return Math.round((list.filter((a) => a.detail.hit === true).length / list.length) * 100);
}

export default calibration;
