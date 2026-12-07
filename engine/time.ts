// Owner-local days. Every "per day" rule uses these with the time zone from setup (CLAUDE.md rule 16).

const formatters = new Map<string, Intl.DateTimeFormat>();

// YYYY-MM-DD of the instant in the owner's time zone.
export function dayKey(at: Date, timeZone: string): string {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    formatters.set(timeZone, f);
  }
  return f.format(at);
}

// Whole days between two instants, counted on the owner's calendar, so a daylight-saving change never adds or
// loses a day.
export function daysBetween(from: Date, to: Date, timeZone: string): number {
  return dayGap(dayKey(from, timeZone), dayKey(to, timeZone));
}

// Days from one YYYY-MM-DD to another.
export function dayGap(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

// The hour (with minutes as a fraction) in a time zone.
export function hourIn(timeZone: string, at = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") + get("minute") / 60;
}

// The instant a local day starts in a time zone (its midnight), from its YYYY-MM-DD.
export function startOfDay(key: string, timeZone: string): Date {
  const utc = Date.parse(`${key}T00:00:00Z`);
  const wall = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  // The zone's offset is read back from its wall clock, twice, so a day that starts on a daylight-saving change
  // still lands on its midnight.
  let t = utc;
  for (let i = 0; i < 2; i++) t = utc - (Date.parse(`${wall.format(new Date(t)).replace(" ", "T")}Z`) - t);
  return new Date(t);
}
