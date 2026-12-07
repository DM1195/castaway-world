"use client";

import { useState } from "react";
import { parseNumber, type ViewProps } from "../_engine/kit";

export default function NumberSequenceView({ question, busy, onSubmit }: ViewProps) {
  const { terms } = question as { terms: number[] };
  const [text, setText] = useState("");
  const value = parseNumber(text);
  const ok = value !== null && Number.isInteger(value);
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (ok) onSubmit({ value }); }}>
      <p className="puzzle-q">{terms.join(", ")}, ?</p>
      <label className="field">
        <span className="label">Next number</span>
        <input className="input" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || !ok}>Check</button>
      </div>
    </form>
  );
}
