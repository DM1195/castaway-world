import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Cut a paragraph by 30% to 60% without losing its point.",
  steps: [
    "Delete words that repeat what another word says.",
    "Swap long phrases for short ones: \"in order to\" becomes \"to\".",
    "Keep every fact and the point of the paragraph.",
    "Tomorrow the daily sync scores meaning and clarity, when it runs.",
  ],
  examples: [
    {
      question: "We are writing to let you know that the meeting that was planned for Monday has now been moved to Tuesday instead.",
      answer: "The meeting planned for Monday has now moved to Tuesday.",
      why: "From 22 words to 10, a 55% cut, and every fact is still there. Cutting to 7 words would be a 68% cut: past 60% it scores 0.2.",
    },
  ],
};
