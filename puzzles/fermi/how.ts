import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Estimate a real number you do not know, from numbers you do. You get 2 minutes.",
  steps: [
    "Break the question into pieces you can guess: how many, how often, how big.",
    "Multiply the pieces. Round freely; being within 1.5x counts as right.",
    "Full marks within 10% of the answer. Zero at 3x or more.",
    "Type shorthand if you like: 2.5k, 3m, 1.2b.",
  ],
  examples: [
    { question: "How many minutes are in a year?", answer: "525,600", why: "60 minutes x 24 hours x 365 days. Every piece is known, so this one is exact." },
    { question: "How many times does a heart beat in a day?", answer: "About 100,000", why: "Guess about 70 beats a minute. 70 x 60 x 24 is about 100,000. A guess like this is an estimate, which is the point." },
  ],
};
