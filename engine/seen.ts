// What the owner has already seen in the World, kept in the World (the `seen` table) so every device knows it: the
// day card, the scene marker, the cutscenes, today's talks, the map's walked cells, the coming-back cards closed and
// the companion's treat card. Each key merges on write, so two devices never lose each other's marks.
// Pure, no Node imports: WalkWorld merges its own marks with the same rules. Reads and writes: engine/seen-store.ts.

export type Seen = {
  // The story day whose opening card was closed.
  day: number;
  // The last scene watched, with how many of its lines ("day-12:7").
  scene: string | null;
  // Cutscene keys played.
  cutscenes: string[];
  // Who you talked with on owner-local day `on`.
  talked: { on: string; names: string[] } | null;
  // The map's walked cells on the home island, "x,z".
  explored: string[];
  // Coming-back visits whose card was closed, the last 10.
  away: string[];
  // The owner-local day whose treat card was shown.
  treat: string | null;
};
export type SeenKey = keyof Seen;
export const SEEN_KEYS: SeenKey[] = ["day", "scene", "cutscenes", "talked", "explored", "away", "treat"];
export const EMPTY_SEEN: Seen = { day: 0, scene: null, cutscenes: [], talked: null, explored: [], away: [], treat: null };

const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))];
const later = (a: string | null, b: string | null) => (a === null ? b : b === null ? a : a > b ? a : b);

export function mergeSeen<K extends SeenKey>(key: K, old: Seen[K], next: Seen[K]): Seen[K] {
  const merged: { [P in SeenKey]: (o: Seen[P], n: Seen[P]) => Seen[P] } = {
    day: (o, n) => Math.max(o, n),
    scene: (o, n) => n ?? o,
    cutscenes: union,
    talked: (o, n) => (!o ? n : !n ? o : n.on === o.on ? { on: o.on, names: union(o.names, n.names) } : n.on > o.on ? n : o),
    explored: union,
    away: (o, n) => union(o, n).slice(-10),
    treat: later,
  };
  return merged[key](old, next);
}

// Every key merged.
export function mergeAll(old: Seen, next: Seen): Seen {
  const out = { ...old };
  for (const k of SEEN_KEYS) (out as Record<SeenKey, unknown>)[k] = mergeSeen(k, old[k] as never, next[k] as never);
  return out;
}

// The keys this browser kept before 28b, read once and moved into the World (then removed). "sw-away-closed-<id>"
// is one key per closed card.
export const LOCAL_KEYS = { day: "sw-walk-seen-day", scene: "sw-walk-scene-seen", cutscenes: "sw-walk-cutscenes", talked: "sw-talked", explored: "sw-walk-explored", treat: "sw-treat-day" } as const;
export const LOCAL_AWAY = "sw-away-closed-";

// The marks those old keys held. Values that do not read are left out.
export function fromLocal(local: Record<string, string | null>): Partial<Seen> {
  const out: Partial<Seen> = {};
  const list = (v: string | null | undefined) => (v ?? "").split(";").filter(Boolean);
  const day = Number(local[LOCAL_KEYS.day]);
  if (Number.isInteger(day) && day > 0) out.day = day;
  if (local[LOCAL_KEYS.scene]) out.scene = local[LOCAL_KEYS.scene]!;
  if (list(local[LOCAL_KEYS.cutscenes]).length > 0) out.cutscenes = list(local[LOCAL_KEYS.cutscenes]);
  const [on, names] = (local[LOCAL_KEYS.talked] ?? "").split("|");
  if (/^\d{4}-\d{2}-\d{2}$/.test(on) && names) out.talked = { on, names: names.split(",").filter(Boolean) };
  if (list(local[LOCAL_KEYS.explored]).length > 0) out.explored = list(local[LOCAL_KEYS.explored]);
  const away = Object.keys(local).filter((k) => k.startsWith(LOCAL_AWAY) && k.length > LOCAL_AWAY.length && local[k] === "1").map((k) => k.slice(LOCAL_AWAY.length));
  if (away.length > 0) out.away = away;
  if (/^\d{4}-\d{2}-\d{2}$/.test(local[LOCAL_KEYS.treat] ?? "")) out.treat = local[LOCAL_KEYS.treat]!;
  return out;
}
