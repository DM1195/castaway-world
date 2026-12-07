"use client";

import Chart from "../_engine/Chart";
import type { ChoiceQuestion } from "../_engine/choice";
import type { DemoProps } from "../_engine/kit";

// The chart question read only, as ChoiceView draws it, for How it works. With `answer` ({ pick }) that option is
// marked chosen.
export default function ReadTheChartDemo({ board, answer }: DemoProps) {
  const q = board as ChoiceQuestion;
  const pick = (answer as { pick: number } | null)?.pick ?? null;
  return (
    <div className="puzzle-form">
      {q.passage !== "" && <blockquote className="puzzle-quote">{q.passage}</blockquote>}
      {q.chart && <Chart chart={q.chart} />}
      {q.madeUp && <p className="muted">Made-up numbers, for practice.</p>}
      <p className="puzzle-q">{q.ask}</p>
      <div className="choice-options">
        {q.options.map((text, i) => (
          <span key={i} className="btn btn-secondary option" aria-pressed={pick === i}>
            {`${"ABCDE"[i]}. ${text}`}
          </span>
        ))}
      </div>
    </div>
  );
}
