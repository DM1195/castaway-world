// The home island's ground: one height function for the whole island, sampled into a height map by the renderer
// (docs/story/01-story-bible.md, "Places"). No Node or three imports: the server, the browser and the tests use it.
//
// Axes: x runs east, z runs south, y is up. The sea is at y = 0. The island is compact (about 120 units across,
// a 40 second walk) so walks between places stay short.
import { ROSTER } from "./goods";
import type { PlaceKey } from "./names";
import { seeded } from "./random";

export type Vec2 = [x: number, z: number];

export const SEA = 0;
export const RADIUS = 60;
// The height map covers this square, centered on the island, so the shallows and the reef are inside it.
export const MAP_SIZE = 200;
export const MAP_CELLS = 128;

// Where things are.
export const PLACES = {
  start: [-9, 51] as Vec2,
  fire: [-4, 47] as Vec2,
  wreck: [16, 80] as Vec2,
  forestEdge: [0, 35] as Vec2,
  spring: [-24, 6] as Vec2,
  hollowWood: [2, 0] as Vec2,
  ruins: [-16, -28] as Vec2,
  lighthouse: [56, -6] as Vec2,
  seaCaves: [4, -60] as Vec2,
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x: number, z: number, at: Vec2, r: number) => Math.exp(-((x - at[0]) ** 2 + (z - at[1]) ** 2) / (r * r));

// Value noise on a 1-unit lattice, smooth between lattice points. Fixed seed: the island is the same for everyone.
function lattice(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = lattice(ix, iz) + (lattice(ix + 1, iz) - lattice(ix, iz)) * sx;
  const b = lattice(ix, iz + 1) + (lattice(ix + 1, iz + 1) - lattice(ix, iz + 1)) * sx;
  return a + (b - a) * sz;
}

// How far inland a point is: 0 on the shoreline, 1 at the center, below 0 out at sea.
export function inland(x: number, z: number): number {
  const d = Math.hypot(x, z);
  const a = Math.atan2(z, x);
  const shore = RADIUS + 6 * Math.sin(3 * a + 0.5) + 3 * Math.sin(5 * a + 1.3) + 6 * smooth(0.3, 0.9, z / (d || 1));
  return 1 - d / shore;
}

// The side of the island a point faces: south is the long beach, east the high cliffs, north the low cliffs over
// the sea caves.
function sides(x: number, z: number) {
  const d = Math.hypot(x, z) || 1;
  return { south: smooth(0.2, 0.7, z / d), east: smooth(0.35, 0.75, x / d), north: smooth(0.35, 0.75, -z / d) };
}

export function heightAt(x: number, z: number): number {
  const t = inland(x, z);
  const { south, east, north } = sides(x, z);
  const reef = 1.9 * bump(x, z, PLACES.wreck, 9);
  if (t < 0) {
    const shelf = 0.35 - 0.25 * south;
    return Math.min(-0.25, -0.2 + t * RADIUS * shelf + reef);
  }
  const beachW = 0.08 + 0.22 * south;
  const rise = 3.2 * smooth(beachW, beachW + 0.35, t);
  const hill = 10 * bump(x, z, PLACES.ruins, 17);
  const spring = -1.6 * bump(x, z, PLACES.spring, 4);
  const rough = 1.2 * (noise(x / 9, z / 9) - 0.5) * smooth(beachW, beachW + 0.2, t);
  const base = 0.12 + 1.1 * smooth(0, beachW * 0.8, t) + rise + hill + spring + rough;
  // The cliffs are a ridge along the coast that slopes back down into the island.
  const ridge = smooth(0, 0.07, t) * (1 - 0.75 * smooth(0.12, 0.4, t));
  const cliff = (east * 13 + north * 6) * ridge;
  return Math.max(base, cliff + rise * 0.5);
}

export type Ground = "sand" | "wet" | "grass" | "forest" | "rock";

// What the ground is made of at a point, from its height and steepness.
export function groundAt(x: number, z: number): Ground {
  const h = heightAt(x, z);
  const e = 0.6;
  const slope = Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  if (slope > 1.1) return "rock";
  if (h < 0.35) return "wet";
  if (h < 1.25) return "sand";
  return inland(x, z) > 0.42 ? "forest" : "grass";
}

// A height map the renderer turns into a ground mesh: (cells + 1) squared heights, row by row from the north-west
// corner of a square `size` across, centered on the island. The home island by default.
export function heightMap(height: (x: number, z: number) => number = heightAt, size = MAP_SIZE, cells = MAP_CELLS): Float32Array {
  const n = cells + 1;
  const out = new Float32Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) out[r * n + c] = height(-size / 2 + (c / cells) * size, -size / 2 + (r / cells) * size);
  }
  return out;
}

export type Placement = { at: Vec2; y: number; turn: number; scale: number; kind: number };

// Seeded positions for repeated props in a band of the island: `count` tries, kept where `keep` says the ground
// fits, at least `gap` apart and clear of the Day 1 places.
export function scatter(salt: string, count: number, kinds: number, keep: (x: number, z: number) => boolean, gap = 3): Placement[] {
  const rand = seeded("home", salt);
  const out: Placement[] = [];
  // Clearings: the Day 1 places and every building spot, built yet or not, so nothing grows where a building goes.
  const clear: Vec2[] = [PLACES.start, PLACES.fire, ...HOME_STRUCTURES.map((h) => h.at)];
  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * RADIUS * 2.4;
    const z = (rand() - 0.5) * RADIUS * 2.4;
    const turn = rand() * Math.PI * 2;
    const scale = 0.85 + rand() * 0.35;
    const kind = Math.floor(rand() * kinds);
    if (!keep(x, z)) continue;
    if (clear.some((p) => Math.hypot(p[0] - x, p[1] - z) < 7)) continue;
    if (out.some((p) => Math.hypot(p.at[0] - x, p.at[1] - z) < gap)) continue;
    out.push({ at: [x, z], y: heightAt(x, z), turn, scale, kind });
  }
  return out;
}

// The Day 1 dressing: palms along the beach, trees and bushes along the forest edge behind it, rocks on the sand.
export const isBeach = (x: number, z: number) => {
  const g = groundAt(x, z);
  return (g === "sand" || g === "grass") && z > 18 && heightAt(x, z) > 0.6;
};
export const isForestEdge = (x: number, z: number) => {
  const t = inland(x, z);
  return z > 8 && t > 0.3 && t < 0.62 && groundAt(x, z) !== "rock";
};

