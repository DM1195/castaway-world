import { describe, expect, test } from "vitest";
import { aboveView, defaultSettings, EYE, eyeView, followFactor, PACES, strideRate, WALK_SPEED, RUN_SPEED, frameRate, holds60, loadSettings, lowPowerOn, skyAt, type Activity } from "../app/_world/walk/comfort";
import { block, mergeBoxes } from "../app/_world/walk/art";
import { Color } from "three";
import { firstDay, groundAt, heightAt, PLACES, restOn, roomOn } from "../engine/island";
import { playAlong } from "../engine/autoplay";
import { simulate, timeline, view, type Timeline, type Work } from "../engine/progress";

describe("walk: comfort and power", () => {
  test("settings save and load, and bad saved values fall back to the calm defaults", () => {
    expect(loadSettings(null)).toEqual({ fov: 65, distance: "medium", smoothing: "low", reduceMotion: false, tapToWalk: false, pace: "normal", inside: "eye", lowPower: null });
    expect(loadSettings(null, true).reduceMotion).toBe(true);
    const mine = { fov: 72, distance: "far" as const, smoothing: "off" as const, reduceMotion: true, tapToWalk: true, pace: "fast" as const, inside: "above" as const, lowPower: false };
    expect(loadSettings(JSON.stringify(mine))).toEqual(mine);
    expect(loadSettings(JSON.stringify({ fov: 200, distance: "close", smoothing: "high", reduceMotion: "yes", tapToWalk: 1, pace: "zoom", inside: "top", lowPower: "on" }))).toEqual(defaultSettings());
    expect(loadSettings("{not json")).toEqual(defaultSettings());
  });

  test("a figure's boxes merge into one piece with each box's colour", () => {
    const g = mergeBoxes([
      [0.4, 0.6, 0.3, 0, 1, 0, "#c8553d"],
      [0.1, 0.1, 0.1, 0.5, 0, 0, "#2d6a4f"],
    ]);
    expect(g.getAttribute("position").count).toBe(48);
    const c = new Color("#c8553d");
    const base = block(0.4, 0.6, 0.3).getAttribute("color");
    const merged = g.getAttribute("color");
    expect(merged.getX(0)).toBeCloseTo(base.getX(0) * c.r, 4);
    expect(merged.getY(0)).toBeCloseTo(base.getY(0) * c.g, 4);
    expect(merged.getZ(0)).toBeCloseTo(base.getZ(0) * c.b, 4);
  });

  test("three walking paces: normal is the old pace, slow and fast either side of it", () => {
    expect(PACES.normal).toEqual({ walk: WALK_SPEED, run: RUN_SPEED });
    expect(PACES.slow.walk).toBeLessThan(PACES.normal.walk);
    expect(PACES.fast.walk).toBeGreaterThan(PACES.normal.walk);
    for (const p of Object.values(PACES)) expect(p.run).toBeGreaterThan(p.walk);
  });

  test("Low power defaults on when unplugged or on a touch screen without the battery API, and the owner's choice wins", () => {
    const d = defaultSettings();
    expect(lowPowerOn(d, null, true)).toBe(true);
    expect(lowPowerOn(d, null, false)).toBe(false);
    expect(lowPowerOn(d, { charging: false }, false)).toBe(true);
    expect(lowPowerOn(d, { charging: true }, false)).toBe(false);
    expect(lowPowerOn({ ...d, lowPower: false }, { charging: false }, false)).toBe(false);
    expect(lowPowerOn({ ...d, lowPower: true }, { charging: true }, false)).toBe(true);
  });

  test("the frame-rate governor picks the rate for moving, standing, hidden and idle", () => {
    const a: Activity = { hidden: false, idleMs: 0, moving: false, scene: false, lowPower: false, holds60: true };
    expect(frameRate({ ...a, moving: true })).toBe(60);
    expect(frameRate({ ...a, scene: true })).toBe(60);
    expect(frameRate({ ...a, moving: true, holds60: false })).toBe(30);
    expect(frameRate({ ...a, moving: true, lowPower: true })).toBe(30);
    expect(frameRate(a)).toBe(20);
    expect(frameRate({ ...a, lowPower: true })).toBe(10);
    expect(frameRate({ ...a, moving: true, hidden: true })).toBe(0);
    expect(frameRate({ ...a, idleMs: 119_999 })).toBe(20);
    expect(frameRate({ ...a, idleMs: 120_000 })).toBe(0);
  });

  test("60 is kept only while the device holds it", () => {
    expect(holds60(Array(10).fill(40))).toBe(true);
    expect(holds60(Array(60).fill(1000 / 60))).toBe(true);
    expect(holds60(Array(60).fill(1000 / 40))).toBe(false);
  });

  test("the camera eases toward its spot and never passes it", () => {
    expect(followFactor("off", 1 / 60)).toBe(1);
    for (const s of ["low", "medium"] as const) {
      for (const dt of [1 / 60, 1 / 30, 1 / 10, 2]) {
        const f = followFactor(s, dt);
        expect(f).toBeGreaterThan(0);
        expect(f).toBeLessThan(1);
      }
    }
    expect(followFactor("medium", 1 / 60)).toBeLessThan(followFactor("low", 1 / 60));
  });

  test("feet keep pace with the ground: one stride a second at walking pace", () => {
    expect(strideRate(WALK_SPEED, WALK_SPEED)).toBeCloseTo(Math.PI * 2);
    expect(strideRate(0, WALK_SPEED)).toBe(0);
    expect(strideRate(WALK_SPEED / 2, WALK_SPEED)).toBeCloseTo(Math.PI);
  });

  test("the sky follows the local hour", () => {
    expect(skyAt(12.5).light).toBe(1);
    expect(skyAt(12.5).night).toBe(false);
    expect(skyAt(2).night).toBe(true);
    expect(skyAt(23).light).toBe(0);
    expect(skyAt(7).sun[0]).toBeGreaterThan(0);
    expect(skyAt(18).sun[0]).toBeLessThan(0);
    expect(skyAt(12.5, false).zenith).not.toBe(skyAt(12.5).zenith);
    expect(skyAt(23, false)).toEqual(skyAt(23));
  });
});

