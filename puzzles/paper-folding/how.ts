import type { How } from "../_engine/kit";

export const how: How = {
  summary: "A square sheet is folded one to three times, then punched. Pick how it looks opened out.",
  steps: [
    "Every fold doubles the layers, so every punch makes more holes: 2 after one fold, 4 after two, 8 after three.",
    "Unfold in reverse: the last fold opens first.",
    "Each fold line is a mirror. A hole near the line gets a twin near the line on the other side; a hole near the edge gets a twin near the other edge.",
    "Count the holes in each option first. That often rules out two.",
  ],
  examples: [
    {
      question: "Fold the left half over to the right. Punch one hole near the fold.",
      answer: "Two holes, side by side, one on each side of the middle line.",
      why: "The fold is a mirror: the hole goes through both layers, and the layer from the left opens back to the left.",
      show: { board: { folds: ["L"], punches: [28], options: [[28], [27, 28], [28, 36], [26, 29]] }, answer: { pick: 1 } },
    },
    {
      question: "Fold in half top to bottom, then left to right. Punch one hole in the corner where all the folds meet.",
      answer: "Four holes around the centre of the sheet.",
      why: "Two folds make four layers. The folded corner is the centre of the open sheet, so all four holes sit around the middle.",
      show: { board: { folds: ["T", "L"], punches: [36], options: [[28, 36], [26, 29, 34, 37], [27, 28, 35, 36], [35, 36]] }, answer: { pick: 2 } },
    },
  ],
};
