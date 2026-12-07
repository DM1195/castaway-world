import type { How } from "../_engine/kit";

export const how: How = {
  summary: "A number or chart is true but tells the wrong story. Find the trick.",
  steps: [
    "Check where the value axis starts. An axis that does not start at zero makes small changes look huge.",
    "Check the gaps between the x labels, and whether the time window was picked to look good.",
    "Ask what a number is out of: totals against rates, percent against percentage points.",
    "Ask who was counted: a picked sample, or only the survivors.",
    "An average can hide one huge value. Compare it with the median.",
  ],
  examples: [
    { question: "Sales went from 98 to 102, drawn on an axis from 95 to 105.", answer: "The cut axis makes a 4% rise look like a jump of several times.", why: "Drawn from zero, the two bars would look almost equal." },
    { question: "A drug cut a risk from 2 in 1,000 to 1 in 1,000. Risk halved!", answer: "The change is 1 person in 1,000.", why: "Halved is true, but only 1 person in 1,000 is helped." },
  ],
};
