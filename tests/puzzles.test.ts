import { describe, expect, test } from "vitest";
import { AnswerError, AREAS, DIFFICULTIES, type PuzzleContext } from "../puzzles/_engine/kit";
import { listPuzzleTypes } from "../puzzles/_engine/registry";
import alternateUses from "../puzzles/alternate-uses/index";
import assumptionFinder from "../puzzles/assumption-finder/index";
import calibration from "../puzzles/calibration/index";
import chess from "../puzzles/chess/index";
import editDrill from "../puzzles/edit-drill/index";
import fermi from "../puzzles/fermi/index";
import flawedArgument from "../puzzles/flawed-argument/index";
import logicGrid, { countSolutions, makeGrid, type Clue } from "../puzzles/logic-grid/index";
import mentalMath from "../puzzles/mental-math/index";
import misleadingStat from "../puzzles/misleading-stat/index";
import odds from "../puzzles/odds/index";
import readTheChart from "../puzzles/read-the-chart/index";
import remoteAssociates from "../puzzles/remote-associates/index";
import strengthenWeaken from "../puzzles/strengthen-weaken/index";
import whatIf from "../puzzles/what-if/index";
import wordGroups from "../puzzles/word-groups/index";

const empty: PuzzleContext = { items: [], focus: [], recent: [] };

