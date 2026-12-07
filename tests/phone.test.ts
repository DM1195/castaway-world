import { readFileSync } from "node:fs";
import { createElement, type ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, test } from "vitest";
import manifest from "../app/manifest";
import { spreadPins } from "../app/_world/walk/IslandMap";
import { config } from "../middleware";
import { erase, move, press, select, startEntry, toggleNotes, type Entry } from "../puzzles/_engine/entry";
import type { Difficulty, PuzzleContext, ViewProps } from "../puzzles/_engine/kit";
import NumberBoard from "../puzzles/_engine/NumberPad";
import { getPuzzleType } from "../puzzles/_engine/registry";
import { emptyMarks, gridOf, tap } from "../puzzles/logic-grid/marks";
import LogicGridView from "../puzzles/logic-grid/View";
import KenKenView from "../puzzles/kenken/View";
import SudokuView from "../puzzles/sudoku/View";

const empty: PuzzleContext = { items: [], focus: [], recent: [] };
const zeros = (n: number) => Array.from({ length: n }, () => new Array(n).fill(0));
const falses = (n: number) => Array.from({ length: n }, () => new Array(n).fill(false));
const view = (View: ComponentType<ViewProps>, question: unknown) =>
  renderToString(createElement(View, { question, busy: false, onSubmit: () => {}, onHint: () => {}, hints: [] }));
const questionOf = async (type: string, level: Difficulty) => (await getPuzzleType(type))!.generate(level, 1, empty).question;

