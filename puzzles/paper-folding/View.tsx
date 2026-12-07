"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import { FoldSteps, OpenSheet } from "./Paper";

type Fold = "L" | "R" | "T" | "B";
type Question = { folds: Fold[]; punches: number[]; options: number[][] };

export default function PaperFoldingView({ question, busy, onSubmit }: ViewProps) {
  const { folds, punches, options } = question as Question;
  const [pick, setPick] = useState<number | null>(null);
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (pick !== null) onSubmit({ pick }); }}>
      <p className="puzzle-q">The sheet is folded, then punched. Which one is it when opened?</p>
      <FoldSteps folds={folds} punches={punches} />
      <div className="option-row">
        {options.map((o, i) => (
          <button key={i} type="button" className={`option-btn${pick === i ? " picked" : ""}`} onClick={() => setPick(i)}>
            <OpenSheet holes={o} label={`Option ${"ABCD"[i]}`} />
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
