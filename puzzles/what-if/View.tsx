"use client";
import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import { countEffects } from "./count";

export default function View({ question, busy, onSubmit }: ViewProps) {
  const q = question as { text: string };
  const [text, setText] = useState("");
  return (
    <form
      className="puzzle-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ text });
      }}
    >
      <p className="puzzle-q">{q.text}</p>
      <p className="muted">One effect per line, four words or more. Start with what changes first, then what that leads to.</p>
      <label className="field">
        <span className="label">{`Effects: ${countEffects(text)}`}</span>
        <textarea className="input" rows={8} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy || countEffects(text) === 0}>
        Check
      </button>
    </form>
  );
}
