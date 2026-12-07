import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Get from one word to another by changing one letter at a time. Every step must be a real word.",
  steps: [
    "Change exactly one letter per step. Do not move letters around.",
    "The puzzle tells you how many steps the shortest ladder takes; the boxes match it.",
    "Work from both ends: what words are one letter from the end word?",
    "Words come from the 12dicts list: common English words, no names or abbreviations.",
    "Stuck? Hint gives the next word, and each hint takes 15 points off.",
  ],
  examples: [
    { question: "CAT to DOG in 3 steps.", answer: "CAT > COT > COG > DOG", why: "Each step changes one letter, and COT and COG are words." },
    {
      question: "COLD to WARM in 4 steps.",
      answer: "COLD > CORD > WORD > WARD > WARM",
      why: "Change the L, then the C, then the O, then the D: one letter each time.",
    },
  ],
};
