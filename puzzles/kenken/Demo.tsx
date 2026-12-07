"use client";

import type { CSSProperties } from "react";
import type { DemoProps } from "../_engine/kit";

type Cage = { cells: number[]; op: string; target: number };
// A lesson board also carries `grid` (n*n values row by row, 0 empty) and `ask` (the square the tap is about).
type Question = { n: number; cages: Cage[]; grid?: number[]; ask?: number | null };

// The grid and its cages read only, for How it works and lessons. `answer` ({ grid }) fills the squares; `highlight`
// (square indexes) lights squares; with `onTap`, a number pad under the grid taps { value }.
export default function KenKenDemo({ board, highlight, answer, onTap }: DemoProps) {
  const { n, cages, grid, ask } = board as Question;
  const filled = (answer as { grid?: number[][] } | null)?.grid ?? null;
  const lit = (highlight as number[] | null) ?? [];
  const cageOf: number[] = new Array(n * n).fill(0);
  cages.forEach((c, i) => c.cells.forEach((cell) => (cageOf[cell] = i)));
  const cells = (
    <div className="cell-grid" style={{ "--n": n } as CSSProperties} role="img" aria-label={`${n} by ${n} KenKen`}>
      {Array.from({ length: n * n }, (_, at) => {
        const r = Math.floor(at / n);
        const c = at % n;
        const cage = cages[cageOf[at]];
        const classes = ["cell", c < n - 1 && cageOf[at + 1] !== cageOf[at] ? "box-r" : "", r < n - 1 && cageOf[at + n] !== cageOf[at] ? "box-b" : "", lit.includes(at) ? "lit" : "", ask === at ? "ask" : ""].filter(Boolean).join(" ");
        const v = filled ? filled[r][c] : (grid?.[at] ?? 0);
        return (
          <div key={at} className={classes}>
            {cage.cells[0] === at && <span className="cage-label">{cage.op === "=" ? cage.target : `${cage.target}${cage.op}`}</span>}
            {v > 0 ? v : null}
          </div>
        );
      })}
    </div>
  );
  if (!onTap) return cells;
  return (
    <div className="puzzle-form">
      {cells}
      <div className="num-pad">
        {Array.from({ length: n }, (_, i) => (
          <button key={i} type="button" className="num-key" onClick={() => onTap({ value: i + 1 })}>
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}
