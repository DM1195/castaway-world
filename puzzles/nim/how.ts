import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Heaps of counters. Take any number from one heap. Whoever takes the last counter wins. Find the winning move.",
  steps: [
    "Two heaps: make them equal, then copy every move.",
    "More heaps: split each heap into blocks of 8, 4, 2 and 1. If every block size shows up an even number of times, the player to move loses.",
    "Your move: change one heap so every block size is even again. Pick the heap with the biggest block that has no twin.",
    "Level 5 flips the rule: whoever takes the last counter loses. Play the same until your move would leave only heaps of 1, then leave an odd number of them.",
    "Any winning move counts.",
    "The shortcut: the blocks are binary. XOR the heaps; a total of 0 means the player to move loses.",
  ],
  examples: [
    { question: "Heaps 3 and 5.", answer: "Take 2 from the 5.", why: "That leaves 3 and 3. Whatever they take from one heap, take the same from the other.", show: { board: { heaps: [3, 5], misere: false }, answer: { heap: 1, take: 2 } } },
    { question: "Heaps 2, 3 and 4.", answer: "Take 3 from the 4.", why: "As blocks: 2 | 2+1 | 4. The 4 and a 1 have no twin. Turning the 4 into a 1 twins every block.", show: { board: { heaps: [2, 3, 4], misere: false }, answer: { heap: 2, take: 3 } } },
  ],
};
