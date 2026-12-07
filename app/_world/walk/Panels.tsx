"use client";

// The World's two tool panels: the Chart (sail or go to another island) and Comfort (how the island moves and draws).
import Link from "next/link";
import { CloseX } from "../Icon";
import { FOV_RANGE, type WalkSettings } from "./comfort";
import type { Place } from "./places";
import { useWalk } from "./store";

type Props = {
  places: Place[];
  day: number;
  boat: "raft" | "sloop" | null;
  battery: { charging: boolean } | null;
  touch: boolean;
  lowPower: boolean;
  update: (patch: Partial<WalkSettings>) => void;
};

export default function Panels({ places, day, boat, battery, touch, lowPower, update }: Props) {
  const panel = useWalk((s) => s.panel);
  const sheet = useWalk((s) => s.sheet);
  const settings = useWalk((s) => s.settings);
  const preview = useWalk((s) => s.preview);
  const hourOverride = useWalk((s) => s.hourOverride);
  const at = useWalk((s) => s.at);
  const actions = useWalk((s) => s.actions);
  const close = () => useWalk.setState({ panel: null });
  if (sheet) return null;

  if (panel === "chart") {
    // Sailing from inside a room steps you out first.
    const onSail = (to: Place) => (useWalk.getState().inside ? actions?.goOut(() => actions.sail(to)) : actions?.sail(to));
    return <Chart places={places} here={at} day={day} boat={boat} reduceMotion={settings.reduceMotion} onSail={actions ? onSail : null} onClose={close} />;
  }
  if (panel !== "settings") return null;
  const why = settings.lowPower !== null ? "" : battery ? (battery.charging ? " (plugged in)" : " (on battery)") : touch ? " (touch screen)" : "";
  return (
    <section className="walk-settings box" aria-label="Comfort settings">
      <CloseX onClose={close} />
      <h2 className="box-title">Comfort</h2>
      <label className="walk-row">
        Field of view {settings.fov}
        <input type="range" min={FOV_RANGE.min} max={FOV_RANGE.max} value={settings.fov} onChange={(e) => update({ fov: Number(e.target.value) })} />
      </label>
      <Choice label="Camera distance" value={settings.distance} options={["near", "medium", "far"]} onChange={(distance) => update({ distance })} />
      <Choice label="Camera smoothing" value={settings.smoothing} options={["off", "low", "medium"]} onChange={(smoothing) => update({ smoothing })} />
      <Toggle label="Reduce motion" on={settings.reduceMotion} onChange={(reduceMotion) => update({ reduceMotion })} />
      <Toggle label="Tap to walk" on={settings.tapToWalk} onChange={(tapToWalk) => update({ tapToWalk })} />
      <Choice label="Walking speed" value={settings.pace} options={["slow", "normal", "fast"]} onChange={(pace) => update({ pace })} />
      <Choice label="Inside view (V)" value={settings.inside} options={["eye", "above"]} labels={{ eye: "Eye level", above: "From above" }} onChange={(inside) => update({ inside })} />
      <Toggle label={`Low power${why}`} on={lowPower} onChange={(on) => update({ lowPower: on })} />
      <p className="muted">Move with W A S D or the arrow keys, turn the camera with Q and E or by dragging. Shift walks faster.</p>
      <h2 className="box-title">Preview</h2>
      <p className="muted">Only changes what this screen shows. Your story stays where it is.</p>
      <Choice label="Day" value={preview} options={["now", "day1", "day4"]} labels={{ now: "Your day", day1: "Day 1 start", day4: "Day 4, with your companion" }} onChange={(p) => useWalk.setState({ preview: p })} />
      <Choice
        label="Time"
        value={hourOverride === null ? "now" : hourOverride < 12 ? "morning" : hourOverride < 17 ? "midday" : "night"}
        options={["now", "morning", "midday", "night"]}
        onChange={(v) => useWalk.setState({ hourOverride: v === "now" ? null : v === "morning" ? 8 : v === "midday" ? 13 : 22 })}
      />
      {actions && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={actions.showBeat}>
          Show a beat
        </button>
      )}
      <p className="muted page-links">
        <Link href="/avatar">Your avatar</Link> · <Link href="/recap">Last month</Link> · <Link href="/settings">Settings</Link>
      </p>
    </section>
  );
}

// Quick travel: a chart of the islands found so far. Tap one to sail there.
function Chart({ places, here, day, boat, reduceMotion, onSail, onClose }: { places: Place[]; here: string; day: number; boat: "raft" | "sloop" | null; reduceMotion: boolean; onSail: ((p: Place) => void) | null; onClose: () => void }) {
  const shown = places.filter((p) => !p.fog);
  const span = Math.max(260, ...shown.map((p) => Math.max(Math.abs(p.at[0]), Math.abs(p.at[1])) + p.radius + 90));
  return (
    <section className="walk-settings box walk-chart" aria-label="Chart">
      <CloseX onClose={onClose} />
      <h2 className="box-title">Chart</h2>
      <svg viewBox={`${-span} ${-span} ${span * 2} ${span * 2}`} className="chart-sea" role="img" aria-label="The islands you have found">
        {shown.map((p) => (
          <g key={p.id} className="chart-island" data-here={p.id === here || undefined} data-closed={day < p.reach || undefined}>
            <circle cx={p.at[0]} cy={p.at[1]} r={Math.max(p.radius, 14)} />
            <text x={p.at[0]} y={p.at[1] + Math.max(p.radius, 14) + 26} textAnchor="middle">
              {p.name}
            </text>
          </g>
        ))}
      </svg>
      <ul className="rows">
        {shown.map((p) => (
          <li key={p.id}>
            <span>{p.name}</span>
            {p.id === here ? (
              <span className="muted">You are here</span>
            ) : day < p.reach ? (
              <span className="muted">Reachable from Day {p.reach}</span>
            ) : (
              onSail && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSail(p)}>
                  {boat && !reduceMotion ? "Sail" : "Go"}
                </button>
              )
            )}
          </li>
        ))}
      </ul>
      {!boat && <p className="muted">No boat yet: the chart takes you there. The raft comes on Day 46.</p>}
    </section>
  );
}

function Choice<T extends string>({ label, value, options, labels, onChange }: { label: string; value: T; options: T[]; labels?: Partial<Record<T, string>>; onChange: (v: T) => void }) {
  return (
    <div className="walk-row" role="group" aria-label={label}>
      <span>{label}</span>
      <span className="walk-options">
        {options.map((o) => (
          <button key={o} type="button" className={`btn btn-sm ${o === value ? "btn-primary" : "btn-secondary"}`} aria-pressed={o === value} onClick={() => onChange(o)}>
            {labels?.[o] ?? o[0].toUpperCase() + o.slice(1)}
          </button>
        ))}
      </span>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="walk-row">
      <span>{label}</span>
      <button type="button" className={`btn btn-sm ${on ? "btn-primary" : "btn-secondary"}`} aria-pressed={on} onClick={() => onChange(!on)}>
        {on ? "On" : "Off"}
      </button>
    </div>
  );
}