describe("walk: the island and Day 1", () => {
  test("the Day 1 places sit where the story puts them", () => {
    expect(groundAt(...PLACES.start)).toBe("sand");
    expect(groundAt(...PLACES.fire)).toBe("sand");
    expect(heightAt(...PLACES.wreck)).toBeLessThan(0);
    expect(heightAt(...PLACES.lighthouse)).toBeGreaterThan(10);
    expect(heightAt(0, 120)).toBeLessThan(-5);
  });

  test("the sixth beat of Day 1 lights the fire", () => {
    const t0 = new Date("2026-11-02T09:00:00Z");
    const work = (n: number): Work[] => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, at: new Date(t0.getTime() + i * 60_000), size: "medium", project: "A", habit: false }));
    // Medium tasks give 2 stars each; Day 1's steps cost 1, 2, 2, 2, 2, 3, so five pay five steps and six all six.
    const line = (w: Work[]): Timeline => playAlong(timeline({ work: w }), new Date(8.64e15));
    const at = (n: number) => firstDay(view(simulate(line(work(n)), new Date(t0.getTime() + 3_600_000))));
    expect(at(0)).toEqual({ beatsDone: 0, fireLit: false });
    expect(at(5)).toEqual({ beatsDone: 5, fireLit: false });
    expect(at(6)).toEqual({ beatsDone: 6, fireLit: true });
  });
});

