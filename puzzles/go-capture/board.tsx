import css from "./styles.module.css";
// The Go board as SVG, shared by the puzzle (View.tsx) and its result (Result.tsx). Point (x, y) is at
// (40 + 40x, 40 + 40y); point number = y * 7 + x.
type Numbered = { point: number; label: string; color: "black" | "white" };

const pointName = (p: number) => `${"ABCDEFG"[p % 7]}${7 - Math.floor(p / 7)}`;
const at = (p: number) => ({ cx: 40 + 40 * (p % 7), cy: 40 + 40 * Math.floor(p / 7) });

// `dots`: points lit for a lesson (a liberty, a stone to look at), drawn as a dashed ring.
export function GoBoard(props: { black: number[]; white: number[]; target: number[] | null; numbers?: Numbered[]; picked?: number | null; dots?: number[]; onPick?: (point: number) => void }) {
  const { black, white, target, numbers = [], picked = null, dots = [], onPick } = props;
  const taken = new Set([...black, ...white]);
  const free = Array.from({ length: 49 }, (_, i) => i).filter((p) => !taken.has(p));
  return (
    <svg viewBox="0 0 320 320" className={css["go-board"]} role="img" aria-label="Go board">
      {Array.from({ length: 7 }, (_, i) => (
        <g key={i}>
          <line className={css["go-line"]} x1={40} y1={40 + 40 * i} x2={280} y2={40 + 40 * i} />
          <line className={css["go-line"]} x1={40 + 40 * i} y1={40} x2={40 + 40 * i} y2={280} />
          <text className={css["go-label"]} x={40 + 40 * i} y={308}>{"ABCDEFG"[i]}</text>
          <text className={css["go-label"]} x={14} y={40 + 40 * i}>{7 - i}</text>
        </g>
      ))}
      {black.map((p) => (
        <circle key={`b${p}`} className={css["go-black"]} r={17} {...at(p)} />
      ))}
      {white.map((p) => (
        <circle key={`w${p}`} className={css["go-white"]} r={17} {...at(p)} />
      ))}
      {(target ?? []).map((p) => (
        <rect key={`t${p}`} className={css["go-mark"]} width={10} height={10} x={at(p).cx - 5} y={at(p).cy - 5} />
      ))}
      {numbers.map((n) => (
        <g key={`n${n.point}`}>
          <circle className={n.color === "black" ? css["go-black"] : css["go-white"]} r={17} {...at(n.point)} />
          <text className={`${css["go-num"]} on-${n.color}`} x={at(n.point).cx} y={at(n.point).cy}>{n.label}</text>
        </g>
      ))}
      {dots.map((p) => (
        <circle key={`d${p}`} className={css["go-dot"]} r={12} {...at(p)} />
      ))}
      {onPick && free.map((p) => (
        <circle key={`s${p}`} className={css["go-spot"]} r={18} {...at(p)} role="button" aria-label={pointName(p)} onClick={() => onPick(p)} />
      ))}
      {picked !== null && <circle className={css["go-picked"]} r={19} {...at(picked)} />}
    </svg>
  );
}
