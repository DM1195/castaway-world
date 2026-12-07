"use client";
import { useState } from "react";
import type { ViewProps } from "../_engine/kit";

export default function View({ question, busy, onSubmit }: ViewProps) {
  const q = question as { cues: string[] };
  const [text, setText] = useState("");
  return (
    <form
      className="puzzle-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ text });
      }}
    >
      <p className="puzzle-q">{q.cues.join(" · ")}</p>
      <label className="field">
        <span className="label">The word that goes with all three</span>
        <input className="input" autoFocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy || text.trim() === ""}>
        Check
      </button>
    </form>
  );
}
