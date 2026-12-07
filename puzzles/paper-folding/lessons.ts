import type { Lesson } from "../_engine/kit";

// The lesson for when the owner keeps missing paper folding (engine/puzzles.ts `stuck`): every fold doubles the
// holes, mirrored across its line; open the last fold first. Boards made by this puzzle's generator; every tap and the
// try have exactly one right sheet by `unfold` (tests/lessons.test.ts).
const one = { folds: ["T"], punches: [58], options: [[3, 59], [58], [2, 58], [58, 61]] };
const two = { folds: ["T", "L"], punches: [63], options: [[0, 7, 56, 63], [1, 6, 57, 62], [7, 63], [56, 63]] };

export const lessons: Lesson[] = [
  {
    key: "paper-folding-mirror",
    title: "Every fold makes a twin",
    levels: [1, 2, 3, 4, 5],
    steps: [
      { board: one, highlight: null, say: "A fold puts two layers under the punch, so one punch makes two holes.", tap: null },
      { board: one, highlight: null, say: "Open the fold: the hole gets a twin, mirrored across the fold line. Tap that sheet.", tap: { pick: 2 } },
      { board: two, highlight: null, say: "Two folds: four layers, four holes. Open the last fold first, then the one before.", tap: null },
      { board: two, highlight: null, say: "Mirror across each fold line in turn. Tap the sheet with all four holes.", tap: { pick: 0 } },
    ],
    tryIt: { board: { folds: ["B", "L"], punches: [30], options: [[25, 30], [25, 30, 33, 38], [24, 31, 32, 39], [30, 38]] }, answer: { pick: 1 }, hints: ["Open the left fold first: mirror across the middle line.", "Then open the bottom fold: mirror every hole top to bottom."] },
  },
];
