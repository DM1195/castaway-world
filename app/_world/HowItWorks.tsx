"use client";

import { Suspense, useState } from "react";
import type { How } from "../../puzzles/_engine/kit";
import { Demo } from "./demos";

// What a puzzle type is and how to play it. Shown before a type's first puzzle and from its card.
// Little to read up front: the one-line summary and one example to try, with its answer behind a button.
// The tips and the other examples are one click away. A visual type draws its example on its own board, then the
// answer on the same board.
export default function HowItWorks({ type, title, how, onClose, startLabel, onStart }: { type: string; title: string; how: How; onClose: () => void; startLabel: string | null; onStart: (() => void) | null }) {
  const [shown, setShown] = useState(0);
  const [answered, setAnswered] = useState(false);
  const example = how.examples[shown];
  return (
    <section className="box how-it-works" aria-label={`How ${title} works`}>
      <h2 className="box-title">{title}</h2>
      <p className="how-summary">{how.summary}</p>
      <div className="how-example">
        <p className="label">Try one</p>
        {example.show && <ExampleBoard type={type} board={example.show.board} answer={answered ? example.show.answer : null} />}
        <p>
          <strong>{example.question}</strong>
        </p>
        {answered ? (
          <>
            <p>Answer: {example.answer}</p>
            <p className="muted">{example.why}</p>
          </>
        ) : (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAnswered(true)}>
            Show answer
          </button>
        )}
        {answered && how.examples.length > 1 && (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setShown((shown + 1) % how.examples.length);
              setAnswered(false);
            }}
          >
            Another example
          </button>
        )}
      </div>
      <details className="how-tips">
        <summary>Tips ({how.steps.length})</summary>
        <ol className="clue-list">
          {how.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>
      <div className="button-row">
        {onStart && startLabel && (
          <button type="button" className="btn btn-primary" onClick={onStart}>
            {startLabel}
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>
    </section>
  );
}

function ExampleBoard({ type, board, answer }: { type: string; board: unknown; answer: unknown }) {
  return (
    <Suspense fallback={null}>
      <Demo type={type} board={board} highlight={null} answer={answer} onTap={null} />
    </Suspense>
  );
}
