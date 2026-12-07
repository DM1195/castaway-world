"use client";

import { Suspense, useState, useTransition } from "react";
import type { Lesson } from "../../puzzles/_engine/kit";
import { finishLessonAction } from "./actions";
import { Demo } from "./demos";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// A lesson: one step at a time on the type's own board, each with one sentence and either Next or a tap to make;
// then one guided try with hints. Finishing or skipping it records it, and the next puzzle is one level easier.
export default function LessonRun({ type, title, lesson, onDone }: { type: string; title: string; lesson: Lesson; onDone: () => void }) {
  const [at, setAt] = useState(0);
  const [wrong, setWrong] = useState(false);
  const [hints, setHints] = useState(0);
  const [solved, setSolved] = useState(false);
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const trying = at >= lesson.steps.length;
  const step = trying ? null : lesson.steps[at];
  const next = () => {
    setAt(at + 1);
    setWrong(false);
  };
  const finish = () =>
    start(async () => {
      const res = await finishLessonAction(type, lesson.key);
      if (res.ok) onDone();
      else setError(res.error);
    });
  const tap = (answer: unknown) => {
    if (step) {
      if (same(answer, step.tap)) next();
      else setWrong(true);
    } else if (same(answer, lesson.tryIt.answer)) {
      setSolved(true);
      setWrong(false);
    } else setWrong(true);
  };
  return (
    <section className="box lesson-run" aria-label={`${title} lesson`}>
      <p className="label">{`${title} lesson · ${trying ? "Your try" : `Step ${at + 1} of ${lesson.steps.length}`}`}</p>
      <h2 className="box-title">{lesson.title}</h2>
      <Suspense fallback={<p className="muted">Loading the board.</p>}>
        {step ? (
          <Demo key={at} type={type} board={step.board} highlight={step.highlight} answer={null} onTap={step.tap === null ? null : tap} />
        ) : (
          <Demo key="try" type={type} board={lesson.tryIt.board} highlight={null} answer={solved ? lesson.tryIt.answer : null} onTap={solved ? null : tap} />
        )}
      </Suspense>
      <p className="lesson-say">{step ? step.say : solved ? "That is it. Back to the puzzles, one level easier." : "Now you. Tap your move."}</p>
      {wrong && <p className="muted">Not quite. Look at what is lit.</p>}
      {!step && !solved && hints > 0 && (
        <ol className="clue-list">
          {lesson.tryIt.hints.slice(0, hints).map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        {step && step.tap === null && (
          <button type="button" className="btn btn-primary" onClick={next}>
            Next
          </button>
        )}
        {!step && !solved && hints < lesson.tryIt.hints.length && (
          <button type="button" className="btn btn-secondary" onClick={() => setHints(hints + 1)}>
            Hint
          </button>
        )}
        {solved && (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={finish}>
            Back to the puzzles
          </button>
        )}
        {!solved && (
          <button type="button" className="link-btn" disabled={busy} onClick={finish}>
            Skip the lesson
          </button>
        )}
      </div>
    </section>
  );
}
