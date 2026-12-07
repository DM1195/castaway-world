import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import data from "../puzzles/_words/words.json";
import { AnswerError, DIFFICULTIES, rng, speedFactor, type Generated, type PuzzleContext, type PuzzleType } from "../puzzles/_engine/kit";
import { grow, mirror, rotate, sameShape, sameTurned, key, type Cell } from "../puzzles/_engine/poly";
import mentalRotation from "../puzzles/mental-rotation/index";
import paperFolding, { unfold } from "../puzzles/paper-folding/index";
import tangramFit from "../puzzles/tangram-fit/index";
import spotDifference from "../puzzles/spot-difference/index";
import reaction from "../puzzles/reaction/index";
import symbolSearch from "../puzzles/symbol-search/index";
import wordLadder from "../puzzles/word-ladder/index";
import anagrams from "../puzzles/anagrams/index";
import { anagramKey, commonOfLength, distances, neighbours, shortestPath, WORDS } from "../puzzles/_words/words";

const empty: PuzzleContext = { items: [], focus: [], recent: [] };

const SET2: PuzzleType[] = [mentalRotation, paperFolding, tangramFit, spotDifference, reaction, symbolSearch, anagrams, wordLadder];

// An answer built from the generated puzzle's solution.
function right(name: string, g: Generated): unknown {
  const s = g.solution as Record<string, any>;
  const q = g.question as Record<string, any>;
  switch (name) {
    case "spot-difference":
      return { cells: s.cells };
    case "reaction":
      return { trials: q.trials.map((t: any) => (t.go ? { early: false, pick: t.target, ms: 200 } : { early: false, pick: null, ms: null })) };
    case "symbol-search":
      return { yes: s.yes };
    case "anagrams":
      return { word: s.word };
    case "word-ladder":
      return { steps: s.path.slice(1) };
    default:
      return { pick: s.pick };
  }
}

// A wrong answer the type still accepts.
function wrong(name: string, g: Generated): unknown {
  const s = g.solution as Record<string, any>;
  const q = g.question as Record<string, any>;
  switch (name) {
    case "spot-difference":
      return { cells: s.cells.slice(1) };
    case "reaction":
      return { trials: q.trials.map(() => ({ early: true, pick: 0, ms: null })) };
    case "symbol-search":
      return { yes: s.yes.map((v: boolean, i: number) => (i === 0 ? !v : v)) };
    case "anagrams":
      return { word: s.word.slice(1) };
    case "word-ladder":
      return { steps: [ "z".repeat(q.start.length), ...s.path.slice(2) ] };
    default:
      return { pick: (s.pick + 1) % 4 };
  }
}

const mark = (t: PuzzleType, g: Generated, answer: unknown, seconds: number) => t.score({ question: g.question, solution: g.solution, answer, seconds });

