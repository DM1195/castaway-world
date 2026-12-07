// Comfort and power for the walkable island. Pure functions: the
// settings, the frame-rate governor and the sky are tested without a browser. Some players get motion headaches, so every
// default is the calm one.

export type CameraDistance = "near" | "medium" | "far";
export type Smoothing = "off" | "low" | "medium";
export type Pace = "slow" | "normal" | "fast";
export type InsideView = "eye" | "above";

export type WalkSettings = {
  fov: number;
  distance: CameraDistance;
  smoothing: Smoothing;
  reduceMotion: boolean;
  tapToWalk: boolean;
  // How fast you walk, with the arrow keys, W A S D, the joystick or tap to walk.
  pace: Pace;
  // How you see a room from inside: at eye level behind you, or from above with the ceiling off.
  inside: InsideView;
  // null: follow the battery (on when the device is unplugged).
  lowPower: boolean | null;
};

export const FOV_RANGE = { min: 50, max: 80 } as const;

export function defaultSettings(prefersReducedMotion = false): WalkSettings {
  return { fov: 65, distance: "medium", smoothing: "low", reduceMotion: prefersReducedMotion, tapToWalk: false, pace: "normal", inside: "eye", lowPower: null };
}

export const SETTINGS_KEY = "sw-walk-settings";

// Saved settings (the raw string kept under SETTINGS_KEY), each field checked on its own so a bad or old value falls
// back to its default, never breaks. They are written with writeStored (device.ts).
export function loadSettings(saved: string | null, prefersReducedMotion = false): WalkSettings {
  const d = defaultSettings(prefersReducedMotion);
  let raw: unknown = null;
  try {
    raw = JSON.parse(saved ?? "null");
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Record<string, unknown>;
  const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);
  return {
    fov: typeof r.fov === "number" && r.fov >= FOV_RANGE.min && r.fov <= FOV_RANGE.max ? Math.round(r.fov) : d.fov,
    distance: pick(r.distance, ["near", "medium", "far"] as const, d.distance),
    smoothing: pick(r.smoothing, ["off", "low", "medium"] as const, d.smoothing),
    reduceMotion: typeof r.reduceMotion === "boolean" ? r.reduceMotion : d.reduceMotion,
    tapToWalk: typeof r.tapToWalk === "boolean" ? r.tapToWalk : d.tapToWalk,
    pace: pick(r.pace, ["slow", "normal", "fast"] as const, d.pace),
    inside: pick(r.inside, ["eye", "above"] as const, d.inside),
    lowPower: typeof r.lowPower === "boolean" ? r.lowPower : null,
  };
}

// Low power: the owner's choice, or on by default when the browser says the device is unplugged. Browsers without
// the Battery API (Safari, Firefox) report nothing: then a touch screen (an iPhone) starts in Low power, a desktop not.
export function lowPowerOn(s: WalkSettings, battery: { charging: boolean } | null, touch: boolean): boolean {
  return s.lowPower ?? (battery ? !battery.charging : touch);
}

export const IDLE_MS = 120_000;

export type Activity = {
  hidden: boolean;
  // Time since the last key, touch or click.
  idleMs: number;
  moving: boolean;
  // A story moment is playing (a fade, the fire lighting, a beat's burst).
  scene: boolean;
  lowPower: boolean;
  // False once the device has shown it cannot keep 60 while moving.
  holds60: boolean;
};

// Frames per second to draw: full rate only while moving or during a scene, 10 to 20 standing still, nothing when
// the tab is hidden or after 2 minutes idle.
export function frameRate(a: Activity): number {
  if (a.hidden || a.idleMs >= IDLE_MS) return 0;
  if (a.moving || a.scene) return a.lowPower || !a.holds60 ? 30 : 60;
  return a.lowPower ? 10 : 20;
}

// Locks to 30 when 60 cannot hold: true while the frames drawn during the last second of moving at 60 averaged at
// least 50 per second. Fewer than 30 samples is too little to judge.
export function holds60(frameMs: number[]): boolean {
  if (frameMs.length < 30) return true;
  const avg = frameMs.reduce((a, b) => a + b, 0) / frameMs.length;
  return 1000 / avg >= 50;
}

// Walking. You walk at 2.4 units (metres) a second, 4 with Shift. Legs swing at one full stride (two steps) per
// `strideLength` covered, so feet keep pace with the ground: a calm stride a second at walking pace (feet that move faster than the ground look wrong).
export const WALK_SPEED = 2.4;
export const RUN_SPEED = 4;
// The three paces: walking and Shift speeds, units a second. Normal is the pace above.
export const PACES: Record<Pace, { walk: number; run: number }> = { slow: { walk: 1.6, run: 2.8 }, normal: { walk: WALK_SPEED, run: RUN_SPEED }, fast: { walk: 3.4, run: 5.4 } };
export function strideRate(speed: number, strideLength: number): number {
  return (speed / strideLength) * Math.PI * 2;
}

