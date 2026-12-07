import { z } from "zod";
import { AnswerError, pickItem, rng, type Item, type PuzzleType } from "../_engine/kit";
import bank from "./bank.json";
import { countEffects } from "./count";
import { how } from "./how";

const scenario = z.string().min(15).max(200).regex(/^What if .+\?$/);
const bankItem = z.object({ id: z.string().regex(/^bank-[a-z0-9-]+$/), topic: z.string().min(1).max(40), difficulty: z.number().int().min(1).max(5), scenario });
const itemSchema = z.object({ scenario });

type Question = { text: string };
type Solution = { scenario: string };

const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }));
const answerSchema = z.object({ text: z.string().max(4000) });

const whatIf: PuzzleType = {
  meta: { name: "what-if", title: "What if", description: "Follow a scenario through its effects. Scored by the daily sync.", skill: "Trains thinking ahead", area: "Imagination", seconds: 300 },
  how,
  itemSchema,
  hasWork: () => false,
  generate(difficulty, seed, context) {
    const item = pickItem([...context.items, ...BANK], difficulty, context, rng(seed))!;
    const text = String(item.scenario);
    const question: Question = { text };
    const solution: Solution = { scenario: text };
    return { itemId: item.id, topic: item.topic, fromWork: false, question, solution };
  },
  score({ answer }) {
    const parsed = answerSchema.safeParse(answer);
    const n = parsed.success ? countEffects(parsed.data.text) : 0;
    if (n === 0) throw new AnswerError("Write at least one effect of four words or more.");
    return {
      score: Math.min(1, n / 5),
      correct: n >= 3,
      detail: { effects: n },
      card: {
        yours: `${n} effect${n === 1 ? "" : "s"}`,
        right: "No single right answer.",
        why: [`Score for now: ${Math.min(n, 5)} of 5 effects counted.`, "The daily sync scores how far your chain of effects goes and how plausible each step is tomorrow, and that score replaces this one.", "Strong answers go past the first effect: what happens because of it, and then because of that."],
        source: null,
      },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const scored = attempts.filter((a) => a.quality !== null);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    return {
      headline: scored.length > 0 ? `${Math.round(mean(scored.map((a) => a.quality as number)) * 100)}% average sync score` : "Waiting for the daily sync",
      metrics: [{ label: "Scored by the sync", value: `${scored.length} of ${attempts.length}` }, { label: "Effects per answer", value: mean(attempts.map((a) => Number(a.detail.effects))).toFixed(1) }],
    };
  },
};

export default whatIf;
