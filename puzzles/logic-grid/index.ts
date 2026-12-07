import { z } from "zod";
import { AnswerError, clock, rng, shuffle, type PuzzleType } from "../_engine/kit";
import { how } from "./how";
import { lessons } from "./lessons";

// A generated logic grid: people, attributes, clues. The generator adds clues until the solver proves exactly one
// solution, then drops every clue the solution does not need.

const NAMES = ["Ana", "Ben", "Chloe", "Dev", "Emi"];
const ATTRIBUTES = [
  { name: "Drink", values: ["tea", "coffee", "juice", "water", "cocoa"] },
  { name: "Pet", values: ["cat", "dog", "fish", "bird", "rabbit"] },
  { name: "City", values: ["Lima", "Oslo", "Pune", "Rome", "Kyoto"] },
  { name: "Job", values: ["baker", "pilot", "nurse", "chef", "judge"] },
];
// Levels 4 and 5 add houses in a row as attribute 0. Its values keep their order: value i is house i + 1.
const HOUSE = { name: "House", values: ["1", "2", "3", "4", "5"] };
// People and attributes per difficulty (the house counts as an attribute).
const SIZES: Record<number, { people: number; attributes: number }> = { 1: { people: 3, attributes: 2 }, 2: { people: 3, attributes: 3 }, 3: { people: 4, attributes: 3 }, 4: { people: 4, attributes: 4 }, 5: { people: 5, attributes: 4 } };
// Clue kinds per difficulty. "is" is split into the true and false clues it may use.
const KINDS: Record<number, { isTrue: boolean; isFalse: boolean; either: boolean; house: boolean }> = {
  1: { isTrue: true, isFalse: true, either: false, house: false },
  2: { isTrue: true, isFalse: true, either: false, house: false },
  3: { isTrue: false, isFalse: true, either: true, house: false },
  4: { isTrue: false, isFalse: true, either: true, house: true },
  5: { isTrue: false, isFalse: false, either: true, house: true },
};

// grid[attribute][person] = value index.
export type Grid = number[][];
export type Clue =
  | { kind: "is"; person: number; attr: number; value: number; yes: boolean }
  | { kind: "link"; attrA: number; valueA: number; attrB: number; valueB: number; yes: boolean }
  | { kind: "either"; person: number; a: { attr: number; value: number }; b: { attr: number; value: number } } // exactly one is true
  | { kind: "before"; attrA: number; valueA: number; attrB: number; valueB: number; house: number } // A's house number is lower
  | { kind: "nextTo"; attrA: number; valueA: number; attrB: number; valueB: number; house: number }; // house numbers differ by 1

// A clue as a check over the attributes assigned so far. `grid[attr][person]` is a value; `at[attr][value]` is the
// person who has it.
type Check = (grid: Grid, at: Grid) => boolean;

function compile(c: Clue): Check {
  switch (c.kind) {
    case "is":
      return (g) => (g[c.attr][c.person] === c.value) === c.yes;
    case "either":
      return (g) => (g[c.a.attr][c.person] === c.a.value) !== (g[c.b.attr][c.person] === c.b.value);
    case "link":
      return (g, at) => (g[c.attrB][at[c.attrA][c.valueA]] === c.valueB) === c.yes;
    case "before":
      return (g, at) => g[c.house][at[c.attrA][c.valueA]] < g[c.house][at[c.attrB][c.valueB]];
    case "nextTo":
      return (g, at) => Math.abs(g[c.house][at[c.attrA][c.valueA]] - g[c.house][at[c.attrB][c.valueB]]) === 1;
  }
}

// The attributes a clue reads.
function attrsOf(c: Clue): number[] {
  if (c.kind === "is") return [c.attr];
  if (c.kind === "either") return [c.a.attr, c.b.attr];
  if (c.kind === "link") return [c.attrA, c.attrB];
  return [c.attrA, c.attrB, c.house];
}

// The order the search assigns attributes in, so wrong branches die early. Each next attribute completes the most
// clues; ties go to the one that brings the most half-read clues closer to complete (a clue counts 1 / the number of
// attributes it still waits for).
function searchOrder(attributes: number, clues: Clue[]): number[] {
  const reads = clues.map(attrsOf);
  const order: number[] = [];
  while (order.length < attributes) {
    let best = -1;
    let bestScore = [-1, -1];
    for (let a = 0; a < attributes; a++) {
      if (order.includes(a)) continue;
      let done = 0;
      let closer = 0;
      for (const r of reads) {
        if (!r.includes(a)) continue;
        const waiting = r.filter((x) => x !== a && !order.includes(x)).length;
        if (waiting === 0) done++;
        else closer += 1 / waiting;
      }
      if (done > bestScore[0] || (done === bestScore[0] && closer > bestScore[1])) {
        best = a;
        bestScore = [done, closer];
      }
    }
    order.push(best);
  }
  return order;
}

