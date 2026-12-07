import { z } from "zod";
import { AnswerError, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

// A run of letters with exactly 6 matches against the letter N back. The browser plays it and records the presses;
// the server checks only that the attempt lasted as long as the sequence, then scores the presses.

const LEVELS: Record<number, { n: number; ms: number }> = { 1: { n: 1, ms: 3000 }, 2: { n: 2, ms: 3000 }, 3: { n: 2, ms: 2500 }, 4: { n: 3, ms: 3000 }, 5: { n: 3, ms: 2500 } };
const POOL = "BDFHKMRT";
const TARGETS = 6;

type Question = { n: number; letters: string[]; ms: number };
type Solution = { targets: number[] };

const answerSchema = z.object({ pressed: z.array(z.number().int().min(0)) });

const nBack: PuzzleType = {
  meta: { name: "n-back", title: "N-back", description: "Letters flash one at a time. Press Match when a letter is the same as the one N back.", skill: "Trains working memory", seconds: 150, area: "Memory" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const { n, ms } = LEVELS[difficulty];
    const length = 20 + n;
    const targets = shuffle(Array.from({ length: length - n }, (_, i) => i + n), rand).slice(0, TARGETS).sort((a, b) => a - b);
    const letters: string[] = [];
    for (let i = 0; i < length; i++) {
      if (targets.includes(i)) letters.push(letters[i - n]);
      else {
        const pool = [...POOL].filter((l) => i < n || l !== letters[i - n]);
        letters.push(pool[Math.floor(rand() * pool.length)]);
      }
    }
    const question: Question = { n, letters, ms };
    const solution: Solution = { targets };
    return { itemId: null, topic: `${n}-back`, fromWork: false, question, solution };
  },
  score({ question, solution, answer, seconds }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const length = q.letters.length;
    if (seconds < Math.floor((length * q.ms) / 1000)) throw new AnswerError("Play the whole sequence first.");
    const a = answerSchema.safeParse(answer);
    if (!a.success || a.data.pressed.length > length || a.data.pressed.some((i) => i >= length)) throw new AnswerError("That answer does not fit this sequence.");
    const pressed = [...new Set(a.data.pressed)];
    const hits = pressed.filter((i) => s.targets.includes(i)).length;
    const alarms = pressed.filter((i) => !s.targets.includes(i)).sort((x, y) => x - y);
    const missed = s.targets.filter((i) => !pressed.includes(i));
    return {
      score: Math.max(0, (hits - alarms.length) / TARGETS),
      correct: hits >= 5 && alarms.length <= 1,
      detail: { n: q.n, hits, falseAlarms: alarms.length },
      card: {
        yours: `${hits} of ${TARGETS} matches, ${alarms.length} false alarms`,
        right: `${TARGETS} matches, no false alarms`,
        why: [
          `The matches were letters ${s.targets.map((i) => i + 1).join(", ")}.`,
          ...missed.slice(0, 2).map((i) => `You missed letter ${i + 1}: ${q.letters[i]} was the same as ${q.n} back.`),
          ...alarms.slice(0, 2).map((i) => `Letter ${i + 1} was not a match: ${q.letters[i]} against ${q.letters[i - q.n] ?? "nothing"} ${q.n} back.`),
        ],
        source: null,
      },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const right = attempts.filter((a) => a.correct);
    return {
      headline: right.length > 0 ? `${Math.max(...right.map((a) => Number(a.detail.n)))}-back best` : "None right yet",
      metrics: [{ label: "Right", value: `${Math.round((right.length / attempts.length) * 100)}%` }],
    };
  },
  hasWork: () => false,
};

export default nBack;
