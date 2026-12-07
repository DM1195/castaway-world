import type { ResultProps } from "../_engine/kit";
import { GoBoard } from "./board";

type Show = { black: number[]; white: number[]; target: number[] | null; main: { point: number | null; color: "black" | "white" }[] };

export default function GoCaptureResult({ show }: ResultProps) {
  const { black, white, target, main } = show as Show;
  const numbers = main.flatMap((m) => (m.point === null ? [] : [{ point: m.point, color: m.color }])).map((m, i) => ({ ...m, label: String(i + 1) }));
  return (
    <div>
      <GoBoard black={black} white={white} target={target} numbers={numbers} />
      <p className="muted">Numbers show the moves in order.</p>
    </div>
  );
}
