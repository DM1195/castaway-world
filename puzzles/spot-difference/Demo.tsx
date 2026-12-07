"use client";

import type { DemoProps } from "../_engine/kit";
import Picture from "./Picture";
import css from "./styles.module.css";

type Item = { shape: number; color: number } | null;
type Question = { cols: number; rows: number; left: Item[]; right: Item[] };

// The two pictures read only, for How it works. `answer` ({ cells }) is drawn as marks on the right picture.
export default function SpotDifferenceDemo({ board, answer }: DemoProps) {
  const { cols, rows, left, right } = board as Question;
  const marked = (answer as { cells: number[] } | null)?.cells ?? [];
  return (
    <div className={css["spot-pair"]}>
      <figure>
        <Picture cols={cols} rows={rows} items={left} marked={[]} />
        <figcaption>Left</figcaption>
      </figure>
      <figure>
        <Picture cols={cols} rows={rows} items={right} marked={marked} />
        <figcaption>Right</figcaption>
      </figure>
    </div>
  );
}
