import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Wait for the box to change, then click as fast as you can. Later levels add a choice of boxes and a stop signal.",
  steps: [
    "Simple: one box. Click when it turns green.",
    "Choice: two or four boxes. Click the one that turns green.",
    "Stop signal: click on green, hold still on red.",
    "Clicking before the change counts as wrong, and so does a click under 100 ms: that is a guess, not a reaction.",
    "Score: the share of right rounds, with up to half the score for speed (your median time).",
  ],
  examples: [
    {
      question: "Simple round. The box turns green after 2 seconds. You click 280 ms later.",
      answer: "Right, and fast.",
      why: "Full speed marks at 250 ms; 280 ms is close, so nearly full marks.",
    },
    {
      question: "Stop-signal round. The box turns red.",
      answer: "Do nothing.",
      why: "Red means stop. Holding still is the right answer, and it counts as a right round.",
    },
  ],
};
