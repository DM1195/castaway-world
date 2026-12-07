import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Arithmetic in your head, against the clock. Five levels, from sums to growth over months.",
  steps: [
    "Answers count as right within 1% (or 0.1).",
    "Each level has a target time: 10, 15, 25, 40 and 60 seconds.",
    "A right answer at or under the target scores full marks. Slower right answers score down to half.",
    "Percent answers are typed as numbers: 25 for 25%.",
  ],
  examples: [
    { question: "What is 15% of 240?", answer: "36", why: "10% of 240 is 24. 5% is half of that, 12. 24 + 12 = 36." },
    { question: "You sell for $80 and it costs you $20. What is your gross margin?", answer: "75", why: "Margin is (price - cost) / price. (80 - 20) / 80 = 0.75, so 75%." },
  ],
};