// Day 1 on the beach: how many of its 6 beats are done and whether the fire is lit. The story moves to Day 2 the
// moment the sixth beat lands, so any later day means Day 1 is finished and the fire burns.
export function firstDay(story: { day: number; beatsDone: number }): { beatsDone: number; fireLit: boolean } {
  if (story.day > 1) return { beatsDone: 6, fireLit: true };
  return { beatsDone: story.beatsDone, fireLit: false };
}

// The archipelago around the home island (01-story-bible.md, "Places"; days from 08-unlock-table.md). Positions are
// world units from the home island's center. `seen` is the day an island shows through the fog on the horizon,
// `reach` the day a boat can land there. The Pillar Ring and the Drowned Temple are first named on Day 79 and
// reached with the diving gear on Day 95; the Teeth are named on Day 94.
type StoryIsland = { id: string; name: string; at: Vec2; radius: number; seen: number; reach: number; kind: "story" | "trade" };
export const STORY_ISLANDS: StoryIsland[] = [
  { id: "saltcomb", name: "Saltcomb", at: [-330, 40], radius: 34, seen: 36, reach: 47, kind: "story" },
  { id: "gull-rock", name: "Gull Rock", at: [90, 340], radius: 22, seen: 50, reach: 58, kind: "story" },
  { id: "drowned-temple", name: "The Drowned Temple", at: [270, -310], radius: 18, seen: 79, reach: 95, kind: "story" },
  { id: "teeth", name: "The Teeth", at: [400, -420], radius: 16, seen: 94, reach: 95, kind: "story" },
  { id: "ember-isle", name: "Ember Isle", at: [-280, -300], radius: 26, seen: 85, reach: 85, kind: "trade" },
  { id: "stillwater", name: "Stillwater Monastery", at: [-430, -110], radius: 24, seen: 85, reach: 85, kind: "trade" },
  { id: "floating-market", name: "The Floating Market", at: [-170, 330], radius: 18, seen: 85, reach: 85, kind: "trade" },
];
// The carved pillars stand in a ring around the Heart, the reef under the Drowned Temple.
export const PILLARS: Vec2[] = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2;
  return [270 + Math.cos(a) * 80, -310 + Math.sin(a) * 80];
});

// Boats by day: the raft from Day 46, the sloop from Day 76.
export function boatOn(day: number): "raft" | "sloop" | null {
  return day >= 76 ? "sloop" : day >= 46 ? "raft" : null;
}

// A small island's ground: a round hill with a beach all round, its shape seeded by its id so it never changes.
export function smallIslandHeight(id: string, radius: number, x: number, z: number): number {
  const rand = seeded(id, "shape");
  const wobble = [rand(), rand(), rand()].map((v) => v * Math.PI * 2);
  const d = Math.hypot(x, z);
  const a = Math.atan2(z, x);
  const shore = radius * (1 + 0.12 * Math.sin(2 * a + wobble[0]) + 0.08 * Math.sin(3 * a + wobble[1]));
  const t = 1 - d / shore;
  if (t < 0) return Math.min(-0.25, -0.2 + t * radius * 0.4);
  const peak = 2 + rand() * 4;
  return 0.12 + 1.1 * smooth(0, 0.15, t) + peak * smooth(0.2, 0.9, t) + 0.6 * (noise((x + wobble[2] * 10) / 6, z / 6) - 0.5) * smooth(0.2, 0.4, t);
}

// The home island's places and buildings, each from the day it opens (08-unlock-table.md).
type Structure = { key: PlaceKey; day: number; at: Vec2; turn: number };
export const HOME_STRUCTURES: Structure[] = [
  { key: "lean-to", day: 6, at: [-14, 40], turn: 0.4 },
  { key: "lighthouse", day: 7, at: PLACES.lighthouse, turn: 0 },
  { key: "hut", day: 11, at: [-18, 34], turn: 0.6 },
  { key: "ruins", day: 12, at: PLACES.ruins, turn: 0 },
  { key: "garden", day: 14, at: [-24, 38], turn: 0.3 },
  { key: "elias-hut", day: 17, at: [6, -4], turn: 2.2 },
  // Elias moves to a new hut beside yours (Day 40).
  { key: "elias-house", day: 40, at: [-11, 29], turn: 0.6 },
  // Three tiles wide and four deep, on flat ground between the fire and the dock.
  { key: "tavern", day: 57, at: [10, 42], turn: 0 },
  { key: "colony", day: 65, at: [-30, 26], turn: 0.5 },
  { key: "workshop", day: 67, at: [18, 30], turn: -0.5 },
  { key: "dock", day: 72, at: [24, 58], turn: 0.3 },
  { key: "market", day: 86, at: [-2, 30], turn: 0 },
  // Jory, Pell and Hana's bunkhouse (Day 110, 05) and Nahla's hut by the garden (Day 114, 05), beside the colony.
  { key: "bunkhouse", day: 110, at: [-34, 40], turn: 0.5 },
  { key: "nahla-hut", day: 114, at: [-26, 44], turn: 0.3 },
  { key: "sea-caves", day: 97, at: PLACES.seaCaves, turn: Math.PI },
  { key: "watchtower-south", day: 152, at: [34, 46], turn: 0 },
  { key: "watchtower-north", day: 153, at: [-34, -44], turn: 0 },
  { key: "harbor-boom", day: 154, at: [30, 66], turn: 0.3 },
];

