import css from "./styles.module.css";
// One picture of the pair, shared by View.tsx and Demo.tsx. With `onToggle` each square is a tap target; `marked`
// squares get a mark.
type Item = { shape: number; color: number } | null;

function Drawn({ item, x, y }: { item: NonNullable<Item>; x: number; y: number }) {
  const cls = css[`shape-${item.color}`];
  const at = (dx: number, dy: number) => `${x + dx},${y + dy}`;
  if (item.shape === 0) return <circle className={cls} cx={x + 20} cy={y + 20} r={13} />;
  if (item.shape === 1) return <rect className={cls} x={x + 8} y={y + 8} width={24} height={24} />;
  if (item.shape === 2) return <polygon className={cls} points={[at(20, 6), at(34, 32), at(6, 32)].join(" ")} />;
  return <polygon className={cls} points={[at(20, 5), at(35, 20), at(20, 35), at(5, 20)].join(" ")} />;
}

export default function Picture({ cols, rows, items, marked, onToggle }: { cols: number; rows: number; items: Item[]; marked: number[]; onToggle?: (i: number) => void }) {
  return (
    <svg viewBox={`0 0 ${cols * 40} ${rows * 40}`} className={css["spot-svg"]}>
      {items.map((item, i) => {
        const x = (i % cols) * 40;
        const y = Math.floor(i / cols) * 40;
        return (
          <g key={i}>
            {item && <Drawn item={item} x={x} y={y} />}
            {onToggle && <rect className={css["spot-hit"]} x={x} y={y} width={40} height={40} role="button" aria-label={`Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`} onClick={() => onToggle(i)} />}
            {marked.includes(i) && <rect className={css["spot-mark"]} x={x + 2} y={y + 2} width={36} height={36} />}
          </g>
        );
      })}
    </svg>
  );
}
