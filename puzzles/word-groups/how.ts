import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Sort 16 words into four groups of four. Each group shares one link.",
  steps: [
    "Tap four words, then Make a group. Undo puts a group back.",
    "Some words seem to fit two groups. That is the trap: a group that already has four does not need them.",
    "Links can be meaning (trees), sound (sounds like a letter) or form (a word plus ball).",
    "Check all four groups at once. Each right group scores a quarter.",
  ],
  examples: [
    { question: "Two groups of two: oak, ash, rose, tulip.", answer: "Trees: oak, ash. Flowers: rose, tulip.", why: "Each word fits one group only." },
    { question: "Two groups of two: piano, drum, lock, map. One group is instruments.", answer: "Instruments: piano, drum. Have keys: lock, map.", why: "A piano has keys too, but the keys group needs both lock and map, and a drum has no keys." },
  ],
};
