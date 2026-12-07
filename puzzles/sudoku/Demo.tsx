"use client";

import type { CSSProperties } from "react";
import type { DemoProps } from "../_engine/kit";

type Question = { n: number; boxW: number; boxH: number; diagonal: boolean; givens: number[][] };

// The grid read only, for How it works. Givens as in the puzzle; `answer` ({ grid }) fills the empty squares.
export default function SudokuDemo({ board, answer }: DemoProps) {
  const { n, boxW, boxH, diagonal, givens } = board as Question;
  const filled = (answer as { grid: number[][] } | null)?.grid ?? null;
  return (
    <div className="cell-grid" style={{ "--n": n } as CSSProperties} role="img" aria-label={`${n} by ${n} sudoku`}>
      {givens.map((row, r) =>
        row.map((given, c) => {
          const classes = ["cell", given > 0 ? "given" : "", c % boxW === boxW - 1 && c !== n - 1 ? "box-r" : "", r % boxH === boxH - 1 && r !== n - 1 ? "box-b" : "", diagonal && (r === c || r + c === n - 1) ? "diag" : ""].filter(Boolean).join(" ");
          const v = given > 0 ? given : (filled?.[r][c] ?? 0);
          return (
            <div key={`${r}-${c}`} className={classes}>
              {v > 0 ? v : null}
            </div>
          );
        }),
      )}
    </div>
  );
}
