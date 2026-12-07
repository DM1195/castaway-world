import { describe, expect, test } from "vitest";
import { seeded } from "../engine/random";
import { chestContents, rollWork, TOKEN_CLUES } from "../engine/rewards";

describe("random", () => {
  test("seeded numbers repeat for the same id and salt and differ across salts", () => {
    const a = seeded("w1", "roll");
    const b = seeded("w1", "roll");
    const c = seeded("w1", "chest1");
    const xs = [a(), a(), a()];
    expect(xs).toEqual([b(), b(), b()]);
    expect(xs).not.toEqual([c(), c(), c()]);
  });

  test("the roll rate over 10,000 ids is 15% (14% to 16%) for medium and 35% (34% to 36%) for big", () => {
    const rate = (size: "medium" | "big") => Array.from({ length: 10_000 }, (_, i) => rollWork(`id${i}`, size, 100, false)).filter(Boolean).length / 10_000;
    expect(rate("medium")).toBeGreaterThan(0.14);
    expect(rate("medium")).toBeLessThan(0.16);
    expect(rate("big")).toBeGreaterThan(0.34);
    expect(rate("big")).toBeLessThan(0.36);
  });

  test("a coins pick before Day 52 is a treat", () => {
    const finds = Array.from({ length: 5000 }, (_, i) => rollWork(`id${i}`, "big", 51, false)).filter(Boolean);
    expect(finds.some((f) => "good" in f! && f.good === "coins")).toBe(false);
    expect(finds.some((f) => "treat" in f!)).toBe(true);
    const later = Array.from({ length: 5000 }, (_, i) => rollWork(`id${i}`, "big", 52, false)).filter(Boolean);
    expect(later.some((f) => "good" in f! && f.good === "coins")).toBe(true);
  });

  test("TOKEN_CLUES is [9, 15, 21, 24, 27]", () => {
    expect(TOKEN_CLUES).toEqual([9, 15, 21, 24, 27]);
  });

  test("a chest for clue 9 always holds a token", () => {
    for (let i = 0; i < 50; i++) expect(chestContents(3, `w${i}`, 40, false, false)).toContainEqual({ good: "tidewrightTokens", amount: 1 });
    expect(chestContents(1, "w1", 40, false, false)).not.toContainEqual({ good: "tidewrightTokens", amount: 1 });
  });

  test("a big day always puts a rare find in a chest", () => {
    const rare = (f: { good?: string }) => ["pearls", "seaGlass", "starCharts", "tidewrightTokens"].includes(f.good ?? "");
    for (let i = 0; i < 50; i++) expect(chestContents(1, `w${i}`, 40, true, false).filter(rare as never).length).toBeGreaterThanOrEqual(1);
  });
});
