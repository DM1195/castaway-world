import type { Lesson } from "../_engine/kit";

// The lesson for when the owner keeps missing KenKen (engine/puzzles.ts `stuck`): cages that give a number away, then
// rows and columns. Every tap and the try have exactly one right answer (tests/lessons.test.ts).
type Cage = { cells: number[]; op: "+" | "-" | "x" | "/" | "="; target: number };
const SMALL: Cage[] = [
  { cells: [0, 1], op: "+", target: 3 },
  { cells: [2, 5], op: "+", target: 4 },
  { cells: [3, 6], op: "+", target: 5 },
  { cells: [4, 7], op: "+", target: 4 },
  { cells: [8], op: "=", target: 2 },
];
const small = (grid: number[], ask: number | null) => ({ n: 3, cages: SMALL, grid, ask });
const EMPTY = new Array(9).fill(0);
const TRY: Cage[] = [
  { cells: [0, 4], op: "-", target: 2 },
  { cells: [1, 2], op: "+", target: 5 },
  { cells: [3, 7], op: "x", target: 8 },
  { cells: [5, 6], op: "-", target: 3 },
  { cells: [8, 12], op: "+", target: 6 },
  { cells: [9, 13], op: "-", target: 2 },
  { cells: [10, 11], op: "/", target: 2 },
  { cells: [14, 15], op: "+", target: 7 },
];

export const lessons: Lesson[] = [
  {
    key: "kenken-cages",
    title: "Cages that give a number away",
    levels: [1, 2, 3, 4, 5],
    steps: [
      { board: small(EMPTY, 8), highlight: [8], say: "A cage of one square shows its number. Tap what goes here.", tap: { value: 2 } },
      { board: small(EMPTY, null), highlight: [0, 1], say: "3+ over two squares: only 1 and 2 add to 3. Which goes where is still open.", tap: null },
      { board: small([0, 0, 0, 0, 0, 0, 0, 0, 2], 6), highlight: [3, 6], say: "This 5+ pair is 2 and 3. Its row already has a 2, so this square is 3.", tap: { value: 3 } },
      { board: small([1, 0, 0, 0, 0, 0, 3, 0, 2], 3), highlight: [0, 3, 6], say: "Each column holds 1, 2 and 3 once. This column has 1 and 3, so the last square is 2.", tap: { value: 2 } },
    ],
    tryIt: { board: { n: 4, cages: TRY, grid: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], ask: 5 }, answer: { value: 4 }, hints: ["3- over two squares: only 1 and 4 are 3 apart.", "This column already has a 1."] },
  },
];
