import type { CSSProperties } from "react";
import type { ResultProps } from "../_engine/kit";
import css from "./styles.module.css";

type Show = { size: number; cells: number[]; picked: number[] };

export default function PatternRecallResult({ show }: ResultProps) {
  const { size, cells, picked } = show as Show;
  return (
    <div className={css["pattern-grid"]} style={{ "--n": size } as CSSProperties}>
      {Array.from({ length: size * size }, (_, i) => {
        const lit = cells.includes(i);
        const got = picked.includes(i);
        return <div key={i} className={`${css["pattern-cell"]}${lit && got ? " on" : lit ? " missed" : got ? " wrong" : ""}`} />;
      })}
    </div>
  );
}
