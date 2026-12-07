import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Two kinds of planning puzzle. Put people in line from clues, or get everything across a river without leaving the wrong pair alone.",
  steps: [
    "Line puzzles: every clue is true, and exactly one order fits them all.",
    "\"Somewhere ahead\" means anywhere closer to the front. \"Directly ahead\" means right in front.",
    "Start with clues that fix a place, then chain the \"directly ahead\" clues together.",
    "River puzzles: the boat needs you in it, and it holds only what the rules say.",
    "Never leave a forbidden pair on a bank without you. Bringing something back is allowed, and often the trick.",
    "Any way across counts as solved. Full marks for the fewest trips.",
  ],
  examples: [
    { question: "Ana is somewhere ahead of Ben. Ben is directly ahead of Chloe. Who is first?", answer: "Ana, then Ben, then Chloe.", why: "Ben comes right before Chloe, and Ana is ahead of Ben, so Ana must be first." },
    { question: "Wolf, goat and cabbage. The wolf and the goat cannot be left together, and neither can the goat and the cabbage. The boat holds you and one thing.", answer: "Goat over, back alone, wolf over, goat back, cabbage over, back alone, goat over: 7 trips.", why: "The goat is the problem, so it crosses first. Bringing it back once lets the wolf and the cabbage wait together safely." },
  ],
};