// The follow camera. Raised and at a medium distance, never low and close.
export const CAMERA_DISTANCE: Record<CameraDistance, number> = { near: 5.5, medium: 8, far: 11 };
export const CAMERA_PITCH = 0.42; // radians above the horizon, looking down at the player

// How much of the gap the camera closes per frame. Exponential, so it eases in and never overshoots.
export function followFactor(smoothing: Smoothing, deltaSeconds: number): number {
  if (smoothing === "off") return 1;
  const rate = smoothing === "low" ? 9 : 4.5;
  return 1 - Math.exp(-rate * deltaSeconds);
}

// The sky for the owner's local hour: light 0 at night to 1 at midday, the sun's direction, and the colors. A quiet
// week (`sunny` false) greys the sky a little. A look only.
export type Sky = { light: number; night: boolean; sun: [number, number, number]; zenith: string; horizon: string; tint: string; sunColor: string };

const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a);
  const y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, "0")).join("")}`;
};

export function skyAt(hour: number, sunny = true): Sky {
  const rise = Math.min(1, Math.max(0, (hour - 5.5) / 2));
  const set = Math.min(1, Math.max(0, (19.5 - hour) / 2));
  const light = Math.min(rise, set);
  // Golden near sunrise and sunset, white at midday.
  const gold = light > 0 ? 1 - Math.min(1, Math.abs(hour - 12.5) / 6.5) : 0;
  const warm = 1 - gold;
  // The sun rises in the east (+x) and sets in the west, passing south (+z) of the island. At night the moon
  // stands high in the south-east and lights the scene faintly.
  const a = ((hour - 6) / 12) * Math.PI;
  const sun: [number, number, number] = light > 0 ? [Math.cos(a), 0.25 + Math.sin(a) * 0.85, 0.45] : [0.4, 0.8, 0.45];
  const grey = sunny ? 0 : 0.45 * light;
  return {
    light,
    night: light < 0.2,
    sun,
    zenith: mix(mix("#101a36", mix("#4f9fdc", "#7a9fd0", warm * 0.5), light), "#9aa6b0", grey),
    horizon: mix(mix("#2a3658", mix("#d8ecf2", "#ffd9b0", warm * 0.8), light), "#c9cfd3", grey),
    tint: mix("#4b5784", mix("#ffffff", "#ffe4c6", warm * 0.7), light),
    sunColor: mix("#9fb2e6", mix("#fff6e8", "#ffc58f", warm), light),
  };
}

// Inside a room. Points are in the room's own frame: x across, z toward the door, y up from the floor
// you came in on. `floor` and `ceiling` are the heights of the floor you stand on and the ceiling over it.
export type RoomBox = { width: number; depth: number; floor: number; ceiling: number };
export type Point = [number, number, number];
export type View = { from: Point; look: Point };
// Eye level: the camera at your eye height a little behind you, looking ahead of you, turned with Q and E like
// outside. Near a wall it comes in along the same line, never through the wall; closer than `close` it is your own
// view and you are not drawn.
export const EYE = { back: 2.2, up: 1.7, look: 1.35, ahead: 2, gap: 0.3, under: 0.25, close: 0.9 } as const;
export function eyeView(feet: Point, yaw: number, box: RoomBox): View & { close: boolean } {
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const hx = box.width / 2 - EYE.gap;
  const hz = box.depth / 2 - EYE.gap;
  let t: number = EYE.back;
  if (dx > 1e-6) t = Math.min(t, (hx - feet[0]) / dx);
  if (dx < -1e-6) t = Math.min(t, (-hx - feet[0]) / dx);
  if (dz > 1e-6) t = Math.min(t, (hz - feet[2]) / dz);
  if (dz < -1e-6) t = Math.min(t, (-hz - feet[2]) / dz);
  t = Math.max(0, t);
  const y = Math.min(feet[1] + EYE.up, box.ceiling - EYE.under);
  return {
    from: [feet[0] + dx * t, y, feet[2] + dz * t],
    look: [feet[0] - dx * EYE.ahead, Math.min(feet[1] + EYE.look, y - 0.1), feet[2] - dz * EYE.ahead],
    close: t < EYE.close,
  };
}
// From above: the whole floor you are on, the ceiling off, from straight over the middle of the room tipped a little
// toward the door, so up on the keys is still into the room. High enough that the floor and a step past every wall
// fit the screen (`fov` the vertical field of view in degrees, `aspect` width over height).
export function aboveView(box: RoomBox, fov: number, aspect: number): View {
  const v = Math.tan(((fov / 2) * Math.PI) / 180);
  const h = Math.max((box.depth / 2 + 1.5) / v, (box.width / 2 + 1.5) / (v * aspect), box.ceiling - box.floor + 1.5);
  return { from: [0, box.floor + h, box.depth * 0.12], look: [0, box.floor, -box.depth * 0.04] };
}
