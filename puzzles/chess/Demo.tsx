"use client";

import type { DemoProps } from "../_engine/kit";
import { board, NAMES } from "./board";
import { Piece } from "./Piece";
import css from "./styles.module.css";

// The position read only, for How it works. `answer` ({ move: "a1a8" }) is drawn played: the piece moved, its from
// and to squares marked.
export default function ChessDemo({ board: b, answer }: DemoProps) {
  const q = b as { fen: string; toMove: "White" | "Black" };
  const a = answer as { move: string } | null;
  const from = a ? a.move.slice(0, 2) : null;
  const to = a ? a.move.slice(2, 4) : null;
  const rows = board(q.fen, q.toMove === "White");
  let moving: string | null = null;
  if (a) for (const row of rows) for (const s of row) if (s.square === from) moving = s.piece;
  if (moving && a && a.move.length === 5) moving = moving === moving.toUpperCase() ? a.move[4].toUpperCase() : a.move[4];
  const at = (square: string, piece: string | null) => (!a ? piece : square === from ? null : square === to ? moving : piece);
  return (
    <div className={css["chess-board"]} role="img" aria-label={`Chess board, ${q.toMove} to move${a ? `, ${from} to ${to}` : ""}`}>
      {rows.map((row, i) => (
        <div key={i} className={css["chess-row"]}>
          {row.map((s) => {
            const piece = at(s.square, s.piece);
            return (
              <span key={s.square} className={`${css["chess-sq"]}${s.dark ? " dark" : ""}${s.square === from || s.square === to ? " picked" : ""}`} title={piece ? `${s.square} ${piece === piece.toUpperCase() ? "white" : "black"} ${NAMES[piece.toLowerCase()]}` : s.square}>
                {piece ? <Piece piece={piece} /> : null}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
