"use client";

import type { DemoProps } from "../_engine/kit";

// A lesson board: the question, the chances to pick from as fractions, and the true chance.
type Board = { text: string; options: [number, number][]; num: number; den: number };

// The question and its options, for lessons. `highlight` (an option's index) and `answer` ({ pick }) mark an option;
// with `onTap` each option is a button that taps { pick }.
export default function OddsDemo({ board, highlight, answer, onTap }: DemoProps) {
  const { text, options } = board as Board;
  const pick = (answer as { pick: number } | null)?.pick ?? null;
  return (
    <div className="puzzle-form">
      <p className="puzzle-q">{text}</p>
      <div className="choice-options">
        {options.map(([a, b], i) => {
          const pressed = highlight === i || pick === i ? "true" : undefined;
          return onTap ? (
            <button key={i} type="button" className="btn btn-secondary btn-sm" aria-pressed={pressed} onClick={() => onTap({ pick: i })}>
              {`${a}/${b}`}
            </button>
          ) : (
            <span key={i} className="option" aria-pressed={pressed}>
              {`${a}/${b}`}
            </span>
          );
        })}
      </div>
    </div>
  );
}
