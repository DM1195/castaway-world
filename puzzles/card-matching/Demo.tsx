"use client";

import type { CSSProperties } from "react";
import type { DemoProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { cols: number; cards: string[] };

// The still picture for How it works: every card face up. With `answer` ({ flips }) the pair of the last turn stays
// face up and the other cards are dimmed, as matched cards are.
export default function CardMatchingDemo({ board, answer }: DemoProps) {
  const { cols, cards } = board as Question;
  const flips = (answer as { flips: number[] } | null)?.flips ?? null;
  const pair = flips ? flips.slice(-2) : null;
  return (
    <div className={css["memory-grid"]} style={{ "--n": cols } as CSSProperties}>
      {cards.map((letter, i) => (
        <div key={i} className={`${css["memory-card"]}${pair && !pair.includes(i) ? " done" : " up"}`} aria-label={`Card ${i + 1}: ${letter}`}>
          {letter}
        </div>
      ))}
    </div>
  );
}
