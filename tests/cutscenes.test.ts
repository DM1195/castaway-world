import { describe, expect, test } from "vitest";
import { cutsceneNow, secondsFor, type CutInput } from "../engine/cutscenes";
import { HOME_STRUCTURES, heightAt, inHouse, PLACES } from "../engine/island";

const before: CutInput = { finished: false, act: 2, season: null, lastEnded: null };
const season = { n: 1, title: "The castaways", opening: "A ship comes in.", ended: false };
const ending = { n: 1, ending: "They sail on.", reward: "A new quarter." };

describe("cutscenes", () => {
  test("an act opens with three shots, once", () => {
    const c = cutsceneNow(before, [])!;
    expect(c.key).toBe("act-2");
    expect(c.shots.map((s) => s.caption)).toEqual(["Act 2", "The Hermit", "Day 16. Survivor"]);
    expect(cutsceneNow(before, ["act-2"])).toBeNull();
    expect(cutsceneNow({ ...before }, ["act-1"])?.key).toBe("act-2");
    expect(cutsceneNow({ ...before, act: 1 }, [])).toBeNull();
    // Past Day 180 the story stays on Act 6 and Day 180: no act cutscene, only the season ones.
    expect(cutsceneNow({ ...before, finished: true, act: 6 }, [])).toBeNull();
    expect(cutsceneNow({ finished: true, act: 6, season, lastEnded: null }, ["season-1-start"])).toBeNull();
  });

  test("a season's ship comes in at its start and leaves at its end; the ending plays before the next start", () => {
    const start = cutsceneNow({ finished: true, act: 6, season, lastEnded: null }, [])!;
    expect(start.key).toBe("season-1-start");
    expect(start.shots.map((s) => s.caption)).toEqual(["The castaways", "A ship comes in."]);
    const [from, to] = start.shots[0].ship!;
    expect(Math.hypot(...from)).toBeGreaterThan(Math.hypot(...to));
    expect(cutsceneNow({ finished: true, act: 6, season: { ...season, ended: true }, lastEnded: null }, [])).toBeNull();
    const next = { finished: true, act: 6, season: { ...season, n: 2 }, lastEnded: ending };
    const end = cutsceneNow(next, ["season-1-start"])!;
    expect(end.key).toBe("season-1-end");
    expect(end.shots.map((s) => s.caption)).toEqual(["They sail on.", "A new quarter."]);
    const [out, away] = end.shots[0].ship!;
    expect(Math.hypot(...away)).toBeGreaterThan(Math.hypot(...out));
    expect(cutsceneNow(next, ["season-1-start", "season-1-end"])?.key).toBe("season-2-start");
    expect(cutsceneNow(next, ["season-1-start", "season-1-end", "season-2-start"])).toBeNull();
  });

  test("every shot is long enough to read, you walk on dry land, and ships sail on the sea", () => {
    expect(secondsFor("")).toBe(4);
    expect(secondsFor("one two three")).toBe(4);
    expect(secondsFor(Array.from({ length: 30 }, () => "word").join(" "))).toBe(12);
    const all = [
      cutsceneNow(before, [])!,
      ...[3, 4, 5, 6].map((act) => cutsceneNow({ ...before, act }, [])!),
      cutsceneNow({ finished: true, act: 6, season, lastEnded: null }, [])!,
      cutsceneNow({ finished: true, act: 6, season: null, lastEnded: ending }, [])!,
    ];
    for (const c of all) {
      expect(c.shots.length).toBeGreaterThan(0);
      for (const s of c.shots) {
        expect(s.seconds).toBe(secondsFor(s.caption));
        expect(s.caption).not.toMatch(/—/);
        if (s.you) {
          expect(Math.hypot(s.you[1][0] - s.you[0][0], s.you[1][1] - s.you[0][1]), c.key).toBeGreaterThan(0.4);
          for (const p of s.you) expect(heightAt(...p), c.key).toBeGreaterThan(0.05);
        }
        if (s.ship) for (const p of s.ship) expect(heightAt(...p), c.key).toBeLessThan(-0.5);
      }
      // After it, the first 6 steps ahead are dry, clear of houses, the fire and the dock's post.
      const { at, toward } = c.rest;
      const len = Math.hypot(toward[0] - at[0], toward[1] - at[1]);
      const dock = HOME_STRUCTURES.find((h) => h.key === "dock")!.at;
      for (let k = 0; k <= 6; k += 0.5) {
        const x = at[0] + ((toward[0] - at[0]) / len) * k;
        const z = at[1] + ((toward[1] - at[1]) / len) * k;
        expect(heightAt(x, z), `${c.key} ${k}`).toBeGreaterThan(0.05);
        expect(inHouse(x, z, 0.5), `${c.key} ${k}`).toBe(false);
        expect(Math.hypot(x - PLACES.fire[0], z - PLACES.fire[1]), `${c.key} ${k}`).toBeGreaterThan(2);
        expect(Math.hypot(x - dock[0], z - dock[1]), `${c.key} ${k}`).toBeGreaterThan(2);
      }
    }
  });
});
