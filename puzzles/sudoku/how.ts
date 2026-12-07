import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Fill the grid so every row, column and box holds each number once. Every puzzle has exactly one solution.",
  steps: [
    "Levels: 4x4, then 6x6, then 9x9 with fewer givens, then the diagonal variant.",
    "Look for a square where only one number fits: check its row, its column and its box.",
    "Or pick a number and a box: if only one square in the box can take it, it goes there.",
    "Diagonal variant: the two long diagonals also hold every number once.",
    "Stuck? Hint fills one square, and each hint takes 15 points off.",
  ],
  examples: [
    { question: "A 4x4 row reads 1, empty, 3, 4.", answer: "2", why: "A row holds 1 to 4 once. Only 2 is missing.", show: { board: { n: 4, boxW: 2, boxH: 2, diagonal: false, givens: [[1, 0, 3, 4], [3, 4, 1, 2], [2, 1, 4, 3], [4, 3, 2, 1]] }, answer: { grid: [[1, 2, 3, 4], [3, 4, 1, 2], [2, 1, 4, 3], [4, 3, 2, 1]] } } },
    { question: "A 4x4 box holds 2 and 4. One of its two empty squares is in a column that already has a 1.", answer: "That square is 3, the other is 1.", why: "The box needs 1 and 3. The 1 cannot go in a column that already has a 1, so the 3 goes there.", show: { board: { n: 4, boxW: 2, boxH: 2, diagonal: false, givens: [[2, 4, 1, 3], [0, 0, 2, 4], [3, 1, 4, 2], [4, 2, 3, 1]] }, answer: { grid: [[2, 4, 1, 3], [1, 3, 2, 4], [3, 1, 4, 2], [4, 2, 3, 1]] } } },
  ],
};