describe("puzzles, set 2", () => {
  test("word list: the 12dicts file is there, filtered and licensed", () => {
    expect(data.words.length).toBe(21584);
    expect(data.common.length).toBe(12224);
    for (const list of [data.words, data.common]) {
      expect(list.every((w) => /^[a-z]{3,8}$/.test(w))).toBe(true);
      expect(list).toEqual([...new Set(list)].sort());
    }
    expect(data.common.every((w) => WORDS.has(w))).toBe(true);
    const license = readFileSync(new URL("../puzzles/_words/LICENSE.md", import.meta.url), "utf8");
    expect(license).toContain("public domain");
    expect(license).toContain("https://wordlist.aspell.net/12dicts/");
  });

  test("word list: neighbours and shortest paths", () => {
    const n = neighbours("cat");
    expect(n).toContain("cot");
    expect(n).toContain("bat");
    expect(n).not.toContain("cat");
    const path = shortestPath("cat", "dog")!;
    expect(path.length).toBe(4);
    expect(path[0]).toBe("cat");
    expect(path[3]).toBe("dog");
    for (let i = 1; i < path.length; i++) {
      expect(WORDS.has(path[i])).toBe(true);
      expect([...path[i]].filter((c, k) => c !== path[i - 1][k]).length).toBe(1);
    }
  });

  test("poly: turns, mirrors and shape tests", () => {
    const L: Cell[] = [[0, 0], [0, 1], [0, 2], [1, 2]];
    expect(key(rotate(rotate(rotate(rotate(L, 1), 1), 1), 1))).toBe(key(L));
    expect(key(rotate(L, 4))).toBe(key(L));
    expect(sameTurned(L, mirror(L))).toBe(false);
    expect(sameShape(L, mirror(L))).toBe(true);
    const square: Cell[] = [[0, 0], [1, 0], [0, 1], [1, 1]];
    for (const q of [0, 1, 2, 3]) expect(sameTurned(square, rotate(square, q))).toBe(true);
    const shape = grow(6, rng(1));
    expect(shape.length).toBe(6);
    const seen = new Set([`${shape[0][0]},${shape[0][1]}`]);
    const left = shape.slice(1).map((c) => `${c[0]},${c[1]}`);
    let grew = true;
    while (grew && left.length > 0) {
      grew = false;
      for (const k of [...left]) {
        const [x, y] = k.split(",").map(Number);
        if ([[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([a, b]) => seen.has(`${a},${b}`))) {
          seen.add(k);
          left.splice(left.indexOf(k), 1);
          grew = true;
        }
      }
    }
    expect(left.length).toBe(0);
    expect(speedFactor(10, 20, 120)).toBe(1);
    expect(speedFactor(120, 20, 120)).toBe(0.5);
    expect(speedFactor(70, 20, 120)).toBe(0.75);
  });

  test("mental rotation: exactly one option is the shape turned, and the rest are distinct", () => {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 50; seed++) {
        const g = mentalRotation.generate(level as 1, seed, empty);
        const q = g.question as { shape: Cell[]; options: Cell[][] };
        const s = g.solution as { pick: number };
        const turned = q.options.map((o, i) => (sameTurned(q.shape, o) ? i : -1)).filter((i) => i >= 0);
        expect(turned, `${level} ${seed}`).toEqual([s.pick]);
        expect(new Set(q.options.map(key)).size).toBe(4);
        expect(sameTurned(q.shape, mirror(q.shape))).toBe(false);
      }
    }
  });

  test("paper folding: the right option is the unfolded sheet, and options differ", () => {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 50; seed++) {
        const g = paperFolding.generate(level as 1, seed, empty);
        const q = g.question as { folds: string[]; punches: number[]; options: number[][] };
        const s = g.solution as { pick: number; holes: number[] };
        expect(q.options[s.pick].length, `${level} ${seed}`).toBe(q.punches.length * 2 ** q.folds.length);
        expect(q.options[s.pick]).toEqual(s.holes);
        expect(new Set(q.options.map((o) => o.join(","))).size).toBe(4);
      }
    }
    expect(unfold(["L"], [4])).toEqual([3, 4]);
  });

  test("tangram: exactly one piece fills the gap", () => {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 50; seed++) {
        const g = tangramFit.generate(level as 1, seed, empty);
        const q = g.question as { gap: Cell[]; options: Cell[][] };
        const s = g.solution as { pick: number };
        const fits = q.options.map((o, i) => (sameShape(q.gap, o) ? i : -1)).filter((i) => i >= 0);
        expect(fits, `${level} ${seed}`).toEqual([s.pick]);
        for (const o of q.options) expect(o.length).toBe(q.gap.length);
        if (level <= 2) expect(sameTurned(q.gap, q.options[s.pick])).toBe(true);
      }
    }
  });

  test("spot the difference: only the listed squares differ, and speed lowers the score", () => {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = spotDifference.generate(level as 1, seed, empty);
        const q = g.question as { left: unknown[]; right: unknown[] };
        const s = g.solution as { cells: number[] };
        const differ = q.left.map((l, i) => (JSON.stringify(l) !== JSON.stringify(q.right[i]) ? i : -1)).filter((i) => i >= 0);
        expect(differ, `${level} ${seed}`).toEqual(s.cells);
      }
    }
    const g = spotDifference.generate(1, 1, empty);
    const s = g.solution as { cells: number[] };
    const r = spotDifference.score({ question: g.question, solution: g.solution, answer: { cells: s.cells }, seconds: 120 });
    expect(r.score).toBe(0.5);
    expect(r.correct).toBe(true);
  });

  test("reaction: times are capped and checked against the server clock", () => {
    const g = reaction.generate(1, 1, empty);
    const q = g.question as { trials: { target: number }[] };
    const mark = (answer: unknown, seconds: number) => reaction.score({ question: g.question, solution: g.solution, answer, seconds });
    const trials = (ms: number | null, early = false) => ({ trials: q.trials.map((t) => ({ early, pick: t.target, ms })) });
    expect(() => mark(trials(200), 0)).toThrow(AnswerError);
    const guess = mark(trials(50), 120);
    expect(guess.score).toBe(0);
    expect(guess.correct).toBe(false);
    const slow = mark(trials(99999), 120);
    expect(slow.detail.median).toBe(1500);
    expect(slow.score).toBe(0.5);
    expect(slow.correct).toBe(false);
    const g5 = reaction.generate(5, 1, empty);
    const q5 = g5.question as { trials: { go: boolean; target: number }[] };
    const clicked = reaction.score({ question: g5.question, solution: g5.solution, answer: { trials: q5.trials.map(() => ({ early: false, pick: 0, ms: 200 })) }, seconds: 120 });
    expect(clicked.detail.right).toBe(8);
    expect(clicked.card.why.some((l) => l.includes("clicks on red"))).toBe(true);
  });

  test("symbol search: yes rows hold exactly one target and no rows none", () => {
    const bits = (m: number) => m.toString(2).split("1").length - 1;
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = symbolSearch.generate(level as 1, seed, empty);
        const q = g.question as { targets: number[]; rows: number[][] };
        const s = g.solution as { yes: boolean[] };
        q.rows.forEach((row, i) => {
          expect(row.filter((m) => q.targets.includes(m)).length, `${level} ${seed} ${i}`).toBe(s.yes[i] ? 1 : 0);
          expect(row.every((m) => bits(m) === 3)).toBe(true);
          expect(new Set(row).size).toBe(row.length);
        });
        expect(s.yes.filter(Boolean).length).toBe(Math.floor(q.rows.length / 2));
      }
    }
  });

  test("anagrams: one word fits the letters, and hints stop two letters short", () => {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = anagrams.generate(level as 1, seed, empty);
        const q = g.question as { letters: string };
        const s = g.solution as { word: string };
        const same = [...WORDS].filter((w) => w.length === s.word.length && anagramKey(w) === anagramKey(s.word));
        expect(same, `${level} ${seed}`).toEqual([s.word]);
        expect(anagramKey(q.letters.toLowerCase())).toBe(anagramKey(s.word));
      }
    }
    const g = anagrams.generate(1, 1, empty);
    const s = g.solution as { word: string };
    const ask = (known: number) => anagrams.hint!({ question: g.question, solution: g.solution, partial: { known } });
    expect(ask(0)).toEqual({ text: `It starts with ${s.word[0].toUpperCase()}.` });
    expect(ask(2)).toBeNull();
  });

  test("word ladder: the ladder exists and its shortest length is the puzzle's", () => {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = wordLadder.generate(level as 1, seed, empty);
        const q = g.question as { start: string; end: string; steps: number };
        const s = g.solution as { path: string[] };
        expect(s.path.length, `${level} ${seed}`).toBe(q.steps + 1);
        expect(distances(q.start).get(q.end)).toBe(q.steps);
        expect(commonOfLength(q.start.length)).toContain(q.start);
        expect(commonOfLength(q.start.length)).toContain(q.end);
      }
    }
    const g = wordLadder.generate(2, 1, empty);
    const q = g.question as { start: string; end: string };
    const s = g.solution as { path: string[] };
    const repeat = [s.path[1], s.path[1], ...s.path.slice(2)];
    expect(wordLadder.score({ question: g.question, solution: g.solution, answer: { steps: repeat }, seconds: 10 }).score).toBeLessThan(1);
    const hint = (steps: string[]) => wordLadder.hint!({ question: g.question, solution: g.solution, partial: { steps } });
    expect(hint([])).toEqual({ text: `After ${q.start.toUpperCase()}, try ${s.path[1].toUpperCase()}.` });
    expect(hint(s.path.slice(1))).toBeNull();
  });

  test("set 2: every type makes a valid puzzle at every level, the same seed makes the same one, and the question hides the solution", () => {
    for (const t of SET2) {
      for (const level of DIFFICULTIES) {
        for (let seed = 1; seed <= 5; seed++) {
          const g = t.generate(level, seed, empty);
          expect(t.generate(level, seed, empty), `${t.meta.name} ${level} ${seed}`).toEqual(g);
          expect(g.question).toBeTruthy();
          expect(g.solution).toBeTruthy();
          const text = JSON.stringify(g.question);
          expect(text).not.toContain(JSON.stringify(g.solution));
          expect(text).not.toContain('"answer"');
          expect(text).not.toContain('"solution"');
          const q = g.question as Record<string, any>;
          const s = g.solution as Record<string, any>;
          if (t.meta.name === "anagrams") expect(q.letters.toLowerCase()).not.toBe(s.word);
          if (t.meta.name === "word-ladder") expect(Object.keys(q).sort()).toEqual(["end", "start", "steps"]);
          if (["mental-rotation", "paper-folding", "tangram-fit"].includes(t.meta.name)) expect(q).not.toHaveProperty("pick");
          if (t.meta.name === "spot-difference") expect(q).not.toHaveProperty("cells");
          if (t.meta.name === "symbol-search") expect(q).not.toHaveProperty("yes");
        }
      }
    }
  });

  test("set 2: the right answer scores 1 and is right, a wrong answer scores less", () => {
    for (const t of SET2) {
      const seconds = t.meta.name === "reaction" ? 120 : 10;
      for (const level of DIFFICULTIES) {
        for (let seed = 1; seed <= 5; seed++) {
          const g = t.generate(level, seed, empty);
          const ok = mark(t, g, right(t.meta.name, g), seconds);
          expect(ok.score, `${t.meta.name} ${level} ${seed}`).toBe(1);
          expect(ok.correct).toBe(true);
          expect(ok.card.yours).toBeTruthy();
          expect(ok.card.right).toBeTruthy();
          expect(ok.card.why.length).toBeGreaterThanOrEqual(1);
          expect(ok.card.why.length).toBeLessThanOrEqual(6);
          expect(ok.card.source).toBeNull();
          const bad = mark(t, g, wrong(t.meta.name, g), seconds);
          expect(bad.score, `${t.meta.name} ${level} ${seed} wrong`).toBeLessThan(1);
        }
      }
    }
  });

  test("set 2: stats read finished attempts", () => {
    for (const t of SET2) {
      expect(t.stats([])).toEqual({ headline: null, metrics: [] });
      const g = t.generate(3, 1, empty);
      const r = mark(t, g, right(t.meta.name, g), t.meta.name === "reaction" ? 120 : 10);
      const stats = t.stats([{ difficulty: 3, topic: g.topic, score: r.score, correct: r.correct, seconds: 10, detail: r.detail, day: "2026-12-01", quality: null }]);
      expect(stats.headline, t.meta.name).not.toBeNull();
    }
  });

  test("set 2: generators are fast", () => {
    const begin = performance.now();
    for (const t of SET2) for (const level of DIFFICULTIES) for (let seed = 1; seed <= 5; seed++) t.generate(level, seed, empty);
    expect(performance.now() - begin).toBeLessThan(10000);
  });
});
