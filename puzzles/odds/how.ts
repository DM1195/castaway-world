import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Work out an exact chance: dice, coins, cards, draws and tests.",
  steps: [
    "Count the equally likely outcomes and the ones you want. Chance = wanted / all.",
    "And: multiply the chances when one does not change the other.",
    "At least one: 1 minus the chance of none.",
    "Without putting back: the next draw has one fewer to pick from.",
    "Type a fraction (3/28), a percent (10.7%) or a decimal (0.107). Within 3% of the exact answer counts as right.",
  ],
  examples: [
    { question: "You flip two fair coins. What is the chance of at least one head?", answer: "3/4", why: "No heads is 1/2 x 1/2 = 1/4, so at least one head is 1 - 1/4 = 3/4." },
    { question: "You draw 2 cards without putting the first back. What is the chance both are red?", answer: "25/102", why: "26/52 x 25/51 = 650/2,652 = 25/102, about 24.5%." },
  ],
};
