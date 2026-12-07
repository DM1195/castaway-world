"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { size: number; cells: number[]; ms: number };

export default function PatternRecallView({ question, busy, onSubmit }: ViewProps) {
  const { size, cells, ms } = question as Question;
  const k = cells.length;
  const [phase, setPhase] = useState<"ready" | "showing" | "picking">("ready");
  const [picked, setPicked] = useState<number[]>([]);

  useEffect(() => {
    if (phase !== "showing") return;
    const done = setTimeout(() => setPhase("picking"), ms);
    return () => clearTimeout(done);
  }, [phase, ms]);

  const style = { "--n": size } as CSSProperties;
  const all = Array.from({ length: size * size }, (_, i) => i);
  if (phase === "ready") {
    return (
      <div className="puzzle-form">
        <p className="puzzle-q">Remember the lit squares.</p>
        <div className="button-row">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setPhase("showing")}>Show me</button>
        </div>
      </div>
    );
  }
  if (phase === "showing") {
    return (
      <div className="puzzle-form">
        <p className="puzzle-q">Remember the lit squares.</p>
        <div className={css["pattern-grid"]} style={style}>
          {all.map((i) => (
            <button key={i} type="button" disabled className={`${css["pattern-cell"]}${cells.includes(i) ? " on" : ""}`} aria-label={`Square ${i + 1}`} />
          ))}
        </div>
      </div>
    );
  }
  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (picked.length === k) onSubmit({ cells: [...picked].sort((a, b) => a - b) }); }}>
      <p className="puzzle-q">Pick the squares that were lit.</p>
      <div className={css["pattern-grid"]} style={style}>
        {all.map((i) => (
          <button key={i} type="button" className={`${css["pattern-cell"]}${picked.includes(i) ? " picked" : ""}`} aria-label={`Square ${i + 1}`} onClick={() => toggle(i)} />
        ))}
      </div>
      <p className="muted">Picked {picked.length} of {k}</p>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || picked.length !== k}>Check</button>
      </div>
    </form>
  );
}
