// The owner's island-life actions. Each one is written as one append-only event by World itself (CLAUDE.md rule 12);
// the goods it moves are computed on read (engine/progress.ts).
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "./db";
import { eventSchema, type WorldEvent } from "./events";
import { craftable, has, started, type Ledger } from "./goods";
import { BUILDS, furnitureProblem, FURNITURE, lotOf, placeProblem, priceOf, SELL_GOODS, TRADE_PLACES, type CombPick, type Piece } from "./life";
import { getStory, type StoryView } from "./progress";
import { events } from "./schema";
import { SOLVES, wrongRows } from "./solve";
import { STORY, tuning, unlockDay } from "./story";
import type { Amount, Good } from "./story/types";

class DealError extends Error {}
export type Spot = { x: number; z: number; turn: number };

// The 12 goods as the owner reads them in a refusal.
const GOOD_WORD: Record<Good, string> = {
  food: "food",
  water: "water",
  firewood: "firewood",
  timber: "timber",
  stone: "stone",
  fibre: "fibre",
  iron: "iron",
  coins: "coins",
  pearls: "pearls",
  seaGlass: "sea glass",
  tidewrightTokens: "tidewright tokens",
  starCharts: "star charts",
};
const round2 = (v: number) => Math.round(v * 100) / 100;
const builtin = (id: string, now: Date) => ({ id, occurredAt: now.toISOString(), source: "builtin" });

