"use client";
import { useState } from "react";
import Chart from "./Chart";
import type { ChoiceQuestion } from "./choice";
import type { ViewProps } from "./kit";

export default function ChoiceView({ question, busy, onSubmit }: ViewProps) {
  const q = question as ChoiceQuestion;
  const [pick, setPick] = useState<number | null>(null);
  return (
    <form
      className="puzzle-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (pick !== null) onSubmit({ pick });
      }}
    >
      {q.passage !== "" && <blockquote className="puzzle-quote">{q.passage}</blockquote>}
      {q.chart && <Chart chart={q.chart} />}
      {q.madeUp && <p className="muted">Made-up numbers, for practice.</p>}
      <p className="puzzle-q">{q.ask}</p>
      <div className="choice-options">
        {q.options.map((text, i) => (
          <button key={i} type="button" className="btn btn-secondary option" aria-pressed={pick === i} disabled={busy} onClick={() => setPick(i)}>
            {`${"ABCDE"[i]}. ${text}`}
          </button>
        ))}
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy || pick === null}>
        Check
      </button>
    </form>
  );
}
