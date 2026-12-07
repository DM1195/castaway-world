import { z } from "zod";
import { AnswerError, pickItem, rng, type Item, type PuzzleType } from "../_engine/kit";
import bank from "./bank.json";
import { how } from "./how";

// Cut a paragraph by 30% and keep the meaning. Scored at once on length: a 30% to 60% cut scores 1. A cut under
// 5% scores 0; past 60% the meaning is likely lost, so it scores 0.2. The daily sync adds a quality score later.

const TARGET = 0.3;
const MAX_CUT = 0.6;

const bankItem = z.object({ id: z.string(), topic: z.string().min(1).max(40), difficulty: z.number().int().min(1).max(5), text: z.string().min(80).max(2000) });
// The daily sync posts paragraphs from the owner's drafts. The file name is shown so the owner knows where it came from.
const itemSchema = z.object({ text: z.string().min(80).max(2000), file: z.string().min(1).max(200) });

type Question = { text: string; words: number; file: string | null };
type Solution = { words: number; fromDraft: boolean };

const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }));

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

const answerSchema = z.object({ text: z.string().trim().min(1).max(4000) });

const editDrill: PuzzleType = {
  meta: { name: "edit-drill", title: "Edit drills", description: "Cut a paragraph by 30% without losing the point.", skill: "Trains clear writing", seconds: 300, area: "Language" },
  how,
  generate(difficulty, seed, context) {
    const item = pickItem([...context.items, ...BANK], difficulty, context, rng(seed))!;
    const text = String(item.text);
    const question: Question = { text, words: countWords(text), file: typeof item.file === "string" ? item.file : null };
    const solution: Solution = { words: question.words, fromDraft: item.fromWork };
    return { itemId: item.id, topic: item.topic, fromWork: item.fromWork, question, solution };
  },
  score({ solution, answer }) {
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Write your shorter version first.");
    const s = solution as Solution;
    const after = countWords(a.data.text);
    const cut = Math.max(0, 1 - after / s.words);
    const score = cut < 0.05 ? 0 : cut > MAX_CUT ? 0.2 : Math.min(1, cut / TARGET);
    const pct = Math.round(cut * 100);
    return {
      score,
      correct: cut >= TARGET && cut <= MAX_CUT,
      detail: { cut: Math.round(cut * 1000) / 1000, before: s.words, after },
      card: {
        yours: `${after} words (a ${pct}% cut)`,
        right: `${Math.ceil(s.words * 0.4)} to ${Math.floor(s.words * 0.7)} words (a 30% to 60% cut)`,
        why: ["A 30% to 60% cut scores full marks. Past 60% the point is usually lost, so it scores 0.2.", "The daily sync scores the meaning and clarity tomorrow."],
        source: null,
      },
      copy: s.fromDraft ? { label: "Copy my tighter version", text: a.data.text } : undefined,
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const good = attempts.filter((a) => a.correct).map((a) => Number(a.detail.cut));
    const scored = attempts.filter((a) => a.quality !== null);
    const metrics = [{ label: "On target", value: `${Math.round((good.length / attempts.length) * 100)}%` }];
    if (scored.length > 0) metrics.push({ label: "Sync quality", value: `${Math.round((scored.reduce((s, a) => s + a.quality!, 0) / scored.length) * 100)}%` });
    return { headline: good.length > 0 ? `${Math.round(Math.max(...good) * 100)}% cut best` : "No cut on target yet", metrics };
  },
  hasWork: (context) => context.items.some((i) => i.fromWork),
  itemSchema,
};

export default editDrill;