// Places on the home island's map. `seen`: the day it shows through the map's fog; `open`: the day you can go in or
// reach it. Before `open`, walking up to it or tapping it on the map shows `locked`, a hint that never says when.
// Days from 08-unlock-table.md (the lighthouse key on Day 25, its inside on Day 26; the Ruins seen on Day 7, open on
// Day 12; the Sea Caves on Day 97, reachable only at low tide or by boat).
type MapPlace = { key: PlaceKey; name: string; at: Vec2; seen: number; open: number; locked: string };
const BUILDING_NAMES: Record<string, string> = {
  "lean-to": "Your lean-to",
  hut: "Your hut",
  garden: "The garden",
  // Where you first find Elias (Day 17, "a hut, deep in the wood"); he moves to a hut beside yours on Day 40.
  "elias-hut": "The hut in the wood",
  "elias-house": "Elias's hut",
  tavern: "The tavern",
  colony: "The colony",
  workshop: "The workshop",
  dock: "The dock",
  market: "The market square",
  bunkhouse: "The bunkhouse",
  "nahla-hut": "Nahla's hut",
  "watchtower-south": "The south watchtower",
  "watchtower-north": "The north watchtower",
  "harbor-boom": "The harbor boom",
};
export const HOME_PLACES: MapPlace[] = [
  { key: "beach", name: "Landfall Beach", at: PLACES.start, seen: 1, open: 1, locked: "" },
  { key: "fire", name: "The fire", at: PLACES.fire, seen: 1, open: 1, locked: "" },
  { key: "wreck", name: "The wreck", at: PLACES.wreck, seen: 1, open: 2, locked: "Out on the reef. Not yet." },
  { key: "spring", name: "The Spring", at: PLACES.spring, seen: 5, open: 5, locked: "" },
  { key: "ruins", name: "The Ruins", at: PLACES.ruins, seen: 7, open: 12, locked: "Overgrown. Not yet." },
  { key: "lighthouse", name: "The Cliff Lighthouse", at: PLACES.lighthouse, seen: 7, open: 26, locked: "Locked. It needs a key." },
  { key: "hollow-wood", name: "The Hollow Wood", at: PLACES.hollowWood, seen: 17, open: 17, locked: "" },
  { key: "sea-caves", name: "The Sea Caves", at: PLACES.seaCaves, seen: 97, open: 97, locked: "" },
  ...HOME_STRUCTURES.filter((h) => BUILDING_NAMES[h.key]).map((h) => ({ key: h.key, name: BUILDING_NAMES[h.key], at: h.at, seen: h.day, open: h.day, locked: "" })),
];

// People on the island: allies and plain settlers, each walking slowly to and fro at the spot of their job.
export const JOB_SPOTS: Record<string, Vec2> = {
  Fisher: [-22, 56],
  Farmer: [-24, 41],
  "Water carrier": PLACES.spring,
  Woodcutter: [10, 28],
  Quarrier: [-12, -22],
  Weaver: [-30, 30],
  "Salvager / Smith": [18, 34],
  Trader: [-2, 34],
  Scholar: [6, -1],
  Healer: [4, -54],
  Shipwright: [24, 54],
};
export const HOME_SPOT: Vec2 = [-30, 30];
// A bottle with a note in it, lying on the sand while a bottle request is open (before Elias's door, Day 20).
export const BOTTLE_AT: Vec2 = [-14, 53];
// Milestone beacons stand along the home island's east cliffs, in the order they were lit.
export const CLIFF_BEACONS: Vec2[] = [
  [50, 14],
  [46, 24],
  [53, 2],
  [48, -16],
  [44, -26],
];

export type PlaceState = { place: MapPlace; open: boolean };
// The places on the map by day: only those seen, each open or locked.
export function placesOn(day: number): PlaceState[] {
  return HOME_PLACES.filter((p) => p.seen <= day).map((place) => ({ place, open: place.open <= day }));
}

// Houses are built from the Fantasy Town Kit's one-unit tiles, scaled to TILE world units. Each structure with houses
// has one or more, placed by `at` before the structure turns; `length` is how many tiles deep, `width` how many wide
// (odd, 1 when left out, so the door has a middle column), and the front (+z before turning) has the door. The
// lean-to is an open floor and roof, with no door.
export const TILE = 3;
export type House = { at: Vec2; length: number; width?: number; chimney: boolean; open?: boolean };
export const HOUSES: Record<string, House[]> = {
  "lean-to": [{ at: [0, 0], length: 1, chimney: false, open: true }],
  hut: [{ at: [0, 0], length: 1, chimney: false }],
  "elias-hut": [{ at: [0, 0], length: 1, chimney: true }],
  "elias-house": [{ at: [0, 0], length: 1, chimney: true }],
  tavern: [{ at: [0, 0], length: 4, width: 3, chimney: true }],
  workshop: [{ at: [0, 0], length: 2, chimney: true }],
  colony: [
    { at: [-6, 2], length: 1, chimney: true },
    { at: [0, 0], length: 2, chimney: false },
    { at: [6, 2], length: 1, chimney: true },
  ],
  bunkhouse: [{ at: [0, 0], length: 3, chimney: true }],
  "nahla-hut": [{ at: [0, 0], length: 1, chimney: true }],
};

// A house from the Fantasy Town Kit's tiles (HOUSES in engine/island.ts): walls on every side, a door at the front,
// shuttered windows, a gable roof and a plank floor.
type Tile = { name: string; x: number; y: number; z: number; turn: number };
// A wall tile stands on its cell's +x edge; turned by PI it stands on -x, by -PI/2 on the front (+z), by PI/2 on the
// back. `width` columns stand side by side (odd, so the door has a middle column), each with its own gable roof;
// the side walls stand on the outer columns only.
export function houseTiles(length: number, chimney = false, open = false, width = 1): Tile[] {
  const tiles: Tile[] = [];
  const front = (length - 1) / 2;
  const half = (width - 1) / 2;
  // An open shelter (the Day 6 lean-to, "Crawl inside"): a floor and a low roof whose eaves rest on it, no walls.
  if (open) return [{ name: "planks", x: 0, y: 0, z: 0, turn: 0 }, { name: "roof-gable", x: 0, y: 0.03, z: 0, turn: Math.PI / 2 }];
  for (let c = 0; c < width; c++) {
    const x = c - half;
    for (let i = 0; i < length; i++) {
      const z = front - i;
      tiles.push({ name: "planks", x, y: 0, z, turn: 0 });
      if (c === width - 1) tiles.push({ name: i % 2 === 0 ? "wall-wood-window-shutters" : "wall-wood", x, y: 0, z, turn: 0 });
      if (c === 0) tiles.push({ name: i % 2 === 1 || length === 1 ? "wall-wood-window-shutters" : "wall-wood", x, y: 0, z, turn: Math.PI });
      tiles.push({ name: "roof-gable", x, y: 1, z, turn: Math.PI / 2 });
    }
    tiles.push({ name: x === 0 ? "wall-wood-door" : "wall-wood-window-shutters", x, y: 0, z: front, turn: -Math.PI / 2 });
    tiles.push({ name: "wall-wood", x, y: 0, z: -front, turn: Math.PI / 2 });
  }
  if (chimney) tiles.push({ name: "chimney", x: half, y: 1.2, z: -front, turn: 0 });
  return tiles;
}
// A point `local` (x across, z forward) from `at`, turned by `turn` the way the 3D world turns a model.
export function turned(at: Vec2, local: Vec2, turn: number): Vec2 {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return [at[0] + local[0] * c + local[1] * s, at[1] - local[0] * s + local[1] * c];
}
export const houseAt = (s: Structure, h: House): Vec2 => turned(s.at, h.at, s.turn);

