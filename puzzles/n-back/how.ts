import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Letters appear one at a time. Press Match when a letter is the same as the one N letters back.",
  steps: [
    "1-back: the same as the letter just before.",
    "2-back: the same as the letter two before. 3-back: three before.",
    "Each run has exactly 6 matches.",
    "Score: matches found minus false presses, out of 6. A missed match and a false press each cost one.",
    "Keep the last N letters in your head and update them with each new letter.",
  ],
  examples: [
    { question: "2-back: K, R, K", answer: "Match on the second K.", why: "It is the same as the letter two back." },
    { question: "2-back: M, M", answer: "No match.", why: "The second M is the same as one back, not two back." },
    { question: "1-back: T, B, B", answer: "Match on the second B.", why: "It is the same as the letter just before." },
  ],
};
