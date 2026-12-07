"use client";

import { useState } from "react";
import { startEntry } from "../_engine/entry";
import type { ViewProps } from "../_engine/kit";
import NumberBoard from "../_engine/NumberPad";

type Question = { n: number; boxW: number; boxH: number; diagonal: boolean; givens: number[][] };

export default function SudokuView({ question, busy, onSubmit, onHint, hints }: ViewProps) {
  const q = question as Question;
  const { n, boxW, boxH, diagonal, givens } = q;
  const [entry, setEntry] = useState(() => startEntry(givens, givens.map((row) => row.map((g) => g > 0))));
  const grid = entry.grid;
  const full = grid.every((row) => row.every((v) => v > 0));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (full) onSubmit({ grid }); }}>
      <p className="puzzle-q">Fill the grid. Every row, column and box holds 1 to {n} once.{diagonal ? " The two long diagonals do too." : ""}</p>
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
        cellClass={(r, c) => [givens[r][c] > 0 ? "given" : "", c % boxW === boxW - 1 && c !== n - 1 ? "box-r" : "", r % boxH === boxH - 1 && r !== n - 1 ? "box-b" : "", diagonal && (r === c || r + c === n - 1) ? "diag" : ""].filter(Boolean).join(" ")}
        label={() => null}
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
