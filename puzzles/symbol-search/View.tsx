"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import Glyph from "./Glyph";
import css from "./styles.module.css";

type Question = { targets: number[]; rows: number[][] };

export default function SymbolSearchView({ question, busy, onSubmit }: ViewProps) {
  const { targets, rows } = question as Question;
  const [yes, setYes] = useState<(boolean | null)[]>(rows.map(() => null));
  const done = yes.every((v) => v !== null);
  const set = (i: number, v: boolean) => setYes((list) => list.map((x, k) => (k === i ? v : x)));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (done) onSubmit({ yes }); }}>
      <p className="puzzle-q">Is a target in the row? Answer every row.</p>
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
          <button type="button" className={`btn btn-sm ${yes[i] === true ? "btn-primary" : "btn-secondary"}`} onClick={() => set(i, true)}>Yes</button>
          <button type="button" className={`btn btn-sm ${yes[i] === false ? "btn-primary" : "btn-secondary"}`} onClick={() => set(i, false)}>No</button>
        </div>
      ))}
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || !done}>Done</button>
      </div>
    </form>
  );
}
