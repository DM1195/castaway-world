"use client";

import { useState } from "react";
import { parseNumber, type ViewProps } from "../_engine/kit";

export default function FermiView({ question, busy, onSubmit }: ViewProps) {
  const q = question as { question: string; unit: string };
  const [text, setText] = useState("");
  const value = parseNumber(text);
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (value !== null && value > 0) onSubmit({ value }); }}>
      <p className="puzzle-q">{q.question}</p>
      <label className="field">
        <span className="label">Your estimate ({q.unit})</span>
        <input className="input" inputMode="decimal" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="For example 2.5m or 40,000" />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy || value === null || value <= 0}>Check</button>
    </form>
  );
}
