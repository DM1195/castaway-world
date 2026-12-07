// Island life's goods: what each task and settler makes, where it goes, what the colony uses at midnight and what
// the owner's deals pay and get (docs/story/09-island-life.md). Pure functions over a Ledger that engine/progress.ts
// drives through time, so every unit traces back to an event, a gate or a midnight.
// No Node imports.
import { STORY, tuning, unlockDay } from "./story";
import { GOODS, type Amount, type Good, type Need, type Size } from "./story/types";

export const STORES = ["food", "water", "firewood"] as const satisfies readonly Good[];
export const MATERIALS = ["timber", "stone", "fibre", "iron"] as const satisfies readonly Good[];
export const RARE_FINDS = ["pearls", "seaGlass", "tidewrightTokens", "starCharts"] as const satisfies readonly Good[];
// Goods a share can be routed to. Rare finds come only from rolls and chests.
const ROUTABLE: readonly Good[] = [...STORES, ...MATERIALS, "coins"];

// Store caps. docs/story/09-island-life.md says caps grow with the hut and the storehouses but gives no starting
// number, so these are this code's choice: 30 each until the hut, 60 from the hut. They cover every
// store gate in the script (the largest is 40 food on Day 78) and the festival's 50 food.
export const STORE_CAP = { start: 30, hut: 60 } as const;

// Who lives in the colony and works a job, by the unlock table. Silas "joins" with the raft and is gone on the day
// before his bar cracks (Day 140, "Gone").
export const ROSTER: { name: string; from: number; until: number | null }[] = (() => {
  const at = (k: Parameters<typeof unlockDay>[0]) => unlockDay(k) as number;
  return [
    { name: "Elias", from: at("eliasJoins"), until: null },
    { name: "Silas", from: at("raft"), until: at("silasCracks") - 1 },
    { name: "Mira", from: at("miraTeoJoin"), until: null },
    { name: "Teo", from: at("miraTeoJoin"), until: null },
    { name: "Bram", from: at("bramJoins"), until: null },
    { name: "Oona", from: at("oonaJoins"), until: null },
    { name: "Jory", from: at("plainSettlers"), until: null },
    { name: "Pell", from: at("plainSettlers"), until: null },
    { name: "Hana", from: at("plainSettlers"), until: null },
    { name: "Nahla", from: at("nahlaJoins"), until: null },
  ];
})();
export const SILAS_LEAVES = ROSTER[1].until!;

export function settlersOn(day: number): string[] {
  return ROSTER.filter((s) => day >= s.from && (s.until === null || day < s.until)).map((s) => s.name);
}

// The jobs table, read from the story: which goods each job makes and who is best at it (double shares).
export type Job = { name: string; goods: Good[]; best: string[] };
const GOOD_WORDS: Record<string, Good> = { food: "food", water: "water", timber: "timber", firewood: "firewood", stone: "stone", fibre: "fibre", iron: "iron", coins: "coins" };
export const JOBS: Job[] = STORY.jobs.map((j) => ({
  name: j.job,
  goods: /^No goods/.test(j.goods) ? [] : [...j.goods.toLowerCase().matchAll(/[a-z]+/g)].map((m) => GOOD_WORDS[m[0]]).filter((g): g is Good => !!g),
  best: j.best.split(",").map((b) => b.trim().split(" ")[0]).filter((b) => /^[A-Z]/.test(b)),
}));

// Crafted items and what they do, read from the effect column of the crafting table.
export type Effect = { bonus?: { good: Good; amount: number }; capTimes?: number; foodCap?: number; idleShare?: Good };
export function craftEffect(effect: string): Effect {
  const bonus = effect.match(/^\+(\d+)% (\w+)$/);
  if (bonus) return { bonus: { good: GOOD_WORDS[bonus[2]], amount: Number(bonus[1]) / 100 } };
  const caps = effect.match(/Store caps x(\d+)/);
  if (caps) return { capTimes: Number(caps[1]) };
  const food = effect.match(/food cap \+(\d+)%/);
  if (food) return { foodCap: Number(food[1]) / 100 };
  const idle = effect.match(/^\+1 (\w+) share per day without tasks/);
  if (idle) return { idleShare: GOOD_WORDS[idle[1]] };
  return {};
}

// Why a unit moved. Event ids for work; "spend:<event id>" for what a deal paid; "got:<event id>" for what a deal got;
// "gate:<day>.<beat>" for a gate's goods; "use:<YYYY-MM-DD>" for a day's use at midnight; "idle:<YYYY-MM-DD>" for rain
// barrels and fish traps; "roll:" and "chest:"; "festival:<id>"; "comb:<event id>".
export type Entry = { at: Date; good: Good; amount: number; cause: string };

export type Ledger = {
  stock: Record<Good, number>;
  entries: Entry[];
  crafted: string[];
  // True from the midnight a store ran empty until the colony restarts (see midnight()).
  stopped: boolean;
};

export function emptyLedger(): Ledger {
  return { stock: Object.fromEntries(GOODS.map((g) => [g, 0])) as Record<Good, number>, entries: [], crafted: [], stopped: false };
}

