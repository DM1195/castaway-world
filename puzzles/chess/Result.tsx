"use client";

import { Chess } from "chess.js";
import { useMemo, useState } from "react";
import type { ResultProps } from "../_engine/kit";
import { board } from "./board";
import { Piece } from "./Piece";
import css from "./styles.module.css";

type Show = { fen: string; line: { uci: string; san: string }[]; played: string | null };

const play = (game: Chess, uci: string) => game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

// The line stepped through on a board: Back and Next, the move list under it, and the owner's own move outlined first.
export default function ChessResult({ show }: ResultProps) {
  const { fen, line, played } = show as Show;
  const [step, setStep] = useState(0);
  const fens = useMemo(() => {
    const game = new Chess(fen);
    const out = [fen];
    for (const m of line) {
      play(game, m.uci);
      out.push(game.fen());
    }
    return out;
  }, [fen, line]);
  const lit = new Set<string>(step > 0 ? [line[step - 1].uci.slice(0, 2), line[step - 1].uci.slice(2, 4)] : []);
  const mine = step === 0 && played !== null && played.slice(0, 4) !== line[0].uci.slice(0, 4) ? new Set([played.slice(0, 2), played.slice(2, 4)]) : new Set<string>();
  return (
    <div className="puzzle-form">
      <div className={css["chess-board"]} role="img" aria-label="The line on a board">
        {board(fens[step], fen.split(" ")[1] === "w").map((row, i) => (
          <div key={i} className={css["chess-row"]}>
            {row.map((s) => (
              <span key={s.square} className={`${css["chess-sq"]}${s.dark ? " dark" : ""}${lit.has(s.square) ? " picked" : ""}${mine.has(s.square) ? ` ${css["chess-played"]}` : ""}`}>
                {s.piece ? <Piece piece={s.piece} /> : null}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="button-row">
        <button type="button" className="btn btn-secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>
          Back
        </button>
        <button type="button" className="btn btn-secondary" disabled={step === line.length} onClick={() => setStep(step + 1)}>
          Next
        </button>
      </div>
      <p>
        {line.map((m, i) => (
          <span key={i}>
            {i > 0 && ", "}
            {i + 1 === step ? <strong>{`${i % 2 === 0 ? "You" : "They"}: ${m.san}`}</strong> : `${i % 2 === 0 ? "You" : "They"}: ${m.san}`}
          </span>
        ))}
      </p>
    </div>
  );
}
