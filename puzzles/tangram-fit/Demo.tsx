"use client";

import type { DemoProps } from "../_engine/kit";
import type { Cell } from "../_engine/poly";
import PolyShape from "../_engine/PolyShape";
import TangramBoard from "./Board";

type Question = { w: number; h: number; gap: Cell[]; options: Cell[][] };

const span = (cells: Cell[]) => Math.max(Math.max(...cells.map((c) => c[0])), Math.max(...cells.map((c) => c[1]))) + 1;

// The board and its four pieces read only, for How it works. `answer` ({ pick }) outlines the picked piece.
export default function TangramFitDemo({ board, answer }: DemoProps) {
  const { w, h, gap, options } = board as Question;
  const pick = (answer as { pick: number } | null)?.pick ?? null;
  const side = Math.max(...options.map(span));
  return (
    <div className="puzzle-form">
      <TangramBoard w={w} h={h} gap={gap} />
      <div className="option-row">
        {options.map((o, i) => (
          <div key={i} className={`option-btn${pick === i ? " picked" : ""}`}>
            <PolyShape cells={o} side={side} label={`Piece ${"ABCD"[i]}`} />
            {"ABCD"[i]}
          </div>
        ))}
      </div>
    </div>
  );
}
