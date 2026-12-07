"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import { GoBoard } from "./board";

type Question = { task: "most" | "capture"; black: number[]; white: number[]; target: number[] | null };

const pointName = (p: number) => `${"ABCDEFG"[p % 7]}${7 - Math.floor(p / 7)}`;

export default function GoCaptureView({ question, busy, onSubmit }: ViewProps) {
  const q = question as Question;
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (picked !== null) onSubmit({ point: picked }); }}>
      <p className="puzzle-q">{q.task === "most" ? "Black to play. Capture as many white stones as you can with one move." : "Black to play. Capture the marked white stones, whatever White does."}</p>
      <GoBoard black={q.black} white={q.white} target={q.target} picked={picked} onPick={setPicked} />
      <p className="muted">{picked === null ? "Pick a point." : `Your move: ${pointName(picked)}`}</p>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy || picked === null}>Play this move</button>
      </div>
    </form>
  );
}
