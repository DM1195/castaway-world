"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import { emptyMarks, gridOf, tap } from "./marks";
import css from "./styles.module.css";

type Question = { people: string[]; attributes: { name: string; values: string[] }[]; clues: string[] };

const WORD = ["blank", "crossed out", "yes"];

export default function LogicGridView({ question, busy, onSubmit, onHint, hints }: ViewProps) {
  const q = question as Question;
  const [marks, setMarks] = useState(() => emptyMarks(q.people.length, q.attributes.map((a) => a.values.length)));
  const [attr, setAttr] = useState(0);
  const [struck, setStruck] = useState<Set<number>>(() => new Set());
  const grid = gridOf(marks);
  const full = grid.every((row) => row.every((v) => v >= 0));
  const shown = q.attributes[attr];
  const strike = (i: number) =>
    setStruck((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (full) onSubmit({ grid }); }}>
      {hints.length > 0 && (
        <ul className="hint-list">
          {hints.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      )}
      <details className={css["clue-fold"]} open>
        <summary>Clues ({q.clues.length})</summary>
        <ol className="clue-list">
          {q.clues.map((c, i) => (
            <li key={c}>
              <button type="button" className={css["clue-strike"]} aria-pressed={struck.has(i)} onClick={() => strike(i)}>
                {c}
              </button>
            </li>
          ))}
        </ol>
      </details>
      <div className="option-row">
        {q.attributes.map((a, i) => {
          const ticked = grid[i].filter((v) => v >= 0).length;
          return (
            <button key={a.name} type="button" className={"btn btn-sm option " + (i === attr ? "btn-primary" : "btn-secondary")} aria-pressed={i === attr} onClick={() => setAttr(i)}>
              {`${a.name} · ${ticked} of ${q.people.length}`}
            </button>
          );
        })}
      </div>
      <table className={`${css["lg-table"]} ${css["lg-play"]}`}>
        <thead>
          <tr>
            <th />
            {shown.values.map((v) => (
              <th key={v}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {q.people.map((name, person) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {shown.values.map((v, value) => {
                const mark = marks[attr][person][value];
                return (
                  <td key={v}>
                    <button type="button" className={css["lg-box"]} data-mark={mark} aria-label={`${name}, ${v}: ${WORD[mark]}`} onClick={() => setMarks((m) => tap(m, attr, person, value))}>
                      {mark === 0 ? "" : mark === 1 ? "x" : "Yes"}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || !full}>Check</button>
        {onHint && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onHint({ grid })}>
            Hint
          </button>
        )}
      </div>
    </form>
  );
}
