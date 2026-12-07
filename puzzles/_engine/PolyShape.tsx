import { normalize, type Cell } from "./poly";

// Draws one shape centred in a `side` by `side` square of cells. The View picks `side` as the largest width or
// height among every shape it draws, so all of them are at one scale.
export default function PolyShape({ cells, side, label }: { cells: Cell[]; side: number; label: string }) {
  const shape = normalize(cells);
  const width = Math.max(...shape.map((c) => c[0])) + 1;
  const height = Math.max(...shape.map((c) => c[1])) + 1;
  const dx = (side - width) / 2;
  const dy = (side - height) / 2;
  const size = side * 20 + 8;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="shape-svg" role="img" aria-label={label}>
      {shape.map(([cx, cy]) => (
        <rect key={`${cx},${cy}`} className="poly-cell" x={4 + (dx + cx) * 20} y={4 + (dy + cy) * 20} width={20} height={20} />
      ))}
    </svg>
  );
}