export function started(good: Good, day: number): boolean {
  const from = tuning().goodStarts[good];
  return from !== undefined && day >= from;
}

function openStores(day: number): Good[] {
  return STORES.filter((g) => started(g, day));
}

export function cap(l: Ledger, good: Good, day: number): number | null {
  if (!(STORES as readonly Good[]).includes(good)) return null;
  const effects = l.crafted.map((c) => craftEffect(craftRow(c).effect));
  const times = Math.max(1, ...effects.map((e) => e.capTimes ?? 1));
  const food = good === "food" ? 1 + effects.reduce((t, e) => t + (e.foodCap ?? 0), 0) : 1;
  return Math.round((day >= (unlockDay("hut") as number) ? STORE_CAP.hut : STORE_CAP.start) * times * food);
}

function craftRow(item: string) {
  const row = STORY.crafting.find((c) => c.item === item);
  if (!row) throw new Error(`there is nothing called ${item} to craft`);
  return row;
}

// 1 plus every bonus on this good: the workshop from its day, and crafted tools.
function multiplier(l: Ledger, good: Good, day: number): number {
  const w = tuning().life.workshop;
  let m = 1 + (day >= w.from && w.goods.includes(good) ? w.bonus : 0);
  for (const c of l.crafted) {
    const b = craftEffect(craftRow(c).effect).bonus;
    if (b?.good === good) m += b.amount;
  }
  return m;
}

// Adds units to a good, up to its cap. Returns what was really added; anything over the cap is lost.
export function add(l: Ledger, good: Good, units: number, day: number, at: Date, cause: string): number {
  const room = cap(l, good, day);
  const n = room === null ? units : Math.max(0, Math.min(units, room - l.stock[good]));
  if (n > 0) {
    l.stock[good] += n;
    l.entries.push({ at, good, amount: n, cause });
  }
  return n;
}

export function take(l: Ledger, items: Amount[], at: Date, cause: string): void {
  for (const a of items) {
    l.stock[a.good] -= a.amount;
    l.entries.push({ at, good: a.good, amount: -a.amount, cause });
  }
}

export function has(l: Ledger, items: Amount[]): boolean {
  const sum = new Map<Good, number>();
  for (const a of items) sum.set(a.good, (sum.get(a.good) ?? 0) + a.amount);
  return [...sum].every(([g, n]) => l.stock[g] >= n);
}

// Which side of a need can be met now: `all`, else `or`. Null when neither.
export function payable(l: Ledger, need: Need): Amount[] | null {
  if (has(l, need.all)) return need.all;
  if (need.or && has(l, need.or)) return need.or;
  return null;
}

// Pays a need when a step plays: the side the stock covers, or else the side shares fill (or `all`), taken anyway so
// the stock goes below zero and the next goods pay it back. A paid step never waits on goods on replay.
export function settle(l: Ledger, need: Need, day: number, at: Date, cause: string): void {
  const short = fillable(need, day);
  take(l, payable(l, need) ?? (short.length > 0 ? short : need.all), at, cause);
}

// The side of a need that shares can fill: `all`, unless one of its goods cannot be routed (a pearl), then `or`.
function fillable(need: Need, day: number): Amount[] {
  const ok = (side: Amount[]) => side.every((a) => ROUTABLE.includes(a.good) && started(a.good, day));
  if (ok(need.all)) return need.all;
  return need.or && ok(need.or) ? need.or : [];
}

// Goods still short for these gates, in order, counting stock against each gate in turn.
function shortGoods(l: Ledger, gates: Need[], day: number): Good[] {
  const want = new Map<Good, number>();
  const out: Good[] = [];
  for (const need of gates) {
    for (const a of fillable(need, day)) {
      want.set(a.good, (want.get(a.good) ?? 0) + a.amount);
      if (l.stock[a.good] < want.get(a.good)! && !out.includes(a.good)) out.push(a.good);
    }
  }
  return out;
}

function lowestStores(l: Ledger, day: number): Good[] {
  return [...openStores(day)].sort((a, b) => l.stock[a] - l.stock[b] || STORES.indexOf(a as never) - STORES.indexOf(b as never));
}

function full(l: Ledger, good: Good, day: number): boolean {
  const c = cap(l, good, day);
  return c !== null && l.stock[good] >= c;
}

// Where one of the player's shares goes: an empty store first (so one good day restarts the colony), then the
// current gate's good, then the next gate's, then the lowest store, then timber.
export function route(l: Ledger, gates: { current: Need | null; next: Need | null }, day: number): Good {
  const candidates: Good[] = [
    ...openStores(day).filter((g) => l.stock[g] <= 0),
    ...shortGoods(l, gates.current ? [gates.current] : [], day),
    ...shortGoods(l, [gates.current, gates.next].filter((n): n is Need => !!n), day),
    ...lowestStores(l, day),
  ];
  return candidates.find((g) => !full(l, g, day)) ?? "timber";
}