// True when (x, z) is within `pad` of a house's walls (any house, built or not yet).
export function inHouse(x: number, z: number, pad: number): boolean {
  return HOME_STRUCTURES.some((s) =>
    (HOUSES[s.key] ?? []).some((h) => {
      const [cx, cz] = houseAt(s, h);
      const c = Math.cos(s.turn);
      const sn = Math.sin(s.turn);
      const dx = x - cx;
      const dz = z - cz;
      return Math.abs(dx * c - dz * sn) <= ((h.width ?? 1) * TILE) / 2 + pad && Math.abs(dx * sn + dz * c) <= (h.length * TILE) / 2 + pad;
    }),
  );
}

// A door you can walk up to and go in. `at` is the spot just outside it, `out` the way it faces (a yaw: 0 faces +z),
// `room` the size of the room inside (its floor tiles' size) and, for the lighthouse, how many levels it has, one
// above the other. Before `open`, standing at it shows `locked`, a hint that never says when.
export type Door = { key: PlaceKey; name: string; at: Vec2; out: number; room: { width: number; depth: number; levels?: number }; seen: number; open: number; locked: string };
const ROOM_NAMES: Record<string, string> = { hut: "Your hut", "elias-hut": "The hut in the wood", "elias-house": "Elias's hut", tavern: "The tavern", workshop: "The workshop", bunkhouse: "The bunkhouse", "nahla-hut": "Nahla's hut" };
const LIGHTHOUSE = HOME_PLACES.find((p) => p.key === "lighthouse")!;
export const DOORS: Door[] = [
  ...HOME_STRUCTURES.flatMap((s) =>
    (HOUSES[s.key] ?? [])
      .filter((h) => !h.open)
      .map((h, i, all): Door => {
        const front = ((h.length - 1) / 2 + 0.5) * TILE;
        return {
          // Only the colony has more than one house: colony-1 to colony-3 (engine/names.ts).
          key: all.length > 1 ? (`${s.key}-${i + 1}` as PlaceKey) : s.key,
          name: ROOM_NAMES[s.key] ?? `A colony house`,
          at: turned(houseAt(s, h), [0, front + 1.2], s.turn),
          out: s.turn,
          room: { width: (h.width ?? 1) * TILE, depth: h.length * TILE },
          seen: s.day,
          // Elias's door opens on Day 19 ("The door is open"); before that, "Nobody answers" (Day 17).
          open: s.key === "elias-hut" ? 19 : s.day,
          locked: s.key === "elias-hut" ? "Nobody answers." : "",
        };
      }),
  ),
  // The Cliff Lighthouse: its door faces the island (west), the tower 2.5 units round. Inside, three levels joined by
  // two flights of stairs: the store, the keeper's room, the lamp room.
  { key: "lighthouse", name: LIGHTHOUSE.name, at: [PLACES.lighthouse[0] - 4.4, PLACES.lighthouse[1]], out: -Math.PI / 2, room: { width: 6, depth: 6, levels: 3 }, seen: LIGHTHOUSE.seen, open: LIGHTHOUSE.open, locked: LIGHTHOUSE.locked },
  // The Sea Caves (Day 97, 05): the mouth of the cliff block (home.glb cliff_blockCave_stone, its arch on the model's
  // -z face, turned to face +z), 1.2 in front of the block's 7-unit face.
  { key: "sea-caves", name: "The Sea Caves", at: [PLACES.seaCaves[0], PLACES.seaCaves[1] + 4.7], out: 0, room: { width: 6, depth: 8 }, seen: 97, open: 97, locked: "" },
];

export type DoorState = { door: Door; open: boolean };
export function doorsOn(day: number): DoorState[] {
  return DOORS.filter((d) => d.seen <= day).map((door) => ({ door, open: door.open <= day }));
}

// What is inside each room, and who, by day. Story things are only what the story names (docs/story act files and
// 09-island-life.md; the line is in each comment). The rest is furnishing that names nothing in the plot (beds,
// chairs, rugs, barrels, plants), so a room looks lived in.
// Places are in metres from the room's middle: x across, z toward the door; `y` lifts a thing onto a table.
export type ThingKind =
  | "sea-chest"
  | "chart-tube"
  | "star-chart"
  | "chalk-wall"
  | "papers"
  | "bed"
  | "bunk"
  | "shelf"
  | "board"
  | "pinned"
  | "table"
  | "chart-table"
  | "cloth-table"
  | "chair"
  | "bench"
  | "rug"
  | "plant"
  | "barrel"
  | "crate"
  | "firewood"
  | "lantern"
  | "standing-lantern"
  | "fire-pit"
  | "forge"
  | "workbench"
  | "tool-rack"
  | "knots"
  | "boat-tarp"
  | "case"
  | "cradle"
  | "lamp"
  | "herbs"
  | "logbook"
  | "telescope"
  | "bottle"
  | "mugs"
  | "bedroll";
// `level`: which floor a thing or person is on (0, the default, is the floor you come in on).
export type RoomThing = { kind: ThingKind; at: Vec2; turn?: number; y?: number; level?: number; from: number; to?: number };
// `sit`: seated, facing `turn` (a yaw: 0 faces +z); otherwise they stand facing the door.
type Resident = { name: string; at: Vec2; level?: number; sit?: boolean; turn?: number; from: number; to?: number };
export type RoomPerson = { name: string; at: Vec2; level: number; sit: boolean; turn: number | null };

