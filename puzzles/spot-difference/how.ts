import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Two pictures that differ in a few places. Mark each difference on the right picture, fast.",
  steps: [
    "A difference is a shape that changed colour, changed shape, disappeared or appeared.",
    "The puzzle says how many there are.",
    "Scan in strips: one row at a time, left picture then right.",
    "Score: differences found minus wrong marks, then less for time past the level's target (down to half).",
  ],
  examples: [
    {
      question: "Row 2, column 3 is a navy circle on the left and a red circle on the right.",
      answer: "Mark row 2, column 3.",
      why: "Same shape, different colour: that is a difference.",
      show: { board: { cols: 3, rows: 2, left: [{ shape: 1, color: 1 }, null, { shape: 2, color: 2 }, { shape: 3, color: 4 }, null, { shape: 0, color: 0 }], right: [{ shape: 1, color: 1 }, null, { shape: 2, color: 2 }, { shape: 3, color: 4 }, null, { shape: 0, color: 3 }] }, answer: { cells: [5] } },
    },
    {
      question: "Row 1, column 2 is empty on the left and has a triangle on the right.",
      answer: "Mark it.",
      why: "Something that appeared counts, just like something that disappeared.",
      show: { board: { cols: 3, rows: 2, left: [{ shape: 0, color: 2 }, null, { shape: 1, color: 5 }, null, { shape: 3, color: 1 }, { shape: 2, color: 0 }], right: [{ shape: 0, color: 2 }, { shape: 2, color: 3 }, { shape: 1, color: 5 }, null, { shape: 3, color: 1 }, { shape: 2, color: 0 }] }, answer: { cells: [1] } },
    },
  ],
};
