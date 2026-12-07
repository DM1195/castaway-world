import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Fill the grid so every row and column holds each number once. Each outlined cage must make its number with its sign.",
  steps: [
    "A cage marked 7+ adds up to 7. 12x multiplies to 12.",
    "A two-square cage marked 3- has two numbers 3 apart. 2/ means one is twice the other.",
    "A cage with only a number is that number.",
    "Numbers may repeat inside a cage when they are in different rows and columns.",
    "Stuck? Hint fills one square, and each hint takes 15 points off.",
  ],
  examples: [
    { question: "A two-square cage marked 3- in a 4x4 grid.", answer: "1 and 4", why: "Only 1 and 4 are 3 apart among 1 to 4.", show: { board: { n: 4, cages: [{ cells: [0, 1], op: "-", target: 3 }, { cells: [2, 6], op: "+", target: 7 }, { cells: [3, 7], op: "+", target: 3 }, { cells: [4, 5], op: "+", target: 5 }, { cells: [8, 12], op: "+", target: 7 }, { cells: [9, 13], op: "-", target: 1 }, { cells: [10, 11], op: "/", target: 4 }, { cells: [14, 15], op: "x", target: 6 }] }, answer: { grid: [[1, 4, 3, 2], [2, 3, 4, 1], [3, 2, 1, 4], [4, 1, 2, 3]] } } },
    { question: "A three-square cage marked 6x in a 3x3 grid.", answer: "1, 2 and 3", why: "1 x 2 x 3 = 6. No other three numbers from 1 to 3 multiply to 6, even with repeats.", show: { board: { n: 3, cages: [{ cells: [0, 3], op: "+", target: 3 }, { cells: [1, 2, 5], op: "x", target: 6 }, { cells: [4, 7], op: "+", target: 4 }, { cells: [6], op: "=", target: 3 }, { cells: [8], op: "=", target: 2 }] }, answer: { grid: [[1, 2, 3], [2, 3, 1], [3, 1, 2]] } } },
  ],
};