// Levels, one above the other, LEVEL_RISE apart. Which level your feet are on: you count as on the next level up
// once your feet are 1.8 up a flight, so the view cuts as you near the top.
export const LEVEL_RISE = 3;
export function levelOf(feetY: number, levels: number): number {
  return Math.max(0, Math.min(levels - 1, Math.floor((feetY + 1.2) / LEVEL_RISE)));
}
// A flight of stairs along a wall: across `x`, from its foot at `z[0]` on `level` up to its top at `z[1]` on the
// level above. The floor above has a hole over it, railed along its open sides.
export type Flight = { x: [number, number]; z: [bottom: number, top: number]; level: number };
type Rect = { x: [number, number]; z: [number, number] };
// A rock against a cave wall: its middle, then its width, height and depth.
export type Rock = [x: number, z: number, width: number, height: number, depth: number];
export const STEPS = 10;
// Lifts the walkable slope through the middle of each step's nose, so your feet sit on the steps.
const RAMP_LIFT = 0.15;
// The floor of the level a flight climbs to: the rectangles round the hole it comes up through.
export function slabsAround(w: number, d: number, f: Flight): Rect[] {
  const [x0, x1] = f.x;
  const z0 = Math.min(...f.z);
  const z1 = Math.max(...f.z);
  const all: Rect[] = [
    { x: [-w / 2, x0], z: [-d / 2, d / 2] },
    { x: [x1, w / 2], z: [-d / 2, d / 2] },
    { x: [x0, x1], z: [-d / 2, z0] },
    { x: [x0, x1], z: [z1, d / 2] },
  ];
  return all.filter((r) => r.x[1] - r.x[0] > 0.01 && r.z[1] - r.z[0] > 0.01);
}
// The rails round that hole, 0.1 thick, just outside it: along its side facing the room's middle, and across its
// bottom end. Its top end stays open: that is where you step off.
export function railsAround(f: Flight): Rect[] {
  const [x0, x1] = f.x;
  const [bottom, top] = f.z;
  const side: [number, number] = Math.abs(x0) < Math.abs(x1) ? [x0 - 0.1, x0] : [x1, x1 + 0.1];
  return [
    { x: side, z: [Math.min(bottom, top), Math.max(bottom, top)] },
    { x: [x0, x1], z: bottom < top ? [bottom - 0.1, bottom] : [bottom, bottom + 0.1] },
  ];
}
// The steps you see: STEPS boxes, each standing on the flight's own floor, each LEVEL_RISE / STEPS higher.
export function stepsOf(f: Flight): { x: [number, number]; z: [number, number]; h: number }[] {
  const [bottom, top] = f.z;
  const run = (top - bottom) / STEPS;
  return Array.from({ length: STEPS }, (_, k) => {
    const a = bottom + run * k;
    const b = bottom + run * (k + 1);
    return { x: f.x, z: [Math.min(a, b), Math.max(a, b)], h: ((k + 1) * LEVEL_RISE) / STEPS };
  });
}
// The slope you walk on: one box 0.3 thick, its top face rising from the foot to the top, lifted by RAMP_LIFT.
// (x, y, z) is the box's middle; `tilt` turns it about x.
export function rampOf(f: Flight): { x: number; y: number; z: number; width: number; length: number; tilt: number } {
  const [bottom, top] = f.z;
  const run = Math.abs(top - bottom);
  const tilt = -Math.sign(top - bottom) * Math.atan2(LEVEL_RISE, run);
  return {
    x: (f.x[0] + f.x[1]) / 2,
    y: f.level * LEVEL_RISE + LEVEL_RISE / 2 + RAMP_LIFT - 0.15 * Math.cos(tilt),
    z: (bottom + top) / 2 - 0.15 * Math.sin(tilt),
    width: f.x[1] - f.x[0],
    length: Math.hypot(run, LEVEL_RISE),
    tilt,
  };
}