describe("puzzle types", () => {
  test("the registry finds the thirty-three types, each named after its folder, with an area and how it works", async () => {
    const types = await listPuzzleTypes();
    expect(types.map((t) => t.meta.name)).toEqual(["alternate-uses", "anagrams", "assumption-finder", "calibration", "card-matching", "chess", "edit-drill", "fermi", "flawed-argument", "go-capture", "kenken", "logic-grid", "mental-math", "mental-rotation", "misleading-stat", "n-back", "nim", "number-sequence", "odds", "paper-folding", "pattern-recall", "reaction", "read-the-chart", "remote-associates", "sequencing", "spot-difference", "strengthen-weaken", "sudoku", "symbol-search", "tangram-fit", "what-if", "word-groups", "word-ladder"]);
    for (const t of types) {
      expect(AREAS, t.meta.name).toContain(t.meta.area);
      expect(t.how.examples.length, t.meta.name).toBeGreaterThanOrEqual(1);
    }
  });

  test("every generator makes a valid puzzle at every difficulty, and the same seed makes the same puzzle", async () => {
    for (const t of await listPuzzleTypes()) {
      for (const d of DIFFICULTIES) {
        for (const seed of [1, 2, 3]) {
          const g = t.generate(d, seed, empty);
          expect(g.question, `${t.meta.name} ${d}`).toBeTruthy();
          expect(g.solution, `${t.meta.name} ${d}`).toBeTruthy();
          expect(JSON.stringify(g.question)).not.toContain('"answer"');
          expect(t.generate(d, seed, empty)).toEqual(g);
        }
      }
    }
  });

  test("bank items all have an https source", async () => {
    for (const t of [fermi, calibration]) {
      for (let seed = 0; seed < 60; seed++) {
        const s = t.generate(3, seed, empty).solution as { sourceUrl: string };
        expect(s.sourceUrl).toMatch(/^https:\/\//);
      }
    }
  });

  test("logic grids: the solver proves exactly one solution, and it is the generator's", () => {
    for (const d of DIFFICULTIES) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const g = makeGrid(d, seed);
        expect(countSolutions(g.names.length, g.attrs.length, g.clues)).toBe(1);
        const question = { people: g.names, attributes: g.attrs, clues: [] };
        expect(logicGrid.score({ question, solution: { grid: g.solution }, answer: { grid: g.solution }, seconds: 30 }).correct).toBe(true);
        if (d >= 4) {
          expect(g.attrs).toHaveLength(4);
          expect(g.attrs[0].name).toBe("House");
        }
      }
    }
  }, 60_000);

  test("logic grids at level 5 are made in under 5 seconds", () => {
    const start = performance.now();
    for (const seed of [1, 2, 3, 4, 5]) makeGrid(5, seed);
    expect(performance.now() - start).toBeLessThan(5000);
  }, 30_000);

  test("logic grids at levels 4 and 5 read as house clues", () => {
    const q = logicGrid.generate(5, 2, empty).question as { attributes: { name: string }[]; clues: string[] };
    expect(q.attributes[0].name).toBe("House");
    expect(q.clues.some((c) => /house|next door/.test(c))).toBe(true);
    expect(q.clues.every((c) => c.endsWith("."))).toBe(true);
  });

  test("logic-grid hints name the first empty or wrong box, and are free when all is right", () => {
    const g = logicGrid.generate(1, 3, empty);
    const q = g.question as { people: string[]; attributes: { name: string; values: string[] }[] };
    const s = g.solution as { grid: number[][] };
    const hint = (grid: number[][]) => logicGrid.hint!({ question: g.question, solution: g.solution, partial: { grid } });
    const emptyGrid = s.grid.map((row) => row.map(() => -1));
    expect(hint(emptyGrid)).toEqual({ text: `${q.people[0]} has ${q.attributes[0].values[s.grid[0][0]]} (${q.attributes[0].name.toLowerCase()}).` });
    expect(hint(s.grid)).toBeNull();
    const wrongSecond = s.grid.map((row) => [...row]);
    wrongSecond[0][1] = (s.grid[0][1] + 1) % 3;
    expect(hint(wrongSecond)?.text.startsWith(q.people[1])).toBe(true);
    expect(() => hint([[0]])).toThrow(AnswerError);
  });

  test("logic-grid solver counts more than one solution when clues are missing", () => {
    expect(countSolutions(3, 2, [])).toBe(2);
    const clues: Clue[] = [{ kind: "is", person: 0, attr: 0, value: 0, yes: true }];
    expect(countSolutions(3, 1, clues, 10)).toBe(2);
  });

  test("every score returns a card with yours, right and at least one why line", () => {
    // The first six types, and ten more; the other types have their own card tests.
    for (const t of [calibration, chess, editDrill, fermi, logicGrid, mentalMath, flawedArgument, assumptionFinder, strengthenWeaken, readTheChart, misleadingStat, odds, wordGroups, remoteAssociates, alternateUses, whatIf]) {
      for (const seed of [1, 2, 3]) {
        const g = t.generate(2, seed, empty);
        const sol = g.solution as Record<string, unknown>;
        const answers: Record<string, unknown> = {
          fermi: { value: sol.answer },
          calibration: sol.kind === "range" ? { low: sol.answer, high: sol.answer } : { p: sol.answer ? 1 : 0 },
          "mental-math": { value: sol.answer },
          "edit-drill": { text: Array.from({ length: Math.ceil(Number(sol.words) * 0.6) }, () => "x").join(" ") },
          "logic-grid": { grid: sol.grid },
          chess: { move: (sol.line as string[] | undefined)?.[0] ?? sol.move },
          "flawed-argument": { pick: sol.right },
          "assumption-finder": { pick: sol.right },
          "strengthen-weaken": { pick: sol.right },
          "read-the-chart": { pick: sol.right },
          "misleading-stat": { pick: sol.right },
          odds: { value: Number(sol.num) / Number(sol.den) },
          "word-groups": { groups: (sol.groups as { words: string[] }[] | undefined)?.map((g) => g.words) },
          "remote-associates": { text: sol.link },
          "alternate-uses": { text: "a\nb\nc" },
          "what-if": { text: "one two three four" },
        };
        const r = t.score({ question: g.question, solution: g.solution, answer: answers[t.meta.name], seconds: 10 });
        expect(r.card.yours, t.meta.name).not.toBe("");
        expect(r.card.right, t.meta.name).not.toBe("");
        expect(r.card.why.length, t.meta.name).toBeGreaterThanOrEqual(1);
      }
    }
  });

  test("fermi: full marks within 10%, right within 1.5x, zero at 3x", () => {
    const solution = { answer: 1000, sourceUrl: "https://example.org", breakdown: [] };
    const s = (value: number) => fermi.score({ question: { unit: "widgets" }, solution, answer: { value }, seconds: 10 });
    expect(s(1050).score).toBe(1);
    expect(s(1050).correct).toBe(true);
    expect(s(1400).score).toBeGreaterThan(0);
    expect(s(1400).score).toBeLessThan(1);
    expect(s(1400).correct).toBe(true);
    expect(s(1600).correct).toBe(false);
    expect(s(3000).score).toBe(0);
    expect(s(300).score).toBe(0);
    expect(s(1000).card.why[0]).toBe("Within 10% of the answer: full marks.");
    expect(s(500).card.why[0]).toBe("2.0x too low.");
    expect(() => s(-5)).toThrow(AnswerError);
  });

  test("calibration ranges: tight hits score full marks, wide hits score less, misses score zero", () => {
    const range = { kind: "range", answer: 1000, sourceUrl: "https://example.org" };
    const at = (low: number, high: number, solution: object = range, unit = "people") => calibration.score({ question: { kind: "range", unit }, solution, answer: { low, high }, seconds: 5 });
    expect(at(950, 1050).score).toBe(1);
    expect(at(500, 1500).score).toBeCloseTo(1 - 0.4 / 0.9, 3);
    expect(at(0, 10000).score).toBeCloseTo(0.1, 3);
    expect(at(1100, 1200).score).toBe(0);
    const year = { kind: "range", answer: 1989, sourceUrl: "https://example.org" };
    expect(at(1980, 1995, year, "year").score).toBe(1);
    expect(at(1900, 2000, year, "year").score).toBeCloseTo(1 - 0.79 / 0.9, 3);
  });

  test("calibration statements follow the 70% rule", () => {
    const at = (answer: boolean, p: number) => calibration.score({ question: { kind: "statement" }, solution: { kind: "statement", answer, sourceUrl: "https://example.org" }, answer: { p }, seconds: 5 });
    expect(at(true, 0.7).correct).toBe(true);
    expect(at(true, 0.6).correct).toBe(false);
    expect(at(false, 0.3).correct).toBe(true);
    expect(at(false, 0.4).correct).toBe(false);
    expect(at(true, 0.5).correct).toBe(false);
    expect(at(false, 0.5).correct).toBe(false);
    expect(at(true, 0.8).detail.brier).toBeCloseTo(0.04);
    expect(at(true, 0.8).score).toBeCloseTo(0.96);
  });

  test("calibration stats report the hit rate", () => {
    const stats = calibration.stats([
      { difficulty: 1, topic: null, score: 1, correct: true, seconds: 5, detail: { kind: "range", hit: true }, day: "2026-11-30", quality: null },
      { difficulty: 1, topic: null, score: 0, correct: false, seconds: 5, detail: { kind: "range", hit: false }, day: "2026-11-30", quality: null },
    ]);
    expect(stats.headline).toBe("50% hit rate");
  });

  test("mental math: five levels with exact answers, worked steps and speed in the score", () => {
    const targets = [10, 15, 25, 40, 60];
    for (const level of [1, 2, 3, 4, 5] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = mentalMath.generate(level, seed, empty);
        const s = g.solution as { answer: number; steps: string[] };
        expect(Number.isFinite(s.answer), `level ${level} seed ${seed}`).toBe(true);
        expect(s.steps.length, `level ${level} seed ${seed}`).toBeGreaterThanOrEqual(1);
        expect(g.fromWork).toBe(false);
      }
      const g = mentalMath.generate(level, 5, empty);
      const s = g.solution as { answer: number };
      const at = (value: number, seconds: number) => mentalMath.score({ question: g.question, solution: g.solution, answer: { value }, seconds });
      expect(at(s.answer, targets[level - 1]).score).toBe(1);
      expect(at(s.answer, 120).score).toBe(0.5);
      expect(at(s.answer + 5, 5).score).toBe(0);
      expect(at(s.answer + 5, 5).correct).toBe(false);
    }
    expect(mentalMath.hasWork(empty)).toBe(false);
  });

  test("edit drills score the cut on length and offer the copy button only for the owner's drafts", () => {
    const text = Array.from({ length: 100 }, (_, i) => `w${i}`).join(" ");
    const cut = (words: number, fromDraft: boolean) => editDrill.score({ question: {}, solution: { words: 100, fromDraft }, answer: { text: Array.from({ length: words }, () => "x").join(" ") }, seconds: 60 });
    expect(cut(70, false).score).toBe(1);
    expect(cut(70, false).correct).toBe(true);
    expect(cut(85, false).score).toBeCloseTo(0.5);
    expect(cut(98, false).score).toBe(0);
    expect(cut(30, false).score).toBe(0.2);
    expect(cut(70, false).copy).toBeUndefined();
    expect(cut(70, true).copy?.label).toBe("Copy my tighter version");
    const draft = editDrill.generate(2, 1, { ...empty, items: [{ id: "draft-a", topic: "draft", difficulty: 2, fromWork: true, text, file: "post.md" }] });
    expect(draft.fromWork).toBe(true);
    expect((draft.question as { file: string }).file).toBe("post.md");
  });

  test("chess accepts the puzzle's move and refuses others, and the card shows the line", () => {
    const g = chess.generate(1, 3, empty);
    const s = g.solution as { move: string; line: string[] };
    const right = chess.score({ question: g.question, solution: g.solution, answer: { move: s.move }, seconds: 20 });
    expect(right.correct).toBe(true);
    expect(right.card.right).toBe(right.card.yours);
    expect(right.card.why[1].startsWith("The full line: You: ")).toBe(true);
    expect(right.card.source?.url).toMatch(/^https:\/\/lichess\.org\/training\//);
    expect((right.card.show as { line: unknown[] }).line).toHaveLength(s.line.length);
    const wrong = chess.score({ question: g.question, solution: g.solution, answer: { move: "a1a2" }, seconds: 20 });
    expect(wrong.correct).toBe(false);
    expect(wrong.card.yours).toBe("a move that is not legal here");
    expect(() => chess.score({ question: g.question, solution: g.solution, answer: { move: "hello" }, seconds: 20 })).toThrow(AnswerError);
  });

  test("chess themes serve positions of their theme", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const g = chess.generate(2, seed, { ...empty, focus: ["fork"] });
      expect((g.solution as { themes: string[] }).themes).toContain("fork");
    }
  });

  test("factual sync items need two sources on different sites", () => {
    const base = { question: "How many widgets are sold in Peru each year?", answer: 5, unit: "widgets", sourceUrl: "https://a.example.org/x" };
    expect(fermi.itemSchema!.safeParse(base).success).toBe(false);
    expect(fermi.itemSchema!.safeParse({ ...base, checkUrl: "https://a.example.org/y" }).success).toBe(false);
    expect(fermi.itemSchema!.safeParse({ ...base, checkUrl: "https://b.example.org/y" }).success).toBe(true);
    expect(fermi.itemSchema!.safeParse({ ...base, checkUrl: "https://b.example.org/y", breakdown: ["Households times meals a week."] }).success).toBe(true);
    expect(calibration.itemSchema!.safeParse({ kind: "statement", question: "Peru is in South America.", answer: true, sourceUrl: "https://a.example.org/x" }).success).toBe(false);
  });
});
