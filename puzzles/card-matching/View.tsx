"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { cols: number; cards: string[] };

export default function CardMatchingView({ question, busy, onSubmit }: ViewProps) {
  const { cols, cards } = question as Question;
  const [up, setUp] = useState<number[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  const flips = useRef<number[]>([]);
  const locked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const flip = (i: number) => {
    if (busy || locked.current || up.includes(i) || done.includes(i)) return;
    flips.current = [...flips.current, i];
    const now = [...up, i];
    setUp(now);
    if (now.length < 2) return;
    setTurns((t) => t + 1);
    if (cards[now[0]] === cards[now[1]]) {
      const all = [...done, ...now];
      setDone(all);
      setUp([]);
      if (all.length === cards.length) onSubmit({ flips: flips.current });
      return;
    }
    locked.current = true;
    timer.current = setTimeout(() => {
      setUp([]);
      locked.current = false;
    }, 1000);
  };

  return (
    <div className="puzzle-form">
      <p className="puzzle-q">Find every pair.</p>
      <p className="muted">Turns: {turns}</p>
      <div className={css["memory-grid"]} style={{ "--n": cols } as CSSProperties}>
        {cards.map((letter, i) => {
          const matched = done.includes(i);
          const shown = matched || up.includes(i);
          return (
            <button key={i} type="button" className={`${css["memory-card"]}${matched ? " done" : shown ? " up" : ""}`} disabled={matched} aria-label={`Card ${i + 1}`} onClick={() => flip(i)}>
              {shown ? letter : ""}
            </button>
          );
        })}
      </div>
    </div>
  );
}