// `cave`: rough stone walls and a rock mouth instead of a door frame, no window. `stage`: where people stand for a
// scene when the one you talk with is seated (the tavern's middle aisle).
type RoomPlan = { glass?: boolean; cave?: boolean; floor: string; things: RoomThing[]; who: Resident[]; flights?: Flight[]; rocks?: Rock[]; stage?: Vec2 };
const Q = Math.PI / 2;
// The tavern's seats, two to a bench, each facing the table: one per islander in ROSTER's order.
const TAVERN_SEATS: { at: Vec2; turn: number }[] = [
  { at: [-3.2, -1.6], turn: Q },
  { at: [-1.8, -1.6], turn: -Q },
  { at: [1.8, -1.6], turn: Q },
  { at: [3.2, -1.6], turn: -Q },
  { at: [-3.2, 2.0], turn: Q },
  { at: [-1.8, 2.0], turn: -Q },
  { at: [1.8, -0.8], turn: Q },
  { at: [3.2, -0.8], turn: -Q },
  { at: [-3.2, -0.8], turn: Q },
  { at: [-1.8, 2.8], turn: -Q },
];
const TAVERN_OPENS = HOME_STRUCTURES.find((s) => s.key === "tavern")!.day;
export const ROOMS: Record<string, RoomPlan> = {
  // Your things and the sea chest (Day 11, 02); the chest goes to the tavern's chart table on Day 74 (04). Nahla's
  // star chart is kept here (Day 122, 06), and the Drift Chart in its tube (Day 137, 06). Silas sleeps here, on a
  // bedroll on the floor, from Day 30 (03) until his own hut (Day 65, 04).
  hut: {
    floor: "#b9875a",
    things: [
      { kind: "rug", at: [-0.2, -0.2], from: 11 },
      { kind: "bed", at: [0.95, -0.5], from: 11 },
      { kind: "chair", at: [-1.1, 0.6], turn: Q, from: 11 },
      { kind: "sea-chest", at: [-0.95, -1.1], from: 11, to: 73 },
      { kind: "bedroll", at: [-0.35, 0.1], turn: Q, from: 30, to: 64 },
      { kind: "star-chart", at: [-0.9, -0.1], from: 122 },
      { kind: "chart-tube", at: [-0.9, -1.15], from: 137 },
    ],
    who: [{ name: "Silas", at: [-0.3, -0.7], from: 30, to: 64 }],
  },
  // The hut in the Hollow Wood: Elias sits on the floor (Day 19, 03), walls covered in chalk copies of the carvings
  // (Day 19), copies spread on the floor (Day 23), the request list pinned to the door (Day 20), the bed (Day 25),
  // books (Day 39).
  "elias-hut": {
    floor: "#a87b52",
    things: [
      { kind: "chalk-wall", at: [0, -1.45], from: 19 },
      { kind: "board", at: [1.42, 1.0], turn: -Q, from: 20 },
      { kind: "papers", at: [0.1, 0.1], from: 23 },
      { kind: "bed", at: [0.95, -0.5], from: 25 },
      { kind: "shelf", at: [-1.22, -0.9], turn: Q, from: 39 },
      { kind: "firewood", at: [-1.1, 0.7], from: 19 },
    ],
    who: [{ name: "Elias", at: [-0.4, -0.85], from: 19, to: 39 }],
  },
  // His new hut beside yours (Day 40, 03): bark copies of the tablet on the floor (Day 79, 05), a table covered with
  // a cloth (Day 125, 06).
  "elias-house": {
    floor: "#b9875a",
    things: [
      { kind: "rug", at: [0, 0.1], from: 40 },
      { kind: "shelf", at: [-1.22, -0.9], turn: Q, from: 40 },
      { kind: "chair", at: [0.9, 0.2], turn: -Q, from: 40 },
      { kind: "papers", at: [-0.2, 0.3], from: 79 },
      { kind: "cloth-table", at: [0.35, -1.0], from: 125 },
    ],
    who: [{ name: "Elias", at: [-0.6, -0.3], from: 40 }],
  },
  // A long hall, a stone floor and a fire pit (Day 56, 04); the long table, benches and lanterns, and the board by
  // the door (Day 57); the chart table Silas builds (Day 69) with the sea chest on it (Day 74); Silas's survey pinned
  // on the wall (Day 122, 06). Nobody named runs it. Everyone living on the island sits here, drinking and talking,
  // each from the day the tavern opens or they arrive, until they leave (ROSTER in engine/goods.ts).
  // The bottles, mugs, barrels, crates and standing lanterns are furnishing.
  tavern: {
    floor: "#a49c90",
    stage: [0, 0.6],
    things: [
      { kind: "fire-pit", at: [0, -4.6], from: 57 },
      { kind: "firewood", at: [-1.6, -5.4], from: 57 },
      { kind: "barrel", at: [3.9, -5.3], from: 57 },
      { kind: "barrel", at: [3.9, -4.5], from: 57 },
      { kind: "barrel", at: [3.2, -5.4], from: 57 },
      { kind: "standing-lantern", at: [-4.0, -5.4], from: 57 },
      { kind: "standing-lantern", at: [4.0, 1.2], from: 57 },
      { kind: "standing-lantern", at: [-4.0, 4.8], from: 57 },
      { kind: "table", at: [-2.5, -1.2], turn: Q, from: 57 },
      { kind: "bench", at: [-3.2, -1.2], from: 57 },
      { kind: "bench", at: [-1.8, -1.2], from: 57 },
      { kind: "lantern", at: [-2.5, -1.2], from: 57 },
      { kind: "bottle", at: [-2.5, -1.6], y: 0.7, from: 57 },
      { kind: "mugs", at: [-2.5, -0.7], y: 0.7, from: 57 },
      { kind: "table", at: [2.5, -1.2], turn: Q, from: 57 },
      { kind: "bench", at: [1.8, -1.2], from: 57 },
      { kind: "bench", at: [3.2, -1.2], from: 57 },
      { kind: "lantern", at: [2.5, -1.2], from: 57 },
      { kind: "mugs", at: [2.5, -1.7], y: 0.7, from: 57 },
      { kind: "bottle", at: [2.5, -0.7], y: 0.7, from: 57 },
      { kind: "table", at: [-2.5, 2.4], turn: Q, from: 57 },
      { kind: "bench", at: [-3.2, 2.4], from: 57 },
      { kind: "bench", at: [-1.8, 2.4], from: 57 },
      { kind: "lantern", at: [-2.5, 2.4], from: 57 },
      { kind: "mugs", at: [-2.5, 1.9], y: 0.7, from: 57 },
      { kind: "board", at: [4.42, 4.8], turn: -Q, from: 57 },
      { kind: "crate", at: [3.9, 3.6], from: 57 },
      { kind: "chart-table", at: [2.6, 2.6], turn: Q, from: 69 },
      { kind: "sea-chest", at: [2.6, 2.6], y: 0.7, from: 74 },
      { kind: "pinned", at: [-4.42, 1.0], turn: Q, from: 122 },
    ],
    who: ROSTER.map((r, i) => ({ name: r.name, at: TAVERN_SEATS[i].at, turn: TAVERN_SEATS[i].turn, sit: true, from: Math.max(TAVERN_OPENS, r.from), to: r.until === null ? undefined : r.until - 1 })),
  },
  // Bram's: a stone forge, a workbench and a tool rack, his hundred knots on the wall (Day 67, 04); the sloop under
  // a tarp until it sails (Day 76, 05); iron stored (Day 83, 05).
  workshop: {
    floor: "#a49c90",
    things: [
      { kind: "forge", at: [-0.8, -2.3], from: 67 },
      { kind: "workbench", at: [0.95, -1.5], turn: Q, from: 67 },
      { kind: "tool-rack", at: [1.42, 0.6], turn: -Q, from: 67 },
      { kind: "knots", at: [0.3, -2.95], from: 67 },
      { kind: "boat-tarp", at: [-0.75, 0], from: 67, to: 75 },
      { kind: "barrel", at: [1.1, 1.9], from: 67 },
      { kind: "crate", at: [-1.0, 0.4], from: 83 },
    ],
    who: [{ name: "Bram", at: [0.2, -1.7], from: 67 }],
  },
  // The colony's three huts (Day 65, 04): Bram's (he is at the workshop) and Silas's are one tile, Mira and Teo's two
  // (one tile of floor for each person who sleeps there). Silas's has his
  // instrument case until it is gone (Day 140, 06). Mira keeps the light from Day 138 (06).
  "colony-1": {
    floor: "#b9875a",
    things: [
      { kind: "bed", at: [0.95, -0.5], from: 65 },
      { kind: "barrel", at: [-1.1, -1.1], from: 65 },
      { kind: "chair", at: [-1.05, 0.6], turn: Q, from: 65 },
    ],
    who: [],
  },
  "colony-2": {
    floor: "#b9875a",
    things: [
      { kind: "bunk", at: [0.95, -1.6], from: 65 },
      { kind: "table", at: [-0.75, -1.9], turn: Q, from: 65 },
      { kind: "rug", at: [0, 0.6], from: 65 },
    ],
    who: [
      { name: "Mira", at: [-0.6, -0.4], from: 65, to: 137 },
      { name: "Teo", at: [0.4, -0.2], from: 65 },
    ],
  },
  "colony-3": {
    floor: "#b9875a",
    things: [
      { kind: "bed", at: [0.95, -0.5], from: 65 },
      { kind: "table", at: [-0.55, -1.0], from: 65 },
      { kind: "case", at: [-1.1, 0.75], from: 65, to: 139 },
    ],
    who: [{ name: "Silas", at: [-0.5, -0.2], from: 65, to: 139 }],
  },
  // Jory, Pell and Hana's bunkhouse (Day 110, 05): three tiles long, one for each of them, two bunks
  // down the right wall and a table at the back.
  bunkhouse: {
    floor: "#b9875a",
    things: [
      { kind: "bunk", at: [0.95, -3.4], from: 110 },
      { kind: "bunk", at: [0.95, -1.1], from: 110 },
      { kind: "table", at: [-0.95, -3.2], turn: Q, from: 110 },
      { kind: "barrel", at: [-1.1, -1.6], from: 110 },
      { kind: "firewood", at: [1.05, 2.6], from: 110 },
      { kind: "standing-lantern", at: [-1.1, 1.0], from: 110 },
    ],
    who: [
      { name: "Jory", at: [-0.2, -2.0], from: 110 },
      { name: "Pell", at: [0.6, 1.0], from: 110 },
      { name: "Hana", at: [-0.6, 0.4], from: 110 },
    ],
  },
  // Nahla's hut by the garden (Day 114, 05): she is the healer, so herbs grow inside too.
  "nahla-hut": {
    floor: "#b9875a",
    things: [
      { kind: "bed", at: [0.95, -0.5], from: 114 },
      { kind: "shelf", at: [-1.22, -0.9], turn: Q, from: 114 },
      { kind: "plant", at: [-1.15, 0.6], from: 114 },
      { kind: "plant", at: [-0.2, -1.25], from: 114 },
    ],
    who: [{ name: "Nahla", at: [-0.45, -0.85], from: 114 }],
  },
  // The lighthouse (Day 26, 03), three levels. The store at the foot and the keeper's room above it are furnishing,
  // with the keeper's log on the table (today's story so far). The lamp room at the top: glass all round, an empty
  // stone cradle, a cold lamp; the lamp bowl lit from Day 28; a telescope to look out to sea (the Chart). Elias is
  // here on Day 27 ("The empty cradle", that day's scene). Mira keeps the light from Day 138 (06).
  lighthouse: {
    glass: true,
    floor: "#9d978f",
    flights: [
      { x: [1.9, 3], z: [2, -2], level: 0 },
      { x: [-3, -1.9], z: [-2, 2], level: 1 },
    ],
    things: [
      { kind: "barrel", at: [-2.4, -2.4], from: 26 },
      { kind: "barrel", at: [-1.65, -2.5], from: 26 },
      { kind: "crate", at: [-2.4, -1.5], from: 26 },
      { kind: "firewood", at: [-2.4, 1.4], from: 26 },
      { kind: "standing-lantern", at: [0.8, -2.6], from: 26 },
      { kind: "bed", at: [-1.4, 0.9], level: 1, from: 26 },
      { kind: "table", at: [0.2, 0.8], level: 1, from: 26 },
      { kind: "chair", at: [0.2, 1.65], turn: Math.PI, level: 1, from: 26 },
      { kind: "logbook", at: [0.5, 0.8], y: 0.7, level: 1, from: 26 },
      { kind: "standing-lantern", at: [1.3, -1.3], level: 1, from: 26 },
      { kind: "cradle", at: [0.4, -0.6], level: 2, from: 26 },
      { kind: "lamp", at: [0.4, -0.6], level: 2, from: 28 },
      { kind: "telescope", at: [1.6, 1.7], level: 2, from: 26 },
    ],
    who: [
      { name: "Elias", at: [-0.9, -1.9], level: 2, from: 27, to: 27 },
      { name: "Mira", at: [-0.8, 0.9], level: 2, from: 138 },
    ],
  },
  // The Sea Caves (Day 97, 05): Nahla lives here until her hut by the garden (Day 114); her cave wall, the carvings
  // written fluently in fresh chalk (Day 98, clue 22); the bundles of drying herbs (Day 97). Her
  // bedroll, the barrel, the potted herb and the lantern are furnishing; the rocks stand against the walls.
  "sea-caves": {
    cave: true,
    floor: "#8a8073",
    rocks: [
      [-2.75, -3.0, 0.6, 1.6, 1.4],
      [-2.8, 0.5, 0.5, 1.1, 1.8],
      [2.75, -1.8, 0.6, 2.0, 1.6],
      [2.8, 2.0, 0.5, 0.9, 1.2],
      [-2.2, -3.75, 0.8, 1.3, 0.6],
      [2.1, -3.75, 1.2, 0.8, 0.5],
    ],
    things: [
      { kind: "chalk-wall", at: [0, -3.95], from: 98 },
      { kind: "herbs", at: [-2.95, -1.4], turn: Q, from: 97 },
      { kind: "bedroll", at: [1.5, -2.4], from: 97, to: 113 },
      { kind: "barrel", at: [2.3, 0.4], from: 97 },
      { kind: "plant", at: [-1.8, -2.9], from: 97 },
      { kind: "standing-lantern", at: [-2.3, 2.6], from: 97 },
    ],
    who: [{ name: "Nahla", at: [-0.6, -1.6], from: 97, to: 113 }],
  },
};

