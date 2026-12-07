"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { heaps: number[]; misere: boolean };

export default function NimView({ question, busy, onSubmit }: ViewProps) {
  const { heaps, misere } = question as Question;
  const [move, setMove] = useState<{ heap: number; take: number } | null>(null);
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (move) onSubmit(move); }}>
      <p className="puzzle-q">Your move. {misere ? "Whoever takes the last counter loses." : "Whoever takes the last counter wins."}</p>
      <div className={css["nim-heaps"]}>
        {heaps.map((size, heap) => (
          <div key={heap} className={css["nim-row"]}>
            <span>Heap {heap + 1}</span>
            {Array.from({ length: size }, (_, j) => (
              <button key={j} type="button" className={`${css["nim-dot"]}${move && move.heap === heap && size - j <= move.take ? " taken" : ""}`} aria-label={`Heap ${heap + 1}, counter ${j + 1}`} onClick={() => setMove({ heap, take: size - j })} />
            ))}
          </div>
        ))}
      </div>
      <p className="muted">{move ? `Take ${move.take} from heap ${move.heap + 1}.` : "Click the first counter you want to take."}</p>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || !move}>Make this move</button>
      </div>
    </form>
  );
}
