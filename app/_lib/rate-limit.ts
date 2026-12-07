// Fixed-window rate limits, kept in memory per server instance. They slow down runaway scripts and passcode guessing;
// they are not a firewall. A host that runs several instances counts on each one, which is why the passcode has 12
// characters at least and the cookie is slow to guess from.
export type Limit = { max: number; windowMs: number };

export const LIMITS = {
  // POST /api/events: one event per request.
  event: { max: 120, windowMs: 60_000 },
  // POST /api/events/batch: up to 500 events per request.
  batch: { max: 20, windowMs: 60_000 },
  // POST /api/login: passcode tries.
  login: { max: 10, windowMs: 15 * 60_000 },
} satisfies Record<string, Limit>;

const windows = new Map<string, { start: number; count: number }>();

// The caller's address: x-real-ip when set, else the last x-forwarded-for entry (the address the nearest proxy saw; a
// visitor can add entries only in front of it), else "local".
export function clientOf(req: Request): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
}

// Counts one request. Returns null when allowed, else the seconds until the window ends.
export function hit(name: keyof typeof LIMITS, client: string, now = Date.now()): number | null {
  const { max, windowMs } = LIMITS[name];
  const key = `${name}\u0000${client}`;
  const w = windows.get(key);
  if (!w || now - w.start >= windowMs) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 10_000) for (const [k, v] of windows) if (now - v.start >= windowMs) windows.delete(k);
    return null;
  }
  w.count++;
  return w.count > max ? Math.ceil((w.start + windowMs - now) / 1000) : null;
}

export function tooMany(retryAfter: number): Response {
  return Response.json({ error: "too_many_requests", retryAfter }, { status: 429, headers: { "retry-after": String(retryAfter) } });
}