// Every way to give `n` people the values 0 to n - 1, each with its inverse (value -> person).
const PERMUTATIONS = new Map<number, { perm: number[]; inverse: number[] }[]>();
function permutations(n: number): { perm: number[]; inverse: number[] }[] {
  let list = PERMUTATIONS.get(n);
  if (!list) {
    const all = n === 1 ? [[0]] : permutations(n - 1).flatMap(({ perm }) => Array.from({ length: n }, (_, i) => [...perm.slice(0, i), n - 1, ...perm.slice(i)]));
    list = all.map((perm) => ({ perm, inverse: perm.map((_, value) => perm.indexOf(value)) }));
    PERMUTATIONS.set(n, list);
  }
  return list;
}

// How many grids satisfy every clue, stopping at `limit`.
export function countSolutions(people: number, attributes: number, clues: Clue[], limit = 2): number {
  const perms = permutations(people);
  const order = searchOrder(attributes, clues);
  const byDepth: Check[][] = Array.from({ length: attributes }, () => []);
  for (const c of clues) byDepth[Math.max(...attrsOf(c).map((a) => order.indexOf(a)))].push(compile(c));
  let found = 0;
  const grid: Grid = [];
  const at: Grid = [];
  const walk = (attr: number): void => {
    if (found >= limit) return;
    if (attr === attributes) {
      found++;
      return;
    }
    for (const { perm, inverse } of perms) {
      grid[order[attr]] = perm;
      at[order[attr]] = inverse;
      if (byDepth[attr].every((check) => check(grid, at))) walk(attr + 1);
      if (found >= limit) break;
    }
  };
  walk(0);
  return found;
}

type Attr = { name: string; values: string[] };

// "has tea (drink)", "does not have tea (drink)", "lives in house 2", "does not live in house 2".
function has(attrs: Attr[], attr: number, value: number, yes: boolean): string {
  const a = attrs[attr];
  if (a.name === "House") return `${yes ? "lives" : "does not live"} in house ${a.values[value]}`;
  return `${yes ? "has" : "does not have"} ${a.values[value]} (${a.name.toLowerCase()})`;
}

// "the person with tea", "the person in house 2".
function who(attrs: Attr[], attr: number, value: number): string {
  const a = attrs[attr];
  return a.name === "House" ? `the person in house ${a.values[value]}` : `the person with ${a.values[value]}`;
}

function describe(c: Clue, names: string[], attrs: Attr[]): string {
  if (c.kind === "is") return `${names[c.person]} ${has(attrs, c.attr, c.value, c.yes)}.`;
  if (c.kind === "either") return `${names[c.person]} ${has(attrs, c.a.attr, c.a.value, true)} or ${has(attrs, c.b.attr, c.b.value, true)}, but not both.`;
  const first = who(attrs, c.attrA, c.valueA);
  const A = first[0].toUpperCase() + first.slice(1);
  if (c.kind === "link") return `${A} ${has(attrs, c.attrB, c.valueB, c.yes)}.`;
  if (c.kind === "before") return `${A} lives in a lower-numbered house than ${who(attrs, c.attrB, c.valueB)}.`;
  return `${A} lives next door to ${who(attrs, c.attrB, c.valueB)}.`;
}

export function makeGrid(difficulty: number, seed: number): { names: string[]; attrs: Attr[]; clues: Clue[]; solution: Grid } {
  const rand = rng(seed);
  const { people, attributes } = SIZES[difficulty];
  const kinds = KINDS[difficulty];
  const names = NAMES.slice(0, people);
  const pool = shuffle(ATTRIBUTES, rand).slice(0, kinds.house ? attributes - 1 : attributes).map((a) => ({ name: a.name, values: shuffle(a.values, rand).slice(0, people) }));
  const attrs: Attr[] = kinds.house ? [{ name: HOUSE.name, values: HOUSE.values.slice(0, people) }, ...pool] : pool;
  const solution: Grid = attrs.map(() => shuffle(Array.from({ length: people }, (_, i) => i), rand));
  // Non-house attributes: the ones "either", "before" and "next door" clues read.
  const plain = attrs.map((_, i) => i).filter((i) => attrs[i].name !== "House");
  const house = kinds.house ? 0 : -1;
  // Every true clue of every kind the level uses, in random order.
  const all: Clue[] = [];
  for (let attr = 0; attr < attributes; attr++) {
    for (let person = 0; person < people; person++) {
      for (let value = 0; value < people; value++) {
        const yes = solution[attr][person] === value;
        if (yes ? kinds.isTrue : kinds.isFalse) all.push({ kind: "is", person, attr, value, yes });
      }
    }
  }
  for (let attrA = 0; attrA < attributes; attrA++) {
    for (let attrB = attrA + 1; attrB < attributes; attrB++) {
      for (let valueA = 0; valueA < people; valueA++) {
        for (let valueB = 0; valueB < people; valueB++) {
          const person = solution[attrA].indexOf(valueA);
          all.push({ kind: "link", attrA, valueA, attrB, valueB, yes: solution[attrB][person] === valueB });
        }
      }
    }
  }
  for (const x of kinds.either ? plain : []) {
    for (const y of plain.filter((i) => i > x)) {
      for (let person = 0; person < people; person++) {
        for (let vx = 0; vx < people; vx++) {
          for (let vy = 0; vy < people; vy++) {
            if ((solution[x][person] === vx) !== (solution[y][person] === vy)) all.push({ kind: "either", person, a: { attr: x, value: vx }, b: { attr: y, value: vy } });
          }
        }
      }
    }
  }
  for (const x of kinds.house ? plain : []) {
    for (const y of plain.filter((i) => i !== x)) {
      for (let valueA = 0; valueA < people; valueA++) {
        for (let valueB = 0; valueB < people; valueB++) {
          const gap = solution[house][solution[x].indexOf(valueA)] - solution[house][solution[y].indexOf(valueB)];
          if (gap < 0) all.push({ kind: "before", attrA: x, valueA, attrB: y, valueB, house });
          if (Math.abs(gap) === 1) all.push({ kind: "nextTo", attrA: x, valueA, attrB: y, valueB, house });
        }
      }
    }
  }
  let clues: Clue[] = [];
  for (const c of shuffle(all, rand)) {
    clues.push(c);
    if (countSolutions(people, attributes, clues) === 1) break;
  }
  for (const c of [...clues]) {
    const without = clues.filter((x) => x !== c);
    if (countSolutions(people, attributes, without) === 1) clues = without;
  }
  return { names, attrs, clues, solution };
}

