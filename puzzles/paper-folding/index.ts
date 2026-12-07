import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";
import { lessons } from "./lessons";

// The sheet is 8 by 8 squares; a square is y * 8 + x. A fold halves the current folded area.
type Fold = "L" | "R" | "T" | "B"; // left half over onto the right, right onto left, top down, bottom up
type Question = { folds: Fold[]; punches: number[]; options: number[][] };
type Solution = { pick: number; holes: number[] };
type Region = { x0: number; x1: number; y0: number; y1: number };

const LEVELS: Record<number, { folds: number; punches: number }> = { 1: { folds: 1, punches: 1 }, 2: { folds: 2, punches: 1 }, 3: { folds: 2, punches: 2 }, 4: { folds: 3, punches: 1 }, 5: { folds: 3, punches: 2 } };
const answerSchema = z.object({ pick: z.number().int().min(0).max(3) });

const horizontal = (f: Fold) => f === "L" || f === "R";

// The fold line of `fold` in `region`, and the region left after it.
function foldOf(fold: Fold, r: Region): { line: number; after: Region } {
  if (horizontal(fold)) {
    const line = (r.x0 + r.x1) / 2;
    return { line, after: fold === "L" ? { ...r, x0: line } : { ...r, x1: line } };
  }
  const line = (r.y0 + r.y1) / 2;
  return { line, after: fold === "T" ? { ...r, y0: line } : { ...r, y1: line } };
}

// The region after every fold, and each fold's line.
function replay(folds: Fold[]): { lines: number[]; region: Region } {
  let region: Region = { x0: 0, x1: 8, y0: 0, y1: 8 };
  const lines: number[] = [];
  for (const f of folds) {
    const step = foldOf(f, region);
    lines.push(step.line);
    region = step.after;
  }
  return { lines, region };
}

// The holes after opening the folds from last to first, skipping fold `skip`. With `wrongAxis`, the last fold made
// is opened across the other axis, a classic mistake. Ascending.
export function unfold(folds: Fold[], punches: number[], skip = -1, wrongAxis = false): number[] {
  const { lines } = replay(folds);
  let holes = new Set(punches);
  for (let i = folds.length - 1; i >= 0; i--) {
    if (i === skip) continue;
    const sideways = horizontal(folds[i]) !== (wrongAxis && i === folds.length - 1);
    const twin = (sq: number) => {
      const x = sq % 8;
      const y = Math.floor(sq / 8);
      if (wrongAxis && i === folds.length - 1) return sideways ? y * 8 + (7 - x) : (7 - y) * 8 + x;
      return sideways ? y * 8 + (2 * lines[i] - 1 - x) : (2 * lines[i] - 1 - y) * 8 + x;
    };
    holes = new Set([...holes, ...[...holes].map(twin)]);
  }
  return [...holes].sort((a, b) => a - b);
}

const mirrorX = (holes: number[]) => [...new Set(holes.map((s) => Math.floor(s / 8) * 8 + (7 - (s % 8))))].sort((a, b) => a - b);
const mirrorY = (holes: number[]) => [...new Set(holes.map((s) => (7 - Math.floor(s / 8)) * 8 + (s % 8)))].sort((a, b) => a - b);

const paperFolding: PuzzleType = {
  meta: { name: "paper-folding", title: "Paper folding", description: "A sheet is folded and punched. Which one is it when opened?", skill: "Trains following shapes through steps", seconds: 90, area: "Spatial" },
  how,
  lessons,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const { folds: count, punches: punchCount } = LEVELS[difficulty];
    let region: Region = { x0: 0, x1: 8, y0: 0, y1: 8 };
    const folds: Fold[] = [];
    for (let i = 0; i < count; i++) {
      let allowed = (["L", "R", "T", "B"] as Fold[]).filter((f) => (horizontal(f) ? region.x1 - region.x0 >= 2 : region.y1 - region.y0 >= 2));
      if (difficulty === 2 && i === 1) allowed = allowed.filter((f) => horizontal(f) !== horizontal(folds[0]));
      const fold = allowed[Math.floor(rand() * allowed.length)];
      folds.push(fold);
      region = foldOf(fold, region).after;
    }
    const squares: number[] = [];
    for (let y = region.y0; y < region.y1; y++) for (let x = region.x0; x < region.x1; x++) squares.push(y * 8 + x);
    const punches = shuffle(squares, rand).slice(0, punchCount).sort((a, b) => a - b);
    const right = unfold(folds, punches);
    const candidates: number[][] = [];
    folds.forEach((_, i) => candidates.push(unfold(folds, punches, i)));
    candidates.push(unfold(folds, punches, -1, true), mirrorX(right), mirrorY(right));
    const shifted = punches.map((s) => {
      const x = s % 8;
      return x + 1 < region.x1 ? s + 1 : x - 1 >= region.x0 ? s - 1 : -1;
    });
    if (!shifted.includes(-1)) candidates.push(unfold(folds, shifted));
    const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
    const kept: number[][] = [];
    for (const c of candidates) {
      if (c.length > 0 && !same(c, right) && !kept.some((k) => same(k, c))) kept.push(c);
    }
    const three = shuffle(kept, rand).slice(0, 3);
    for (const hole of right) {
      if (three.length >= 3) break;
      three.push(right.filter((h) => h !== hole));
    }
    const options = shuffle([right, ...three], rand);
    const question: Question = { folds, punches, options };
    const solution: Solution = { pick: options.findIndex((o) => same(o, right)), holes: right };
    return { itemId: null, topic: `${count} folds`, fromWork: false, question, solution };
  },
  score({ question, solution, answer }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Pick an option.");
    const correct = a.data.pick === s.pick;
    const letter = (i: number) => "ABCD"[i];
    const p = q.punches.length;
    const f = q.folds.length;
    const why = [`Each fold doubles the holes: ${p} punch${p === 1 ? "" : "es"} through ${2 ** f} layers makes ${p * 2 ** f} holes.`, "Open the folds in reverse order. Each one adds a mirror twin of every hole across its fold line."];
    if (!correct && q.options[a.data.pick].length === s.holes.length) why.push("Your pick has the right number of holes, so check which side of each fold line they mirror to.");
    return { score: correct ? 1 : 0, correct, detail: { folds: f }, card: { yours: `Option ${letter(a.data.pick)}`, right: `Option ${letter(s.pick)}`, why, source: null } };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default paperFolding;
