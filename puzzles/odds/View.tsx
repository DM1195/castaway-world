"use client";
import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import { parseOdds, percent } from "./parse";

export default function View({ question, busy, onSubmit }: ViewProps) {
  const q = question as { text: string };
  const [text, setText] = useState("");
  const value = parseOdds(text);
  const hint =
    text.trim() === ""
      ? "Type a fraction (3/28), a percent (10.7%) or a decimal (0.107)."
      : value !== null
        ? `= ${percent(value)}`
        : /^\d*\.?\d+$/.test(text.trim().replace(/,/g, ""))
          ? "Add a % sign for a percent: 50%."
          : "That is not a chance from 0 to 1.";
  return (
    <form
      className="puzzle-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (value !== null) onSubmit({ value });
      }}
    >
      <p className="puzzle-q">{q.text}</p>
      <label className="field">
        <span className="label">Your answer</span>
        <input className="input" autoFocus inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <p className="muted">{hint}</p>
      <button type="submit" className="btn btn-primary" disabled={busy || value === null}>
        Check
      </button>
    </form>
  );
}
