import { describe, expect, test } from "vitest";
import { openDb } from "../engine/db";
import { solveTrial } from "../engine/deals";
import { getStory } from "../engine/progress";
import { seed } from "../engine/seed";
import { SOLVES, wrongRows } from "../engine/solve";

const SUNDAY = new Date("2026-11-29T12:00:00Z");

const byKey = (k: string) => SOLVES.find((s) => s.key === k)!;

describe("solve it yourself", () => {
  test("every trial puzzle is built from the written content", () => {
    expect(SOLVES.map((s) => s.key)).toEqual(["cipher-1", "silas-maps", "cipher-2", "cipher-3", "riddle-song", "knots", "forgeries", "star-chart"]);
    expect(SOLVES.map((s) => [s.from, s.to])).toEqual([[23, 24], [32, 32], [35, 35], [37, 38], [53, 54], [59, 60], [81, 82], [111, 113]]);
    const c1 = byKey("cipher-1");
    expect(c1.rows).toHaveLength(6);
    expect(c1.rows[0].fields[0].options).toHaveLength(10);
    expect(c1.answers).toEqual([["WHERE"], ["THE"], ["SPIRAL"], ["THE"], ["SEA"], ["TURNS"]]);
    expect(c1.hints).toHaveLength(5);
    for (const h of c1.hints) expect(h.startsWith('Elias: "')).toBe(true);
    expect(c1.reads).toContain("Where the spiral is");
    expect(byKey("cipher-2").rows[0].fields[0].options).toHaveLength(8);
    expect(byKey("cipher-3").rows[0].fields[0].options).toHaveLength(10);
    const knots = byKey("knots");
    for (const r of knots.rows) expect(r.fields).toHaveLength(2);
    expect(knots.hints).toHaveLength(4);
    expect(byKey("forgeries").answers).toEqual([["Real"], ["Fake"], ["Real"], ["Fake"], ["Fake"], ["Real"]]);
    expect(byKey("star-chart").rows).toHaveLength(9);
    expect(byKey("star-chart").hints).toHaveLength(9);
    expect(byKey("silas-maps").hints).toHaveLength(0);
    expect(SOLVES.filter((s) => s.typed).map((s) => s.key)).toEqual(["riddle-song"]);
  });

  test("options are sorted, so their order never gives an answer away", () => {
    for (const s of SOLVES) for (const r of s.rows) for (const f of r.fields) if (f.options) expect(f.options).toEqual([...f.options].sort((a, b) => a.localeCompare(b)));
  });

  test("typed answers ignore case, spaces and a plural ending", () => {
    const song = byKey("riddle-song");
    expect(wrongRows(song, [["stones"], ["Sing"], [" woman "], ["BOATS"], ["shrine"], ["bow"]])).toBe(0);
    expect(wrongRows(song, [["rock"], ["Sing"], [" woman "], ["BOATS"], ["shrine"], ["bow"]])).toBe(1);
  });

  test("solving it yourself gives one rare find, once, only on its days", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await seed(db, SUNDAY);
    expect(await solveTrial(db, "cipher-1", [["THE"]], SUNDAY)).toEqual({ solved: false, wrong: 6, found: null });
    const right = await solveTrial(db, "cipher-1", byKey("cipher-1").answers, SUNDAY);
    expect(right).toMatchObject({ solved: true, wrong: 0 });
    expect(right.found).not.toBeNull();
    const story = await getStory(db, SUNDAY);
    expect(story.solved).toContain("cipher-1");
    expect(story.entries.filter((e) => e.cause === "solve:builtin-solved-cipher-1")).toHaveLength(1);
    await expect(solveTrial(db, "cipher-1", byKey("cipher-1").answers, SUNDAY)).rejects.toThrow("already");
    await expect(solveTrial(db, "knots", [], SUNDAY)).rejects.toThrow("This puzzle is open on Days 59 to 60.");
  });
});
