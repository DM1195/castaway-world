import type { How } from "../_engine/kit";

export const how: How = {
  summary: "One shape, four options. Exactly one is the same shape, only turned. The others are mirror images or have a square moved.",
  steps: [
    "Turned means rotated flat on the table, like turning a card. Flipping it over does not count.",
    "Pick one feature, like a long arm or a corner square, and find where it went in each option.",
    "Then check that the rest follows in the same direction. A mirror image has the same parts the other way round.",
    "Count squares as a last check: every option has the same number.",
  ],
  examples: [
    {
      question: "An L shape: three squares down, one to the right at the bottom.",
      answer: "The option with three squares across and one going down at the left end.",
      why: "That is the L turned 90 degrees clockwise. Three across with one going down at the right end would be its mirror image.",
      show: { board: { shape: [[0, 0], [0, 1], [0, 2], [1, 2]], options: [[[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [1, 0], [2, 0], [0, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[1, 0], [1, 1], [1, 2], [0, 2]]] }, answer: { pick: 1 } },
    },
    {
      question: "An option looks right but its short arm points the other way.",
      answer: "Not that one. Pick the option that is only turned.",
      why: "That is the mirror image. Only flipping it over would make it match, and flipping is not allowed.",
      show: { board: { shape: [[0, 0], [0, 1], [0, 2], [1, 2]], options: [[[0, 0], [1, 0], [1, 1], [1, 2]], [[1, 0], [1, 1], [1, 2], [0, 2]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]]] }, answer: { pick: 0 } },
    },
  ],
};
