import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Find the unstated belief an argument needs. If it were false, the argument would fall apart.",
  steps: [
    "Find the conclusion and the evidence.",
    "Look for the gap between them: what has to be true for the evidence to lead to the conclusion?",
    "Test an option by imagining it is false. If the argument breaks, that option is the assumption.",
    "Wrong options are often things that would help the argument but that it does not need.",
  ],
  examples: [
    { question: "Our shop is busy at lunch, so we should hire a second cashier for lunch.", answer: "Customers wait or leave because there is one cashier.", why: "If one cashier keeps up, a second adds cost and nothing else. The argument needs the line to be a problem." },
    { question: "This phone has the best camera, so it will sell the most.", answer: "Buyers choose phones mainly on the camera.", why: "If buyers choose on price or battery, the best camera does not decide sales." },
  ],
};
