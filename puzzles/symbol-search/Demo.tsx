"use client";

import type { DemoProps } from "../_engine/kit";
import Glyph from "./Glyph";
import css from "./styles.module.css";

type Question = { targets: number[]; rows: number[][] };

// The targets and rows read only, for How it works. With `answer` ({ yes }) each row's Yes or No is filled.
export default function SymbolSearchDemo({ board, answer }: DemoProps) {
  const { targets, rows } = board as Question;
  const yes = (answer as { yes: boolean[] } | null)?.yes ?? null;
  const btn = (on: boolean) => `btn btn-sm ${on ? "btn-primary" : "btn-secondary"}`;
  return (
    <div className="puzzle-form">
      <div className={css["symbol-targets"]}>
        <span>Targets</span>
        {targets.map((m) => <Glyph key={m} mask={m} />)}
      </div>
      {rows.map((row, i) => (
        <div key={i} className={css["symbol-row"]}>
          <span>{i + 1}</span>
          <div className={css["symbol-group"]}>
            {row.map((m) => <Glyph key={m} mask={m} />)}
          </div>
          <span className={btn(yes?.[i] === true)}>Yes</span>
          <span className={btn(yes?.[i] === false)}>No</span>
        </div>
      ))}
    </div>
  );
}
