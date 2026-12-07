"use client";

import type { DemoProps } from "../_engine/kit";
import { GoBoard } from "./board";

type Board = { task: "most" | "capture"; black: number[]; white: number[]; target: number[] | null };

// The board read only, for How it works and lessons. `highlight`: points to light (number[]). `answer` ({ point }) is
// drawn as a black stone with a ring. A tap answers { point }.
export default function GoDemo({ board, highlight, answer, onTap }: DemoProps) {
  const b = board as Board;
  const a = answer as { point: number } | null;
  return (
    <GoBoard
      black={a ? [...b.black, a.point] : b.black}
      white={b.white}
      target={b.target}
      picked={a ? a.point : null}
      dots={(highlight as number[] | null) ?? []}
      onPick={onTap ? (point) => onTap({ point }) : undefined}
    />
  );
}
