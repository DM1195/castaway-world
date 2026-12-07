"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { letters: string };

export default function AnagramsView({ question, busy, onSubmit, onHint, hints }: ViewProps) {
  const { letters } = question as Question;
  const [word, setWord] = useState("");
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (word.trim()) onSubmit({ word }); }}>
      <p className={css["anagram-letters"]}>{letters}</p>
      {hints.length > 0 && (
        <ul className="clue-list">
          {hints.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      )}
      <input className="input" aria-label="Your word" autoComplete="off" spellCheck={false} value={word} onChange={(e) => setWord(e.target.value)} />
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || !/[a-z]/i.test(word)}>Check</button>
        {onHint && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onHint({ known: hints.length })}>Hint</button>
        )}
      </div>
    </form>
  );
}
