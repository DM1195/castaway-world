import { describe, expect, test } from "vitest";
import { allyState, joinDay } from "../engine/allies";

describe("allies", () => {
  test("an ally is level 1 from its join day", () => {
    expect(joinDay("Elias")).toBe(40);
    expect(allyState("Elias", 39, 1)).toEqual({ ally: "Elias", joined: false, level: 0, chapters: [] });
    expect(allyState("Elias", 40, 1)).toEqual({ ally: "Elias", joined: true, level: 1, chapters: [] });
  });

  test("Day 96 opens Oona's level 2 chapter without the level", () => {
    expect(allyState("Oona", 95, 1).chapters).toEqual([]);
    expect(allyState("Oona", 96, 1)).toMatchObject({ level: 1, chapters: [{ level: 2, title: "a stall" }] });
  });

  test("Nahla's level 4 chapter waits for Day 146 even when an act day names it", () => {
    expect(allyState("Nahla", 145, 4).chapters.some((c) => c.level === 4)).toBe(false);
    expect(allyState("Nahla", 146, 4).chapters.some((c) => c.level === 4)).toBe(true);
  });

  test("Elias's level 5 chapter opens on Day 157", () => {
    expect(allyState("Elias", 156, 1).chapters.some((c) => c.level === 5)).toBe(false);
    expect(allyState("Elias", 157, 1).chapters.some((c) => c.level === 5)).toBe(true);
  });
});
