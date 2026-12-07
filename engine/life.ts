// Island life's rules that 09-island-life.md gives as words, made exact. The numbers marked "call" are this code's choices.
// Pure, no Node imports: the browser uses this file too.
import { SILAS_LEAVES } from "./goods";
import { DOORS, FOOTPRINT, HOME_STRUCTURES, inHouse, inland, PLACES, roomOn, STORY_ISLANDS } from "./island";
import { seeded } from "./random";
import { pickRare } from "./rewards";
import { STORY, tuning, unlockDay } from "./story";
import type { UnlockKey } from "./story/unlock-keys";
import { GOODS, type Amount, type Good } from "./story/types";

// ---- Calendar: weeks run Monday to Sunday in the owner's time zone. Days are YYYY-MM-DD owner-local keys.
export const weekday = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 is Sunday
export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
// The Sunday ending day's week.
export const weekOf = (day: string): string => addDays(day, (7 - weekday(day)) % 7);
// The Monday that starts day's week.
export const mondayOf = (day: string): string => addDays(day, -((weekday(day) + 6) % 7));

// ---- Selling. Stores and materials sell in lots of 5 units (one share); rare finds one at a time.
const LOT = 5;
export const SELL_GOODS = ["food", "water", "firewood", "timber", "stone", "fibre", "iron"] as const satisfies readonly Good[];
export type SellGood = (typeof SELL_GOODS)[number];
// Coins for one lot of 5 in an average week (call).
export const BASE_PRICES: Record<SellGood, number> = { food: 2, water: 1, firewood: 2, timber: 2, stone: 3, fibre: 3, iron: 6 };
// Coins for one rare find, to sell or to buy at the Floating Market. Pearl 30 is 09's "worth 30 coins"; the rest are calls.
export const RARE_PRICES: Record<"pearls" | "seaGlass" | "starCharts" | "tidewrightTokens", number> = { pearls: 30, seaGlass: 10, starCharts: 40, tidewrightTokens: 60 };

const isSellGood = (good: Good): good is SellGood => (SELL_GOODS as readonly Good[]).includes(good);

// The week's price per lot.
export function weekPrices(week: string): Record<SellGood, number> {
  return Object.fromEntries(SELL_GOODS.map((g) => [g, Math.max(1, Math.round(BASE_PRICES[g] * (0.5 + seeded(week, `price:${g}`)())))])) as Record<SellGood, number>;
}
// The price of one lot of a SellGood, or of one pearl or sea glass; otherwise null.
export function priceOf(good: Good, week: string): number | null {
  if (isSellGood(good)) return weekPrices(week)[good];
  if (good === "pearls" || good === "seaGlass") return RARE_PRICES[good];
  return null;
}
export const lotOf = (good: Good): number => (isSellGood(good) ? LOT : 1);

// ---- Trade islands, from STORY.trade (09's table). `goods` are the goods the island buys, read from the Buys column
// (each word lowercased, a bracketed note removed); words with no good (salt, coins) are left out.
export type TradePlace = { id: string; name: string; opens: number; sundays: boolean; goods: Good[]; buys: string; sells: string };
const TRADE_WORDS: Record<string, Good> = { food: "food", timber: "timber", fish: "food", rope: "fibre", pearls: "pearls", "sea glass": "seaGlass" };
export const TRADE_PLACES: TradePlace[] = STORY.trade.map((row) => {
  const goods = row.buys.split(",").map((w) => TRADE_WORDS[w.replace(/\(.*?\)/g, "").trim().toLowerCase()]).filter((g): g is Good => g !== undefined);
  return {
    id: STORY_ISLANDS.find((i) => i.name === row.island)!.id,
    name: row.island,
    opens: Number(/Day (\d+)/.exec(row.opens)![1]),
    sundays: /Sundays only/.test(row.opens),
    goods: [...new Set(goods)],
    buys: row.buys,
    sells: row.sells,
  };
});

// ---- The Floating Market's 5 rare items for a week, 1 unit each, at RARE_PRICES of that good.
export type FloatingItem = { index: number; good: Good; price: number };
export function floatingItems(week: string): FloatingItem[] {
  return Array.from({ length: 5 }, (_, index) => {
    const good = pickRare(seeded(week, `float${index}`), false);
    return { index, good, price: RARE_PRICES[good as keyof typeof RARE_PRICES] };
  });
}

