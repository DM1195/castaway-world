import { z } from "zod";
import { AnswerError, levelStats, rng, type PuzzleType, type Scored } from "../_engine/kit";
import { commonOfLength, distances, shortestPath, WORDS } from "../_words/words";
import { how } from "./how";

type Question = { start: string; end: string; steps: number };
type Solution = { path: string[] }; // a shortest ladder, start and end included

const LEVELS: Record<number, { length: number; steps: number }> = { 1: { length: 3, steps: 3 }, 2: { length: 4, steps: 3 }, 3: { length: 4, steps: 4 }, 4: { length: 4, steps: 5 }, 5: { length: 5, steps: 5 } };

const differ = (a: string, b: string) => [...a].filter((c, i) => c !== b[i]).length;

// Walks the steps from `start`. `good` holds the steps before the first bad one; `problem` says what is wrong with
// that one (null when none is).
function walk(start: string, length: number, steps: string[]): { good: string[]; problem: string | null } {
  const good: string[] = [];
  let prev = start;
  for (const word of steps) {
    let problem: string | null = null;
    if (word.length !== length || !WORDS.has(word)) problem = `${word.toUpperCase()} is not in the word list.`;
    else if (differ(prev, word) !== 1) problem = `${prev.toUpperCase()} to ${word.toUpperCase()} changes ${differ(prev, word)} letters. Change exactly one.`;
    else if (word === start || good.includes(word)) problem = `${word.toUpperCase()} is already in your ladder.`;
    if (problem !== null) return { good, problem };
    good.push(word);
    prev = word;
  }
  return { good, problem: null };
}

const wordLadder: PuzzleType = {
  meta: { name: "word-ladder", title: "Word ladders", description: "Change one letter at a time to get from one word to another.", skill: "Trains vocabulary under rules", seconds: 300, area: "Language" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
    const { length, steps } = LEVELS[difficulty];
    const common = commonOfLength(length);
    for (let draw = 0; draw < 50; draw++) {
      const start = pick(common);
      const d = distances(start);
      const ends = common.filter((w) => d.get(w) === steps);
      if (ends.length === 0) continue;
      const end = pick(ends);
      const question: Question = { start, end, steps };
      const solution: Solution = { path: shortestPath(start, end)! };
      return { itemId: null, topic: `${length} letters`, fromWork: false, question, solution };
    }
    throw new Error("word-ladder: no ladder");
  },
  hint({ question, partial }) {
    const q = question as Question;
    const p = z.object({ steps: z.array(z.string()).max(12) }).safeParse(partial);
    if (!p.success) throw new AnswerError("Fill the ladder the puzzle shows.");
    const { good } = walk(q.start, q.start.length, p.data.steps.map((w) => w.trim().toLowerCase()));
    const last = good.length > 0 ? good[good.length - 1] : q.start;
    if (last === q.end) return null;
    const path = shortestPath(last, q.end);
    return path === null ? null : { text: `After ${last.toUpperCase()}, try ${path[1].toUpperCase()}.` };
  },
  score({ question, solution, answer }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = z.object({ steps: z.array(z.string().trim().toLowerCase()).min(1).max(12) }).safeParse(answer);
    if (!a.success) throw new AnswerError("Fill every step first.");
    const { good, problem } = walk(q.start, q.start.length, a.data.steps);
    const last = good.length > 0 ? good[good.length - 1] : q.start;
    const valid = problem === null && last === q.end;
    const why = valid ? ["Every step is a word and changes one letter."] : [problem ?? `Your ladder ends at ${last.toUpperCase()}, not ${q.end.toUpperCase()}.`];
    why.push("The word list is 12dicts: common English words, no names.");
    return {
      score: valid ? Math.min(1, q.steps / a.data.steps.length) : good.length / (2 * q.steps),
      correct: valid,
      detail: { length: q.start.length, steps: q.steps },
      card: { yours: [q.start, ...a.data.steps].join(" > ").toUpperCase(), right: s.path.join(" > ").toUpperCase(), why, source: null },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default wordLadder;
