import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Rows of symbols. For each row, say whether one of the target symbols is in it. Fast and right both count.",
  steps: [
    "Each symbol is three short strokes on a grid of dots.",
    "Look for a target's most unusual stroke first, then check the other two.",
    "From level 4 some symbols are lookalikes: one stroke moved. Check every stroke before you say yes.",
    "Score: the share of rows right, then less for time past the level's target (down to half). 90% of rows counts as right.",
  ],
  examples: [
    {
      question: "Target: a corner (a top stroke and two strokes down the left side). A row holds the same corner turned to the right.",
      answer: "No.",
      why: "Turned is not the same symbol. Only an exact match counts.",
      show: { board: { targets: [577], rows: [[21, 259, 448]] }, answer: { yes: [false] } },
    },
    {
      question: "Two targets. A row holds the second target in its third place.",
      answer: "Yes.",
      why: "Either target counts, in any place in the row.",
      show: { board: { targets: [577, 2058], rows: [[21, 448, 2058, 7]] }, answer: { yes: [true] } },
    },
  ],
};
