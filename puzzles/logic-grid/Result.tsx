"use client";

import type { ResultProps } from "../_engine/kit";
import css from "./styles.module.css";

type Show = { people: string[]; attributes: { name: string; values: string[] }[]; solution: number[][]; answer: number[][] };

// The grid read-only. A wrong box shows what you picked, then an arrow and the right value.
export default function LogicGridResult({ show }: ResultProps) {
  const { people, attributes, solution, answer } = show as Show;
  return (
    <div className={css["grid-table"]} role="table" aria-label="Your grid against the answer">
      {people.map((name, person) => (
        <div key={name} className={css["grid-row"]} role="row">
          <span className={css["grid-name"]} role="rowheader">{name}</span>
          {attributes.map((at, attr) => {
            const right = at.values[solution[attr][person]];
            const wrong = answer[attr][person] !== solution[attr][person];
            return (
              <span key={at.name} role="cell">
                <span className="label">{at.name}</span>
                <br />
                <span className={wrong ? css["grid-wrong"] : undefined}>{wrong ? `${at.values[answer[attr][person]]} -> ${right}` : right}</span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
