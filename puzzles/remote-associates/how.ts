import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Three words, one link: find the word that goes with each of them.",
  steps: [
    "The link makes a common word or phrase with each cue, before or after it.",
    "Try the link after each cue, then before it.",
    "Answer with one word. Case and spaces do not matter.",
    "You have one minute.",
  ],
  examples: [
    { question: "tooth · hair · paint", answer: "brush", why: "Toothbrush, hairbrush, paintbrush." },
    { question: "tea · flower · coffee", answer: "pot", why: "Teapot, flowerpot, coffee pot. The link can make two words instead of one." },
  ],
};