describe("time: local midnights", () => {
  test("a day starts at its own midnight, across daylight-saving changes", async () => {
    const { startOfDay, dayKey } = await import("../engine/time");
    expect(startOfDay("2026-12-01", "UTC").toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(startOfDay("2026-12-01", "America/Los_Angeles").toISOString()).toBe("2026-12-01T08:00:00.000Z");
    expect(startOfDay("2026-07-01", "America/Los_Angeles").toISOString()).toBe("2026-07-01T07:00:00.000Z");
    expect(startOfDay("2026-03-08", "America/Los_Angeles").toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(startOfDay("2026-03-09", "America/Los_Angeles").toISOString()).toBe("2026-03-09T07:00:00.000Z");
    expect(startOfDay("2026-11-30", "Asia/Kolkata").toISOString()).toBe("2026-11-29T18:30:00.000Z");
    expect(dayKey(startOfDay("2026-11-01", "America/New_York"), "America/New_York")).toBe("2026-11-01");
  });

  test("the story is the same whenever it is read: a passed midnight is settled at that midnight", () => {
    const t0 = new Date("2026-11-02T09:00:00Z");
    const line: Timeline = timeline({ work: [{ id: "w1", at: t0, size: "medium", project: "A", habit: false }] });
    const a = JSON.stringify(view(simulate(line, new Date("2026-11-04T10:00:00Z"))));
    const b = JSON.stringify(view(simulate(line, new Date("2026-11-04T10:00:05Z"))));
    expect(a).toBe(b);
  });
});

describe("the archipelago", () => {
  test("buildings open on their unlock-table days", async () => {
    const { HOME_STRUCTURES } = await import("../engine/island");
    const { STORY } = await import("../engine/story");
    const day = (key: string) => HOME_STRUCTURES.find((h) => h.key === key)!.day;
    const unlock = (d: number) => STORY.unlocks.find((u) => u.day === d)?.text ?? "";
    for (const [key, word] of [["tavern", "tavern"], ["colony", "colony"], ["workshop", "Workshop"], ["dock", "dock"], ["market", "Market square"], ["sea-caves", "Sea Caves"], ["watchtower-south", "South watchtower"], ["watchtower-north", "North watchtower"], ["harbor-boom", "Harbor boom"], ["hut", "hut"], ["garden", "Garden"], ["lean-to", "lean-to"]] as const) {
      expect(unlock(day(key)), key).toContain(word);
    }
  });

  test("islands sit apart, boats come on their days, and small islands have a shore", async () => {
    const { STORY_ISLANDS, boatOn, smallIslandHeight, RADIUS } = await import("../engine/island");
    const spots = [{ at: [0, 0] as [number, number], r: RADIUS }, ...STORY_ISLANDS.map((s) => ({ at: s.at, r: s.radius }))];
    for (let a = 0; a < spots.length; a++) {
      for (let b = a + 1; b < spots.length; b++) expect(Math.hypot(spots[a].at[0] - spots[b].at[0], spots[a].at[1] - spots[b].at[1]), `${a} ${b}`).toBeGreaterThan(spots[a].r + spots[b].r + 20);
    }
    expect([boatOn(45), boatOn(46), boatOn(75), boatOn(76)]).toEqual([null, "raft", "raft", "sloop"]);
    expect(smallIslandHeight("x", 20, 0, 0)).toBeGreaterThan(1);
    expect(smallIslandHeight("x", 20, 40, 0)).toBeLessThan(0);
    expect(smallIslandHeight("x", 20, 3, 4)).toBe(smallIslandHeight("x", 20, 3, 4));
  });

  test("an avatar look always draws, and unknown options fall back", async () => {
    const { lookOf, defaultAvatar } = await import("../engine/avatar");
    expect(lookOf(defaultAvatar())).toMatchObject({ body: "slim", hair: "short", skin: "#f3d3bd" });
    expect(lookOf({ ...defaultAvatar(), hair: "mohawk", skin: 99 })).toMatchObject({ hair: "short", skin: "#f3d3bd" });
  });

  test("demo mode can seed the story to another day", async () => {
    const { openDb } = await import("../engine/db");
    const { seed } = await import("../engine/seed");
    const { getStory } = await import("../engine/progress");
    const now = new Date("2026-11-30T12:00:00Z");
    const db = await openDb({ kind: "pglite-memory" });
    await seed(db, now, 65);
    expect((await getStory(db, now)).day).toBe(65);
  }, 60_000);
});

describe("the island map", () => {
  test("places show and open on their days, and a locked place says why without a day", async () => {
    const { placesOn } = await import("../engine/island");
    const at = (day: number, key: string) => placesOn(day).find((p) => p.place.key === key);
    expect(at(1, "lighthouse")).toBeUndefined();
    expect(at(7, "lighthouse")).toMatchObject({ open: false, place: { locked: "Locked. It needs a key." } });
    expect(at(26, "lighthouse")?.open).toBe(true);
    expect(at(11, "ruins")?.open).toBe(false);
    expect(at(12, "ruins")?.open).toBe(true);
    expect(at(64, "colony")).toBeUndefined();
    expect(at(65, "colony")?.open).toBe(true);
    for (const p of placesOn(180)) expect(p.place.locked).not.toMatch(/\d/);
  });
});

describe("going inside", () => {
  test("every door has a room; locked doors say why without a day; the door stands outside its house", async () => {
    const { DOORS, doorsOn, HOME_STRUCTURES, HOUSES, houseAt, ROOMS, TILE } = await import("../engine/island");
    expect(DOORS.map((d) => d.key).sort()).toEqual(Object.keys(ROOMS).sort());
    const door = (day: number, key: string) => doorsOn(day).find((d) => d.door.key === key);
    expect(door(6, "lighthouse")).toBeUndefined();
    expect(door(7, "lighthouse")).toMatchObject({ open: false, door: { locked: "Locked. It needs a key." } });
    expect(door(26, "lighthouse")?.open).toBe(true);
    expect(door(17, "elias-hut")).toMatchObject({ open: false, door: { locked: "Nobody answers." } });
    expect(door(19, "elias-hut")?.open).toBe(true);
    expect(door(39, "elias-house")).toBeUndefined();
    expect(door(65, "colony-3")?.open).toBe(true);
    for (const d of DOORS) expect(d.locked).not.toMatch(/\d/);
    // Each house's door spot is clear of the house's own walls (half its depth plus a step).
    for (const s of HOME_STRUCTURES) {
      (HOUSES[s.key] ?? []).filter((h) => !h.open).forEach((h, i, all) => {
        const d = DOORS.find((x) => x.key === (all.length > 1 ? `${s.key}-${i + 1}` : s.key))!;
        const c = houseAt(s, h);
        expect(Math.hypot(d.at[0] - c[0], d.at[1] - c[1])).toBeGreaterThan((h.length * TILE) / 2 + 1);
      });
    }
  });

  test("a room holds what the story names on its day, and everything stays inside its walls", async () => {
    const { DOORS, roomOn } = await import("../engine/island");
    expect(roomOn("hut", 30).people.map((p) => p.name)).toEqual(["Silas"]);
    expect(roomOn("hut", 65).people).toEqual([]);
    expect(roomOn("hut", 73).things.map((t) => t.kind)).toContain("sea-chest");
    expect(roomOn("hut", 74).things.map((t) => t.kind)).not.toContain("sea-chest");
    expect(roomOn("tavern", 74).things.map((t) => t.kind)).toContain("sea-chest");
    expect(roomOn("elias-hut", 39).people.map((p) => p.name)).toEqual(["Elias"]);
    expect(roomOn("elias-house", 40).people.map((p) => p.name)).toEqual(["Elias"]);
    expect(roomOn("lighthouse", 27).things.map((t) => t.kind)).not.toContain("lamp");
    expect(roomOn("lighthouse", 28).things.map((t) => t.kind)).toContain("lamp");
    for (const d of DOORS) {
      const r = roomOn(d.key, 180);
      for (const p of [...roomOn(d.key, 100).things.map((t) => t.at), ...r.things.map((t) => t.at), ...r.people.map((p) => p.at)]) {
        expect(Math.abs(p[0])).toBeLessThanOrEqual(d.room.width / 2);
        expect(Math.abs(p[1])).toBeLessThanOrEqual(d.room.depth / 2);
      }
    }
  });
});

describe("rooms you can walk", () => {
  test("from the door you can walk to every thing you can use and every person, on every level, on every day something changes", async () => {
    const { DOORS, FOOTPRINT, ROOMS, roomOn, usableAs } = await import("../engine/island");
    const R = 0.3; // your width, about
    const STEP = 0.05;
    for (const door of DOORS) {
      const { width: w, depth: d } = door.room;
      const levels = door.room.levels ?? 1;
      const plan = ROOMS[door.key];
      const flights = plan.flights ?? [];
      const rocks = plan.rocks ?? [];
      const days = [...new Set([door.open, ...plan.things.flatMap((t) => [t.from, t.to ?? t.from]), ...plan.who.flatMap((q) => [q.from, q.to ?? q.from])])].filter((x) => x >= door.open && x <= 180);
      for (const day of days) {
        const room = roomOn(door.key, day);
        for (let level = 0; level < levels; level++) {
          const near = (x: number, z: number, r: { x: [number, number]; z: [number, number] }) => x > r.x[0] - R && x < r.x[1] + R && z > Math.min(...r.z) - R && z < Math.max(...r.z) + R;
          const blocked = (x: number, z: number) => {
            if (Math.abs(x) > w / 2 - R || z < -d / 2 + R || z > d / 2 - R) return true;
            // A flight's steps on its own level, and the hole over it on the level above.
            if (flights.some((f) => (f.level === level || f.level + 1 === level) && near(x, z, f))) return true;
            if (rocks.some(([rx, rz, rw, , rd]) => Math.abs(x - rx) < rw / 2 + R && Math.abs(z - rz) < rd / 2 + R)) return true;
            for (const t of room.things) {
              const f = FOOTPRINT[t.kind];
              if (!f || t.y || (t.level ?? 0) !== level) continue;
              const turn = t.turn ?? 0;
              const c = Math.cos(turn), s = Math.sin(turn);
              const dx = x - t.at[0], dz = z - t.at[1];
              const lx = dx * c - dz * s, lz = dx * s + dz * c;
              if (Math.abs(lx) < f[0] / 2 + R && Math.abs(lz) < f[1] / 2 + R) return true;
            }
            return room.people.some((q) => q.level === level && Math.hypot(q.at[0] - x, q.at[1] - z) < 0.25 + R);
          };
          // Level 0 from the door; a level above from the top of the flight that comes up to it.
          const up = flights.find((f) => f.level + 1 === level);
          const from: [number, number] = up ? [(up.x[0] + up.x[1]) / 2, up.z[1] + Math.sign(up.z[1] - up.z[0]) * 0.6] : [0, d / 2 - 1.1];
          const key = (i: number, j: number) => `${i},${j}`;
          const start: [number, number] = [Math.round(from[0] / STEP), Math.round(from[1] / STEP)];
          const seen = new Set([key(...start)]);
          const queue = [start];
          while (queue.length > 0) {
            const [i, j] = queue.pop()!;
            for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const n: [number, number] = [i + a, j + b];
              if (seen.has(key(...n)) || blocked(n[0] * STEP, n[1] * STEP)) continue;
              seen.add(key(...n));
              queue.push(n);
            }
          }
          const reach = (at: [number, number], within: number) => [...seen].some((k) => {
            const [i, j] = k.split(",").map(Number);
            return Math.hypot(i * STEP - at[0], j * STEP - at[1]) < within;
          });
          const where = `${door.key} day ${day} level ${level}`;
          expect(blocked(start[0] * STEP, start[1] * STEP), `${where}: the way in is blocked`).toBe(false);
          for (const t of room.things) if ((t.level ?? 0) === level && usableAs(t.kind, door.key, day)) expect(reach(t.at, 1.3), `${where}: ${t.kind}`).toBe(true);
          for (const q of room.people) if (q.level === level) expect(reach(q.at, 1.7), `${where}: ${q.name}`).toBe(true);
          for (const f of flights) if (f.level === level) expect(reach([(f.x[0] + f.x[1]) / 2, f.z[0] - Math.sign(f.z[1] - f.z[0]) * 0.6], 0.3), `${where}: the foot of the stairs`).toBe(true);
        }
      }
    }
  });
});

describe("bigger rooms (23b)", () => {
  test("the tavern is three tiles wide and four deep, with one door in the middle of its front", async () => {
    const { DOORS, HOME_STRUCTURES, inHouse } = await import("../engine/island");
    const { houseTiles } = await import("../engine/island");
    const { placeProblem } = await import("../engine/life");
    expect(DOORS.find((d) => d.key === "tavern")).toMatchObject({ at: [10, 49.2], room: { width: 9, depth: 12 } });
    expect(HOME_STRUCTURES.find((s) => s.key === "tavern")).toMatchObject({ at: [10, 42], turn: 0 });
    const wide = houseTiles(4, true, false, 3);
    expect(wide).toHaveLength(39);
    expect(wide.filter((t) => t.name === "wall-wood-door")).toEqual([{ name: "wall-wood-door", x: 0, y: 0, z: 1.5, turn: -Math.PI / 2 }]);
    // One tile wide, a house is built as before.
    expect(houseTiles(1).map((t) => t.name)).toEqual(["planks", "wall-wood-window-shutters", "wall-wood-window-shutters", "roof-gable", "wall-wood-door", "wall-wood"]);
    expect(inHouse(10, 37, 1)).toBe(true);
    expect(placeProblem(10, 37, [])).toBe("Too close to a building. Step away a little.");
  });

  test("everyone living on the island sits in the tavern, from the day it opens or they arrive", async () => {
    const { roomOn } = await import("../engine/island");
    const { settlersOn } = await import("../engine/goods");
    expect(roomOn("tavern", 56).people).toEqual([]);
    for (const day of [57, 64, 84, 114, 139, 140, 181]) {
      const people = roomOn("tavern", day).people;
      expect(people.map((p) => p.name).sort(), `day ${day}`).toEqual(settlersOn(day).sort());
      expect(people.every((p) => p.sit && p.turn !== null)).toBe(true);
    }
  });

  test("the sea caves have a door at the cave mouth, Nahla until her hut, and her chalk wall", async () => {
    const { doorsOn, roomOn, usableAs } = await import("../engine/island");
    expect(doorsOn(96).find((d) => d.door.key === "sea-caves")).toBeUndefined();
    expect(doorsOn(97).find((d) => d.door.key === "sea-caves")).toMatchObject({ open: true, door: { name: "The Sea Caves", at: [4, -55.3], out: 0 } });
    expect(roomOn("sea-caves", 97).people.map((p) => p.name)).toEqual(["Nahla"]);
    expect(roomOn("sea-caves", 113).people.map((p) => p.name)).toEqual(["Nahla"]);
    expect(roomOn("sea-caves", 114).people).toEqual([]);
    expect(roomOn("sea-caves", 97).things.map((t) => t.kind)).not.toContain("chalk-wall");
    expect(roomOn("sea-caves", 98).things.map((t) => t.kind)).toContain("chalk-wall");
    expect(roomOn("sea-caves", 98).cave).toBe(true);
    expect(usableAs("chalk-wall", "sea-caves", 98)).toEqual({ label: "Read the wall", act: "clues" });
  });

  test("the lighthouse: three levels, two flights of stairs, something to use on the upper two", async () => {
    const { DOORS, levelOf, railsAround, rampOf, roomOn, slabsAround, stepsOf, usableAs, LEVEL_RISE } = await import("../engine/island");
    expect(DOORS.find((d) => d.key === "lighthouse")?.room).toEqual({ width: 6, depth: 6, levels: 3 });
    expect([levelOf(0, 3), levelOf(1.7, 3), levelOf(1.8, 3), levelOf(4.7, 3), levelOf(4.8, 3), levelOf(20, 3), levelOf(-1, 3), levelOf(5, 1)]).toEqual([0, 0, 1, 1, 2, 2, 0, 0]);
    const r = roomOn("lighthouse", 28);
    expect(r.flights).toHaveLength(2);
    for (const f of r.flights) {
      const slabs = slabsAround(6, 6, f);
      expect(slabs).toHaveLength(3);
      const area = slabs.reduce((a, s) => a + (s.x[1] - s.x[0]) * (s.z[1] - s.z[0]), 0);
      expect(area).toBeCloseTo(36 - 1.1 * 4);
      expect(railsAround(f)).toHaveLength(2);
      const steps = stepsOf(f);
      expect(steps).toHaveLength(10);
      expect(steps[9].h).toBeCloseTo(LEVEL_RISE);
      const ramp = rampOf(f);
      expect(ramp.length).toBeCloseTo(5);
      expect(Math.abs(ramp.tilt)).toBeCloseTo(Math.atan2(3, 4));
    }
    // Flight 1 climbs toward the back (-z), so it tilts up at its -z end; flight 2 climbs toward the front.
    expect(rampOf(r.flights[0]).tilt).toBeGreaterThan(0);
    expect(rampOf(r.flights[1]).tilt).toBeLessThan(0);
    const on = (level: number) => r.things.filter((t) => (t.level ?? 0) === level).map((t) => t.kind);
    expect(on(1)).toContain("logbook");
    expect(on(2)).toEqual(expect.arrayContaining(["cradle", "lamp", "telescope"]));
    expect(usableAs("logbook", "lighthouse", 28)).toEqual({ label: "Read the keeper's log", act: "today" });
    expect(usableAs("telescope", "lighthouse", 28)).toEqual({ label: "Look out to sea", act: "chart" });
    expect(roomOn("lighthouse", 27).people).toEqual([{ name: "Elias", at: [-0.9, -1.9], level: 2, sit: false, turn: null }]);
    expect(roomOn("lighthouse", 28).people).toEqual([]);
    expect(roomOn("lighthouse", 138).people.map((p) => [p.name, p.level])).toEqual([["Mira", 2]]);
  });

  test("scenes play where the story puts them; nobody's scene moves to the tavern because they sit there", async () => {
    const { placeFor, sceneNow } = await import("../engine/scenes");
    const { STORY } = await import("../engine/story");
    const { ROOMS, roomOn } = await import("../engine/island");
    const at = (key: string) => {
      const s = STORY.written.scenes.find((x) => x.key === key)!;
      return placeFor(s, s.day!);
    };
    expect([at("day-27"), at("day-97"), at("day-123"), at("day-146")]).toEqual(["lighthouse", "sea-caves", "tavern", "tavern"]);
    expect(sceneNow(125, 12)?.place).toBe("elias-house");
    for (const s of STORY.written.scenes.filter((x) => x.day !== null)) {
      const place = placeFor(s, s.day!);
      if (place !== s.place) {
        expect(ROOMS[place], s.key).toBeDefined();
        expect(roomOn(place, s.day!).people.some((p) => p.name === s.with && !p.sit), s.key).toBe(true);
      }
    }
  });
});

describe("things to do inside", () => {
  test("story things you can use, by day; the sea chest is locked until the tavern opens it", async () => {
    const { usableAs } = await import("../engine/island");
    expect(usableAs("chalk-wall", "elias-hut", 19)).toEqual({ label: "Read the wall", act: "clues" });
    expect(usableAs("board", "tavern", 57)).toEqual({ label: "Read the board", act: "trials" });
    expect(usableAs("sea-chest", "hut", 20)).toEqual({ label: "The sea chest", note: "Locked." });
    expect(usableAs("sea-chest", "tavern", 74)).toEqual({ label: "Open the chest", act: "chart" });
    expect(usableAs("sea-chest", "tavern", 137)).toBeNull();
    expect(usableAs("fire-pit", "tavern", 57)).toEqual({ label: "Sit by the fire", act: "today" });
    expect(usableAs("bed", "hut", 20)).toBeNull();
  });

  test("talking gives one line a day, picked by the day, with no title the story has not given", async () => {
    const { talkLine, talkLines } = await import("../engine/scenes");
    const first = talkLine("Bram", 70, "dog");
    expect(talkLine("Bram", 70, "dog")).toBe(first);
    expect(new Set([70, 71, 72, 73, 74, 75].map((d) => talkLine("Bram", d, "dog"))).size).toBeGreaterThan(1);
    expect(talkLines("Jory").length).toBe(4);
    for (const name of ["Elias", "Silas", "Mira", "Teo", "Bram", "Nahla", "Jory", "Pell", "Hana"]) {
      expect(talkLines(name).length, name).toBeGreaterThan(0);
      for (const l of talkLines(name)) expect(l).not.toMatch(/\b(friend|Captain)\b|^"/);
    }
    expect(talkLines("Teo").some((l) => l.includes("[companion]"))).toBe(true);
    expect(talkLine("Nobody", 70, "dog")).toBeNull();
  });

  test("Nahla's hut and the bunkhouse have doors and their people", async () => {
    const { DOORS, roomOn } = await import("../engine/island");
    expect(DOORS.find((d) => d.key === "bunkhouse")?.open).toBe(110);
    expect(DOORS.find((d) => d.key === "nahla-hut")?.open).toBe(114);
    expect(roomOn("bunkhouse", 110).people.map((p) => p.name)).toEqual(["Jory", "Pell", "Hana"]);
    expect(roomOn("nahla-hut", 114).people.map((p) => p.name)).toEqual(["Nahla"]);
  });
});

describe("scenes", () => {
  test("the scene you can watch: today's as far as its beats go, else yesterday's in full", async () => {
    const { sceneNow } = await import("../engine/scenes");
    expect(sceneNow(19, 6)).toBeNull();
    const first = sceneNow(19, 7)!;
    expect(first.scene.key).toBe("day-19");
    // Beat 7's four lines, spoken with no tags: the speaker's name is on screen.
    expect(first.lines.map((l) => l.speaker)).toEqual(["Elias", "Elias", "You", "Elias"]);
    expect(first.lines[0].text).toBe("Elias. Elias Thorne.");
    expect(first.place).toBe("elias-hut");
    const next = sceneNow(20, 0)!;
    expect(next.scene.key).toBe("day-19");
    expect(next.lines.map((l) => l.speaker)).toEqual(["Elias", "Elias", "You", "Elias", null, null, "Elias", "Elias", "You", "Elias"]);
    // Elias has moved to his new hut by Day 125: the scene plays where he is.
    expect(sceneNow(125, 12)?.place).toBe("elias-house");
  });

  test("a scene's lines say your companion and the line you picked for Corvin, or leave it out until you pick", async () => {
    const { filled } = await import("../engine/scenes");
    const { STORY } = await import("../engine/story");
    const scene = STORY.written.scenes.find((x) => x.day === 172)!;
    const p = { scene, lines: scene.lines, place: scene.place };
    expect(filled(p, "dog", null).lines.length).toBe(scene.lines.length - 1);
    const said = filled(p, "dog", "No.").lines.find((l) => l.beat === 10 && l.speaker === "You");
    expect(said?.text).toBe("No.");
    const pet = { scene, lines: [{ beat: 1, speaker: "Nahla", text: "Where is your [companion]?" }], place: "here" };
    expect(filled(pet, "cat", null).lines[0].text).toBe("Where is your cat?");
    for (const s of STORY.written.scenes.filter((x) => x.kind === "talk")) for (const l of s.lines) expect(l.text, s.key).not.toMatch(/"|, (he|she) (says|said|asks)/);
  });

  test("every scene plays at a real place, and a chapter plays only once it is open", async () => {
    const { DOORS, HOME_PLACES } = await import("../engine/island");
    const { chapterScene } = await import("../engine/scenes");
    const { STORY } = await import("../engine/story");
    const keys = new Set(["here", ...HOME_PLACES.map((p) => p.key), ...DOORS.map((d) => d.key)]);
    for (const s of STORY.written.scenes) expect(keys.has(s.place), `${s.key} at ${s.place}`).toBe(true);
    for (const s of STORY.written.scenes.filter((x) => x.kind === "read")) expect(s.lines.every((l) => l.speaker === null)).toBe(true);
    expect(chapterScene("chapter-elias-2", 1)).toBeNull();
    expect(chapterScene("no-such-scene", 180)).toBeNull();
  });
});

describe("sizes that make sense (23c)", () => {
  test("a house has one tile of floor for each person who sleeps there; the bunkhouse is the biggest home", async () => {
    const { DOORS } = await import("../engine/island");
    const area = (key: string) => {
      const r = DOORS.find((d) => d.key === key)!.room;
      return r.width * r.depth;
    };
    for (const key of ["hut", "elias-hut", "elias-house", "nahla-hut", "colony-1", "colony-3"]) expect(area(key), key).toBe(9);
    expect(area("colony-2")).toBe(18);
    expect(area("bunkhouse")).toBe(27);
    expect(DOORS.find((d) => d.key === "bunkhouse")!.room).toEqual({ width: 3, depth: 9 });
  });

  test("the lighthouse's door stands outside a tower wide enough for its 6-wide rooms", async () => {
    const { DOORS } = await import("../engine/island");
    const d = DOORS.find((x) => x.key === "lighthouse")!;
    expect(Math.hypot(d.at[0] - PLACES.lighthouse[0], d.at[1] - PLACES.lighthouse[1])).toBeGreaterThan(d.room.width / 2 + 0.3 + 1);
  });

  test("no two houses overlap, and every door stands on dry ground outside every house", async () => {
    const { DOORS, HOME_STRUCTURES, HOUSES, houseAt, TILE, turned } = await import("../engine/island");
    const boxes = HOME_STRUCTURES.flatMap((s) => (HOUSES[s.key] ?? []).map((h, i) => ({ key: `${s.key}#${i}`, at: houseAt(s, h), turn: s.turn, w: ((h.width ?? 1) * TILE) / 2, d: (h.length * TILE) / 2 })));
    const within = (b: (typeof boxes)[number], x: number, z: number, pad: number) => {
      const c = Math.cos(b.turn), s = Math.sin(b.turn);
      const dx = x - b.at[0], dz = z - b.at[1];
      return Math.abs(dx * c - dz * s) <= b.w + pad && Math.abs(dx * s + dz * c) <= b.d + pad;
    };
    for (const a of boxes) {
      for (let i = 0; i <= 8; i++) {
        for (let j = 0; j <= 8; j++) {
          const p = turned(a.at, [-a.w + (2 * a.w * i) / 8, -a.d + (2 * a.d * j) / 8], a.turn);
          for (const b of boxes) if (b !== a) expect(within(b, p[0], p[1], 0.5), `${a.key} in ${b.key}`).toBe(false);
        }
      }
    }
    for (const d of DOORS) {
      expect(heightAt(...d.at), `${d.key} door`).toBeGreaterThan(0.4);
      for (const b of boxes) expect(within(b, d.at[0], d.at[1], 0.3), `${d.key} door in ${b.key}`).toBe(false);
    }
  });
});

describe("inside views (23c)", () => {
  const hut = { width: 3, depth: 3, floor: 0, ceiling: 2.8 };
  const tavern = { width: 9, depth: 12, floor: 0, ceiling: 2.8 };
  const inBox = (p: [number, number, number], b: typeof hut) => Math.abs(p[0]) <= b.width / 2 - EYE.gap + 1e-9 && Math.abs(p[2]) <= b.depth / 2 - EYE.gap + 1e-9 && p[1] <= b.ceiling - EYE.under + 1e-9 && p[1] >= b.floor;

  test("eye level: behind you at eye height in open floor, looking the way you face", () => {
    const v = eyeView([0, 0, 0], 0, tavern);
    expect(v.from).toEqual([0, EYE.up, EYE.back]);
    expect(v.look).toEqual([0, EYE.look, -EYE.ahead]);
    expect(v.close).toBe(false);
  });

  test("eye level never leaves the room: near a wall the camera comes in along the same line, and close up you are not drawn", () => {
    for (const box of [hut, tavern]) {
      for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.3) {
        for (const x of [-box.width / 2 + 0.3, 0, box.width / 2 - 0.3]) {
          for (const z of [-box.depth / 2 + 0.3, 0, box.depth / 2 - 0.3]) {
            const v = eyeView([x, 0, z], yaw, box);
            expect(inBox(v.from, box), `${box.width} ${yaw} ${x} ${z}`).toBe(true);
            const back = Math.hypot(v.from[0] - x, v.from[2] - z);
            expect(v.close).toBe(back < EYE.close);
            if (back > 1e-6) expect(Math.atan2(v.from[0] - x, v.from[2] - z)).toBeCloseTo(Math.atan2(Math.sin(yaw), Math.cos(yaw)), 6);
          }
        }
      }
    }
    // Standing in the door of a one-tile hut, facing in, the camera is at your head.
    expect(eyeView([0, 0, 0.4], 0, hut).close).toBe(true);
  });

  test("eye level stays under a low ceiling and on the floor you stand on", () => {
    const upper = { width: 6, depth: 6, floor: 3, ceiling: 5.9 };
    const v = eyeView([0, 3, 0], 0, upper);
    expect(v.from[1]).toBe(3 + EYE.up);
    expect(eyeView([0, 0, 0], 0, { ...hut, ceiling: 1.6 }).from[1]).toBeCloseTo(1.6 - EYE.under, 9);
  });

  test("from above: over the room, higher for a bigger room or a narrower screen, up on the keys still into the room", () => {
    const a = aboveView(hut, 65, 1.6);
    const b = aboveView(tavern, 65, 1.6);
    expect(b.from[1]).toBeGreaterThan(a.from[1]);
    expect(aboveView(tavern, 65, 0.5).from[1]).toBeGreaterThan(b.from[1]);
    for (const v of [a, b]) {
      expect(v.from[1]).toBeGreaterThan(2.8);
      expect(v.from[0]).toBe(0);
      expect(v.from[2]).toBeGreaterThan(v.look[2]);
    }
    expect(aboveView({ width: 6, depth: 6, floor: 3, ceiling: 5.9 }, 65, 1.6).look[1]).toBe(3);
  });
});

describe("sitting and lying down (23d)", () => {
  // Which way a turn faces, as (x, z) rounded to 0.01 (and -0 as 0).
  const faces = (turn: number): [number, number] => [Math.round(Math.sin(turn) * 100) / 100 + 0, Math.round(Math.cos(turn) * 100) / 100 + 0];
  test("a bench seats two side by side, facing the side you stand on", () => {
    // A room bench runs along z; standing to its +x side you sit facing +x, at the end nearer you.
    const east = restOn("bench", [0, 0], 0, [1, 0.5], [])!;
    expect(east).toMatchObject({ pose: "sit", label: "Sit down", at: [0, 0.4], y: 0 });
    expect(faces(east.turn)).toEqual([1, 0]);
    const west = restOn("bench", [0, 0], 0, [-1, -0.5], [])!;
    expect(west.at).toEqual([0, -0.4]);
    expect(faces(west.turn)).toEqual([-1, 0]);
    // Turned a quarter, a bench runs along x: standing on its +z side you sit facing +z.
    const turned = restOn("bench", [10, 10], Math.PI / 2, [10.5, 12], [])!;
    expect(turned.at[0]).toBeCloseTo(10.4);
    expect(turned.at[1]).toBeCloseTo(10);
    expect(faces(turned.turn)).toEqual([0, 1]);
  });
  test("a taken spot is skipped, and a full bench or a bed with someone on it cannot be used", () => {
    expect(restOn("bench", [0, 0], 0, [1, 0.5], [[0, 0.4]])!.at).toEqual([0, -0.4]);
    expect(restOn("bench", [0, 0], 0, [1, 0.5], [[0, 0.4], [0, -0.4]])).toBeNull();
    expect(restOn("bed", [0, 0], 0, [1, 0], [[0.3, 0.3]])).toBeNull();
    expect(restOn("table", [0, 0], 0, [1, 0], [])).toBeNull();
  });
  test("beds, bunks and bedrolls are for lying down, head at the -z end, turned with the thing", () => {
    for (const kind of ["bed", "bunk", "bedroll"] as const) {
      const r = restOn(kind, [2, 3], Math.PI / 2, [4, 3], [])!;
      expect(r).toMatchObject({ pose: "lie", label: "Sleep", at: [2, 3] });
      expect(r.y).toBeGreaterThan(0);
      expect(faces(r.turn)).toEqual([1, 0]);
    }
    expect(restOn("chair", [0, 0], Math.PI, [0, -1], [])).toMatchObject({ pose: "sit", at: [0, 0] });
  });
  test("every tavern bench has a free spot on the days the tavern is full", () => {
    const tavern = roomOn("tavern", 140);
    const benches = tavern.things.filter((t) => t.kind === "bench");
    expect(benches.length).toBeGreaterThan(0);
    const free = benches.filter((b) => restOn("bench", b.at, b.turn ?? 0, [b.at[0] + 1, b.at[1]], tavern.people.map((p) => p.at)));
    expect(free.length).toBeGreaterThan(0);
  });
});
