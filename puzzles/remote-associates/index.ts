import { z } from "zod";
import { AnswerError, clock, pickItem, rng, type Item, type PuzzleType } from "../_engine/kit";
import bank from "./bank.json";
import { how } from "./how";

const word = z.string().trim().min(2).max(20).regex(/^[a-z]+$/i);
const fields = {
  cues: z.array(word).length(3),
  link: word,
  // Other answers accepted as right, for example a plural. Usually empty.
  also: z.array(word).max(5).default([]),
  // The compound or phrase each cue makes with the link, in cue order: "moonlight", "power nap".
  phrases: z.array(z.string().min(3).max(40)).length(3),
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

function rule(i: { cues: string[]; link: string; phrases: string[] }, ctx: z.RefinementCtx) {
  if (new Set(i.cues.map(squash)).size !== 3) ctx.addIssue({ code: "custom", message: "the cues must differ" });
  if (i.cues.map(squash).includes(squash(i.link))) ctx.addIssue({ code: "custom", message: "the link cannot be a cue" });
  if (i.phrases.some((p, k) => !squash(p).includes(squash(i.cues[k])) || !squash(p).includes(squash(i.link)))) ctx.addIssue({ code: "custom", message: "each phrase must contain its cue and the link" });
}

const bankItem = z.object({ id: z.string().regex(/^bank-[a-z0-9-]+$/), topic: z.string().min(1).max(40), difficulty: z.number().int().min(1).max(5), ...fields }).superRefine(rule);
const itemSchema = z.object(fields).superRefine(rule);

type Question = { cues: string[] };
type Solution = { link: string; also: string[]; phrases: string[] };

const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }));
const answerSchema = z.object({ text: z.string().max(40) });

const remoteAssociates: PuzzleType = {
  meta: { name: "remote-associates", title: "Find the link", description: "Find the one word that goes with all three.", skill: "Trains making connections", area: "Imagination", seconds: 60 },
  how,
  itemSchema: itemSchema as unknown as z.ZodType<Record<string, unknown>>,
  hasWork: () => false,
  generate(difficulty, seed, context) {
    const item = pickItem([...context.items, ...BANK], difficulty, context, rng(seed))!;
    const question: Question = { cues: item.cues as string[] };
    const solution: Solution = { link: String(item.link), also: (item.also as string[] | undefined) ?? [], phrases: item.phrases as string[] };
    return { itemId: item.id, topic: item.topic, fromWork: false, question, solution };
  },
  score({ solution, answer }) {
    const { link, also, phrases } = solution as Solution;
    const parsed = answerSchema.safeParse(answer);
    if (!parsed.success || squash(parsed.data.text) === "") throw new AnswerError("Type one word.");
    const { text } = parsed.data;
    const correct = squash(text) === squash(link) || also.some((a) => squash(a) === squash(text));
    const line = phrases.join(", ");
    return {
      score: correct ? 1 : 0,
      correct,
      detail: { found: correct },
      card: { yours: text.trim(), right: link, why: [`${line.charAt(0).toUpperCase()}${line.slice(1)}.`, ...(also.length > 0 ? [`Also accepted: ${also.join(", ")}.`] : [])], source: null },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const pct = Math.round((attempts.filter((a) => a.correct).length / attempts.length) * 100);
    const mean = attempts.reduce((sum, a) => sum + a.seconds, 0) / attempts.length;
    return { headline: `${pct}% found`, metrics: [{ label: "Found", value: `${pct}%` }, { label: "Average time", value: clock(mean) }] };
  },
};

export default remoteAssociates;
