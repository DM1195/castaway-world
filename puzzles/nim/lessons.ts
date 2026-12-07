import type { Lesson } from "../_engine/kit";

// Lessons for when the owner keeps missing Nim (engine/puzzles.ts `stuck`). The order follows how Nim is usually
// taught to beginners (one heap, equal heaps and copying, pairs, blocks of powers of two, then the last-loses rule);
// the words are ours. Every tap and try has exactly one winning move (tests/lessons.test.ts).
const nb = (heaps: number[], misere = false) => ({ heaps, misere });

export const lessons: Lesson[] = [
  {
    key: "nim-two-heaps",
    title: "Two heaps",
    levels: [1],
    steps: [
      { board: nb([3]), highlight: [{ heap: 0, from: 0, count: 3 }], say: "Take the last counter and you win. With one heap, take them all.", tap: { heap: 0, take: 3 } },
      { board: nb([2, 2]), highlight: [{ heap: 0, from: 0, count: 2 }, { heap: 1, from: 0, count: 2 }], say: "Two equal heaps. Whatever they take from one, you take the same from the other. They run out first.", tap: null },
      { board: nb([2, 2]), highlight: null, say: "If you have to move here, every move makes the heaps unequal, and they copy you. Equal heaps lose for the player to move.", tap: null },
      { board: nb([3, 5]), highlight: [{ heap: 1, from: 3, count: 2 }], say: "So make them equal. Take the 2 extra counters from the bigger heap.", tap: { heap: 1, take: 2 } },
    ],
    tryIt: { board: nb([4, 7]), answer: { heap: 1, take: 3 }, hints: ["Which heap is bigger?", "Make the heaps equal."] },
  },
  {
    key: "nim-blocks",
    title: "Blocks and twins",
    levels: [2, 3, 4],
    steps: [
      { board: nb([1, 2, 3]), highlight: [{ heap: 0, block: 1 }, { heap: 2, block: 1 }, { heap: 1, block: 2 }, { heap: 2, block: 2 }], say: "Split every heap into blocks of 8, 4, 2 and 1. Here every block has a twin: two 2s and two 1s.", tap: null },
      { board: nb([1, 2, 3]), highlight: null, say: "Twins work like two equal heaps: whatever they break, you mend. When every block has a twin, the player to move loses.", tap: null },
      { board: nb([2, 3, 4]), highlight: [{ heap: 2, block: 4 }, { heap: 1, block: 1 }], say: "Here the 4 and a 1 have no twin. Your move has to fix both.", tap: null },
      { board: nb([2, 3, 4]), highlight: [{ heap: 2, from: 1, count: 3 }], say: "Change the heap that holds the biggest lonely block. The 4 becomes a 1: take 3.", tap: { heap: 2, take: 3 } },
      { board: nb([6, 9, 12]), highlight: [{ heap: 0, from: 5, count: 1 }], say: "Bigger heaps, same idea. The lonely blocks are a 2 and a 1. The 6 holds the 2: swap its 2 for a 1, so 6 becomes 5. Take 1.", tap: { heap: 0, take: 1 } },
    ],
    tryIt: { board: nb([3, 4, 5, 8]), answer: { heap: 3, take: 6 }, hints: ["Count each block size: how many 8s, 4s, 2s and 1s?", "The 8 and a 2 have no twin. The heap with the 8 has to become a 2."] },
  },
  {
    key: "nim-last-loses",
    title: "When the last counter loses",
    levels: [5],
    steps: [
      { board: nb([3], true), highlight: [{ heap: 0, from: 1, count: 2 }], say: "Now whoever takes the last counter loses. With one heap, leave exactly one.", tap: { heap: 0, take: 2 } },
      { board: nb([1, 1, 1], true), highlight: [{ heap: 0, from: 0 }, { heap: 1, from: 0 }, { heap: 2, from: 0 }], say: "Only heaps of 1 left: an odd number of them loses for the player to move. You take one, they take one, you take the last.", tap: null },
      { board: nb([2, 2], true), highlight: null, say: "Until the very end, play exactly as before: keep every block twinned.", tap: null },
      { board: nb([1, 1, 1, 4], true), highlight: [{ heap: 3, from: 0, count: 4 }], say: "Normal Nim would cut the 4 to a 1, but that leaves four heaps of 1. When your move leaves only 1s, leave an odd number: take all 4.", tap: { heap: 3, take: 4 } },
    ],
    tryIt: { board: nb([1, 1, 5], true), answer: { heap: 2, take: 4 }, hints: ["Your move can leave only heaps of 1.", "Leave three of them, not two."] },
  },
];
