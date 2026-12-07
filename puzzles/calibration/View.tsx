"use client";

import { useState } from "react";
import { parseNumber, type ViewProps } from "../_engine/kit";
import type { Question } from "./index";

const CHANCES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

export default function CalibrationView({ question, busy, onSubmit }: ViewProps) {
  const q = question as Question;
  const [low, setLow] = useState("");
  const [high, setHigh] = useState("");
  if (q.kind === "statement") {
    return (
      <div className="puzzle-form">
        <p className="puzzle-q">{q.question}</p>
        <p className="label">How likely is it to be true?</p>
        <div className="option-row">
          {CHANCES.map((c) => (
            <button key={c} type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => onSubmit({ p: c / 100 })}>
              {c}%
            </button>
          ))}
        </div>
      </div>
    );
  }
  const lo = parseNumber(low);
  const hi = parseNumber(high);
  const ok = lo !== null && hi !== null && lo <= hi;
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (ok) onSubmit({ low: lo, high: hi }); }}>
      <p className="puzzle-q">{q.question}</p>
      <p className="muted">Give a range you are 90% sure holds the answer ({q.unit}).</p>
      <div className="range-row">
        <label className="field">
          <span className="label">Low</span>
          <input className="input" inputMode="decimal" autoFocus value={low} onChange={(e) => setLow(e.target.value)} />
        </label>
        <label className="field">
          <span className="label">High</span>
          <input className="input" inputMode="decimal" value={high} onChange={(e) => setHigh(e.target.value)} />
        </label>
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy || !ok}>Check</button>
    </form>
  );
}
