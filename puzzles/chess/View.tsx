"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import { board, NAMES } from "./board";
import { Piece } from "./Piece";
import css from "./styles.module.css";

export default function ChessView({ question, busy, onSubmit }: ViewProps) {
  const q = question as { fen: string; toMove: "White" | "Black" };
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const rows = board(q.fen, q.toMove === "White");
  const click = (square: string) => {
    if (!from || to) {
      setFrom(square);
      setTo(null);
    } else if (square === from) setFrom(null);
    else setTo(square);
  };
  return (
    <div className="puzzle-form">
      <p className="puzzle-q">{q.toMove} to move. Find the best move.</p>
      <div className={css["chess-board"]} role="grid" aria-label="Chess board">
        {rows.map((row, i) => (
          <div key={i} role="row" className={css["chess-row"]}>
            {row.map((s) => (
              <button
                key={s.square}
                type="button"
                role="gridcell"
                className={`${css["chess-sq"]}${s.dark ? " dark" : ""}${s.square === from || s.square === to ? " picked" : ""}`}
                aria-label={`${s.square}${s.piece ? ` ${s.piece === s.piece.toUpperCase() ? "white" : "black"} ${NAMES[s.piece.toLowerCase()]}` : ""}`}
                onClick={() => click(s.square)}
              >
                {s.piece ? <Piece piece={s.piece} /> : null}
              </button>
            ))}
          </div>
        ))}
      </div>
      <p className="muted">{from ? `From ${from}${to ? ` to ${to}` : ", now pick where it goes"}` : "Pick the piece to move."}</p>
      <button type="button" className="btn btn-primary" disabled={busy || !from || !to} onClick={() => from && to && onSubmit({ move: `${from}${to}` })}>
        Play this move
      </button>
    </div>
  );
}
