"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import type { Cell } from "../_engine/poly";
import PolyShape from "../_engine/PolyShape";
import TangramBoard from "./Board";

type Question = { w: number; h: number; gap: Cell[]; options: Cell[][] };

const span = (cells: Cell[]) => Math.max(Math.max(...cells.map((c) => c[0])), Math.max(...cells.map((c) => c[1]))) + 1;

export default function TangramFitView({ question, busy, onSubmit }: ViewProps) {
  const { w, h, gap, options } = question as Question;
  const [pick, setPick] = useState<number | null>(null);
  const side = Math.max(...options.map(span));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (pick !== null) onSubmit({ pick }); }}>
      <p className="puzzle-q">Which piece fills the gap? Pieces may be turned or flipped.</p>
      <TangramBoard w={w} h={h} gap={gap} />
      <div className="option-row">
        {options.map((o, i) => (
          <button key={i} type="button" className={`option-btn${pick === i ? " picked" : ""}`} onClick={() => setPick(i)}>
            <PolyShape cells={o} side={side} label={`Piece ${"ABCD"[i]}`} />
            {"ABCD"[i]}
          </button>
        ))}
      </div>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || pick === null}>Check</button>
      </div>
    </form>
  );
}
