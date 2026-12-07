import { existsSync } from "node:fs";
import { eq } from "drizzle-orm";
import { createElement, type ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { getSettings, openDb } from "../engine/db";
import { finishLesson, puzzlesView, stuck } from "../engine/puzzles";
import { attempts, ownerSettings } from "../engine/schema";
import type { DemoProps } from "../puzzles/_engine/kit";
import { listPuzzleTypes } from "../puzzles/_engine/registry";
import { bestCaptures, winningMoves } from "../puzzles/go-capture/index";
import { countSolutions, type Clue } from "../puzzles/logic-grid/index";
import { isLosing } from "../puzzles/nim/index";
import { unfold } from "../puzzles/paper-folding/index";

// The types whose examples are drawn on their own board (26c-spec.md, step 6).
const VISUAL = ["chess", "go-capture", "nim", "sudoku", "kenken", "logic-grid", "mental-rotation", "tangram-fit", "paper-folding", "spot-difference", "pattern-recall", "card-matching", "symbol-search", "read-the-chart"];

// Nim: every winning move from a position. Go: the one right point, or null when there is not exactly one.
function nimWins(heaps: number[], misere: boolean): { heap: number; take: number }[] {
  return heaps.flatMap((h, heap) => Array.from({ length: h }, (_, t) => ({ heap, take: t + 1 }))).filter((m) => isLosing(heaps.map((v, i) => (i === m.heap ? v - m.take : v)), misere));
}
type GoBoard = { task: "most" | "capture"; black: number[]; white: number[]; target: number[] | null };
function goAnswer(b: GoBoard): number | null {
  const board = new Array(49).fill(0);
  b.black.forEach((p) => (board[p] = 1));
  b.white.forEach((p) => (board[p] = 2));
  const points = b.task === "most" ? bestCaptures(board).points : winningMoves(board, b.target!);
  return points.length === 1 ? points[0] : null;
}
// KenKen: every Latin square of size n (rows as permutations, no column repeat) that matches every filled square and
// every cage.
type KenCage = { cells: number[]; op: "+" | "-" | "x" | "/" | "="; target: number };
function kenkenSolutions(n: number, cages: KenCage[], grid: number[]): number[][] {
  const perms: number[][] = [];
  const build = (row: number[]) => {
    if (row.length === n) return void perms.push(row);
    for (let v = 1; v <= n; v++) if (!row.includes(v)) build([...row, v]);
  };
  build([]);
  const cageOk = (g: number[], c: KenCage) => {
    const v = c.cells.map((i) => g[i]);
    if (c.op === "=") return v[0] === c.target;
    if (c.op === "+") return v.reduce((a, b) => a + b, 0) === c.target;
    if (c.op === "x") return v.reduce((a, b) => a * b, 1) === c.target;
    if (c.op === "-") return Math.abs(v[0] - v[1]) === c.target;
    return Math.max(v[0], v[1]) === c.target * Math.min(v[0], v[1]);
  };
  const out: number[][] = [];
  const walk = (rows: number[][]) => {
    if (rows.length === n) {
      const g = rows.flat();
      if (cages.every((c) => cageOk(g, c))) out.push(g);
      return;
    }
    const r = rows.length;
    for (const p of perms) {
      if (p.some((v, c) => (grid[r * n + c] > 0 && grid[r * n + c] !== v) || rows.some((row) => row[c] === v))) continue;
      walk([...rows, p]);
    }
  };
  walk([]);
  return out;
}
const isClue = (person: number, attr: number, value: number): Clue => ({ kind: "is", person, attr, value, yes: true });
// True when `answer` is the one right answer on `board` for the type, for the types that can tell.
function onlyRight(type: string, board: unknown, answer: unknown): boolean | null {
  if (type === "nim") {
    const b = board as { heaps: number[]; misere: boolean };
    const wins = nimWins(b.heaps, b.misere);
    return wins.length === 1 && JSON.stringify(wins[0]) === JSON.stringify(answer);
  }
  if (type === "go-capture") return goAnswer(board as GoBoard) === (answer as { point: number }).point;
  // KenKen and logic grids can tell only on a lesson board (one with an `ask`).
  if (type === "kenken") {
    const b = board as { n: number; cages: KenCage[]; grid?: number[]; ask?: number | null };
    if (b.ask === undefined || b.ask === null) return null;
    const all = kenkenSolutions(b.n, b.cages, b.grid ?? new Array(b.n * b.n).fill(0));
    return all.length > 0 && all.every((g) => g[b.ask!] === (answer as { value: number }).value);
  }
  if (type === "logic-grid") {
    const b = board as { people: string[]; attributes: { values: string[] }[]; rules?: Clue[]; ask?: { attr: number; person: number } | null };
    if (!b.ask || !b.rules) return null;
    const { attr, person } = b.ask;
    const count = (v: number) => countSolutions(b.people.length, b.attributes.length, [...b.rules!, isClue(person, attr, v)], 1);
    const value = (answer as { value: number }).value;
    return count(value) === 1 && b.attributes[attr].values.every((_, v) => v === value || count(v) === 0);
  }
  if (type === "odds") {
    const b = board as { options: [number, number][]; num: number; den: number };
    const right = b.options.flatMap(([a, d], i) => (a * b.den === d * b.num ? [i] : []));
    return right.length === 1 && right[0] === (answer as { pick: number }).pick;
  }
  if (type === "paper-folding") {
    const b = board as { folds: ("L" | "R" | "T" | "B")[]; punches: number[]; options: number[][] };
    const want = JSON.stringify(unfold(b.folds, b.punches));
    const right = b.options.flatMap((o, i) => (JSON.stringify([...o].sort((x, y) => x - y)) === want ? [i] : []));
    return right.length === 1 && right[0] === (answer as { pick: number }).pick;
  }
  return null;
}

describe("lessons", () => {
  test("stuck", () => {
    const s = (...scores: number[]) => stuck(scores.map((score) => ({ score })));
    expect(s(0.2, 0.3, 0.1)).toBe(true);
    expect(s(0.2, 0.9, 0.1, 0.3, 0.2)).toBe(true);
    expect(s(0.9, 0.2, 0.3)).toBe(false);
    expect(s(0.2, 0.3)).toBe(false);
  });

  test("a stuck card offers its lesson; after it, one level lower; attempts before it no longer count", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await getSettings(db);
    await db.update(ownerSettings).set({ timeZone: "UTC" }).where(eq(ownerSettings.id, 1));
    const row = (i: number, at: string, difficulty: number, score: number) => ({ id: `a${i}`, type: "nim", day: at.slice(0, 10), difficulty, seed: i, itemId: null, topic: null, fromWork: false, question: {}, solution: {}, answer: {}, score, correct: score >= 0.8, detail: {}, seconds: 30, startedAt: new Date(at), finishedAt: new Date(at) });
    // Three misses at level 3 (two would already drop a level: nextDifficulty), after three wins at level 3.
    await db.insert(attempts).values([row(1, "2026-11-30T09:00:00Z", 3, 1), row(2, "2026-11-30T09:01:00Z", 3, 1), row(3, "2026-11-30T09:02:00Z", 3, 0), row(4, "2026-11-30T09:03:00Z", 3, 0), row(5, "2026-11-30T09:04:00Z", 3, 0)]);
    const card = async (now: string) => (await puzzlesView(db, new Date(now))).areas.flatMap((a) => a.cards).find((c) => c.name === "nim")!;
    const before = await card("2026-11-30T10:00:00Z");
    expect(before.lesson).not.toBeNull();
    await finishLesson(db, "nim", before.lesson!.key, new Date("2026-11-30T10:01:00Z"));
    const after = await card("2026-11-30T10:02:00Z");
    expect(after.lesson).toBeNull();
    expect(after.difficulty).toBe(Math.max(1, before.difficulty - 1));
    await expect(finishLesson(db, "nim", "no-such-lesson")).rejects.toThrow("There is no lesson called no-such-lesson.");
  });

  test("every lesson tap is the one right answer", async () => {
    const types = await listPuzzleTypes();
    let checked = 0;
    for (const t of types) {
      for (const l of t.lessons ?? []) {
        expect(l.steps.length, l.key).toBeGreaterThanOrEqual(3);
        for (const s of l.steps.filter((x) => x.tap !== null)) {
          expect(onlyRight(t.meta.name, s.board, s.tap), `${l.key}: ${s.say}`).toBe(true);
          checked++;
        }
        expect(onlyRight(t.meta.name, l.tryIt.board, l.tryIt.answer), `${l.key}: the try`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(25);
  });

  test("every visual type draws every example, and the answers the game can check are right", async () => {
    const types = await listPuzzleTypes();
    for (const name of VISUAL) {
      const t = types.find((x) => x.meta.name === name)!;
      expect(existsSync(`puzzles/${name}/Demo.tsx`), `${name}/Demo.tsx`).toBe(true);
      const Demo = (await import(`../puzzles/${name}/Demo.tsx`)).default as ComponentType<DemoProps>;
      for (const e of t.how.examples) {
        expect(e.show, `${name}: ${e.question}`).toBeDefined();
        const right = onlyRight(name, e.show!.board, e.show!.answer);
        if (right !== null) expect(right, `${name}: ${e.question}`).toBe(true);
        for (const answer of [null, e.show!.answer]) expect(renderToString(createElement(Demo, { board: e.show!.board, highlight: null, answer, onTap: null })).length).toBeGreaterThan(0);
      }
    }
  });

  test("lesson boards render", async () => {
    const drawn: Record<string, string> = { nim: "nim-dot", "go-capture": "go-board", kenken: "cell-grid", "logic-grid": "lg-table", odds: "puzzle-q", "paper-folding": "option-btn" };
    for (const t of await listPuzzleTypes()) {
      if (!t.lessons) continue;
      const Demo = (await import(`../puzzles/${t.meta.name}/Demo.tsx`)).default as ComponentType<DemoProps>;
      for (const l of t.lessons) for (const s of l.steps) expect(renderToString(createElement(Demo, { board: s.board, highlight: s.highlight, answer: null, onTap: s.tap === null ? null : () => {} }))).toContain(drawn[t.meta.name]);
    }
  });
});
