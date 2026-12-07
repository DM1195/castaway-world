import { niceMax, type Chart as ChartData } from "./choice";
import { plain } from "./kit";

export default function Chart({ chart }: { chart: ChartData }) {
  const n = chart.points.length;
  const fmt = (v: number) => (chart.yFormat === "year" ? String(Math.round(v)) : plain(v));
  const lo = chart.yMin ?? 0;
  const hi = chart.yMax ?? niceMax(Math.max(...chart.points.map((p) => p.value)));
  const yOf = (v: number) => 200 - ((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * 172;
  const slot = 336 / n;
  const cx = (i: number) => 56 + slot * (i + 0.5);
  const text = { fill: "var(--color-navy)", fontSize: 14 };
  // A label wider than its slot (about 8 units a letter at 14) is drawn slanted at 35 degrees; the chart grows by how
  // far the longest slanted label reaches down, so it never runs into the axis title or off the bottom.
  const slanted = (label: string) => label.length * 8 > slot;
  const longest = Math.max(0, ...chart.points.filter((p) => slanted(p.label)).map((p) => p.label.length));
  const drop = longest ? Math.ceil(longest * 8 * Math.sin((35 * Math.PI) / 180)) : 0;
  return (
    <figure className="chart">
      <figcaption className="label">{chart.title}</figcaption>
      <svg viewBox={`0 0 400 ${260 + drop}`} role="img" aria-label={`${chart.title}: ${chart.points.map((p) => `${p.label} ${fmt(p.value)}`).join(", ")}`}>
        {[0, 1, 2, 3, 4].map((i) => {
          const v = lo + (i * (hi - lo)) / 4;
          return (
            <g key={i}>
              <line x1={56} y1={yOf(v)} x2={392} y2={yOf(v)} stroke="var(--color-navy-10)" />
              <text x={50} y={yOf(v) + 5} textAnchor="end" {...text}>
                {fmt(v)}
              </text>
            </g>
          );
        })}
        <line x1={56} y1={28} x2={56} y2={200} stroke="var(--color-navy-40)" />
        <line x1={56} y1={200} x2={392} y2={200} stroke="var(--color-navy-40)" />
        {chart.kind === "bar" ? (
          chart.points.map((p, i) => <rect key={i} x={cx(i) - slot * 0.3} width={slot * 0.6} y={yOf(p.value)} height={200 - yOf(p.value)} fill="var(--color-slate)" />)
        ) : (
          <>
            <polyline points={chart.points.map((p, i) => `${cx(i)},${yOf(p.value)}`).join(" ")} fill="none" stroke="var(--color-slate)" strokeWidth={2} />
            {chart.points.map((p, i) => (
              <circle key={i} cx={cx(i)} cy={yOf(p.value)} r={3} fill="var(--color-slate)" />
            ))}
          </>
        )}
        {chart.points.map((p, i) => (
          <g key={i}>
            <text x={cx(i)} y={yOf(p.value) - 5} textAnchor="middle" {...text} fontSize={slot >= 56 ? 14 : 12}>
              {fmt(p.value)}
            </text>
            {/* A label too wide for its slot is drawn slanted so it never runs into the next one. */}
            {slanted(p.label) ? (
              <text x={cx(i)} y={214} textAnchor="end" transform={`rotate(-35 ${cx(i)} 214)`} {...text}>
                {p.label}
              </text>
            ) : (
              <text x={cx(i)} y={214} textAnchor="middle" {...text}>
                {p.label}
              </text>
            )}
          </g>
        ))}
        <text x={224} y={254 + drop} textAnchor="middle" {...text}>
          {chart.x}
        </text>
        <text x={0} y={14} textAnchor="start" {...text}>
          {chart.y}
        </text>
      </svg>
    </figure>
  );
}
