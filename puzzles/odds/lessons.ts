import type { Lesson } from "../_engine/kit";

// The lesson for when the owner keeps missing Odds (engine/puzzles.ts `stuck`): count every equally likely way, count
// the ones you want, divide. Each board carries its true chance, so every tap and the try can be checked to have
// exactly one right option (tests/lessons.test.ts).
const die = { text: "You roll one fair die. What is the chance of an even number?", options: [[1, 2], [1, 3], [1, 6]], num: 1, den: 2 };
const coins = { text: "You flip two fair coins. What is the chance both land heads?", options: [[1, 2], [1, 4], [1, 3]], num: 1, den: 4 };
const dice = { text: "You roll two fair dice. What is the chance at least one shows a six?", options: [[1, 3], [11, 36], [1, 6]], num: 11, den: 36 };

export const lessons: Lesson[] = [
  {
    key: "odds-count",
    title: "Count, then divide",
    levels: [1, 2, 3, 4, 5],
    steps: [
      { board: die, highlight: null, say: "Count every way it can land: 6 faces, all equally likely.", tap: null },
      { board: die, highlight: null, say: "Count the ones you want: 2, 4 and 6. Chance = wanted / all = 3/6. Tap it in lowest terms.", tap: { pick: 0 } },
      { board: coins, highlight: null, say: "Two flips: list every pair. HH, HT, TH, TT: four, all equally likely.", tap: null },
      { board: coins, highlight: null, say: "One of the four is HH. Tap the chance.", tap: { pick: 1 } },
      { board: dice, highlight: 1, say: "At least one: count the ways with no six, 5 x 5 = 25 of 36, and take them away. 36 - 25 = 11.", tap: null },
    ],
    tryIt: { board: { text: "You flip a fair coin three times. What is the chance of at least one tail?", options: [[1, 2], [3, 4], [7, 8], [1, 8]], num: 7, den: 8 }, answer: { pick: 2 }, hints: ["Count every way: 2 x 2 x 2 = 8.", "Only HHH has no tail."] },
  },
];
