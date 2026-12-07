"use client";

import type { DemoProps } from "../_engine/kit";
import type { Cell } from "../_engine/poly";
import PolyShape from "../_engine/PolyShape";

type Question = { shape: Cell[]; options: Cell[][] };

const span = (cells: Cell[]) => Math.max(Math.max(...cells.map((c) => c[0])), Math.max(...cells.map((c) => c[1]))) + 1;

// The shape and its four options read only, for How it works. `answer` ({ pick }) outlines the picked option.
export default function MentalRotationDemo({ board, answer }: DemoProps) {
  const { shape, options } = board as Question;
  const pick = (answer as { pick: number } | null)?.pick ?? null;
  const side = Math.max(span(shape), ...options.map(span));
  return (
    <div className="puzzle-form">
      <PolyShape cells={shape} side={side} label="The shape" />
      <div className="option-row">
        {options.map((o, i) => (
          <div key={i} className={`option-btn${pick === i ? " picked" : ""}`}>
            <PolyShape cells={o} side={side} label={`Option ${"ABCD"[i]}`} />
            {"ABCD"[i]}
          </div>
        ))}
      </div>
    </div>
  );
}
