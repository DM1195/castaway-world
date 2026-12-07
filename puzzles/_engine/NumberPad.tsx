"use client";

import type { CSSProperties, KeyboardEvent } from "react";
import { erase, move, press, select, toggleNotes, type Entry } from "./entry";

// Draws the board as buttons (no text inputs, so no phone keyboard) and the pad under it.
// `cellClass(r, c)` returns the type's own border classes ("box-r", "box-b", "given", "diag").
// `label(r, c)` returns a corner label (KenKen cage) or null.
export default function NumberBoard(props: {
  entry: Entry;
  setEntry: (e: Entry) => void;
  cellClass: (r: number, c: number) => string;
  label: (r: number, c: number) => string | null;
}) {
  const { entry, setEntry, cellClass, label } = props;
  const { n } = entry;
  const numbers = Array.from({ length: n }, (_, i) => i + 1);
  const noteCols = Math.ceil(Math.sqrt(n));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    if (/^[1-9]$/.test(k) && Number(k) <= n) setEntry(press(entry, Number(k)));
    else if (k === "Backspace" || k === "Delete" || k === "0") setEntry(erase(entry));
    else if (k === "n") setEntry(toggleNotes(entry));
    else if (k.startsWith("Arrow")) {
      e.preventDefault();
      const [dr, dc] = k === "ArrowUp" ? [-1, 0] : k === "ArrowDown" ? [1, 0] : k === "ArrowLeft" ? [0, -1] : [0, 1];
      setEntry(move(entry, dr, dc));
    }
  };
  return (
    <>
      <div className="cell-grid" style={{ "--n": n } as CSSProperties} role="grid" tabIndex={0} onKeyDown={onKey}>
        {entry.grid.map((row, r) =>
          row.map((value, c) => {
            const selected = entry.at !== null && entry.at[0] === r && entry.at[1] === c;
            const corner = label(r, c);
            const notes = entry.notes[r][c];
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                className={"cell " + cellClass(r, c)}
                data-at={selected || undefined}
                aria-label={`Row ${r + 1}, column ${c + 1}, ${value ? value : "empty"}`}
                onClick={() => setEntry(select(entry, [r, c]))}
              >
                {corner !== null && <span className="cage-label">{corner}</span>}
                {value
                  ? value
                  : notes.length > 0 && (
                      <span className="cell-notes" style={{ gridTemplateColumns: `repeat(${noteCols}, 1fr)` }}>
                        {numbers.map((v) => (
                          <span key={v}>{notes.includes(v) ? v : ""}</span>
                        ))}
                      </span>
                    )}
              </button>
            );
          }),
        )}
      </div>
      <div className="num-pad">
        {numbers.map((v) => (
          <button key={v} type="button" className="btn btn-secondary num-key" onClick={() => setEntry(press(entry, v))}>
            {v}
          </button>
        ))}
        <button type="button" className="btn btn-secondary num-key" onClick={() => setEntry(erase(entry))}>
          Erase
        </button>
        <button
          type="button"
          className={"btn num-key " + (entry.noting ? "btn-primary" : "btn-secondary")}
          aria-pressed={entry.noting}
          onClick={() => setEntry(toggleNotes(entry))}
        >
          Notes
        </button>
      </div>
    </>
  );
}