describe("phone screens", () => {
  test("form controls inherit 16px", () => {
    const css = readFileSync("app/base.css", "utf8");
    const rule = css.split("\n").find((line) => /font: inherit;/.test(line) && /^[^{]*\bselect\b/.test(line));
    expect(rule).toBeDefined();
    expect(rule!.split("{")[0]).toMatch(/\btextarea\b/);
    expect(readFileSync("app/tokens.css", "utf8")).toMatch(/--size-body: 16px;/);
  });

  test("entry", () => {
    const start = zeros(4);
    const e0 = startEntry(start, falses(4));
    const frozen = JSON.stringify(e0);
    expect(press(e0, 3)).toBe(e0);
    expect(JSON.stringify(e0)).toBe(frozen);

    const e1 = press(select(e0, [1, 2]), 3);
    expect(e1.grid[1][2]).toBe(3);
    expect(press(e1, 3).grid[1][2]).toBe(0);
    expect(JSON.stringify(e0)).toBe(frozen);
    expect(start[1][2]).toBe(0);

    const locked = falses(4);
    locked[0][0] = true;
    const g = startEntry([[2, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], locked);
    const atLocked = select(g, [0, 0]);
    expect(press(atLocked, 4)).toBe(atLocked);
    expect(erase(atLocked)).toBe(atLocked);

    // Notes toggle and stay ascending; notes on a filled cell are ignored.
    let n = toggleNotes(select(e0, [0, 1]));
    n = press(press(press(n, 4), 1), 3);
    expect(n.notes[0][1]).toEqual([1, 3, 4]);
    n = press(n, 3);
    expect(n.notes[0][1]).toEqual([1, 4]);
    const filled = toggleNotes(press(toggleNotes(n), 2));
    expect(press(filled, 1)).toBe(filled);

    // Filling clears its own notes and that number from its row and column, not elsewhere.
    let m = toggleNotes(e0);
    for (const at of [[0, 0], [0, 3], [2, 0], [2, 3]] as [number, number][]) m = press(select(m, at), 2);
    m = press(select(m, [0, 0]), 1);
    m = press(toggleNotes(m), 2);
    expect(m.grid[0][0]).toBe(2);
    expect(m.notes[0][0]).toEqual([]);
    expect(m.notes[0][3]).toEqual([]);
    expect(m.notes[2][0]).toEqual([]);
    expect(m.notes[2][3]).toEqual([2]);

    // Erase clears a value, then the notes.
    let r = toggleNotes(select(e0, [3, 3]));
    r = toggleNotes(press(r, 1));
    expect(erase(r).notes[3][3]).toEqual([]);
    const v = press(select(e0, [3, 3]), 4);
    expect(erase(v).grid[3][3]).toBe(0);

    // Move starts at [0, 0] and clamps.
    const mv: Entry = move(e0, 1, 1);
    expect(mv.at).toEqual([0, 0]);
    expect(move(mv, -1, -1).at).toEqual([0, 0]);
    expect(move(select(e0, [3, 3]), 1, 1).at).toEqual([3, 3]);
    expect(move(select(e0, [1, 1]), 1, 0).at).toEqual([2, 1]);
    expect(JSON.stringify(e0)).toBe(frozen);
  });

  test("number board", () => {
    const html = renderToString(
      createElement(NumberBoard, {
        entry: startEntry(zeros(4), falses(4)),
        setEntry: () => {},
        cellClass: () => "",
        label: (r: number, c: number) => (r === 0 && c === 0 ? "6+" : null),
      }),
    );
    expect(html.match(/class="cell /g)?.length).toBe(16);
    expect(html.match(/num-key/g)?.length).toBe(6);
    expect(html).toContain(">Erase<");
    expect(html).toContain(">Notes<");
    expect(html).toContain("6+");
    expect(html).not.toContain("<input");
  });

  test("no text inputs", async () => {
    for (const [View, type] of [[SudokuView, "sudoku"], [KenKenView, "kenken"]] as const) {
      const html = view(View, await questionOf(type, 1));
      expect(html).not.toContain("<input");
      expect(html).not.toContain("<select");
    }
  });

  test("logic grid", async () => {
    let m = emptyMarks(3, [3, 3]);
    m = tap(m, 0, 0, 0);
    expect(m[0][0][0]).toBe(1);
    m = tap(m, 0, 0, 0);
    expect(m[0][0][0]).toBe(2);
    expect(m[0][0][1]).toBe(1);
    expect(m[0][0][2]).toBe(1);
    expect(m[0][1][0]).toBe(1);
    expect(m[0][2][0]).toBe(1);
    expect(m[1][1][1]).toBe(0);
    expect(gridOf(m)).toEqual([[0, -1, -1], [-1, -1, -1]]);
    // A tick in the same row replaces the old tick with a cross.
    m = tap(m, 0, 0, 1);
    expect(m[0][0][1]).toBe(2);
    expect(m[0][0][0]).toBe(1);
    expect(gridOf(m)[0][0]).toBe(1);
    // Untick changes nothing else.
    const before = m;
    m = tap(m, 0, 0, 1);
    expect(m[0][0][1]).toBe(0);
    expect(m[0][0][0]).toBe(1);
    expect(before[0][0][1]).toBe(2);

    const q = (await questionOf("logic-grid", 3)) as { people: string[]; attributes: { values: string[] }[]; clues: string[] };
    const html = view(LogicGridView, q);
    expect(html).not.toContain("<select");
    expect(html).toContain("<details");
    expect(html).toContain(`Clues (<!-- -->${q.clues.length}<!-- -->)`);
    expect(html.match(/class="lg-box"/g)?.length).toBe(q.people.length * q.attributes[0].values.length);
  });

  test("spreadPins", () => {
    const same = spreadPins([[0.5, 0.5], [0.5, 0.5]], 0.08);
    expect(Math.hypot(same[0][0] - same[1][0], same[0][1] - same[1][1])).toBeGreaterThanOrEqual(0.08 - 1e-9);
    expect(spreadPins([[0.5, 0.5], [0.5, 0.5]], 0.08)).toEqual(same);
    const edge = spreadPins([[0, 0], [0.01, 0], [1, 1], [0.99, 1]], 0.08);
    for (const [x, z] of edge) for (const v of [x, z]) expect(v >= 0.03 && v <= 0.97).toBe(true);
    const far: [number, number][] = [[0.2, 0.2], [0.8, 0.8], [0.2, 0.8]];
    expect(spreadPins(far, 0.08)).toEqual(far);
  });

  test("manifest", () => {
    const m = manifest();
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
    expect(m.icons?.some((i) => i.src === "/icon.svg")).toBe(true);
    for (const path of ["icon.svg", "apple-icon", "manifest.webmanifest"]) expect(config.matcher[0]).toContain(path);
  });
});