// The footprint (across, deep) of each thing you cannot walk through.
export const FOOTPRINT: Partial<Record<ThingKind, [number, number]>> = {
  "sea-chest": [0.65, 0.65],
  bed: [1, 1.9],
  bunk: [1.05, 2],
  shelf: [0.8, 0.5],
  table: [1.75, 0.95],
  "chart-table": [1.75, 0.95],
  "cloth-table": [1.75, 0.95],
  bench: [0.35, 1.6],
  barrel: [0.6, 0.6],
  crate: [0.55, 0.65],
  "fire-pit": [1.3, 1.3],
  forge: [1, 0.9],
  workbench: [0.7, 1.6],
  "boat-tarp": [1.3, 3.1],
  case: [0.5, 0.9],
  cradle: [1.1, 1.1],
  telescope: [0.5, 0.5],
};

// Sitting and lying down (23d). A bench seats two, side by side along it, and you sit facing the side you stand on
// (the way you came); a chair seats one, facing out of its front. A bed, a bunk (the lower one) and a bedroll take one
// lying on their back, head at the pillow end (the thing's -z end). A bench you built outside (a log as high as a
// room bench, along its own z) seats you the same way. `y`: how far above the floor the figure is drawn (a sitting
// figure's hips are already at bench height, so 0). A spot within 0.3 of someone sitting (0.8 of anyone, for a bed) is taken.
export type Rest = { pose: "sit" | "lie"; label: string; at: Vec2; y: number; turn: number };
type Seat = { pose: "sit" | "lie"; spots: Vec2[]; y: number; face: number | "side" };
const SEATS: Partial<Record<ThingKind, Seat>> = {
  bench: { pose: "sit", spots: [[0, -0.4], [0, 0.4]], y: 0, face: "side" },
  chair: { pose: "sit", spots: [[0, 0]], y: 0, face: 0 },
  bed: { pose: "lie", spots: [[0, 0]], y: 0.55, face: 0 },
  bunk: { pose: "lie", spots: [[0, 0]], y: 0.35, face: 0 },
  bedroll: { pose: "lie", spots: [[0, 0]], y: 0.18, face: 0 },
};
// Where you would sit or lie on a thing of `kind` standing at `at`, turned `turn`, when you stand at `you`; null when
// it is not a seat or a bed, or every spot on it is taken.
export function restOn(kind: ThingKind, at: Vec2, turn: number, you: Vec2, taken: Vec2[]): Rest | null {
  const seat = SEATS[kind];
  if (!seat) return null;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const place = ([x, z]: Vec2): Vec2 => [at[0] + x * c + z * s, at[1] - x * s + z * c];
  const near = seat.pose === "lie" ? 0.8 : 0.3;
  const free = seat.spots.map(place).filter((p) => !taken.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < near));
  if (free.length === 0) return null;
  const spot = free.reduce((a, b) => (Math.hypot(b[0] - you[0], b[1] - you[1]) < Math.hypot(a[0] - you[0], a[1] - you[1]) ? b : a));
  let face = turn + (seat.face === "side" ? 0 : seat.face);
  if (seat.face === "side") {
    // Square to the bench, on the side you stand on.
    const [ax, az] = [seat.spots[1][0] - seat.spots[0][0], seat.spots[1][1] - seat.spots[0][1]];
    face = turn + Math.atan2(az, -ax);
    if (Math.sin(face) * (you[0] - spot[0]) + Math.cos(face) * (you[1] - spot[1]) < 0) face += Math.PI;
  }
  return { pose: seat.pose, label: seat.pose === "sit" ? "Sit down" : "Sleep", at: spot, y: seat.y, turn: Math.atan2(Math.sin(face), Math.cos(face)) };
}

