import type { How } from "../_engine/kit";

export const how: How = {
  summary: "List as many different uses as you can for an everyday object. The daily sync scores your list tomorrow.",
  steps: [
    "One use per line. The object's normal use does not count.",
    "Think about what it is made of, its shape, its weight and its parts.",
    "Aim for 8 or more. For now your score counts your uses; tomorrow the daily sync replaces it with a score for how original and workable they are.",
    "You have 3 minutes.",
  ],
  examples: [
    { question: "Uses for a cork.", answer: "A fishing float, a pin board, a stamp carved with a knife.", why: "Each uses a property: it floats, it holds pins, it is soft enough to carve." },
    { question: "Uses for a spoon.", answer: "A plant label, a shoehorn.", why: "Workable and unusual scores well. Stirring soup is its normal use, so it scores nothing." },
  ],
};
