import { z } from "zod";
import { AnswerError, pickItem, rng, shuffle, type Item, type PuzzleType } from "../_engine/kit";
import bank from "./bank.json";
import { how } from "./how";

const word = z.string().trim().min(1).max(20);
const bankItem = z
  .object({
    id: z.string().regex(/^bank-[a-z0-9-]+$/),
    topic: z.string().min(1).max(40),
    difficulty: z.number().int().min(1).max(5),
    groups: z.array(z.object({ name: z.string().min(3).max(60), words: z.array(word).length(4) })).length(4),
    // The intended red herring, shown on the result card.
    herring: z.string().min(10).max(300),
    // Every other group a word really fits. Tests prove these still leave exactly one grouping.
    alsoFits: z.array(z.object({ word, group: z.number().int().min(0).max(3) })).max(12),
  })
  .superRefine((i, ctx) => {
    const all = i.groups.flatMap((g) => g.words.map((w) => w.toLowerCase()));
    if (new Set(all).size !== 16) ctx.addIssue({ code: "custom", message: "the 16 words must all differ" });
    for (const f of i.alsoFits) {
      const own = i.groups.findIndex((g) => g.words.some((w) => w.toLowerCase() === f.word.toLowerCase()));
      if (own === -1 || own === f.group) ctx.addIssue({ code: "custom", message: "alsoFits must name a word and another group" });
    }
  });

type Question = { words: string[] };
type Solution = { groups: { name: string; words: string[] }[]; herring: string };

const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }));
const answerSchema = z.object({ groups: z.array(z.array(z.string()).length(4)).length(4) });
const norm = (w: string) => w.trim().toLowerCase();

const wordGroups: PuzzleType = {
  meta: { name: "word-groups", title: "Word groups", description: "Sort 16 words into four groups of four.", skill: "Trains finding links between words", area: "Language", seconds: 300 },
  how,
  hasWork: () => false,
  generate(difficulty, seed, context) {
    const rand = rng(seed);
    const item = pickItem(BANK, difficulty, context, rand)!;
    const groups = item.groups as Solution["groups"];
    const question: Question = { words: shuffle(groups.flatMap((g) => g.words), rand) };
    const solution: Solution = { groups, herring: String(item.herring) };
    return { itemId: item.id, topic: item.topic, fromWork: false, question, solution };
  },
  score({ question, solution, answer }) {
    const q = question as Question;
    const { groups, herring } = solution as Solution;
    const parsed = answerSchema.safeParse(answer);
    const given = parsed.success ? parsed.data.groups.map((g) => g.map(norm)) : [];
    const mine = given.flat().sort().join("|");
    if (!parsed.success || mine !== q.words.map(norm).sort().join("|")) throw new AnswerError("Put all 16 words into four groups of four.");
    const keys = groups.map((g) => g.words.map(norm).sort().join("|"));
    const right = given.filter((g) => keys.includes([...g].sort().join("|"))).length;
    return {
      score: right / 4,
      correct: right === 4,
      detail: { groups: right },
      card: { yours: `${right} of 4 groups right`, right: "The four groups:", why: [...groups.map((g) => `${g.name}: ${g.words.join(", ")}.`), `The trap: ${herring}`], source: null },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const pct = Math.round((attempts.filter((a) => a.correct).length / attempts.length) * 100);
    const mean = attempts.reduce((sum, a) => sum + Number(a.detail.groups), 0) / attempts.length;
    return { headline: `${pct}% solved`, metrics: [{ label: "Solved", value: `${pct}%` }, { label: "Groups right on average", value: mean.toFixed(1) }] };
  },
};

export default wordGroups;
