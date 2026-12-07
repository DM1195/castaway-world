import css from "./styles.module.css";
// The drawing shared by View.tsx and Demo.tsx: the fold steps with the punch, and one opened sheet.
type Fold = "L" | "R" | "T" | "B";
type Region = { x0: number; x1: number; y0: number; y1: number };

const TEXT: Record<Fold, string> = { L: "Fold the left half over to the right.", R: "Fold the right half over to the left.", T: "Fold the top half down.", B: "Fold the bottom half up." };

const hole = (sq: number) => <circle key={sq} className={css["paper-hole"]} cx={(sq % 8) * 10 + 5} cy={Math.floor(sq / 8) * 10 + 5} r={3} />;
const box = (cls: string, r: Region) => <rect className={cls} x={r.x0 * 10} y={r.y0 * 10} width={(r.x1 - r.x0) * 10} height={(r.y1 - r.y0) * 10} />;

// Each fold: the region before it, the half that folds over, the line; and the region left after the last fold.
function foldsOf(folds: Fold[]): { steps: { f: Fold; before: Region; moving: Region; line: number; sideways: boolean }[]; region: Region } {
  let region: Region = { x0: 0, x1: 8, y0: 0, y1: 8 };
  const steps = [];
  for (const f of folds) {
    const before = region;
    const sideways = f === "L" || f === "R";
    const line = sideways ? (before.x0 + before.x1) / 2 : (before.y0 + before.y1) / 2;
    const moving: Region = f === "L" ? { ...before, x1: line } : f === "R" ? { ...before, x0: line } : f === "T" ? { ...before, y1: line } : { ...before, y0: line };
    region = f === "L" ? { ...before, x0: line } : f === "R" ? { ...before, x1: line } : f === "T" ? { ...before, y0: line } : { ...before, y1: line };
    steps.push({ f, before, moving, line, sideways });
  }
  return { steps, region };
}

export function FoldSteps({ folds, punches }: { folds: Fold[]; punches: number[] }) {
  const { steps, region } = foldsOf(folds);
  return (
    <div className={css["paper-steps"]}>
      {steps.map((s, i) => (
        <figure key={i}>
          <svg viewBox="-5 -5 90 90" className={css["paper-svg"]} aria-hidden="true">
            <rect className={css["paper-ghost"]} x={0} y={0} width={80} height={80} />
            {box(css["paper-sheet"], s.before)}
            {box(css["paper-moving"], s.moving)}
            {s.sideways ? <line className={css["paper-fold"]} x1={s.line * 10} y1={s.before.y0 * 10} x2={s.line * 10} y2={s.before.y1 * 10} /> : <line className={css["paper-fold"]} x1={s.before.x0 * 10} y1={s.line * 10} x2={s.before.x1 * 10} y2={s.line * 10} />}
          </svg>
          <figcaption>{i + 1}. {TEXT[s.f]}</figcaption>
        </figure>
      ))}
      <figure>
        <svg viewBox="-5 -5 90 90" className={css["paper-svg"]} aria-hidden="true">
          <rect className={css["paper-ghost"]} x={0} y={0} width={80} height={80} />
          {box(css["paper-sheet"], region)}
          {punches.map(hole)}
        </svg>
        <figcaption>{folds.length + 1}. Punch {punches.length === 1 ? "a hole" : "two holes"}.</figcaption>
      </figure>
    </div>
  );
}

// One opened sheet with its holes.
export function OpenSheet({ holes, label }: { holes: number[]; label: string }) {
  return (
    <svg viewBox="-5 -5 90 90" className={css["paper-svg"]} role="img" aria-label={label}>
      <rect className={css["paper-sheet"]} x={0} y={0} width={80} height={80} />
      {holes.map(hole)}
    </svg>
  );
}
