"use client";
import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

export default function View({ question, busy, onSubmit }: ViewProps) {
  const q = question as { words: string[] };
  const [groups, setGroups] = useState<string[][]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const used = new Set(groups.flat());
  return (
    <div className="puzzle-form">
      <p className="muted">Tap four words that belong together, then Make a group.</p>
      <div className={css["word-grid"]}>
        {q.words
          .filter((w) => !used.has(w))
          .map((w) => (
            <button
              key={w}
              type="button"
              className="btn btn-secondary btn-sm option"
              aria-pressed={picked.includes(w)}
              onClick={() => setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : p.length < 4 ? [...p, w] : p))}
            >
              {w}
            </button>
          ))}
      </div>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={picked.length !== 4}
        onClick={() => {
          setGroups([...groups, picked]);
          setPicked([]);
        }}
      >
        Make a group
      </button>
      {groups.map((g, n) => (
        <div key={n} className={css["word-group"]}>
          <span>{`Group ${n + 1}: ${g.join(", ")}`}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGroups(groups.filter((_, i) => i !== n))}>
            Undo
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-primary" disabled={busy || groups.length !== 4} onClick={() => onSubmit({ groups })}>
        Check
      </button>
    </div>
  );
}
