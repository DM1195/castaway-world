"use client";

import type { CSSProperties } from "react";
import type { DemoProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { size: number; cells: number[]; ms: number };

// The still picture for How it works: the lit squares as the puzzle shows them. With `answer` ({ cells }) the grid
// is the pick screen instead, the picked squares filled.
export default function PatternRecallDemo({ board, answer }: DemoProps) {
  const { size, cells } = board as Question;
  const picked = (answer as { cells: number[] } | null)?.cells ?? null;
  return (
    <div className={css["pattern-grid"]} style={{ "--n": size } as CSSProperties}>
      {Array.from({ length: size * size }, (_, i) => (
        <div key={i} className={`${css["pattern-cell"]}${picked ? (picked.includes(i) ? " picked" : "") : cells.includes(i) ? " on" : ""}`} aria-label={`Square ${i + 1}`} />
      ))}
    </div>
  );
}
