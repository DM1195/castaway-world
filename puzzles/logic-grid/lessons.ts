import type { Lesson } from "../_engine/kit";
import type { Clue } from "./index";

// The lesson for when the owner keeps missing logic grids (engine/puzzles.ts `stuck`): a yes fills its box and
// crosses out the rest, and the last box left is the answer. Each board carries its clues as data (`rules`), so every
// tap and the try can be checked to have exactly one right answer (tests/lessons.test.ts).
const is = (person: number, attr: number, value: number, yes: boolean): Clue => ({ kind: "is", person, attr, value, yes });
const PEOPLE = ["Ana", "Ben", "Cy"];
const DRINK = { name: "Drink", values: ["tea", "coffee", "juice"] };
const ONE = { people: PEOPLE, attributes: [DRINK], clues: ["Ana drinks tea."], rules: [is(0, 0, 0, true)] };
const TWO = { people: PEOPLE, attributes: [DRINK], clues: ["Ana drinks tea.", "Ben does not drink coffee."], rules: [is(0, 0, 0, true), is(1, 0, 1, false)] };

export const lessons: Lesson[] = [
  {
    key: "logic-grid-last-box",
    title: "Cross out, then the last box",
    levels: [1, 2, 3, 4, 5],
    steps: [
      { board: { ...ONE, ask: { attr: 0, person: 0 } }, highlight: null, say: "A yes clue fills its box. Tap what Ana drinks.", tap: { value: 0 } },
      { board: { ...ONE, ask: null }, highlight: [{ attr: 0, person: 1, value: 0 }, { attr: 0, person: 2, value: 0 }], say: "That yes crosses out the rest of the tea column: nobody else drinks tea.", tap: null },
      { board: { ...TWO, ask: { attr: 0, person: 1 } }, highlight: [{ attr: 0, person: 1, value: 0 }, { attr: 0, person: 1, value: 1 }], say: "Ben cannot have tea (Ana has it) or coffee (the clue). One box is left. Tap it.", tap: { value: 2 } },
      { board: { ...TWO, ask: null }, highlight: [{ attr: 0, person: 2, value: 1 }], say: "Cy gets what is left: coffee. When a row or a column has one box not crossed out, that box is the answer.", tap: null },
    ],
    tryIt: {
      board: {
        people: PEOPLE,
        attributes: [DRINK, { name: "Pet", values: ["cat", "dog", "fish"] }],
        clues: ["The tea drinker has the cat.", "Ben drinks coffee.", "Cy does not have the fish.", "Ana does not drink juice."],
        rules: [{ kind: "link", attrA: 0, valueA: 0, attrB: 1, valueB: 0, yes: true }, is(1, 0, 1, true), is(2, 1, 2, false), is(0, 0, 2, false)],
        ask: { attr: 1, person: 2 },
      },
      answer: { value: 1 },
      hints: ["Ben has coffee and Ana not juice, so Ana drinks tea.", "The tea drinker has the cat, and the clue rules out the fish for Cy."],
    },
  },
];
