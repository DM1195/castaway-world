"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";

function words(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export default function EditDrillView({ question, busy, onSubmit }: ViewProps) {
  const q = question as { text: string; words: number; file: string | null };
  const [text, setText] = useState(q.text);
  const cut = Math.max(0, Math.round((1 - words(text) / q.words) * 100));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSubmit({ text }); }}>
      <p className="muted">Cut it by 30% and keep the point.{q.file ? ` From your draft ${q.file}.` : ""}</p>
      <blockquote className="puzzle-quote">{q.text}</blockquote>
      <label className="field">
        <span className="label">Your version: {words(text)} words, {cut}% cut</span>
        <textarea className="input" rows={7} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>Check</button>
    </form>
  );
}