// The one helper every action below uses: a fresh look at the story inside one transaction holding the advisory lock,
// the event `make` returns and the goods it needs. A shortfall or a taken id is refused with a message for the owner.
export async function record(db: Db, now: Date, make: (story: StoryView) => { event: WorldEvent; needs: Amount[] }): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7301)`);
    const story = await getStory(tx, now);
    const { event, needs } = make(story);
    const want = new Map<Good, number>();
    for (const a of needs) want.set(a.good, (want.get(a.good) ?? 0) + a.amount);
    for (const [good, need] of want) if (story.goods[good] < need) throw new DealError(`Not enough ${GOOD_WORD[good]}: have ${story.goods[good]}, need ${need}.`);
    const e = eventSchema.parse(event);
    const rows = await tx
      .insert(events)
      .values({ id: e.id, type: e.type, project: null, occurredAt: new Date(e.occurredAt), source: e.source, value: null, meta: e.meta ?? null })
      .onConflictDoNothing()
      .returning({ id: events.id });
    if (rows.length === 0) throw new DealError("That is done already.");
  });
}

export const starsShort = (price: number, purse: number) => `${price} ${price === 1 ? "star" : "stars"} needed, you have ${purse}.`;

// Takes the story's next step, paying its price in stars (engine/progress.ts). `key` must be the step the view
// shows as next; a second tap on the same step finds it taken. The event stores the price paid, and its id is new
// each time, so a key used once never blocks a later step. Its goods are paid inside the story's replay.
export async function takeStep(db: Db, key: string, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    const step = story.step;
    if (!step || step.key !== key) throw new DealError("That step is already taken.");
    if (story.purse < 0) throw new DealError(`You owe ${-story.purse} ${-story.purse === 1 ? "star" : "stars"}. Your next tasks pay it back.`);
    if (story.purse < step.price) throw new DealError(starsShort(step.price, story.purse));
    if (step.missing.length > 0) throw new DealError(`Still needs ${step.missing.map((m) => `${m.amount} ${GOOD_WORD[m.good]}`).join(" and ")}.`);
    return { event: { ...builtin(`builtin-step-${randomUUID()}`, now), type: "step_taken", meta: { key, price: step.price } }, needs: [] };
  });
}

// Crafts one item in the workshop. An item with an effect is made once; the second storehouse needs the first.
export async function craft(db: Db, item: string, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    const row = STORY.crafting.find((c) => c.item === item);
    if (!row) throw new DealError(`There is nothing called ${item} to craft.`);
    const workshop = unlockDay("workshop") as number;
    if (story.day < workshop) throw new DealError(`The workshop opens on Day ${workshop}.`);
    if (Object.keys(craftable(item).effect).length > 0 && story.crafted.includes(item)) throw new DealError(`You already have the ${item.toLowerCase()}.`);
    if (item === "Second storehouse" && !story.crafted.includes("Storehouse")) throw new DealError("Build the storehouse first.");
    const side = has({ stock: story.goods } as Ledger, row.cost.all) || !row.cost.or ? row.cost.all : row.cost.or;
    return { event: { ...builtin(`builtin-craft-${randomUUID()}`, now), type: "crafted", meta: { item, paid: side } }, needs: side };
  });
}

// Places one build for good where the owner stands.
export async function build(db: Db, key: string, spot: Spot, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    const b = BUILDS.find((x) => x.key === key);
    if (!b) throw new DealError(`There is nothing called ${key} to build.`);
    if (story.day < b.from) throw new DealError(`${b.label} opens on Day ${b.from}.`);
    const problem = placeProblem(spot.x, spot.z, story.placed);
    if (problem) throw new DealError(problem);
    const meta = { item: key, x: round2(spot.x), z: round2(spot.z), turn: round2(spot.turn), paid: b.cost };
    return { event: { ...builtin(`builtin-build-${randomUUID()}`, now), type: "built", meta }, needs: b.cost };
  });
}

// Sells goods for coins at the market or a trade island, at the week's price, never below tonight's use.
export async function sell(db: Db, where: string, good: Good, amount: number, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    const word = GOOD_WORD[good];
    if (where === "market") {
      if (!story.market.open) throw new DealError(story.day < (unlockDay("marketDay") as number) ? `Market day starts on Day ${unlockDay("marketDay")}.` : "The market is open on Sundays.");
      if (!(SELL_GOODS as readonly Good[]).includes(good) || !started(good, story.day)) throw new DealError(`The market does not buy ${word}.`);
    } else {
      const place = TRADE_PLACES.find((p) => p.id === where);
      if (!place) throw new DealError(`There is no trade island called ${where}.`);
      if (story.day < place.opens) throw new DealError(`${place.name} trades from Day ${place.opens}.`);
      if (place.sundays && !story.market.sunday) throw new DealError(`${place.name} is here on Sundays only.`);
      if (!place.goods.includes(good)) throw new DealError(`${place.name} does not buy ${word}.`);
    }
    const lot = lotOf(good);
    if (!Number.isInteger(amount) || amount <= 0 || amount % lot !== 0) throw new DealError(`Sell in lots of ${lot}.`);
    const spare = story.goods[good] - (story.use.find((u) => u.good === good)?.amount ?? 0);
    if (amount > spare) throw new DealError(`You can spare ${Math.max(0, spare)} ${word} today.`);
    // Guide it to Saltcomb: Saltcomb pays double for the rest of the season (23-spec.md, 4.0, 4).
    const double = where === "saltcomb" && story.season?.bonus === "saltcomb" ? 2 : 1;
    const coins = (amount / lot) * (priceOf(good, story.market.week) as number) * double;
    return { event: { ...builtin(`builtin-sell-${randomUUID()}`, now), type: "sold", meta: { where, good, amount, coins } }, needs: [{ good, amount }] };
  });
}

// Buys one of the week's 5 Floating Market items.
export async function buyFloating(db: Db, index: number, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    const market = TRADE_PLACES.find((p) => p.id === "floating-market")!;
    if (story.day < market.opens) throw new DealError(`The Floating Market comes from Day ${market.opens}.`);
    if (!story.market.sunday) throw new DealError("The Floating Market is here on Sundays only.");
    const item = story.market.floating[index];
    if (!item) throw new DealError("There is no such item.");
    if (item.bought) throw new DealError("You bought that one already.");
    const paid = [{ good: "coins" as const, amount: item.price }];
    return { event: { ...builtin(`builtin-buy-${story.market.week}-${index}`, now), type: "bought", meta: { week: story.market.week, index, good: item.good, paid } }, needs: paid };
  });
}

// Holds a festival: it costs the tuning's festival cost and opens a chest.
export async function holdFestival(db: Db, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    if (story.festival.last === null) throw new DealError(`The first festival is on Day ${unlockDay("festival")}.`);
    if (!story.festival.open) throw new DealError(`The next festival is from ${story.festival.next}.`);
    const paid = tuning().festival.cost.all;
    return { event: { ...builtin(`builtin-festival-${story.market.today}`, now), type: "festival_held", meta: { paid } }, needs: paid };
  });
}

// The day's pick from the tide line.
export async function beachcomb(db: Db, pick: CombPick, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    if (!story.beachcomb) throw new DealError("Nothing on the tide line right now. One small task or one puzzle brings something in, once a day.");
    const option = story.beachcomb.options.find((o) => o.pick === pick);
    if (!option) throw new DealError("Pick one of the three.");
    return { event: { ...builtin(`builtin-comb-${story.market.today}`, now), type: "beachcombed", meta: { after: story.beachcomb.after, pick, name: option.name } }, needs: [] };
  });
}

// Moves a settler to a job for the owner-local day.
export async function moveSettler(db: Db, settler: string, job: string, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    if (!story.settlers.some((s) => s.name === settler)) throw new DealError(`${settler} is not on the island.`);
    if (!STORY.jobs.some((j) => j.job === job)) throw new DealError(`There is no job called ${job}.`);
    return { event: { ...builtin(`builtin-move-${randomUUID()}`, now), type: "settler_moved", meta: { settler, job } }, needs: [] };
  });
}

// Places one piece of the furniture set in your hut for good.
export async function furnish(db: Db, piece: string, spot: Spot, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    if (!FURNITURE.some((f) => f.key === piece)) throw new DealError(`There is no ${piece} in the furniture set.`);
    if (!story.crafted.includes("Furniture set")) throw new DealError("Make the furniture set at the workshop first.");
    const problem = furnitureProblem(piece as Piece, spot.x, spot.z, story.day, story.furnished);
    if (problem) throw new DealError(problem);
    return { event: { ...builtin(`builtin-furnish-${piece}`, now), type: "furnished", meta: { piece, x: round2(spot.x), z: round2(spot.z), turn: round2(spot.turn) } }, needs: [] };
  });
}

// Lets an open side quest go. It is never paid, and an ally's comes back later as an echo.
export async function dropQuest(db: Db, quest: string, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    if (!story.quests.some((q) => q.id === quest && q.state === "open")) throw new DealError("That side quest is not open.");
    return { event: { ...builtin(`builtin-drop-${quest}`, now), type: "side_quest_dropped", meta: { quest } }, needs: [] };
  });
}

// Delivers an open trade contract's goods for its coins, never below tonight's use.
export async function deliverContract(db: Db, quest: string, now = new Date()): Promise<void> {
  await record(db, now, (story) => {
    const q = story.quests.find((x) => x.id === quest && x.state === "open" && x.kind === "contract");
    if (!q || !q.deliver) throw new DealError("That side quest is not open.");
    const { good, amount } = q.deliver;
    const spare = story.goods[good] - (story.use.find((u) => u.good === good)?.amount ?? 0);
    if (amount > spare) throw new DealError(`You can spare ${Math.max(0, spare)} ${GOOD_WORD[good]} today.`);
    return { event: { ...builtin(`builtin-sell-${randomUUID()}`, now), type: "sold", meta: { where: `contract:${quest}`, good, amount, coins: q.coins } }, needs: [{ good, amount }] };
  });
}

// Solve it yourself: right answers write one trial_solved event, once per puzzle, and give one rare find. Wrong
// answers write nothing and say how many rows are not right yet.
// Wrong answers: leaves the transaction without writing anything.
class NotYet extends Error {}
export type SolveResult = { solved: boolean; wrong: number; found: Good | null };
export async function solveTrial(db: Db, key: string, answers: string[][], now = new Date()): Promise<SolveResult> {
  const solve = SOLVES.find((s) => s.key === key);
  if (!solve) throw new DealError(`There is no puzzle called ${key}.`);
  let wrong = 0;
  await record(db, now, (story) => {
    if (story.day < solve.from || story.day > solve.to) throw new DealError(solve.from === solve.to ? `This puzzle is open on Day ${solve.from}.` : `This puzzle is open on Days ${solve.from} to ${solve.to}.`);
    if (story.solved.includes(key)) throw new DealError("You solved this one already.");
    wrong = wrongRows(solve, answers);
    if (wrong > 0) throw new NotYet();
    return { event: { ...builtin(`builtin-solved-${key}`, now), type: "trial_solved", meta: { trial: key } }, needs: [] };
  }).catch((e) => {
    if (!(e instanceof NotYet)) throw e;
  });
  if (wrong > 0) return { solved: false, wrong, found: null };
  const story = await getStory(db, now);
  const found = story.entries.find((e) => e.cause === `solve:builtin-solved-${key}`)?.good ?? null;
  return { solved: true, wrong: 0, found };
}