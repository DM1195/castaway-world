import type { How } from "../_engine/kit";

export const how: How = {
  summary: "A board with one gap, and four pieces. Exactly one piece fills the gap. You may turn it or flip it over.",
  steps: [
    "Count the squares first: every piece has as many as the gap, so look at shape, not size.",
    "Find the gap's most unusual part, like a single square sticking out, and look for it on each piece.",
    "Turn the piece in your head until that part lines up, then check the rest. If it is backwards, flip it.",
    "Levels 1 and 2 never need a flip. From level 3 on, the right piece may be shown flipped.",
  ],
  examples: [
    {
      question: "The gap is a straight line of four squares.",
      answer: "The straight piece.",
      why: "Turned to stand upright or lying flat, it is still four in a row. An L or a square block cannot make a line.",
      show: { board: { w: 6, h: 3, gap: [[1, 1], [2, 1], [3, 1], [4, 1]], options: [[[0, 0], [0, 1], [0, 2], [1, 2]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [1, 0], [2, 0], [1, 1]]] }, answer: { pick: 2 } },
    },
    {
      question: "The gap is an L, and one piece is a backwards L.",
      answer: "The backwards L fits.",
      why: "Flip it over and it becomes the L. Flipping is allowed here.",
      show: { board: { w: 4, h: 5, gap: [[1, 1], [1, 2], [1, 3], [2, 3]], options: [[[0, 0], [1, 0], [0, 1], [1, 1]], [[1, 0], [1, 1], [1, 2], [0, 2]], [[0, 0], [0, 1], [0, 2], [0, 3]], [[1, 0], [2, 0], [0, 1], [1, 1]]] }, answer: { pick: 1 } },
    },
  ],
};
