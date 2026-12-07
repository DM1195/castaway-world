import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Match every person to one value of each trait. Every clue is true, and exactly one answer fits them all.",
  steps: [
    "Each value belongs to exactly one person.",
    "Start with clues that say who does NOT have something and cross those out.",
    "When only one value is left for a person, it is theirs, and nobody else can have it.",
    "\"Or, but not both\" clues: if one half is false, the other half is true.",
    "House clues: \"next door\" means the house numbers differ by 1. \"Lower-numbered\" means anywhere to the left.",
    "Stuck? Hint fills one box, and each hint takes 15 points off.",
  ],
  examples: [
    { question: "Ana and Ben. One drinks tea, one coffee. Clue: Ben does not have tea.", answer: "Ben: coffee. Ana: tea.", why: "Ben cannot have tea, so he has the only drink left, coffee. Tea goes to Ana.", show: { board: { people: ["Ana", "Ben"], attributes: [{ name: "Drink", values: ["tea", "coffee"] }], clues: ["Ben does not have tea (drink)."] }, answer: { grid: [[0, 1]] } } },
    {
      question: "Houses 1, 2 and 3. Ana lives in house 1, Ben has the cat, Chloe has the fish. Clue: the person with the cat lives next door to the person in house 1.",
      answer: "The cat is in house 2.",
      why: "Only house 2 is next door to house 1.",
      show: {
        board: { people: ["Ana", "Ben", "Chloe"], attributes: [{ name: "House", values: ["1", "2", "3"] }, { name: "Pet", values: ["cat", "dog", "fish"] }], clues: ["Ana lives in house 1.", "Ben has cat (pet).", "Chloe has fish (pet).", "The person with cat lives next door to the person in house 1."] },
        answer: { grid: [[0, 1, 2], [1, 0, 2]] },
      },
    },
  ],
};
