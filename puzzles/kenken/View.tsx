"use client";

import { useState } from "react";
import { startEntry } from "../_engine/entry";
import type { ViewProps } from "../_engine/kit";
import NumberBoard from "../_engine/NumberPad";

type Cage = { cells: number[]; op: string; target: number };
type Question = { n: number; cages: Cage[] };

export default function KenKenView({ question, busy, onSubmit, onHint, hints }: ViewProps) {
  const { n, cages } = question as Question;
  const [entry, setEntry] = useState(() =>
    startEntry(Array.from({ length: n }, () => new Array(n).fill(0)), Array.from({ length: n }, () => new Array(n).fill(false))),
  );
  const grid = entry.grid;
  const full = grid.every((row) => row.every((v) => v > 0));
  const cageOf: number[] = new Array(n * n).fill(0);
  cages.forEach((c, i) => c.cells.forEach((cell) => (cageOf[cell] = i)));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (full) onSubmit({ grid }); }}>
      <p className="puzzle-q">Fill the grid. Every row and column holds 1 to {n} once, and each cage makes its number.</p>
      {hints.length > 0 && (
        <ul className="clue-list">
          {hints.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      )}
      <NumberBoard
        entry={entry}
        setEntry={setEntry}
        cellClass={(r, c) => {
          const at = r * n + c;
          return [c < n - 1 && cageOf[at + 1] !== cageOf[at] ? "box-r" : "", r < n - 1 && cageOf[at + n] !== cageOf[at] ? "box-b" : ""].filter(Boolean).join(" ");
        }}
        label={(r, c) => {
          const at = r * n + c;
          const cage = cages[cageOf[at]];
          return cage.cells[0] === at ? (cage.op === "=" ? String(cage.target) : `${cage.target}${cage.op}`) : null;
        }}
      />
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || !full}>Check</button>
        {onHint && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onHint({ grid })}>Hint</button>
        )}
      </div>
    </form>
  );
}
