import { describe, expect, test } from "vitest";
import { AnswerError, DIFFICULTIES, type Generated, type PuzzleContext, type PuzzleType } from "../puzzles/_engine/kit";
import kenken, { countKenKen, LEVELS } from "../puzzles/kenken/index";
import nBack from "../puzzles/n-back/index";
import patternRecall from "../puzzles/pattern-recall/index";
import cardMatching from "../puzzles/card-matching/index";
import goCapture, { bestCaptures, play, winningMoves } from "../puzzles/go-capture/index";
import nim, { isLosing } from "../puzzles/nim/index";
import numberSequence, { ambiguous, FITTERS } from "../puzzles/number-sequence/index";
import sudoku, { countSudoku, SIZES } from "../puzzles/sudoku/index";
import sequencing, { countOrders, makeOrder, shortestCrossing } from "../puzzles/sequencing/index";

const empty: PuzzleContext = { items: [], focus: [], recent: [] };

const SET1: PuzzleType[] = [sequencing, sudoku, numberSequence, kenken, nBack, patternRecall, cardMatching, goCapture, nim];

// The flips that match each pair at once, pairs in order of first appearance.
function perfectFlips(cards: string[]): number[] {
  const flips: number[] = [];
  const done = new Set<number>();
  cards.forEach((c, i) => {
    if (done.has(i)) return;
    const j = cards.findIndex((d, k) => d === c && k !== i);
    flips.push(i, j);
    done.add(i);
    done.add(j);
  });
  return flips;
}

// An answer built from the generated puzzle's solution.
function right(name: string, g: Generated): unknown {
  const s = g.solution as Record<string, any>;
  switch (name) {
    case "sequencing":
      return s.kind === "order" ? { order: s.order } : { trips: s.plan };
    case "sudoku":
    case "kenken":
      return { grid: s.grid };
    case "number-sequence":
      return { value: s.answer };
    case "n-back":
      return { pressed: s.targets };
    case "pattern-recall":
      return { cells: s.cells };
    case "card-matching":
      return { flips: perfectFlips(s.cards) };
    case "go-capture":
      return { point: s.point };
    default:
      return { heap: s.heap, take: s.take };
  }
}

// A wrong answer the type still accepts.
function wrong(name: string, g: Generated): unknown {
  const s = g.solution as Record<string, any>;
  const q = g.question as Record<string, any>;
  switch (name) {
    case "sequencing":
      return s.kind === "order" ? { order: s.order.map((p: number, i: number) => (i === 0 ? s.order[1] : i === 1 ? s.order[0] : p)) } : { trips: [s.plan[0], s.plan[0], ...s.plan] };
    case "sudoku":
    case "kenken": {
      const grid = s.grid.map((row: number[]) => [...row]);
      const n = grid.length;
      const at = name === "sudoku" ? q.givens.flat().indexOf(0) : 0;
      const r = Math.floor(at / n);
      const c = at % n;
      grid[r][c] = (grid[r][c] % n) + 1;
      return { grid };
    }
    case "number-sequence":
      return { value: s.answer + 1 };
    case "n-back":
      return { pressed: [] };
    case "pattern-recall": {
      let lowest = 0;
      while (s.cells.includes(lowest)) lowest++;
      return { cells: [lowest, ...s.cells.slice(1)] };
    }
    case "card-matching": {
      const other = s.cards.findIndex((c: string) => c !== s.cards[0]);
      const pairs = s.cards.length / 2;
      return { flips: [...Array.from({ length: 2 * pairs }, () => [0, other]).flat(), ...perfectFlips(s.cards)] };
    }
    case "go-capture": {
      const taken = new Set([...q.black, ...q.white]);
      let point = 0;
      while (taken.has(point) || point === s.point) point++;
      return { point };
    }
    default: {
      for (let heap = 0; heap < q.heaps.length; heap++) {
        for (let take = 1; take <= q.heaps[heap]; take++) {
          if (!isLosing(q.heaps.map((h: number, i: number) => (i === heap ? h - take : h)), q.misere)) return { heap, take };
        }
      }
      throw new Error("no wrong move");
    }
  }
}