// What you can do with a thing the story names, by day: read the chalk wall (the carvings you have found), read the
// board (today's trials), look at a chart (the Chart), sit by the tavern fire (today's story so far). The sea chest
// is locked until it is opened at the tavern on Day 74 (04), and holds the Drift Chart until Day 137 (06).
export type Use = { label: string; act: "clues" | "trials" | "chart" | "today" } | { label: string; note: string } | { label: string; rest: Rest };
export function usableAs(kind: ThingKind, room: string, day: number): Use | null {
  switch (kind) {
    case "chalk-wall":
      return { label: "Read the wall", act: "clues" };
    case "board":
      return { label: "Read the board", act: "trials" };
    case "star-chart":
    case "chart-tube":
    case "chart-table":
      return { label: "Look at the chart", act: "chart" };
    case "sea-chest":
      if (room !== "tavern") return { label: "The sea chest", note: "Locked." };
      return day < 137 ? { label: "Open the chest", act: "chart" } : null;
    case "fire-pit":
      return { label: "Sit by the fire", act: "today" };
    case "logbook":
      return { label: "Read the keeper's log", act: "today" };
    case "telescope":
      return { label: "Look out to sea", act: "chart" };
    default:
      return null;
  }
}

const during = (x: { from: number; to?: number }, day: number) => x.from <= day && (x.to === undefined || day <= x.to);
// A room as it stands on `day`.
export function roomOn(key: string, day: number): { glass: boolean; cave: boolean; floor: string; things: RoomThing[]; people: RoomPerson[]; flights: Flight[]; rocks: Rock[]; stage: Vec2 | null } {
  const plan = ROOMS[key];
  return {
    glass: plan.glass ?? false,
    cave: plan.cave ?? false,
    floor: plan.floor,
    things: plan.things.filter((t) => during(t, day)),
    people: plan.who.filter((w) => during(w, day)).map((w) => ({ name: w.name, at: w.at, level: w.level ?? 0, sit: w.sit ?? false, turn: w.turn ?? null })),
    flights: plan.flights ?? [],
    rocks: plan.rocks ?? [],
    stage: plan.stage ?? null,
  };
}

// What stands on the home island and is walked around: the beach's palms and rocks, the forest edge's trees and
// bushes (bushes are walked through).
export const PALMS = scatter("palm", 400, 3, isBeach, 4);
export const ROCKS = scatter("rock", 160, 3, (x, z) => isBeach(x, z) || (z > 50 && heightAt(x, z) > 0.1 && heightAt(x, z) < 0.6), 7);
export const TREES = scatter("tree", 900, 4, isForestEdge, 2.6);
export const BUSHES = scatter("bush", 500, 2, isForestEdge, 4);

// A thing in the way: a round post (a trunk, a boulder, the fire, an open structure) or a closed house's box,
// `width` along its own x and `length` along its own z, turned by `turn` (as inHouse reads it).
export type Obstacle = ({ kind: "post"; at: Vec2; radius: number } | { kind: "box"; at: Vec2; width: number; length: number; turn: number }) & {
  source: "palm" | "rock" | "tree" | "fire" | "structure" | "house";
};

// Every collider on the home island on `day`. The island's colliders are drawn from this list and the path
// (app/_world/walk/path.ts) walks around it, so the two never disagree.
export function obstaclesOn(day: number): Obstacle[] {
  const open = HOME_STRUCTURES.filter((s) => s.day <= day);
  return [
    ...PALMS.map((p): Obstacle => ({ kind: "post", at: p.at, radius: 0.35, source: "palm" })),
    ...ROCKS.map((p): Obstacle => ({ kind: "post", at: p.at, radius: 0.6 * p.scale, source: "rock" })),
    ...TREES.map((p): Obstacle => ({ kind: "post", at: p.at, radius: 0.4, source: "tree" })),
    { kind: "post", at: PLACES.fire, radius: 0.7, source: "fire" },
    ...open
      .filter((s) => s.key !== "garden" && s.key !== "harbor-boom" && !HOUSES[s.key])
      .map((s): Obstacle => ({ kind: "post", at: s.at, radius: s.key === "market" ? 2 : s.key === "lighthouse" ? 3.2 : 1.6, source: "structure" })),
    ...open.flatMap((s) =>
      (HOUSES[s.key] ?? []).filter((h) => !h.open).map((h): Obstacle => ({ kind: "box", at: houseAt(s, h), width: TILE * (h.width ?? 1), length: TILE * h.length, turn: s.turn, source: "house" })),
    ),
  ];
}
