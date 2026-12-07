import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, speedFactor, type PuzzleType, type Scored } from "../_engine/kit";
import { anagramKey, uniqueAnagrams } from "../_words/words";
import { how } from "./how";

type Question = { letters: string }; // uppercase
type Solution = { word: string; target: number }; // lowercase; target: seconds for full speed marks

const LEVELS: Record<number, { length: number; target: number }> = { 1: { length: 4, target: 20 }, 2: { length: 5, target: 30 }, 3: { length: 6, target: 45 }, 4: { length: 7, target: 60 }, 5: { length: 8, target: 90 } };

const anagrams: PuzzleType = {
  meta: { name: "anagrams", title: "Anagrams", description: "Unscramble the letters into one common word.", skill: "Trains word finding", seconds: 120, area: "Language" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const { length, target } = LEVELS[difficulty];
    const list = uniqueAnagrams(length);
    const word = list[Math.floor(rand() * list.length)];
    let letters = "";
    for (let tries = 0; tries < 20 && (letters === "" || letters === word); tries++) letters = shuffle([...word], rand).join("");
    if (letters === word) letters = [...word].reverse().join("");
    const question: Question = { letters: letters.toUpperCase() };
    const solution: Solution = { word, target };
    return { itemId: null, topic: `${length} letters`, fromWork: false, question, solution };
  },
  hint({ solution, partial }) {
    const s = solution as Solution;
    const p = z.object({ known: z.number().int().min(0) }).safeParse(partial);
    if (!p.success) throw new AnswerError("That hint does not fit this puzzle.");
    if (p.data.known + 1 > s.word.length - 2) return null;
    return { text: `It starts with ${s.word.slice(0, p.data.known + 1).toUpperCase()}.` };
  },
  score({ question, solution, answer, seconds }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = z.object({ word: z.string().trim().toLowerCase().regex(/^[a-z]{1,20}$/) }).safeParse(answer);
    if (!a.success) throw new AnswerError("Type a word.");
    const typed = a.data.word;
    const correct = typed === s.word;
    const why = [`${q.letters} spells ${s.word.toUpperCase()}.`];
    if (correct) why.push(`Full speed marks up to ${s.target} seconds. You took ${seconds}.`);
    else if (anagramKey(typed) !== anagramKey(s.word)) why.push(`${typed.toUpperCase()} does not use exactly these letters.`);
    else why.push(`${typed.toUpperCase()} is not in the word list.`);
    return { score: correct ? speedFactor(seconds, s.target, 120) : 0, correct, detail: { length: s.word.length }, card: { yours: typed.toUpperCase(), right: s.word.toUpperCase(), why, source: null } };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default anagrams;