const mark = (t: PuzzleType, g: Generated, answer: unknown) => t.score({ question: g.question, solution: g.solution, answer, seconds: t.meta.seconds });

describe("puzzles, set 1", () => {
  test("sequencing: line orders have exactly one solution", () => {
    for (const level of [1, 2, 3]) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = makeOrder(level, seed);
        expect(countOrders(g.n, g.clues, 10), `${level} ${seed}`).toBe(1);
        const pos = g.order.map((_, i) => g.order.indexOf(i));
        const holds = g.clues.every((c) => {
          if (c.kind === "before") return pos[c.a] < pos[c.b];
          if (c.kind === "next") return pos[c.b] === pos[c.a] + 1;
          if (c.kind === "pos") return (pos[c.a] === c.at) === c.yes;
          return Math.abs(pos[c.a] - pos[c.b]) !== 1;
        });
        expect(holds).toBe(true);
      }
    }
  });

  test("sequencing: river crossings are solvable and the plan is a shortest one", () => {
    for (const level of [4, 5] as const) {
      for (let seed = 1; seed <= 50; seed++) {
        const g = sequencing.generate(level, seed, empty);
        const s = g.solution as { shortest: number; plan: number[][] };
        expect(s.plan.length).toBe(s.shortest);
        expect(s.shortest).toBeGreaterThanOrEqual(7);
        expect(sequencing.score({ question: g.question, solution: g.solution, answer: { trips: s.plan }, seconds: 60 }).score).toBe(1);
      }
    }
    expect(shortestCrossing(3, 1, [[0, 1], [1, 2]])?.shortest).toBe(7);
  });

  test("sequencing: a river trip that breaks a rule is refused", () => {
    const g = sequencing.generate(4, 1, empty);
    // Crossing alone leaves all three items on the near bank, and at least one pair of them cannot be left.
    expect(() => sequencing.score({ question: g.question, solution: g.solution, answer: { trips: [[]] }, seconds: 60 })).toThrow("That trip breaks a rule.");
  });
  test("sudoku: the solver proves exactly one solution, and it is the generator's", () => {
    for (const level of [1, 2, 3, 4, 5] as const) {
      const { n, boxW, boxH, givens, diagonal } = SIZES[level];
      for (let seed = 1; seed <= 10; seed++) {
        const g = sudoku.generate(level, seed, empty);
        const q = g.question as { givens: number[][] };
        const grid = (g.solution as { grid: number[][] }).grid;
        expect(countSudoku(q.givens.flat(), level, 10), `${level} ${seed}`).toBe(1);
        expect(q.givens.flat().filter((v) => v > 0).length).toBe(givens);
        const units: number[][] = [];
        for (let r = 0; r < n; r++) units.push(grid[r]);
        for (let c = 0; c < n; c++) units.push(grid.map((row) => row[c]));
        for (let br = 0; br < n; br += boxH) for (let bc = 0; bc < n; bc += boxW) units.push(grid.slice(br, br + boxH).flatMap((row) => row.slice(bc, bc + boxW)));
        if (diagonal) {
          units.push(grid.map((row, i) => row[i]));
          units.push(grid.map((row, i) => row[n - 1 - i]));
        }
        for (const u of units) expect([...u].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
        q.givens.forEach((row, r) => row.forEach((v, c) => { if (v > 0) expect(grid[r][c]).toBe(v); }));
      }
    }
  });

  test("sudoku: hints name the first empty or wrong square, and are free when all is right", () => {
    const g = sudoku.generate(1, 1, empty);
    const q = g.question as { n: number; givens: number[][] };
    const grid = (g.solution as { grid: number[][] }).grid;
    const zero = { grid: Array.from({ length: q.n }, () => new Array(q.n).fill(0)) };
    let r = 0;
    let c = 0;
    outer: for (r = 0; r < q.n; r++) for (c = 0; c < q.n; c++) if (q.givens[r][c] === 0) break outer;
    expect(sudoku.hint!({ question: g.question, solution: g.solution, partial: zero })).toEqual({ text: `Row ${r + 1}, column ${c + 1} is ${grid[r][c]}.` });
    expect(sudoku.hint!({ question: g.question, solution: g.solution, partial: { grid } })).toBeNull();
  });
  test("number sequence: one next term fits every rule family", () => {
    const fitter = { add: 0, mul: 1, quad: 2, cube: 3, fib: 4, lin: 5, inter: 6 } as const;
    for (const level of [1, 2, 3, 4, 5] as const) {
      for (let seed = 1; seed <= 200; seed++) {
        const g = numberSequence.generate(level, seed, empty);
        const terms = (g.question as { terms: number[] }).terms;
        const s = g.solution as { answer: number; family: keyof typeof fitter };
        expect(ambiguous(terms, s.answer), `${level} ${seed}`).toBe(false);
        expect(FITTERS[fitter[s.family]](terms), `${level} ${seed}`).toEqual([...terms, s.answer]);
      }
    }
  });
  test("kenken: the solver proves exactly one solution, and the cages hold", () => {
    for (const level of [1, 2, 3, 4, 5] as const) {
      const { n } = LEVELS[level];
      for (let seed = 1; seed <= 10; seed++) {
        const g = kenken.generate(level, seed, empty);
        const q = g.question as { n: number; cages: { cells: number[]; op: string; target: number }[] };
        const grid = (g.solution as { grid: number[][] }).grid;
        expect(countKenKen(n, q.cages as never, 10), `${level} ${seed}`).toBe(1);
        const seen = q.cages.flatMap((c) => c.cells).sort((a, b) => a - b);
        expect(seen).toEqual(Array.from({ length: n * n }, (_, i) => i));
        for (const c of q.cages) {
          const v = c.cells.map((cell) => grid[Math.floor(cell / n)][cell % n]);
          const hi = Math.max(...v);
          const lo = Math.min(...v);
          const made = c.op === "=" ? v[0] : c.op === "+" ? v.reduce((a, b) => a + b, 0) : c.op === "x" ? v.reduce((a, b) => a * b, 1) : c.op === "-" ? hi - lo : hi / lo;
          expect(made).toBe(c.target);
        }
      }
    }
  });
  test("n-back: exactly six matches, and the answer must take as long as the sequence", () => {
    for (const level of [1, 2, 3, 4, 5] as const) {
      for (let seed = 1; seed <= 10; seed++) {
        const g = nBack.generate(level, seed, empty);
        const q = g.question as { n: number; letters: string[]; ms: number };
        const targets = (g.solution as { targets: number[] }).targets;
        const found = q.letters.map((l, i) => (i >= q.n && l === q.letters[i - q.n] ? i : -1)).filter((i) => i >= 0);
        expect(found).toEqual(targets);
        expect(targets.length).toBe(6);
        expect(() => nBack.score({ question: g.question, solution: g.solution, answer: { pressed: targets }, seconds: 5 })).toThrow(AnswerError);
        const seconds = Math.ceil((q.letters.length * q.ms) / 1000);
        const alarm = nBack.score({ question: g.question, solution: g.solution, answer: { pressed: [...targets, 0] }, seconds });
        expect(alarm.score).toBeCloseTo(5 / 6);
        expect(alarm.correct).toBe(true);
      }
    }
  });
  test("pattern recall: picks must match the count", () => {
    const g = patternRecall.generate(2, 1, empty);
    const cells = (g.solution as { cells: number[] }).cells;
    expect(() => patternRecall.score({ question: g.question, solution: g.solution, answer: { cells: cells.slice(0, 4) }, seconds: 10 })).toThrow(AnswerError);
    const done = patternRecall.score({ question: g.question, solution: g.solution, answer: { cells }, seconds: 10 });
    expect(Object.keys(done.card.show as object).sort()).toEqual(["cells", "picked", "size"]);
  });
  test("card matching: each letter appears twice, and bad flip lists are refused", () => {
    const perfect = (cards: string[]) => {
      const flips: number[] = [];
      const done = new Set<number>();
      cards.forEach((c, i) => {
        if (done.has(i)) return;
        const j = cards.findIndex((d, k) => d === c && k !== i);
        flips.push(i, j);
        done.add(i);
        done.add(j);
      });
      return flips;
    };
    for (const level of [1, 2, 3, 4, 5] as const) {
      for (let seed = 1; seed <= 5; seed++) {
        const cards = (cardMatching.generate(level, seed, empty).question as { cards: string[] }).cards;
        for (const l of new Set(cards)) expect(cards.filter((c) => c === l).length).toBe(2);
      }
    }
    const g = cardMatching.generate(1, 1, empty);
    const cards = (g.question as { cards: string[] }).cards;
    const flips = perfect(cards);
    const run = (answer: unknown) => cardMatching.score({ question: g.question, solution: g.solution, answer, seconds: 60 });
    expect(() => run({ flips: flips.slice(0, -2) })).toThrow("Match every pair first.");
    expect(() => run({ flips: [0, 0, ...flips] })).toThrow(AnswerError);
    const done = run({ flips });
    expect(done.detail.turns).toBe(6);
    expect(done.score).toBe(1);
  });
  test("go capture: one move captures against every reply", () => {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = goCapture.generate(level as 1, seed, empty);
        const q = g.question as { black: number[]; white: number[]; target: number[] | null };
        const s = g.solution as { point: number };
        const board: number[] = new Array(49).fill(0);
        q.black.forEach((p) => (board[p] = 1));
        q.white.forEach((p) => (board[p] = 2));
        if (level >= 3) {
          expect(winningMoves(board, q.target!), `${level} ${seed}`).toEqual([s.point]);
          expect(q.target!.length).toBeGreaterThanOrEqual(level - 2);
          const libs = new Set(q.target!.flatMap((t) => [t - 7, t + 7, t % 7 > 0 ? t - 1 : -1, t % 7 < 6 ? t + 1 : -1]));
          expect(libs.has(s.point)).toBe(true);
        } else {
          const best = bestCaptures(board);
          expect(best.points, `${level} ${seed}`).toEqual([s.point]);
          expect(best.best).toBeGreaterThanOrEqual(level);
        }
      }
    }
  });

  test("go capture: play follows the rules", () => {
    const at = (x: number, y: number) => y * 7 + x;
    const board: number[] = new Array(49).fill(0);
    // White at B2, black at A2, B1, C2: B3 takes it. Row 1 is the bottom row (y = 6).
    board[at(1, 5)] = 2;
    board[at(0, 5)] = 1;
    board[at(1, 6)] = 1;
    board[at(2, 5)] = 1;
    const taken = play(board, at(1, 4), 1, null)!;
    expect(taken[at(1, 5)]).toBe(0);
    const trap: number[] = new Array(49).fill(0);
    [at(3, 2), at(3, 4), at(2, 3), at(4, 3)].forEach((p) => (trap[p] = 2));
    expect(play(trap, at(3, 3), 1, null)).toBeNull();
  });
  test("nim: the rules match a brute-force game search", () => {
    for (const misere of [false, true]) {
      const memo = new Map<string, boolean>();
      // True when the player to move loses.
      const losing = (heaps: number[]): boolean => {
        const key = [...heaps].sort().join(",");
        const known = memo.get(key);
        if (known !== undefined) return known;
        let result: boolean;
        if (heaps.every((h) => h === 0)) result = !misere;
        else {
          result = true;
          heaps.forEach((h, i) => {
            for (let t = 1; t <= h; t++) if (losing(heaps.map((x, j) => (j === i ? x - t : x)))) result = false;
          });
        }
        memo.set(key, result);
        return result;
      };
      for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5; b++) for (let c = 0; c <= 5; c++) expect(isLosing([a, b, c], misere), `${a} ${b} ${c} ${misere}`).toBe(losing([a, b, c]));
    }
  });

  test("nim: any winning move is right", () => {
    const g = nim.generate(3, 1, empty);
    const heaps = (g.question as { heaps: number[] }).heaps;
    let winners = 0;
    heaps.forEach((h, heap) => {
      for (let take = 1; take <= h; take++) {
        const left = heaps.map((x, i) => (i === heap ? x - take : x));
        const r = nim.score({ question: g.question, solution: g.solution, answer: { heap, take }, seconds: 10 });
        if (isLosing(left, false)) {
          winners++;
          expect(r.score).toBe(1);
        } else expect(r.score).toBe(0);
      }
    });
    expect(winners).toBeGreaterThan(0);
  });
  test("set 1: every type makes a valid puzzle at every level, the same seed makes the same one, and the question hides the solution", () => {
    for (const t of SET1) {
      for (const level of DIFFICULTIES) {
        for (let seed = 1; seed <= 5; seed++) {
          const g = t.generate(level, seed, empty);
          const label = `${t.meta.name} ${level} ${seed}`;
          expect(t.generate(level, seed, empty), label).toEqual(g);
          expect(g.question, label).toBeTruthy();
          expect(g.solution, label).toBeTruthy();
          const text = JSON.stringify(g.question);
          expect(text, label).not.toContain(JSON.stringify(g.solution));
          expect(text, label).not.toContain('"answer"');
          expect(text, label).not.toContain('"solution"');
          const q = g.question as Record<string, any>;
          if (t.meta.name === "sudoku") expect(q.givens.flat()).toContain(0);
          if (t.meta.name === "n-back") expect(q).not.toHaveProperty("targets");
          if (t.meta.name === "go-capture") expect(q).not.toHaveProperty("point");
          if (t.meta.name === "nim") expect(Object.keys(q).sort()).toEqual(["heaps", "misere"]);
        }
      }
    }
  });

  test("set 1: the right answer scores 1 and is right, a wrong answer scores less", () => {
    for (const t of SET1) {
      for (const level of DIFFICULTIES) {
        for (let seed = 1; seed <= 5; seed++) {
          const g = t.generate(level, seed, empty);
          const label = `${t.meta.name} ${level} ${seed}`;
          const ok = mark(t, g, right(t.meta.name, g));
          expect(ok.score, label).toBe(1);
          expect(ok.correct, label).toBe(true);
          expect(ok.card.yours, label).not.toBe("");
          expect(ok.card.right, label).not.toBe("");
          expect(ok.card.why.length, label).toBeGreaterThanOrEqual(1);
          expect(ok.card.why.length, label).toBeLessThanOrEqual(6);
          expect(ok.card.source, label).toBeNull();
          expect(mark(t, g, wrong(t.meta.name, g)).score, label).toBeLessThan(1);
        }
      }
    }
  });

  test("set 1: stats read finished attempts", () => {
    for (const t of SET1) {
      expect(t.stats([]), t.meta.name).toEqual({ headline: null, metrics: [] });
      const g = t.generate(3, 1, empty);
      const detail = mark(t, g, right(t.meta.name, g)).detail;
      const one = { difficulty: 3, topic: null, score: 1, correct: true, seconds: 10, detail, day: "2026-12-01", quality: null };
      expect(t.stats([one]).headline, t.meta.name).not.toBeNull();
    }
  });

  test("set 1: the grid puzzles are made fast", () => {
    const started = performance.now();
    for (const t of [sudoku, kenken]) for (const level of [4, 5] as const) for (let seed = 1; seed <= 10; seed++) t.generate(level, seed, empty);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
