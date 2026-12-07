import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Cards lie face down in pairs. Turn two at a time and find every pair in as few turns as you can.",
  steps: [
    "A turn is two cards. A pair stays face up; a miss turns back over after a second.",
    "Full marks at 2 turns per pair or fewer. Zero at 3 turns per pair.",
    "Turn a new card first. If its letter is one you have seen, go straight to that card.",
    "Say the letter and its place to yourself: \"K, top left\".",
  ],
  examples: [
    { question: "You turn over a G. Three turns ago you saw a G in the bottom row, second from the left.", answer: "Turn over that card.", why: "You know where its partner is, so the turn is a sure pair.", show: { board: { cols: 3, cards: ["K", "A", "G", "A", "G", "K"] }, answer: { flips: [4, 0, 5, 0, 1, 3, 2, 4] } } },
  ],
};
