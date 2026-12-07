import type { Lesson } from "../_engine/kit";

// Lessons for when the owner keeps missing Go capture (engine/puzzles.ts `stuck`). The order follows how capturing
// is usually taught (liberties, groups, atari, illegal points, choosing the bigger capture, then atari from the side
// where White's escape is a dead end, which is what levels 3 to 5 ask); the words are ours. Every tap and try has
// exactly one right point (tests/lessons.test.ts). The tries are generator positions, kept here as fixed data.
const at = (c: string) => "ABCDEFG".indexOf(c[0]) + (7 - Number(c.slice(1))) * 7;
const pts = (list: string) => (list ? list.split(",").map(at) : []);
const most = (black: string, white: string) => ({ task: "most" as const, black: pts(black), white: pts(white), target: null });
const capture = (black: string, white: string, target: string) => ({ task: "capture" as const, black: pts(black), white: pts(white), target: pts(target) });
const tap = (c: string) => ({ point: at(c) });
const SURROUND = "C3,C4,C5,D2,E3,E4,E5";

export const lessons: Lesson[] = [
  {
    key: "go-one-stone",
    title: "Liberties and capture",
    levels: [1],
    steps: [
      { board: most("", "D4"), highlight: pts("C4,E4,D3,D5"), say: "A stone breathes through the empty points next to it, along the lines. These four are its liberties.", tap: null },
      { board: most("", "A1,A4"), highlight: pts("A2,B1,A3,A5,B4"), say: "On the edge a stone has 3 liberties, in the corner only 2.", tap: null },
      { board: most("", "D4,D5"), highlight: pts("C4,C5,E4,E5,D3,D6"), say: "Stones that touch along a line are one group and share their liberties. Diagonals do not join.", tap: null },
      { board: most("C4,E4,D5", "D4"), highlight: pts("D3"), say: "One liberty left: that is atari. Fill it and the stone is captured.", tap: tap("D3") },
      { board: most("C4,C5,E4,E5,D6", "D4,D5"), highlight: pts("D3"), say: "A group goes the same way: fill its last liberty and every stone in it comes off.", tap: tap("D3") },
    ],
    tryIt: { board: most("A6,C6,D6,E6,B4,F4,E3,A2,C2,G1", "C7,G7,F6,F5,G5,A3,C3,A1"), answer: tap("B1"), hints: ["Find a white stone with only one liberty.", "Look along the bottom edge."] },
  },
  {
    key: "go-biggest",
    title: "The biggest capture",
    levels: [2],
    steps: [
      { board: most("", "A2,B1"), highlight: pts("A1"), say: "You cannot play where your stone would have no liberties. A black stone on A1 would be smothered.", tap: null },
      { board: most("A3,B2", "A2,B1"), highlight: pts("A1"), say: "Unless it captures first: A1 takes A2, and then your stone has room to breathe.", tap: tap("A1") },
      { board: most("B3,B4,D3,E4,D5,C5,F7", "C3,C4,D4,G7"), highlight: pts("C3,C4,D4,G7"), say: "Two captures on offer: one stone at the top, three in the middle. Count before you tap.", tap: tap("C2") },
    ],
    tryIt: { board: most("A7,B7,B6,C4,A3,C3,D3,D2,B1,F1", "A6,E6,E5,F5,G4,A2,C2,A1,E1"), answer: tap("B2"), hints: ["Find every white group in atari.", "Count the stones in each, and pick the bigger."] },
  },
  {
    key: "go-whatever-white-does",
    title: "Capture whatever White does",
    levels: [3, 4, 5],
    steps: [
      { board: capture(SURROUND, "D4,D5", "D4,D5"), highlight: pts("D3,D6"), say: "The marked stones have two liberties. Take one away, and White will try to run out through the other.", tap: null },
      { board: capture(`${SURROUND},D3`, "D4,D5,D6", "D4,D5"), highlight: pts("C6,E6,D7"), say: "Atari from below, and White escapes upward into open space: three new liberties.", tap: null },
      { board: capture(SURROUND, "D4,D5", "D4,D5"), highlight: pts("D3"), say: "So atari from above. White's only way out is D3, a dead end: a stone there would have no liberties, so White cannot even play it.", tap: tap("D6") },
      { board: capture("A7,G7,G6,F5,G5,B4,C4,E4,C3,A2,F1,G1", "C7,D7,A6,C6,A5,A3,C2,E2", "A3"), highlight: pts("A4,B3"), say: "Push toward the edge or your own stones. Black A4: if White runs to B3, the group still has one liberty left, B2.", tap: tap("A4") },
    ],
    tryIt: { board: capture("G7,A6,F6,G6,B5,C5,E5,A4,F4,F2,B1,C1,D1", "C7,F7,B6,C6,D6,G4,A3,F3,D2,G2,A1", "A3"), answer: tap("B3"), hints: ["Which two points are the marked stone's liberties?", "For each, imagine White on the other one. Count White's liberties there.", "Pick the side where White ends with one liberty or none."] },
  },
];
