import type { Cell } from "../_engine/poly";

// The board: a `w` by `h` frame with the gap's squares left empty. Shared by View.tsx and Demo.tsx.
export default function TangramBoard({ w, h, gap }: { w: number; h: number; gap: Cell[] }) {
  const inGap = new Set(gap.map((c) => `${c[0]},${c[1]}`));
  const squares: { x: number; y: number }[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) squares.push({ x, y });
  return (
    <svg viewBox={`0 0 ${w * 20 + 8} ${h * 20 + 8}`} className="shape-svg" role="img" aria-label="The board">
      {squares.map(({ x, y }) => (
        <rect key={`${x},${y}`} className={inGap.has(`${x},${y}`) ? "poly-gap" : "poly-frame"} x={4 + x * 20} y={4 + y * 20} width={20} height={20} />
      ))}
    </svg>
  );
}