// ---- Building and decorating (09, "Building and decorating"). Costs and days are calls; 09 gives only "5 to 20 sea
// glass" for the sea glass pieces and "after Day 73" for the statue. Every build is placed for good.
export type Build = { key: string; label: string; cost: Amount[]; from: number };
export const BUILDS: Build[] = [
  { key: "path", label: "Path", cost: [{ good: "stone", amount: 10 }], from: unlockDay("paths") as number },
  { key: "fence", label: "Fence", cost: [{ good: "timber", amount: 10 }], from: unlockDay("workshop") as number },
  { key: "bench", label: "Bench", cost: [{ good: "timber", amount: 15 }], from: unlockDay("workshop") as number },
  { key: "flower-bed", label: "Flower bed", cost: [{ good: "timber", amount: 10 }, { good: "fibre", amount: 5 }], from: unlockDay("workshop") as number },
  { key: "well", label: "Well", cost: [{ good: "stone", amount: 40 }, { good: "timber", amount: 10 }], from: unlockDay("workshop") as number },
  { key: "bathhouse", label: "Bathhouse", cost: [{ good: "timber", amount: 60 }, { good: "stone", amount: 30 }], from: unlockDay("workshop") as number },
  { key: "bell-tower", label: "Bell tower", cost: [{ good: "timber", amount: 80 }, { good: "stone", amount: 40 }, { good: "iron", amount: 10 }], from: unlockDay("workshop") as number },
  { key: "statue", label: "Statue", cost: [{ good: "stone", amount: 60 }, { good: "iron", amount: 10 }], from: (unlockDay("festival") as number) + 1 },
  { key: "banner", label: "Banner", cost: [{ good: "fibre", amount: 10 }], from: unlockDay("workshop") as number },
  { key: "glass-window", label: "Sea glass window", cost: [{ good: "seaGlass", amount: 5 }], from: unlockDay("workshop") as number },
  { key: "glass-mosaic", label: "Sea glass mosaic", cost: [{ good: "seaGlass", amount: 10 }], from: unlockDay("workshop") as number },
  { key: "glass-path", label: "Sea glass path", cost: [{ good: "seaGlass", amount: 20 }], from: unlockDay("workshop") as number },
];

// Why a build cannot stand at (x, z) on the home island, or null.
export function placeProblem(x: number, z: number, placed: { x: number; z: number }[]): string | null {
  if (inland(x, z) <= 0.02) return "Build on dry land on your home island.";
  const spots = [...HOME_STRUCTURES.map((s) => s.at), PLACES.fire, PLACES.start];
  if (spots.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 5) || inHouse(x, z, 1)) return "Too close to a building. Step away a little.";
  if (placed.some((p) => Math.hypot(x - p.x, z - p.z) < 2)) return "Something already stands here.";
  return null;
}

// ---- The furniture set (09, Crafting: "Furniture set | 30 timber, 10 fibre | Decoration for any hut";
// placed in your own hut). Crafting it once gives these five pieces; each is placed once, for good. Each `key` is a
// ThingKind in engine/island.ts, so the room draws it as it draws that thing already. Which five: call (no table:
// the 3 by 3 hut with its bed has no room for one).
export type Piece = "rug" | "chair" | "shelf" | "plant" | "standing-lantern";
export const FURNITURE: { key: Piece; label: string }[] = [
  { key: "rug", label: "Rug" },
  { key: "chair", label: "Chair" },
  { key: "shelf", label: "Shelf" },
  { key: "plant", label: "Plant" },
  { key: "standing-lantern", label: "Lantern" },
];
const radius = (kind: string) => {
  const f = FOOTPRINT[kind as keyof typeof FOOTPRINT];
  return f ? Math.hypot(f[0], f[1]) / 2 : 0.3;
};
// Why `piece` cannot stand at (x, z) in your hut on `day`, or null. A rug lies flat: it is never checked against
// anything, and nothing is checked against a rug.
export function furnitureProblem(piece: Piece, x: number, z: number, day: number, placed: { piece: string; x: number; z: number }[]): string | null {
  const room = DOORS.find((d) => d.key === "hut")!.room;
  if (Math.abs(x) > room.width / 2 - 0.4 || Math.abs(z) > room.depth / 2 - 0.4) return "Keep it inside the walls.";
  if (Math.abs(x) < 0.8 && z > room.depth / 2 - 1.4) return "Keep the doorway clear.";
  if (piece === "rug") return null;
  const others = [...roomOn("hut", day).things.map((t) => ({ kind: t.kind as string, x: t.at[0], z: t.at[1] })), ...placed.map((p) => ({ kind: p.piece, x: p.x, z: p.z }))];
  if (others.some((o) => o.kind !== "rug" && Math.hypot(x - o.x, z - o.z) < radius(piece) + radius(o.kind))) return "Something already stands here.";
  return null;
}

