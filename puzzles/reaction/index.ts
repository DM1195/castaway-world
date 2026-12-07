import { z } from "zod";
import { AnswerError, median, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

type Mode = "simple" | "choice" | "gonogo";
type Trial = { delay: number; target: number; go: boolean };
type Question = { mode: Mode; boxes: number; trials: Trial[] };
type Solution = { fast: number; slow: number };

const LEVELS: Record<number, { mode: Mode; boxes: number; trials: number }> = {
  1: { mode: "simple", boxes: 1, trials: 5 },
  2: { mode: "simple", boxes: 1, trials: 8 },
  3: { mode: "choice", boxes: 2, trials: 8 },
  4: { mode: "choice", boxes: 4, trials: 10 },
  5: { mode: "gonogo", boxes: 1, trials: 12 },
};
const FAST_SLOW: Record<Mode, { fast: number; slow: number }> = { simple: { fast: 250, slow: 600 }, choice: { fast: 350, slow: 750 }, gonogo: { fast: 300, slow: 700 } };
const FIRST: Record<Mode, string> = { simple: "Click the moment the box turns green.", choice: "Click the box that turns green, as fast as you can.", gonogo: "Click when the box turns green. Do nothing when it turns red." };

const reaction: PuzzleType = {
  meta: { name: "reaction", title: "Reaction tests", description: "Click when the box changes. Simple, choice and stop-signal rounds.", skill: "Trains reaction speed", seconds: 120, area: "Attention and speed" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    const { mode, boxes, trials: count } = LEVELS[difficulty];
    const trials: Trial[] = [];
    for (let i = 0; i < count; i++) trials.push({ delay: int(10, 30) * 100, target: mode === "choice" ? int(0, boxes - 1) : 0, go: true });
    if (mode === "gonogo") {
      const goes = shuffle([...Array(8).fill(true), ...Array(4).fill(false)] as boolean[], rand);
      trials.forEach((t, i) => (t.go = goes[i]));
    }
    const question: Question = { mode, boxes, trials };
    return { itemId: null, topic: mode, fromWork: false, question, solution: FAST_SLOW[mode] satisfies Solution };
  },
  score({ question, solution, answer, seconds }): Scored {
    const q = question as Question;
    const { fast, slow } = solution as Solution;
    const a = z.object({ trials: z.array(z.object({ early: z.boolean(), pick: z.number().int().min(0).max(q.boxes - 1).nullable(), ms: z.number().nullable() })).length(q.trials.length) }).safeParse(answer);
    if (!a.success) throw new AnswerError("That answer does not fit these trials.");
    if (seconds < Math.floor(q.trials.reduce((sum, t) => sum + t.delay, 0) / 1000)) throw new AnswerError("Play every trial first.");
    const total = q.trials.length;
    const times: number[] = [];
    let right = 0;
    let early = 0;
    let onRed = 0;
    a.data.trials.forEach((r, i) => {
      const t = q.trials[i];
      const ms = r.ms === null ? null : Math.min(1500, Math.max(0, r.ms));
      if (r.early) early++;
      if (!t.go && !r.early && r.pick !== null) onRed++;
      if (t.go ? !r.early && r.pick === t.target && ms !== null && ms >= 100 : !r.early && r.pick === null) {
        right++;
        if (t.go) times.push(ms!);
      }
    });
    const med = median(times);
    const accuracy = right / total;
    const speed = med === null ? 0 : med <= fast ? 1 : med >= slow ? 0 : (slow - med) / (slow - fast);
    const why = [FIRST[q.mode], `Full speed marks at ${fast} ms or faster. Speed counts nothing at ${slow} ms or slower.`, "Clicks under 100 ms count as guesses: nobody reacts that fast."];
    if (early > 0) why.push(`${early} too soon: clicking before the box changes counts as wrong.`);
    if (q.mode === "gonogo" && onRed > 0) why.push(`${onRed} click${onRed === 1 ? "" : "s"} on red.`);
    return {
      score: accuracy * (0.5 + 0.5 * speed),
      correct: accuracy >= 0.8 && speed >= 0.5,
      detail: { mode: q.mode, median: med === null ? -1 : Math.round(med), right, total },
      card: { yours: med === null ? `${right} of ${total} right` : `${Math.round(med)} ms median, ${right} of ${total} right`, right: `${fast} ms or faster, every trial right`, why, source: null },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const medians = attempts.map((a) => Number(a.detail.median)).filter((m) => m >= 0);
    const right = attempts.filter((a) => a.correct).length;
    return {
      headline: medians.length > 0 ? `${Math.min(...medians)} ms best` : "No reaction yet",
      metrics: [{ label: "Right", value: `${Math.round((right / attempts.length) * 100)}%` }],
    };
  },
  hasWork: () => false,
};

export default reaction;
