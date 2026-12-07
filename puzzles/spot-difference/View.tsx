"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import Picture from "./Picture";
import css from "./styles.module.css";

type Item = { shape: number; color: number } | null;
type Question = { cols: number; rows: number; left: Item[]; right: Item[] };

export default function SpotDifferenceView({ question, busy, onSubmit }: ViewProps) {
  const { cols, rows, left, right } = question as Question;
  const k = left.filter((item, i) => JSON.stringify(item) !== JSON.stringify(right[i])).length;
  const [marked, setMarked] = useState<number[]>([]);
  const toggle = (i: number) => setMarked((m) => (m.includes(i) ? m.filter((x) => x !== i) : [...m, i]));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (marked.length > 0) onSubmit({ cells: [...marked].sort((a, b) => a - b) }); }}>
      <p className="puzzle-q">Mark every difference on the right picture. There are {k}.</p>
      <div className={css["spot-pair"]}>
        <figure>
          <Picture cols={cols} rows={rows} items={left} marked={[]} />
          <figcaption>Left</figcaption>
        </figure>
        <figure>
          <Picture cols={cols} rows={rows} items={right} marked={marked} onToggle={toggle} />
          <figcaption>Right</figcaption>
        </figure>
      </div>
      <p className="muted">Marked {marked.length} of {k}.</p>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || marked.length === 0}>Done</button>
      </div>
    </form>
  );
}