// ---- Settler bubbles (11-written-content.md, "3. Job lines"). Which of a settler's lines goes with which job (call);
// index 3 is every settler's empty-store line. Lines keep their quotes.
const JOB_LINE: Record<string, Record<string, number>> = {
  Elias: { Scholar: 0, "Water carrier": 1 },
  Silas: { Woodcutter: 0, Scholar: 1, "Water carrier": 2 },
  Mira: { Fisher: 0, "Water carrier": 2 },
  Teo: { Fisher: 0, "Water carrier": 2 },
  Bram: { Shipwright: 0, "Salvager / Smith": 1 },
  Oona: { Trader: 0 },
  Nahla: { Healer: 0, "Water carrier": 2 },
  Jory: { Woodcutter: 0 },
  Pell: { Quarrier: 1 },
  Hana: { Farmer: 0, "Water carrier": 2 },
};
// The line: the settler's empty-store line when stopped, else the one for their job. With no such line, the job name
// (or "" with no job). Before the Captain day every "Captain" reads "friend". "[companion]" becomes `companion`.
export function settlerLine(name: string, job: string | null, stopped: boolean, day: number, companion: string): string {
  const at = stopped ? 3 : job === null ? undefined : JOB_LINE[name]?.[job];
  const line = at === undefined ? undefined : STORY.written.jobLines[name]?.[at];
  if (line === undefined) return job ?? "";
  const said = day < (unlockDay("captain") as number) ? line.replaceAll("Captain", "friend") : line;
  return said.replaceAll("[companion]", companion);
}

// ---- Collections (09, "Collections"; names from STORY.collections[].items).
const items = (name: string) => STORY.collections.find((c) => c.name === name)!.items;
export const SHELLS = items("Shells");
export const FISH = items("Fish");
export const GLASS = items("Sea glass colors");
const CONSTELLATIONS = items("Constellations");
export const shellFrom = (cause: string) => SHELLS[Math.floor(seeded(cause, "shell")() * SHELLS.length)];
export const fishFrom = (workId: string) => FISH[Math.floor(seeded(workId, "fish")() * FISH.length)];
export const glassColour = (cause: string) => GLASS[Math.floor(seeded(cause, "glass")() * GLASS.length)];
// The first 9 once Day 113 (clue 25, Nahla's star chart) is done; Wren's star and the Lark once Day 139 is done (Elias
// names a star for Wren on Day 139; the Lark's day is a call); the Halcyon once the story is finished (Day 180).
// "Done" means day > N, or finished.
export function constellationsOn(day: number, finished: boolean): string[] {
  const count = finished ? 12 : day > 139 ? 11 : day > 113 ? 9 : 0;
  return CONSTELLATIONS.slice(0, count);
}
// Keepsakes of allies at level 5: "Mira and Teo" gives Mira's, Teo's and Ama's; any other ally their own.
export function keepsakesFor(allies: { ally: string; level: number }[]): string[] {
  return allies
    .filter((a) => a.level >= 5)
    .flatMap((a) => (a.ally === "Mira and Teo" ? ["Mira", "Teo", "Ama"] : [a.ally]))
    .flatMap((person) => STORY.written.keepsakes.filter((k) => k.person === person).map((k) => k.keepsake));
}
export type CollectionView = { name: string; size: number; have: string[]; reward: string; done: boolean };
// One per STORY.collections row, in that order. `have`: the row's items found, in the row's item order.
export function collectionViews(found: Record<string, string[]>): CollectionView[] {
  return STORY.collections.map((c) => {
    const have = c.items.filter((item) => (found[c.name] ?? []).includes(item));
    return { name: c.name, size: c.size, have, reward: c.reward, done: have.length >= c.size };
  });
}

// ---- Beachcombing (09, "Beachcombing").
export type CombPick = "shell" | "seaGlass" | "bottle";
export type CombOption = { pick: CombPick; name: string; label: string };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// What the tide line offers after the small task or puzzle `after`: a shell, a colour of sea glass and a bottle.
export function combOptions(after: string): CombOption[] {
  const r = seeded(after, "comb");
  const shell = SHELLS[Math.floor(r() * SHELLS.length)];
  const colour = GLASS[Math.floor(r() * GLASS.length)];
  return [
    { pick: "shell", name: shell, label: cap(shell) },
    { pick: "seaGlass", name: colour, label: `${cap(colour)} sea glass` },
    { pick: "bottle", name: "bottle", label: "A bottle" },
  ];
}

