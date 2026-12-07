// Seeded variable rewards: the same ids always roll the same finds (CLAUDE.md rule 15). Pure, no Node imports.
import { seeded } from "./random";
import { STORY, tuning } from "./story";
import type { Good, Size } from "./story/types";

const RARE_WEIGHTS: Record<"pearls" | "seaGlass" | "starCharts" | "tidewrightTokens", number> = { pearls: 3, seaGlass: 4, starCharts: 2, tidewrightTokens: 1 };
export type Find = { good: Good; amount: number } | { treat: 1 };

// Clue numbers whose chest is guaranteed a token, read from the unlock table rows that say "guaranteed".
export const TOKEN_CLUES: number[] = STORY.unlocks.flatMap((u) => {
  const m = /^Clue (\d+) \(chest \d+, guaranteed/.exec(u.text);
  return m ? [Number(m[1])] : [];
});

export function pickRare(next: () => number, scholar: boolean): Good {
  const weights = Object.entries(RARE_WEIGHTS).map(([good, w]) => [good as Good, good === "starCharts" && scholar ? w * 2 : w] as const);
  let r = next() * weights.reduce((t, [, w]) => t + w, 0);
  for (const [good, w] of weights) {
    if (r < w) return good;
    r -= w;
  }
  return weights[weights.length - 1][0];
}

// One piece of work's roll: chance tuning().roll.base, or tuning().roll.big for a big task. On a hit, a second number
// picks: below 0.25 a rare find, below 0.60 a companion treat, otherwise coins (5 or 10). Before the coins start day
// a coins pick becomes a treat.
export function rollWork(id: string, size: Size, day: number, scholar: boolean): Find | null {
  const next = seeded(id, "roll");
  if (next() >= (size === "big" ? tuning().roll.big : tuning().roll.base)) return null;
  const pick = next();
  if (pick < 0.25) return { good: pickRare(next, scholar), amount: 1 };
  if (pick < 0.6) return { treat: 1 };
  const amount = next() < 0.5 ? 5 : 10;
  return day >= (tuning().goodStarts.coins as number) ? { good: "coins", amount } : { treat: 1 };
}

// The "while you were away" find (00-game-rules.md "Re-engagement"): coming back after 2 or more real days always
// finds something, from one roll at double the rare-find odds: below 0.5 a rare find, below 0.8 a companion treat,
// otherwise coins (a treat before the coins start day). Seeded from the visit, so a reload finds the same thing.
export function awayFind(visitId: string, day: number, scholar: boolean): Find {
  const next = seeded(visitId, "away");
  const pick = next();
  if (pick < 0.5) return { good: pickRare(next, scholar), amount: 1 };
  if (pick < 0.8) return { treat: 1 };
  const amount = next() < 0.5 ? 5 : 10;
  return day >= (tuning().goodStarts.coins as number) ? { good: "coins", amount } : { treat: 1 };
}

// A chest's contents for chest number `chest` (clue chest * 3), opened by work `openedBy` on character day `day`.
export function chestContents(chest: number, openedBy: string, day: number, bigDay: boolean, scholar: boolean): Find[] {
  const next = seeded(openedBy, `chest${chest}`);
  const out: Find[] = [{ treat: 1 }];
  const rare = next();
  const good = pickRare(next, scholar);
  if (bigDay || rare < 0.5) out.push({ good, amount: 1 });
  const coins = 10 + Math.floor(next() * 5) * 5;
  if (day >= (tuning().goodStarts.coins as number)) out.push({ good: "coins", amount: coins });
  if (TOKEN_CLUES.includes(chest * 3)) out.push({ good: "tidewrightTokens", amount: 1 });
  return out;
}
