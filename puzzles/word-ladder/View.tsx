"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { start: string; end: string; steps: number };

export default function WordLadderView({ question, busy, onSubmit, onHint, hints }: ViewProps) {
  const { start, end, steps } = question as Question;
  const length = start.length;
  const [inputs, setInputs] = useState<string[]>(Array.from({ length: steps - 1 }, () => ""));
  const full = inputs.every((w) => w.length === length);
  const set = (i: number, text: string) => setInputs((list) => list.map((w, k) => (k === i ? text.toLowerCase() : w)));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (full) onSubmit({ steps: [...inputs, end] }); }}>
      <p className="puzzle-q">Get from {start.toUpperCase()} to {end.toUpperCase()} in {steps} steps. Change one letter each step.</p>
      {hints.length > 0 && (
        <ul className="clue-list">
          {hints.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      )}
      <ol className={css["ladder-list"]}>
        <li><strong>{start.toUpperCase()}</strong></li>
        {inputs.map((w, i) => (
          <li key={i}>
            <input className="input" maxLength={length} aria-label={`Step ${i + 1}`} autoComplete="off" spellCheck={false} value={w} onChange={(e) => set(i, e.target.value)} />
          </li>
        ))}
        <li><strong>{end.toUpperCase()}</strong></li>
      </ol>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || !full}>Check</button>
        {onHint && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onHint({ steps: inputs })}>Hint</button>
        )}
      </div>
    </form>
  );
}
