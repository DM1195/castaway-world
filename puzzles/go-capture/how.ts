import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Small Go positions. You play Black. Find the move that captures.",
  steps: [
    "Stones of one colour that touch along the lines form a group. The empty points next to a group are its liberties.",
    "A group with no liberties is captured and taken off the board.",
    "Atari: a group with one liberty left. Play that point to capture it.",
    "You may not play where your stone would have no liberties, unless the move captures.",
    "Ko: you may not take back a single stone at once if it repeats the position.",
    "Levels 1 and 2: take as many stones as you can with one move. Levels 3 to 5: the marked stones have two liberties. Find the one move that captures them next turn, whatever White replies.",
  ],
  examples: [
    { question: "A white stone on D4. Black stones on C4, E4 and D5.", answer: "D3", why: "D3 is its last liberty. Black there captures it.", show: { board: { task: "most", black: [23, 25, 17], white: [24], target: null }, answer: { point: 31 } } },
    { question: "Two white stones on D4 and D5. Black stones on C3, C4, C5, D2, E3, E4 and E5. The white stones' liberties are D3 and D6.", answer: "D6", why: "After D6 their only liberty is D3, and White cannot play there: the stone would have no liberties. So Black takes both at D3 next move. Black D3 first would let White run out through D6.", show: { board: { task: "capture", black: [30, 23, 16, 38, 32, 25, 18], white: [24, 17], target: [17, 24] }, answer: { point: 10 } } },
  ],
};
