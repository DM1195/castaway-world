"use client";

import type { DemoProps } from "../_engine/kit";
import css from "./styles.module.css";

// A lesson board also carries `ask` (the person and trait the tap is about) and its clues as data (`rules`).
type Question = { people: string[]; attributes: { name: string; values: string[] }[]; clues: string[]; ask?: { attr: number; person: number } | null };
type Box = { attr: number; person: number; value: number };

// The clues and the classic cross grid, read only, for How it works and lessons: a row per person, a column per
// value, grouped by trait. `answer` ({ grid }, grid[attribute][person] = value index) fills it in: the match in each
// group is marked "Yes", every other box in that row and column "x". `highlight` (boxes) lights boxes; with `onTap`
// and an `ask`, one button per value of the asked trait taps { value }.
export default function LogicGridDemo({ board, highlight, answer, onTap }: DemoProps) {
  const q = board as Question;
  const grid = (answer as { grid?: number[][] } | null)?.grid ?? null;
  const lit = (highlight as Box[] | null) ?? [];
  const ask = q.ask ?? null;
  return (
    <div className="puzzle-form">
      <ol className="clue-list">
        {q.clues.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <div className={css["lg-wrap"]}>
        <table className={css["lg-table"]}>
          <thead>
            <tr>
              <th />
              {q.attributes.map((at) => (
                <th key={at.name} colSpan={at.values.length} className={css["lg-group"]}>
                  {at.name}
                </th>
              ))}
            </tr>
            <tr>
              <th />
              {q.attributes.flatMap((at) => at.values.map((v, i) => <th key={`${at.name}-${v}`} className={i === 0 ? css["lg-first"] : undefined}>{v}</th>))}
            </tr>
          </thead>
          <tbody>
            {q.people.map((name, person) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                {q.attributes.flatMap((at, attr) =>
                  at.values.map((v, i) => {
                    const mark = grid === null ? "" : grid[attr][person] === i ? "Yes" : "x";
                    const classes = [i === 0 ? css["lg-first"] : "", mark === "Yes" ? css["lg-yes"] : "", lit.some((b) => b.attr === attr && b.person === person && b.value === i) ? "lit" : "", ask && ask.attr === attr && ask.person === person ? "ask" : ""].filter(Boolean).join(" ");
                    return (
                      <td key={`${at.name}-${v}`} className={classes || undefined}>
                        {mark}
                      </td>
                    );
                  }),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {onTap && ask && (
        <div className="choice-options">
          {q.attributes[ask.attr].values.map((v, i) => (
            <button key={v} type="button" className="btn btn-secondary btn-sm" onClick={() => onTap({ value: i })}>
              {v}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
