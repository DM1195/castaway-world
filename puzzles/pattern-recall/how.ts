import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Some squares light up for a moment. Then pick the same squares from memory.",
  steps: [
    "Press Show me when you are ready. The squares stay lit for 1.5 to 2 seconds.",
    "Then pick exactly as many squares as were lit.",
    "Score: the share of lit squares you found.",
    "See the lit squares as one shape or a few small groups. Shapes are easier to hold than single squares.",
  ],
  examples: [
    { question: "A 3x3 grid. The top-left, centre and bottom-right squares light up.", answer: "Pick the diagonal.", why: "Three squares become one line: the diagonal from top left to bottom right.", show: { board: { size: 3, cells: [0, 4, 8], ms: 2000 }, answer: { cells: [0, 4, 8] } } },
    { question: "A 4x4 grid. Five squares light up: an L of four and one on its own.", answer: "Pick the L, then the one on its own.", why: "Two chunks are easier to remember than five squares.", show: { board: { size: 4, cells: [0, 4, 8, 9, 15], ms: 2000 }, answer: { cells: [0, 4, 8, 9, 15] } } },
  ],
};
