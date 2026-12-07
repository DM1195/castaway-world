"use client";

import type { DemoProps } from "../_engine/kit";
import { FoldSteps, OpenSheet } from "./Paper";

type Fold = "L" | "R" | "T" | "B";
type Question = { folds: Fold[]; punches: number[]; options: number[][] };

// The folds, the punch and the four opened sheets read only, for How it works and lessons. `answer` ({ pick })
// outlines the picked sheet; `highlight` (an option's index) lights one; with `onTap` each sheet is a button that
// taps { pick }.
export default function PaperFoldingDemo({ board, highlight, answer, onTap }: DemoProps) {
  const { folds, punches, options } = board as Question;
  const pick = (answer as { pick: number } | null)?.pick ?? null;
  const lit = highlight as number | null;
  return (
    <div className="puzzle-form">
      <FoldSteps folds={folds} punches={punches} />
      <div className="option-row">
        {options.map((o, i) => {
          const className = `option-btn${pick === i ? " picked" : ""}${lit === i ? " lit" : ""}`;
          const inside = (
            <>
              <OpenSheet holes={o} label={`Option ${"ABCD"[i]}`} />
              {"ABCD"[i]}
            </>
          );
          return onTap ? (
            <button key={i} type="button" className={className} onClick={() => onTap({ pick: i })}>
              {inside}
            </button>
          ) : (
            <div key={i} className={className}>
              {inside}
            </div>
          );
        })}
      </div>
    </div>
  );
}
