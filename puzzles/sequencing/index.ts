import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

// Levels 1 to 3: put people in line from clues (the generator adds clues until a solver proves one order, then drops
// every clue the order does not need). Levels 4 and 5: a river crossing whose shortest plan comes from a search.

const NAMES = ["Ana", "Ben", "Chloe", "Dev", "Emi", "Femi"];
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth"];
const ITEMS = ["wolf", "goat", "cabbage", "fox", "hen", "corn", "dog", "cat"];
const PEOPLE: Record<number, number> = { 1: 4, 2: 5, 3: 6 };
const RIVER: Record<number, { k: number; capacity: number; conflicts: number }> = { 4: { k: 3, capacity: 1, conflicts: 2 }, 5: { k: 5, capacity: 2, conflicts: 4 } };

export type OrderClue =
  | { kind: "before"; a: number; b: number }
  | { kind: "next"; a: number; b: number }
  | { kind: "pos"; a: number; at: number; yes: boolean }
  | { kind: "apart"; a: number; b: number };

type OrderQuestion = { kind: "order"; people: string[]; clues: string[] };
type RiverQuestion = { kind: "river"; items: string[]; capacity: number; conflicts: [number, number][]; rules: string[] };
type Question = OrderQuestion | RiverQuestion;
type Solution = { kind: "order"; order: number[] } | { kind: "river"; shortest: number; plan: number[][] };

function holds(c: OrderClue, pos: number[]): boolean {
  switch (c.kind) {
    case "before":
      return pos[c.a] < pos[c.b];
    case "next":
      return pos[c.b] === pos[c.a] + 1;
    case "pos":
      return (pos[c.a] === c.at) === c.yes;
    case "apart":
      return Math.abs(pos[c.a] - pos[c.b]) !== 1;
  }
}

// How many lines (a list of people, first to last) satisfy every clue, stopping at `limit`.
export function countOrders(n: number, clues: OrderClue[], limit = 2): number {
  let found = 0;
  const pos: number[] = new Array(n).fill(-1);
  const used: boolean[] = new Array(n).fill(false);
  const walk = (place: number): void => {
    if (place === n) {
      if (clues.every((c) => holds(c, pos))) found++;
      return;
    }
    for (let person = 0; person < n && found < limit; person++) {
      if (used[person]) continue;
      used[person] = true;
      pos[person] = place;
      walk(place + 1);
      used[person] = false;
    }
  };
  walk(0);
  return found;
}

export function makeOrder(level: number, seed: number): { n: number; clues: OrderClue[]; order: number[] } {
  const rand = rng(seed);
  const n = PEOPLE[level];
  const order = shuffle(Array.from({ length: n }, (_, i) => i), rand);
  const all: OrderClue[] = [];
  const posOf = (person: number) => order.indexOf(person);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) all.push({ kind: "before", a: order[i], b: order[j] });
  for (let i = 0; i + 1 < n; i++) all.push({ kind: "next", a: order[i], b: order[i + 1] });
  if (level === 1) for (let a = 0; a < n; a++) all.push({ kind: "pos", a, at: posOf(a), yes: true });
  for (let a = 0; a < n; a++) for (let at = 0; at < n; at++) if (at !== posOf(a)) all.push({ kind: "pos", a, at, yes: false });
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (Math.abs(posOf(a) - posOf(b)) > 1) all.push({ kind: "apart", a, b });
  let kept: OrderClue[] = [];
  for (const c of shuffle(all, rand)) {
    kept.push(c);
    if (countOrders(n, kept) === 1) break;
  }
  for (const c of [...kept]) {
    const rest = kept.filter((k) => k !== c);
    if (countOrders(n, rest) === 1) kept = rest;
  }
  return { n, clues: kept, order };
}

function describeClue(c: OrderClue): string {
  switch (c.kind) {
    case "before":
      return `${NAMES[c.a]} is somewhere ahead of ${NAMES[c.b]}.`;
    case "next":
      return `${NAMES[c.a]} is directly ahead of ${NAMES[c.b]}.`;
    case "pos":
      return `${NAMES[c.a]} is ${c.yes ? "" : "not "}${ORDINALS[c.at]} in line.`;
    case "apart":
      return `${NAMES[c.a]} and ${NAMES[c.b]} are not next to each other.`;
  }
}

function clash(mask: number, conflicts: [number, number][]): boolean {
  return conflicts.some(([a, b]) => (mask >> a) & 1 && (mask >> b) & 1);
}

// Breadth-first search over (items on the far bank, which bank you are on). Null when nobody gets across.
export function shortestCrossing(k: number, capacity: number, conflicts: [number, number][]): { shortest: number; plan: number[][] } | null {
  const all = (1 << k) - 1;
  const key = (far: number, side: number) => far * 2 + side;
  const parent = new Map<number, { from: number; trip: number }>();
  parent.set(key(0, 0), { from: -1, trip: 0 });
  const queue: [number, number][] = [[0, 0]];
  const goal = key(all, 1);
  for (let head = 0; head < queue.length; head++) {
    const [far, side] = queue[head];
    if (key(far, side) === goal) break;
    const here = side === 0 ? all & ~far : far;
    for (let s = 0; s <= here; s++) {
      if ((s & here) !== s || bits(s) > capacity) continue;
      if (clash(here & ~s, conflicts)) continue;
      const next: [number, number] = side === 0 ? [far | s, 1] : [far & ~s, 0];
      const nk = key(next[0], next[1]);
      if (parent.has(nk)) continue;
      parent.set(nk, { from: key(far, side), trip: s });
      queue.push(next);
    }
  }
  if (!parent.has(goal)) return null;
  const plan: number[][] = [];
  for (let at = goal; parent.get(at)!.from !== -1; at = parent.get(at)!.from) {
    const s = parent.get(at)!.trip;
    plan.unshift(Array.from({ length: k }, (_, i) => i).filter((i) => (s >> i) & 1));
  }
  return { shortest: plan.length, plan };
}

