import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Unscramble the letters into one common English word. Every puzzle has exactly one answer.",
  steps: [
    "Use every letter once.",
    "Look for common pairs and endings: TH, CH, ING, ER, ED.",
    "Try the vowels in different places; most words alternate vowels and consonants.",
    "Faster answers score more: full marks up to the level's target time, down to half at 2 minutes.",
    "Stuck? Hint shows the first letter, then one more each time. Each hint takes 15 points off.",
  ],
  examples: [
    { question: "KCAJTE", answer: "JACKET", why: "CK sits together, and so does ET at the end." },
    { question: "WDNIOW", answer: "WINDOW", why: "Two Ws: try one at each end. ND sits together in the middle." },
    {
      question: "EILNST",
      answer: "Never a puzzle.",
      why: "LISTEN, SILENT, ENLIST and TINSEL all use these letters. Puzzles only use letters that make exactly one word.",
    },
  ],
};
