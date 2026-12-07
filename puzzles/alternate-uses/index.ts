import { z } from "zod";
import { AnswerError, pickItem, rng, type Item, type PuzzleType } from "../_engine/kit";
import bank from "./bank.json";
import { countUses } from "./count";
import { how } from "./how";

const object = z.string().regex(/^(a|an) [a-z][a-z ,'-]{1,58}$/);
const bankItem = z.object({ id: z.string().regex(/^bank-[a-z0-9-]+$/), topic: z.string().min(1).max(40), difficulty: z.number().int().min(1).max(5), object });
const itemSchema = z.object({ object });

type Question = { text: string; object: string };
type Solution = { object: string };

const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }));
const answerSchema = z.object({ text: z.string().max(4000) });

const alternateUses: PuzzleType = {
  meta: { name: "alternate-uses", title: "Other uses", description: "List as many uses as you can for an everyday object. Scored by the daily sync.", skill: "Trains creative thinking", area: "Imagination", seconds: 180 },
  how,
  itemSchema,
  hasWork: () => false,
  generate(difficulty, seed, context) {
    const item = pickItem([...context.items, ...BANK], difficulty, context, rng(seed))!;
    const obj = String(item.object);
    const question: Question = { text: `List different uses for ${obj}.`, object: obj };
    const solution: Solution = { object: obj };
    return { itemId: item.id, topic: item.topic, fromWork: false, question, solution };
  },
  score({ answer }) {
    const parsed = answerSchema.safeParse(answer);
    const n = parsed.success ? countUses(parsed.data.text) : 0;
    if (n === 0) throw new AnswerError("List at least one use.");
    return {
      score: Math.min(1, n / 8),
      correct: n >= 5,
      detail: { uses: n },
      card: {
        yours: `${n} use${n === 1 ? "" : "s"}`,
        right: "No single right answer.",
        why: [`Score for now: ${Math.min(n, 8)} of 8 uses counted.`, "The daily sync scores how original and workable your uses are tomorrow, and that score replaces this one.", "Strong answers use the object's shape, weight or material in a way most people would not think of."],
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
      metrics: [{ label: "Scored by the sync", value: `${scored.length} of ${attempts.length}` }, { label: "Uses per answer", value: mean(attempts.map((a) => Number(a.detail.uses))).toFixed(1) }],
    };
  },
};

export default alternateUses;
