"use client";

import type { DemoProps } from "../_engine/kit";
import css from "./styles.module.css";

type Board = { heaps: number[]; misere: boolean };
// Counters to light: `count` counters from `from` (0-based, from the left; count 1 when left out), or a whole block.
export type NimLight = { heap: number; from: number; count?: number } | { heap: number; block: 8 | 4 | 2 | 1 };

// A heap's blocks of 8, 4, 2 and 1, biggest first, left to right: 6 is 4 then 2.
export function blocksOf(size: number): number[] {
  return [8, 4, 2, 1].filter((b) => size & b);
}

// The heaps read only, each drawn as its blocks with a gap between them, for How it works and lessons. `answer`
// ({ heap, take }) fades the counters taken. A tap on a counter answers { heap, take } as the puzzle does.
export default function NimDemo({ board, highlight, answer, onTap }: DemoProps) {
  const { heaps, misere } = board as Board;
  const lights = (highlight as NimLight[] | null) ?? [];
  const a = answer as { heap: number; take: number } | null;
  const lit = (heap: number, j: number, block: number) =>
    lights.some((l) => l.heap === heap && ("block" in l ? l.block === block : j >= l.from && j < l.from + (l.count ?? 1)));
  return (
    <div className={css["nim-heaps"]} aria-label={`Heaps ${heaps.join(", ")}. ${misere ? "Last counter loses." : "Last counter wins."}`}>
      {heaps.map((size, heap) => {
        let j = 0;
        return (
          <div key={heap} className={css["nim-row"]}>
            <span>Heap {heap + 1}</span>
            {blocksOf(size).map((block) => (
              <span key={block} className={css["nim-block"]}>
                {Array.from({ length: block }, () => {
                  const k = j++;
                  const cls = `${css["nim-dot"]}${lit(heap, k, block) ? " lit" : ""}${a && a.heap === heap && size - k <= a.take ? " taken" : ""}`;
                  return onTap ? (
                    <button key={k} type="button" className={cls} aria-label={`Heap ${heap + 1}, counter ${k + 1}`} onClick={() => onTap({ heap, take: size - k })} />
                  ) : (
                    <span key={k} className={cls} />
                  );
                })}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}
