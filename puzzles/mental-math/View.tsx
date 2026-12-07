"use client";

import { useEffect, useState } from "react";
import { clock, parseNumber, type ViewProps } from "../_engine/kit";

export default function MentalMathView({ question, busy, onSubmit }: ViewProps) {
  const q = question as { text: string; unit: string };
  const [text, setText] = useState("");
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  const value = parseNumber(text);
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (value !== null) onSubmit({ value }); }}>
      <p className="puzzle-q">{q.text} <span className="muted">{clock(seconds)}</span></p>
      <label className="field">
        <span className="label">Answer{q.unit ? ` (${q.unit})` : ""}, one decimal is enough</span>
        <input className="input" inputMode="decimal" autoFocus value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy || value === null}>Check</button>
    </form>
  );
}
