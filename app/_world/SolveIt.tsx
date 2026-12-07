"use client";

// Solve it yourself (11-written-content.md section 1): the day's trial puzzle as picks (or typed words), checked on
// the server. Each wrong try shows how many answers are not right yet and the next hint, in the written order.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { SolveResult } from "../../engine/deals";
import type { PublicSolve } from "../../engine/solve";
import { solveTrialAction } from "./actions";
import { GOOD_LABELS } from "./format";

export default function SolveIt({ solve }: { solve: PublicSolve }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [answers, setAnswers] = useState<string[][]>(() => solve.rows.map((r) => r.fields.map(() => "")));
  const [wrongTries, setWrongTries] = useState(0);
  const [last, setLast] = useState<SolveResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (i: number, j: number, v: string) => setAnswers(answers.map((row, a) => (a === i ? row.map((x, b) => (b === j ? v : x)) : row)));
  const check = () =>
    start(async () => {
      const res = await solveTrialAction(solve.key, answers);
      if (!res.ok) return setError(res.error);
      setError(null);
      setLast(res.value);
      if (res.value.solved) router.refresh();
      else setWrongTries(wrongTries + 1);
    });
  const hint = wrongTries > 0 ? solve.hints[wrongTries - 1] : undefined;
  return (
    <section className="box" aria-label="Solve it yourself">
      <h2 className="box-title">{`${solve.ally}: solve it yourself`}</h2>
      <p className="muted">{solve.how}</p>
      {solve.intro && <p className="muted">{solve.intro}</p>}
      {solve.rows.map((row, i) => (
        <div key={i} className="solve-row">
          <p>{row.prompt}</p>
          {row.fields.map((f, j) =>
            f.options ? (
              <select key={j} className="input" aria-label={f.label} value={answers[i][j]} onChange={(e) => set(i, j, e.target.value)}>
                <option value="">Pick</option>
                {f.options.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <input key={j} className="input" aria-label={f.label} maxLength={40} value={answers[i][j]} onChange={(e) => set(i, j, e.target.value)} />
            ),
          )}
        </div>
      ))}
      {last?.solved ? (
        <>
          <p>Solved.</p>
          {solve.reads && <p className="muted">{solve.reads}</p>}
          {last.found && <p>{`You found ${GOOD_LABELS[last.found].toLowerCase()}.`}</p>}
        </>
      ) : (
        <>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={check}>
            Check
          </button>
          {last && <p className="muted">{`${last.wrong} ${last.wrong === 1 ? "answer is" : "answers are"} not right yet.`}</p>}
          {hint && <p className="muted">{hint}</p>}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
