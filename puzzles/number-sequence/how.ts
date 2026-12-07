import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Six numbers follow one rule. Find the rule and type the next number.",
  steps: [
    "Look at the gaps between neighbours first.",
    "The rules used: add the same number; multiply by the same number; gaps that grow by the same amount; each term the sum of the two before; two sequences taking turns; multiply then add the same number; cubes plus a number.",
    "Each puzzle is checked against all of these rules, so only one next number fits.",
    "Answers are whole numbers, and can be negative.",
  ],
  examples: [
    { question: "2, 5, 8, 11, 14, 17, ?", answer: "20", why: "Each term adds 3. 17 + 3 = 20." },
    { question: "1, 2, 4, 7, 11, 16, ?", answer: "22", why: "The gaps are 1, 2, 3, 4, 5: they grow by 1. The next gap is 6, and 16 + 6 = 22." },
    { question: "3, 7, 15, 31, 63, 127, ?", answer: "255", why: "Each term is the one before times 2, plus 1. 127 x 2 + 1 = 255." },
  ],
};
