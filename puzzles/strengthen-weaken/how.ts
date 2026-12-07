import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Pick the new fact that helps or hurts an argument the most. Read the question: some ask you to strengthen, some to weaken.",
  steps: [
    "Find the conclusion and what it rests on.",
    "To weaken, look for another cause, a skewed sample or a missing comparison.",
    "To strengthen, look for a fact that rules out another cause or adds a fair comparison.",
    "Treat every option as true, even if it sounds unlikely. Ask only how much it changes the argument.",
  ],
  examples: [
    { question: "Since the town painted bike lanes, cycling doubled, so the lanes worked. What weakens this?", answer: "Bus fares tripled the same month.", why: "A fare rise could push people onto bikes with no help from the lanes." },
    { question: "Students who take notes by hand remember more, so hand notes help memory. What strengthens this?", answer: "Students told at random to write by hand remembered more than those told to type.", why: "Random assignment rules out that strong students simply prefer pens." },
  ],
};
