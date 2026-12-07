import css from "./styles.module.css";
// A glyph: three strokes on a 3 by 3 grid of dots, drawn from its 12-bit mask (see index.ts).
export default function Glyph({ mask }: { mask: number }) {
  const strokes: [number, number, number, number][] = [];
  for (let bit = 0; bit < 12; bit++) {
    if (!(mask & (1 << bit))) continue;
    if (bit < 6) {
      const r = Math.floor(bit / 2);
      const c = bit % 2;
      strokes.push([c, r, c + 1, r]);
    } else {
      const r = Math.floor((bit - 6) / 3);
      const c = (bit - 6) % 3;
      strokes.push([c, r, c, r + 1]);
    }
  }
  return (
    <svg viewBox="0 0 24 24" className={css["glyph"]} aria-hidden="true">
      {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <circle key={`${r}${c}`} cx={4 + 8 * c} cy={4 + 8 * r} r={1.2} />))}
      {strokes.map(([c1, r1, c2, r2], k) => (
        <line key={k} x1={4 + 8 * c1} y1={4 + 8 * r1} x2={4 + 8 * c2} y2={4 + 8 * r2} />
      ))}
    </svg>
  );
}
