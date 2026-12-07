"use client";
import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import { countUses } from "./count";

export default function View({ question, busy, onSubmit }: ViewProps) {
  const q = question as { object: string };
  const [text, setText] = useState("");
  return (
    <form
      className="puzzle-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ text });
      }}
    >
      <p className="puzzle-q">{`Uses for ${q.object}`}</p>
      <p className="muted">One use per line. Its normal use does not count.</p>
      <label className="field">
        <span className="label">{`Your uses: ${countUses(text)}`}</span>
        <textarea className="input" rows={8} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy || countUses(text) === 0}>
        Check
      </button>
    </form>
  );
}
