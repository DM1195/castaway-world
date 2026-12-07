import type { CurvePoint } from "../../engine/stats";

// Stated confidence (x, 50% to 100%) against how often the owner was right (y, 0% to 100%). The dashed line is
// perfect calibration: from (50%, 50%) to (100%, 100%).
export function CalibrationCurve({ points }: { points: CurvePoint[] }) {
  const W = 320;
  const H = 240;
  const x = (said: number) => 40 + ((said - 50) / 50) * (W - 56);
  const y = (right: number) => H - 30 - (right / 100) * (H - 46);
  return (
    <svg className="curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Calibration curve: ${points.map((p) => `said ${p.said}%, right ${p.right}%`).join("; ")}`}>
      {[0, 25, 50, 75, 100].map((v) => (
        <line key={v} x1={40} x2={W - 16} y1={y(v)} y2={y(v)} className="curve-grid" />
      ))}
      <line x1={40} x2={40} y1={y(100)} y2={y(0)} className="curve-axis" />
      <line x1={40} x2={W - 16} y1={y(0)} y2={y(0)} className="curve-axis" />
      <line x1={x(50)} y1={y(50)} x2={x(100)} y2={y(100)} className="curve-ideal" />
      {points.length > 1 && <polyline points={points.map((p) => `${x(p.said)},${y(p.right)}`).join(" ")} className="curve-line" />}
      {points.map((p) => (
        <rect key={p.said} x={x(p.said) - 5} y={y(p.right) - 5} width={10} height={10} className="curve-dot" />
      ))}
      <text x={34} y={y(100) + 4} textAnchor="end" className="curve-text">100%</text>
      <text x={34} y={y(0) + 4} textAnchor="end" className="curve-text">0%</text>
      <text x={x(50)} y={H - 8} className="curve-text">50%</text>
      <text x={(x(50) + x(100)) / 2} y={H - 8} textAnchor="middle" className="curve-text">You said</text>
      <text x={x(100)} y={H - 8} textAnchor="end" className="curve-text">100%</text>
    </svg>
  );
}

// Accuracy per week, oldest first, as bars. An empty week is a gap.
export function WeekBars({ weekly, title }: { weekly: (number | null)[]; title: string }) {
  return (
    <svg className="week-bars" viewBox={`0 0 ${weekly.length * 8} 24`} role="img" aria-label={`${title}, accuracy by week, oldest first: ${weekly.map((v) => (v === null ? "none" : `${v}%`)).join(", ")}`}>
      {weekly.map((v, i) => (v === null ? null : <rect key={i} x={i * 8 + 1} y={24 - Math.max(1, (v / 100) * 24)} width={6} height={Math.max(1, (v / 100) * 24)} />))}
    </svg>
  );
}

// Logs per week against the weekly target, oldest first. The dashed line is the target.
export function WeekCounts({ weeks, target, title }: { weeks: number[]; target: number; title: string }) {
  const top = Math.max(target, 1, ...weeks);
  const y = (v: number) => 24 - (v / top) * 24;
  return (
    <svg className="week-bars" viewBox={`0 0 ${weeks.length * 8} 24`} role="img" aria-label={`${title}, times per week, oldest first: ${weeks.join(", ")}. Target ${target}.`}>
      {weeks.map((v, i) => (v === 0 ? null : <rect key={i} x={i * 8 + 1} y={y(v)} width={6} height={24 - y(v)} />))}
      <line x1={0} x2={weeks.length * 8} y1={y(target)} y2={y(target)} className="curve-ideal" />
    </svg>
  );
}