// ---- The week's haul (09, "Market day").
export type Made = { at: Date; good: Good; amount: number; settler: string | null; project: string | null };
export type Haul = { settlers: { name: string; goods: Amount[] }[]; projects: { project: string; goods: Amount[] }[]; habits: Amount[] };
const sumInto = (into: Map<Good, number>, good: Good, amount: number) => into.set(good, (into.get(good) ?? 0) + amount);
const listed = (m: Map<Good, number>): Amount[] => GOODS.filter((g) => m.has(g)).map((good) => ({ good, amount: m.get(good)! }));
// Everything in `made` with from <= at < to. A row with a settler goes to that settler; a row with a project to that
// project; a row with neither is a habit.
export function haul(made: Made[], from: Date, to: Date): Haul {
  const settlers = new Map<string, Map<Good, number>>();
  const projects = new Map<string, Map<Good, number>>();
  const habits = new Map<Good, number>();
  for (const m of made) {
    if (m.at < from || m.at >= to) continue;
    const into = m.settler !== null ? settlers : m.project !== null ? projects : null;
    const key = m.settler ?? m.project;
    if (into === null || key === null) sumInto(habits, m.good, m.amount);
    else sumInto(into.get(key) ?? into.set(key, new Map()).get(key)!, m.good, m.amount);
  }
  return {
    settlers: [...settlers].map(([name, g]) => ({ name, goods: listed(g) })),
    projects: [...projects].map(([project, g]) => ({ project, goods: listed(g) })),
    habits: listed(habits),
  };
}

// ---- Side quests (00-game-rules.md "Side quests"): who posts them, where, how many are open and what they pay.
export type QuestPlace = "bottle" | "door" | "board";
export const PLACE_TITLES: Record<QuestPlace, string> = { bottle: "Bottles on the beach", door: "Elias's door", board: "The tavern board" };
// Who can post a request, from the day you meet them; Silas until he leaves.
export const GIVERS: { name: string; from: UnlockKey; leaves: number | null }[] = [
  { name: "Elias", from: "eliasDoor", leaves: null },
  { name: "Silas", from: "silas", leaves: SILAS_LEAVES },
  { name: "Mira", from: "miraTeoMet", leaves: null },
  { name: "Teo", from: "miraTeoMet", leaves: null },
  { name: "Bram", from: "bramMet", leaves: null },
  { name: "Oona", from: "oonaMet", leaves: null },
  { name: "Nahla", from: "nahlaMet", leaves: null },
  { name: "Jory", from: "plainSettlers", leaves: null },
  { name: "Pell", from: "plainSettlers", leaves: null },
  { name: "Hana", from: "plainSettlers", leaves: null },
];
const dayOf = (key: UnlockKey) => unlockDay(key) as number;

export function giversOn(day: number): string[] {
  if (day < dayOf("eliasDoor")) return ["bottle"];
  return GIVERS.filter((g) => day >= dayOf(g.from) && (g.leaves === null || day < g.leaves)).map((g) => g.name);
}

export function placeOn(day: number): QuestPlace {
  if (day < dayOf("eliasDoor")) return "bottle";
  return day < dayOf("tavern") ? "door" : "board";
}

// How many side quests are open at once: 1 before the Survivor level, then 3 to 5, the same all of one owner-local day.
export function targetOpen(day: number, today: string): number {
  return day < dayOf("survivor") ? 1 : 3 + Math.floor(seeded(today, "board")() * 3);
}

export const giverLabel = (giver: string): string => (giver === "bottle" ? "A bottle" : giver);

// A quest's goods per task: 10 coins from the coins day, 5 food before it.
export function perTask(day: number): Amount {
  return day >= (tuning().goodStarts.coins ?? Infinity) ? { good: "coins", amount: 10 } : { good: "food", amount: 5 };
}

// Trade contracts (09: "Ember Isle wants 30 rope in 2 days"): 30 units of a good a trade island buys, for twice its
// base price per lot, from every island open on `day` that is not Sundays-only.
export const CONTRACT_AMOUNT = 30;
export function contractOptions(day: number): { place: TradePlace; word: string; good: SellGood }[] {
  return TRADE_PLACES.filter((p) => !p.sundays && day >= p.opens).flatMap((place) =>
    place.buys.split(",").flatMap((raw) => {
      const word = raw.replace(/\(.*?\)/g, "").trim().toLowerCase();
      const good = TRADE_WORDS[word];
      return good && isSellGood(good) ? [{ place, word, good }] : [];
    }),
  );
}
export const contractCoins = (good: SellGood): number => 2 * (CONTRACT_AMOUNT / LOT) * BASE_PRICES[good];