function bits(mask: number): number {
  let n = 0;
  for (let m = mask; m > 0; m &= m - 1) n++;
  return n;
}

function makeRiver(level: number, seed: number): { items: string[]; capacity: number; conflicts: [number, number][]; shortest: number; plan: number[][] } {
  const rand = rng(seed);
  const { k, capacity, conflicts: count } = RIVER[level];
  for (let draw = 0; draw < 500; draw++) {
    const items = shuffle(ITEMS, rand).slice(0, k);
    const pairs: [number, number][] = [];
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) pairs.push([a, b]);
    const conflicts = shuffle(pairs, rand).slice(0, count).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const found = shortestCrossing(k, capacity, conflicts);
    if (found && found.shortest >= 7) return { items, capacity, conflicts, ...found };
  }
  throw new Error("sequencing: no river puzzle");
}

const orderAnswer = z.object({ order: z.array(z.number().int()) });
const riverAnswer = z.object({ trips: z.array(z.array(z.number().int())).max(40) });

function tripText(items: string[], plan: number[][]): string {
  let near = true;
  return plan
    .map((trip) => {
      const text = trip.length === 0 ? `${near ? "over" : "back"} alone` : `${trip.map((i) => items[i]).join(" and ")} ${near ? "over" : "back"}`;
      near = !near;
      return text;
    })
    .join(", ");
}

const sequencing: PuzzleType = {
  meta: { name: "sequencing", title: "Sequencing", description: "Put people in line from clues, or get everything across a river.", skill: "Trains step-by-step planning", seconds: 300, area: "Problem solving" },
  how,
  generate(difficulty, seed) {
    if (difficulty <= 3) {
      const g = makeOrder(difficulty, seed);
      const question: Question = { kind: "order", people: NAMES.slice(0, g.n), clues: g.clues.map(describeClue) };
      const solution: Solution = { kind: "order", order: g.order };
      return { itemId: null, topic: "order", fromWork: false, question, solution };
    }
    const r = makeRiver(difficulty, seed);
    const rules = [`Your boat holds you and ${r.capacity === 1 ? "one thing" : "two things"}.`, ...r.conflicts.map(([a, b]) => `The ${r.items[a]} and the ${r.items[b]} cannot be left together without you.`)];
    const question: Question = { kind: "river", items: r.items, capacity: r.capacity, conflicts: r.conflicts, rules };
    const solution: Solution = { kind: "river", shortest: r.shortest, plan: r.plan };
    return { itemId: null, topic: "river", fromWork: false, question, solution };
  },
  score({ question, solution, answer }): Scored {
    const s = solution as Solution;
    if (s.kind === "order") {
      const q = question as OrderQuestion;
      const n = s.order.length;
      const a = orderAnswer.safeParse(answer);
      if (!a.success || a.data.order.length !== n || !s.order.every((p) => a.data.order.includes(p))) throw new AnswerError("Put everyone in line first.");
      const right = a.data.order.filter((p, i) => p === s.order[i]).length;
      return {
        score: right / n,
        correct: right === n,
        detail: { kind: "order", right, n },
        card: {
          yours: a.data.order.map((p) => q.people[p]).join(", "),
          right: s.order.map((p) => q.people[p]).join(", "),
          why: [`${right} of ${n} places right.`, "Each clue rules out some orders. Only one order fits every clue."],
          source: null,
        },
      };
    }
    const q = question as RiverQuestion;
    const k = q.items.length;
    const all = (1 << k) - 1;
    const a = riverAnswer.safeParse(answer);
    if (!a.success) throw new AnswerError("Get everything across first.");
    let far = 0;
    let side = 0;
    for (const trip of a.data.trips) {
      const here = side === 0 ? all & ~far : far;
      const set = new Set(trip);
      let mask = 0;
      for (const i of set) mask |= i >= 0 && i < k ? 1 << i : 0;
      if (set.size !== trip.length || trip.some((i) => i < 0 || i >= k) || (mask & here) !== mask || trip.length > q.capacity || clash(here & ~mask, q.conflicts)) throw new AnswerError("That trip breaks a rule.");
      far = side === 0 ? far | mask : far & ~mask;
      side = 1 - side;
    }
    if (far !== all || side !== 1) throw new AnswerError("Get everything across first.");
    const trips = a.data.trips.length;
    const correct = trips === s.shortest;
    return {
      score: s.shortest / trips,
      correct,
      detail: { kind: "river", trips, shortest: s.shortest },
      card: {
        yours: `${trips} trips`,
        right: `${s.shortest} trips`,
        why: [correct ? "That is the shortest way." : `${trips - s.shortest} more trips than the shortest way.`, `One shortest way: ${tripText(q.items, s.plan)}.`],
        source: null,
      },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default sequencing;
