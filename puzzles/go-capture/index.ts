import { z } from "zod";
import { AnswerError, levelStats, rng, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";
import { lessons } from "./lessons";

// Small Go positions on a 7 by 7 board. Points are y * 7 + x. Levels 1 and 2: the move that takes the most stones.
// Levels 3 to 5: the one move that captures a two-liberty group whatever White replies, proved by trying every reply.

const SIZE = 7;
const POINTS = SIZE * SIZE;

type Move = { point: number | null; color: "black" | "white" };
type Question = { task: "most" | "capture"; black: number[]; white: number[]; target: number[] | null };
type Solution = { point: number; main: Move[]; captures: number };

const name = (p: number) => `${"ABCDEFG"[p % SIZE]}${SIZE - Math.floor(p / SIZE)}`;

function around(p: number): number[] {
  const x = p % SIZE;
  const out: number[] = [];
  if (p >= SIZE) out.push(p - SIZE);
  if (p < POINTS - SIZE) out.push(p + SIZE);
  if (x > 0) out.push(p - 1);
  if (x < SIZE - 1) out.push(p + 1);
  return out;
}

// The stones joined to the stone at `p`, and the empty points next to them.
function groupAt(board: number[], p: number): { stones: number[]; liberties: number[] } {
  const stones = [p];
  const liberties = new Set<number>();
  const seen = new Set([p]);
  for (let i = 0; i < stones.length; i++) {
    for (const n of around(stones[i])) {
      if (board[n] === 0) liberties.add(n);
      else if (board[n] === board[p] && !seen.has(n)) {
        seen.add(n);
        stones.push(n);
      }
    }
  }
  return { stones, liberties: [...liberties].sort((a, b) => a - b) };
}

// The board after `color` plays at `point`, or null when the point is taken, the stone would have no liberties
// (after taking any opposing groups left without any), or the result repeats `previous` (ko).
export function play(board: number[], point: number, color: 1 | 2, previous: number[] | null): number[] | null {
  if (board[point] !== 0) return null;
  const next = [...board];
  next[point] = color;
  for (const n of around(point)) {
    if (next[n] === 3 - color) {
      const g = groupAt(next, n);
      if (g.liberties.length === 0) for (const s of g.stones) next[s] = 0;
    }
  }
  if (groupAt(next, point).liberties.length === 0) return null;
  if (previous && next.every((v, i) => v === previous[i])) return null;
  return next;
}

const gone = (board: number[], target: number[]) => target.some((t) => board[t] !== 2);

// True when a target stone is already gone, or Black can take one next move.
function canCaptureNow(board: number[], target: number[], previous: number[] | null): boolean {
  if (gone(board, target)) return true;
  for (const t of target) {
    const g = groupAt(board, t);
    if (g.liberties.length === 1) {
      const after = play(board, g.liberties[0], 1, previous);
      if (after && gone(after, target)) return true;
    }
  }
  return false;
}

// Every Black move after which the target is captured whatever White does (including passing).
export function winningMoves(board: number[], target: number[]): number[] {
  const out: number[] = [];
  for (let m = 0; m < POINTS; m++) {
    const b1 = play(board, m, 1, null);
    if (!b1) continue;
    if (gone(b1, target)) {
      out.push(m);
      continue;
    }
    if (!canCaptureNow(b1, target, null)) continue;
    let all = true;
    for (let w = 0; w < POINTS && all; w++) {
      const b2 = play(b1, w, 2, board);
      if (b2 && !canCaptureNow(b2, target, b1)) all = false;
    }
    if (all) out.push(m);
  }
  return out;
}

const whites = (board: number[]) => board.filter((v) => v === 2).length;

export function bestCaptures(board: number[]): { best: number; points: number[] } {
  let best = 0;
  let points: number[] = [];
  for (let p = 0; p < POINTS; p++) {
    const after = play(board, p, 1, null);
    if (!after) continue;
    const n = whites(board) - whites(after);
    if (n > best) {
      best = n;
      points = [p];
    } else if (n === best) points.push(p);
  }
  return { best, points };
}

function position(rand: () => number): number[] {
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const board: number[] = new Array(POINTS).fill(0);
  const place = (color: number, count: number) => {
    for (let i = 0; i < count; i++) {
      let p = Math.floor(rand() * POINTS);
      while (board[p] !== 0) p = Math.floor(rand() * POINTS);
      board[p] = color;
    }
  };
  place(1, int(9, 13));
  place(2, int(7, 11));
  for (let p = 0; p < POINTS; p++) {
    if (board[p] === 0) continue;
    const g = groupAt(board, p);
    if (g.liberties.length === 0) for (const s of g.stones) board[s] = 0;
  }
  return board;
}

type Found = { task: "most" | "capture"; board: number[]; target: number[] | null; point: number; captures: number };

// Tries one rule on one position. `level` picks the rule: 1 and 2 are "most", 3 to 5 are "capture".
function tryRule(level: number, board: number[]): Found | null {
  if (level <= 2) {
    const { best, points } = bestCaptures(board);
    if (points.length !== 1 || best < level) return null;
    if (level === 2) {
      let some = 0;
      for (let p = 0; p < POINTS; p++) {
        const after = play(board, p, 1, null);
        if (after && whites(board) - whites(after) >= 1) some++;
      }
      if (some < 2) return null;
    }
    return { task: "most", board, target: null, point: points[0], captures: best };
  }
  const seen = new Set<number>();
  for (let p = 0; p < POINTS; p++) {
    if (board[p] !== 2 || seen.has(p)) continue;
    const g = groupAt(board, p);
    g.stones.forEach((s) => seen.add(s));
    if (g.liberties.length !== 2 || g.stones.length < level - 2) continue;
    const target = [...g.stones].sort((a, b) => a - b);
    const wins = winningMoves(board, target);
    if (wins.length === 1) return { task: "capture", board, target, point: wins[0], captures: 0 };
  }
  return null;
}

// Black's move, White's reply (the target group's last liberty when White may play there, else a pass), Black's capture.
function mainLine(found: Found): Move[] {
  if (found.task === "most") return [{ point: found.point, color: "black" }];
  const target = found.target!;
  const b1 = play(found.board, found.point, 1, null)!;
  const libs = groupAt(b1, target.find((t) => b1[t] === 2)!).liberties;
  const reply = libs.length === 1 && play(b1, libs[0], 2, found.board) ? libs[0] : null;
  const b2 = reply === null ? b1 : play(b1, reply, 2, found.board)!;
  let take = 0;
  for (let p = 0; p < POINTS; p++) {
    if (b2[p] !== 0) continue;
    if (target.some((t) => b2[t] === 2 && groupAt(b2, t).liberties.length === 1 && groupAt(b2, t).liberties[0] === p)) {
      take = p;
      break;
    }
  }
  return [{ point: found.point, color: "black" }, { point: reply, color: "white" }, { point: take, color: "black" }];
}

const answerSchema = z.object({ point: z.number().int().min(0).max(POINTS - 1) });

const goCapture: PuzzleType = {
  meta: { name: "go-capture", title: "Go capture", description: "Small Go positions. Find the move that captures, whatever the other side does.", skill: "Trains reading ahead", seconds: 180, area: "Strategy" },
  how,
  lessons,
  generate(difficulty, seed) {
    const rand = rng(seed);
    for (let level = difficulty; level >= 1; level--) {
      for (let draw = 0; draw < 3000; draw++) {
        const found = tryRule(level, position(rand));
        if (!found) continue;
        const board = found.board;
        const question: Question = { task: found.task, black: board.flatMap((v, i) => (v === 1 ? [i] : [])), white: board.flatMap((v, i) => (v === 2 ? [i] : [])), target: found.target };
        const solution: Solution = { point: found.point, main: mainLine(found), captures: found.captures };
        return { itemId: null, topic: found.task, fromWork: false, question, solution };
      }
    }
    throw new Error("go-capture: no position");
  },
  score({ question, solution, answer }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Pick a point on the board.");
    const board: number[] = new Array(POINTS).fill(0);
    q.black.forEach((p) => (board[p] = 1));
    q.white.forEach((p) => (board[p] = 2));
    const y = a.data.point;
    const after = play(board, y, 1, null);
    const correct = y === s.point;
    const why: string[] = [];
    if (q.task === "most") {
      why.push(`${name(s.point)} captures ${s.captures} stone${s.captures === 1 ? "" : "s"}, more than any other move.`);
      if (!correct) {
        if (!after) why.push("That point is taken, or a stone there would have no liberties.");
        else {
          const n = whites(board) - whites(after);
          why.push(`${name(y)} captures ${n === 0 ? "nothing" : `${n} stone${n === 1 ? "" : "s"}`}.`);
        }
      }
    } else {
      const reply = s.main[1].point;
      why.push(`${name(s.point)} leaves the marked stones one liberty.`, `If White ${reply === null ? "passes" : `plays ${name(reply)}`}, Black takes them at ${name(s.main[2].point!)}.`);
      if (!correct) {
        if (!after) why.push("That point is taken, or a stone there would have no liberties.");
        else if (!groupAt(board, q.target![0]).liberties.includes(y)) why.push("That move does not touch the marked stones' liberties, so they still have two.");
        else {
          let escape: number | null = null;
          for (let w = 0; w < POINTS && escape === null; w++) {
            const b2 = play(after, w, 2, board);
            if (b2 && !canCaptureNow(b2, q.target!, after)) escape = w;
          }
          if (escape !== null) why.push(`After ${name(y)}, White escapes at ${name(escape)}.`);
        }
      }
    }
    return {
      score: correct ? 1 : 0,
      correct,
      detail: { task: q.task },
      card: { yours: `${name(y)}${after ? "" : " (not a legal move)"}`, right: name(s.point), why, source: null, show: { black: q.black, white: q.white, target: q.target, main: s.main } },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default goCapture;