// The player's shares for one piece of work. A habit's shares always go to food (the garden) once the food store
// is open.
export function playerShares(l: Ledger, size: Size, habit: boolean, gates: { current: Need | null; next: Need | null }, day: number, at: Date, cause: string): void {
  for (let i = 0; i < STORY.sizes[size].shares; i++) {
    const good = habit && started("food", day) ? "food" : route(l, gates, day);
    add(l, good, Math.round(tuning().shareUnits * multiplier(l, good, day)), day, at, cause);
  }
}

// One working settler's shares for one task: one share in their job's good, doubled when they are best at it and
// for fishers once the net is made; the woodcutter's split half timber, half firewood.
export function settlerShares(l: Ledger, settler: string, job: Job, day: number, at: Date, cause: string): void {
  const life = tuning().life;
  if (job.goods.length === 0) return;
  let shares = life.settlers.shares * (job.best.includes(settler) ? life.settlers.bestFactor : 1);
  if (job.name === "Fisher" && day >= life.net.from) shares *= life.net.fisherFactor;
  const units = shares * tuning().shareUnits;
  job.goods.forEach((good, i) => {
    const part = job.goods.length === 1 ? units : i === 0 ? Math.ceil(units / job.goods.length) : Math.floor(units / job.goods.length);
    if (started(good, day)) add(l, good, Math.round(part * multiplier(l, good, day)), day, at, cause);
  });
}

// The job that makes `good` for this settler: the one they are best at, else the first in the table.
function jobFor(settler: string, good: Good): Job | null {
  const makers = JOBS.filter((j) => j.goods.includes(good));
  return makers.find((j) => j.best.includes(settler)) ?? makers[0] ?? null;
}

// Each settler's job for the day, picked at local midnight (or when a settler joins): the goods the current and
// next gate are short of first, then the stores from lowest up. Each target gets the settler best at it, else the
// first free one, round and round until everyone has a job. A settler the owner moved keeps that job for the day.
export function pickJobs(l: Ledger, settlers: string[], gates: { current: Need | null; next: Need | null }, day: number, moved: Record<string, string>): Record<string, Job> {
  const out: Record<string, Job> = {};
  for (const s of settlers) {
    const job = JOBS.find((j) => j.name === moved[s]);
    if (job) out[s] = job;
  }
  const targets = [...new Set([...shortGoods(l, [gates.current, gates.next].filter((n): n is Need => !!n), day), ...lowestStores(l, day)])];
  if (targets.length === 0) targets.push("timber");
  let free = settlers.filter((s) => !out[s]);
  for (let i = 0; free.length > 0; i++) {
    const good = targets[i % targets.length];
    const who = free.find((s) => jobFor(s, good)?.best.includes(s)) ?? free[0];
    const job = jobFor(who, good);
    if (job) out[who] = job;
    free = free.filter((s) => s !== who);
  }
  return out;
}

// What the colony uses at the owner's midnight at the end of a day on character day `day`: 1 food and 1 water per
// person (the player and every settler), the lighthouse's firewood from Day 28, the colony's from Day 65. Amounts can
// be 0; midnight() skips stores not open yet.
export function dailyUse(day: number): Amount[] {
  const life = tuning().life;
  const people = 1 + settlersOn(day).length;
  return [
    { good: "food", amount: people * life.eat.food },
    { good: "water", amount: people * life.eat.water },
    { good: "firewood", amount: (day >= life.lighthouse.from ? life.lighthouse.firewood : 0) + (day >= life.colonyFirewood.from ? Math.ceil(people / life.colonyFirewood.perPeople) * life.colonyFirewood.firewood : 0) },
  ];
}

// The colony's use for the day that just ended, at the owner's local midnight: everyone eats and drinks, the
// lighthouse burns firewood, and later the colony too. A store never goes below zero. If any open store is empty
// afterwards, settlers stop; if every open store has something left, stopped settlers start again.
export function midnight(l: Ledger, day: number, ended: string, worked: boolean, at: Date): void {
  const life = tuning().life;
  if (!worked) {
    for (const c of l.crafted) {
      const idle = craftEffect(craftRow(c).effect).idleShare;
      if (idle) add(l, idle, Math.round(tuning().shareUnits * multiplier(l, idle, day)), day, at, `idle:${ended}`);
    }
  }
  const use = dailyUse(day);
  for (const u of use) {
    if (!started(u.good, day) || u.amount <= 0) continue;
    const n = Math.min(u.amount, l.stock[u.good]);
    if (n > 0) take(l, [{ good: u.good, amount: n }], at, `use:${ended}`);
  }
  l.stopped = openStores(day).some((g) => l.stock[g] <= 0);
}

// The healer, working, restarts stopped settlers as soon as every store has something again: a day sooner.
export function healerRestart(l: Ledger, day: number, jobs: Record<string, Job>): void {
  if (l.stopped && day >= tuning().life.healerFrom && jobs.Nahla?.name === "Healer" && openStores(day).every((g) => l.stock[g] > 0)) l.stopped = false;
}

export function craftable(item: string): { cost: Need; effect: Effect } {
  const row = craftRow(item);
  return { cost: row.cost, effect: craftEffect(row.effect) };
}