type Question = { people: string[]; attributes: Attr[]; clues: string[] };
type Solution = { grid: Grid };

// answer.grid[attribute][person] = value index, the same shape as the solution. A hint's partial grid has -1 for an empty box.
const answerSchema = z.object({ grid: z.array(z.array(z.number().int().min(0).max(4))) });
const partialSchema = z.object({ grid: z.array(z.array(z.number().int().min(-1).max(4))) });

const logicGrid: PuzzleType = {
  meta: { name: "logic-grid", title: "Logic grids", description: "Generated grid puzzles with exactly one solution.", skill: "Trains structured thinking", seconds: 600, area: "Problem solving" },
  how,
  lessons,
  generate(difficulty, seed) {
    const g = makeGrid(difficulty, seed);
    const question: Question = { people: g.names, attributes: g.attrs, clues: g.clues.map((c) => describe(c, g.names, g.attrs)) };
    const solution: Solution = { grid: g.solution };
    return { itemId: null, topic: `${g.names.length} by ${g.attrs.length}`, fromWork: false, question, solution };
  },
  hint({ question, solution, partial }) {
    const q = question as Question;
    const s = solution as Solution;
    const p = partialSchema.safeParse(partial);
    if (!p.success || p.data.grid.length !== s.grid.length || p.data.grid.some((row, i) => row.length !== s.grid[i].length)) throw new AnswerError("Fill the grid the puzzle shows.");
    for (let attr = 0; attr < s.grid.length; attr++) {
      for (let person = 0; person < s.grid[attr].length; person++) {
        if (p.data.grid[attr][person] !== s.grid[attr][person]) return { text: `${q.people[person]} ${has(q.attributes, attr, s.grid[attr][person], true)}.` };
      }
    }
    return null;
  },
  score({ question, solution, answer }) {
    const q = question as Question;
    const s = solution as Solution;
    const a = answerSchema.safeParse(answer);
    if (!a.success || a.data.grid.length !== s.grid.length || a.data.grid.some((row, i) => row.length !== s.grid[i].length)) throw new AnswerError("Fill every box first.");
    let right = 0;
    let total = 0;
    s.grid.forEach((row, attr) => row.forEach((v, person) => {
      total++;
      if (a.data.grid[attr][person] === v) right++;
    }));
    const all = right === total;
    return {
      score: right / total,
      correct: all,
      detail: { right, total },
      card: {
        yours: `${right} of ${total} boxes right`,
        right: all ? "Every box." : "The full grid is below, wrong boxes marked.",
        why: all ? ["Solved."] : ["Each wrong box is marked. Its right value is next to it.", "Check the clues that name it: each one rules out every value but one."],
        source: null,
        show: { people: q.people, attributes: q.attributes, solution: s.grid, answer: a.data.grid },
      },
    };
  },
  stats(attempts) {
    const solved = attempts.filter((a) => a.correct);
    if (attempts.length === 0) return { headline: null, metrics: [] };
    return {
      headline: solved.length > 0 ? `${clock(Math.min(...solved.map((a) => a.seconds)))} best` : "None solved yet",
      metrics: [{ label: "Solved", value: `${Math.round((solved.length / attempts.length) * 100)}%` }],
    };
  },
  hasWork: () => false,
};

export default logicGrid;
