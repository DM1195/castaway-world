// Number entry for Sudoku and KenKen: which cell is picked, its value, its pencilled notes. Pure: every function
// returns a new Entry and never changes the one it was given.

export type Cell = [row: number, col: number];
// grid[r][c] = 0 for empty. notes[r][c] = the pencilled numbers, ascending. `locked` cells (Sudoku givens) never change.
export type Entry = { n: number; grid: number[][]; notes: number[][][]; at: Cell | null; noting: boolean; locked: boolean[][] };

export function startEntry(start: number[][], locked: boolean[][]): Entry {
  return {
    n: start.length,
    grid: start.map((row) => [...row]),
    notes: start.map((row) => row.map(() => [])),
    at: null,
    noting: false,
    locked,
  };
}

export function select(e: Entry, at: Cell): Entry {
  return { ...e, at: [at[0], at[1]] };
}

export function move(e: Entry, dr: number, dc: number): Entry {
  if (!e.at) return { ...e, at: [0, 0] };
  const clamp = (v: number) => Math.min(e.n - 1, Math.max(0, v));
  return { ...e, at: [clamp(e.at[0] + dr), clamp(e.at[1] + dc)] };
}

export function press(e: Entry, v: number): Entry {
  if (!e.at) return e;
  const [r, c] = e.at;
  if (e.locked[r][c]) return e;
  if (e.noting) {
    if (e.grid[r][c] !== 0) return e;
    const has = e.notes[r][c].includes(v);
    const next = has ? e.notes[r][c].filter((x) => x !== v) : [...e.notes[r][c], v].sort((a, b) => a - b);
    return { ...e, notes: e.notes.map((row, i) => row.map((cell, j) => (i === r && j === c ? next : cell))) };
  }
  if (e.grid[r][c] === v) {
    return { ...e, grid: e.grid.map((row, i) => row.map((x, j) => (i === r && j === c ? 0 : x))) };
  }
  return {
    ...e,
    grid: e.grid.map((row, i) => row.map((x, j) => (i === r && j === c ? v : x))),
    notes: e.notes.map((row, i) =>
      row.map((cell, j) => (i === r && j === c ? [] : i === r || j === c ? cell.filter((x) => x !== v) : cell)),
    ),
  };
}

export function erase(e: Entry): Entry {
  if (!e.at) return e;
  const [r, c] = e.at;
  if (e.locked[r][c]) return e;
  if (e.grid[r][c] !== 0) {
    return { ...e, grid: e.grid.map((row, i) => row.map((x, j) => (i === r && j === c ? 0 : x))) };
  }
  return { ...e, notes: e.notes.map((row, i) => row.map((cell, j) => (i === r && j === c ? [] : cell))) };
}

export function toggleNotes(e: Entry): Entry {
  return { ...e, noting: !e.noting };
}
