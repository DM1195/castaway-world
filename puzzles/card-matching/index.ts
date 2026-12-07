import { z } from "zod";
import { AnswerError, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

// Cards in pairs. The faces travel in the question so the browser can turn them over; the server replays the flips.

const LEVELS: Record<number, { pairs: number; cols: number }> = { 1: { pairs: 6, cols: 4 }, 2: { pairs: 8, cols: 4 }, 3: { pairs: 10, cols: 5 }, 4: { pairs: 12, cols: 6 }, 5: { pairs: 15, cols: 6 } };
const LETTERS = "ABCDEFGHJKLMNPQ";

type Question = { cols: number; cards: string[] };
type Solution = { cards: string[] };

const BAD = "That flip list does not fit the cards.";

const cardMatching: PuzzleType = {
  meta: { name: "card-matching", title: "Card matching", description: "Turn over two cards at a time and find every pair in as few turns as you can.", skill: "Trains short-term memory", seconds: 240, area: "Memory" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const { pairs, cols } = LEVELS[difficulty];
    const faces = [...LETTERS].slice(0, pairs);
    const cards = shuffle([...faces, ...faces], rand);
    const question: Question = { cols, cards };
    const solution: Solution = { cards };
    return { itemId: null, topic: `${pairs} pairs`, fromWork: false, question, solution };
  },
  score({ solution, answer }): Scored {
    const s = solution as Solution;
    const pairs = s.cards.length / 2;
    const a = z.object({ flips: z.array(z.number().int()) }).safeParse(answer);
    if (!a.success || a.data.flips.length % 2 !== 0 || a.data.flips.length > 400) throw new AnswerError(BAD);
    const { flips } = a.data;
    const matched = new Set<number>();
    const seen = new Set<number>();
    let missed = 0;
    for (let t = 0; t < flips.length; t += 2) {
      const [x, y] = [flips[t], flips[t + 1]];
      if ([x, y].some((i) => i < 0 || i >= s.cards.length || matched.has(i)) || x === y) throw new AnswerError(BAD);
      const partner = s.cards.findIndex((c, i) => c === s.cards[x] && i !== x);
      if (seen.has(partner) && y !== partner) missed++;
      seen.add(x);
      seen.add(y);
      if (s.cards[x] === s.cards[y]) {
        matched.add(x);
        matched.add(y);
      }
    }
    if (matched.size < s.cards.length) throw new AnswerError("Match every pair first.");
    const turns = flips.length / 2;
    return {
      score: Math.min(1, Math.max(0, (3 * pairs - turns) / pairs)),
      correct: turns <= 2.5 * pairs,
      detail: { turns, pairs, missed },
      card: {
        yours: `${turns} turns`,
        right: `${2 * pairs} turns or fewer`,
        why: [
          "Full marks at 2 turns per pair or fewer, zero at 3 per pair.",
          missed === 0 ? "You never missed a pair you had already seen." : `${missed} times you had already seen the partner of your first card and turned over another.`,
          "Before your second card, ask: have I seen this letter before? If so, go there.",
        ],
        source: null,
      },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const best = Math.min(...attempts.map((a) => Number(a.detail.turns) / Number(a.detail.pairs)));
    const right = attempts.filter((a) => a.correct).length;
    return { headline: `${best.toFixed(1)} turns per pair best`, metrics: [{ label: "Right", value: `${Math.round((right / attempts.length) * 100)}%` }] };
  },
  hasWork: () => false,
};

export default cardMatching;
