import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Follow a scenario through its effects, and their effects. The daily sync scores your answer tomorrow.",
  steps: [
    "One effect per line, four words or more each.",
    "Start with the first thing that would change, then ask what that leads to, and what that leads to.",
    "For now 5 effects score full marks; tomorrow the daily sync replaces that with a score for depth and how plausible each step is.",
    "You have 5 minutes.",
  ],
  examples: [
    { question: "What if every bus were free?", answer: "More people ride buses. Buses get crowded at rush hour. Cities buy more buses. Fewer cars come downtown, so parking garages empty out.", why: "Each line follows from the one before, three steps past the first effect." },
    { question: "What if everyone worked from home?", answer: "Offices empty out. Lunch spots near offices lose customers.", why: "Two plausible steps. A third, such as offices turned into homes, would score higher." },
  ],
};
