import { describe, expect, test } from "vitest";
import { CLIPS, placeOf, poseAt, sample, spotBefore, stepSpot } from "../app/_world/walk/actions";
import { INSTRUMENTAL, instrumentalFor } from "../engine/instrumental";
import { DOORS, heightAt, HOME_PLACES, PLACES } from "../engine/island";
import { ACTIONS, PLACE_KEYS, PROPS } from "../engine/names";
import { STORY } from "../engine/story";
import { tagOf } from "../scripts/story-build.mts";

describe("actions", () => {
  test("sample", () => {
    const c = CLIPS.chop;
    expect(sample(c, 0)).toEqual(c.keys[0]);
    expect(sample(c, 1)).toEqual({ ...c.keys[c.keys.length - 1], t: 1 });
    // Halfway between two keys, eased (smoothstep of 0.5 is 0.5): the middle.
    const [a, b] = [c.keys[1], c.keys[2]];
    const mid = sample(c, (a.t + b.t) / 2);
    expect(mid.armR[0]).toBeCloseTo((a.armR[0] + b.armR[0]) / 2);
    // A quarter of the way, eased: less than a quarter of the change.
    const q = sample(c, a.t + (b.t - a.t) / 4);
    expect(Math.abs(q.armR[0] - a.armR[0])).toBeLessThan(Math.abs(b.armR[0] - a.armR[0]) / 4);
    // Past the end of the clip: at rest.
    expect(poseAt(c, 100).armR).toEqual([0, 0]);
  });

  test("every clip loops back", () => {
    for (const name of ACTIONS) {
      const keys = CLIPS[name].keys;
      const { t: _a, ...first } = keys[0];
      const { t: _b, ...last } = keys[keys.length - 1];
      expect(last, name).toEqual(first);
      expect(keys[0].t, name).toBe(0);
      expect(keys[keys.length - 1].t, name).toBe(1);
    }
  });

  test("tags parse", () => {
    expect(tagOf("x", "Strike the flint. Sparks, then nothing. Again. {strike fire flint}")).toEqual({ tag: { action: "strike", place: "fire", prop: "flint" }, bare: "Strike the flint. Sparks, then nothing. Again." });
    expect(tagOf("x", "Walk (3 stars) {walk here -}")).toEqual({ tag: { action: "walk", place: "here", prop: null }, bare: "Walk (3 stars)" });
    expect(() => tagOf("act, Day 3, beat 2", "Fly. {fly here -}")).toThrow('act, Day 3, beat 2: unknown action "fly"');
    expect(() => tagOf("act, Day 3, beat 2", "Hold. {pick here sword}")).toThrow('act, Day 3, beat 2: unknown prop "sword"');
    expect(() => tagOf("act, Day 3, beat 2", "Go. {walk moon -}")).toThrow('act, Day 3, beat 2: unknown place "moon"');
    expect(() => tagOf("act, Day 3, beat 2", "Nothing.")).toThrow("act, Day 3, beat 2: no {action place prop} tag");
  });

  test("every beat has a tag", () => {
    let n = 0;
    for (const d of STORY.days) {
      expect(d.tags, `Day ${d.day}`).toHaveLength(d.beats.length);
      for (const t of d.tags) {
        expect(ACTIONS as readonly string[]).toContain(t.action);
        expect(t.place === "here" || (PLACE_KEYS as readonly string[]).includes(t.place), `Day ${d.day}: ${t.place}`).toBe(true);
        if (t.prop !== null) expect(PROPS as readonly string[]).toContain(t.prop);
        n++;
      }
      expect(d.beats.some((b) => /\{.*\}$/.test(b)), `Day ${d.day}`).toBe(false);
    }
    expect(n).toBe(1820);
  });

  test("every place key names a place or a door, and every place and door has a key", () => {
    expect([...PLACE_KEYS].sort()).toEqual([...new Set([...HOME_PLACES.map((p) => p.key), ...DOORS.map((d) => d.key)])].sort());
  });

  test("instrumental scenes are well formed", () => {
    expect(Object.keys(INSTRUMENTAL)).toHaveLength(21);
    // On the island, or out at the wreck on the reef (you wade out to it and climb through it).
    const onLand = (p: [number, number]) => heightAt(...p) > 0 || Math.hypot(p[0] - PLACES.wreck[0], p[1] - PLACES.wreck[1]) < 14;
    for (const [key, s] of Object.entries(INSTRUMENTAL)) {
      const d = STORY.days[s.day - 1];
      expect(d, key).toBeDefined();
      expect(s.beat >= 1 && s.beat <= d.beats.length, key).toBe(true);
      expect(s.shots.length >= 3 && s.shots.length <= 5, key).toBe(true);
      expect(onLand(s.rest.at), `${key}: rest`).toBe(true);
      for (const [i, shot] of s.shots.entries()) {
        const where = `${key}, shot ${i + 1}`;
        expect(shot.caption.length, where).toBeGreaterThan(0);
        expect(shot.caption, where).not.toMatch(/\*/);
        if (shot.act) {
          expect(ACTIONS as readonly string[]).toContain(shot.act.action);
          if (shot.act.prop) expect(PROPS as readonly string[]).toContain(shot.act.prop);
          if (shot.act.action !== "wade") expect(onLand(shot.act.at), `${where}: act`).toBe(true);
        }
        for (const p of shot.people) expect(onLand(p.at), `${where}: ${p.name}`).toBe(true);
        if (shot.you) for (const p of shot.you) expect(onLand(p), `${where}: you`).toBe(true);
      }
    }
    expect(instrumentalFor(1, 6, [])).toBe("day-1-fire");
    expect(instrumentalFor(1, 6, ["day-1-fire"])).toBeNull();
    expect(instrumentalFor(1, 5, [])).toBeNull();
  });
});

describe("step play", () => {
  test("a step stands clear of what it is at", () => {
        // The wreck: out of its hull, in the shallows on your side.
    const wreck = placeOf("wreck", 2)!;
    const s = spotBefore(wreck, [-4, 47]);
    expect(Math.hypot(s[0] - 16, s[1] - 80)).toBeGreaterThan(9);
    expect(heightAt(...s)).toBeGreaterThan(-0.8);
    // A door: 2 m out in front of it, whichever side you come from.
    const hut = placeOf("hut", 11)!;
    const a = spotBefore(hut, [100, 100]);
    expect(a).toEqual(spotBefore(hut, [-100, -100]));
    expect(Math.hypot(a[0] - hut.at[0], a[1] - hut.at[1])).toBeCloseTo(2);
    // Not open yet, or here: play on the spot.
    expect(placeOf("hut", 10)).toBeNull();
    expect(placeOf("here", 50)).toBeNull();
  });
  test("the step marker stands where the step is done", () => {
    const keyOf = (place: string) => {
      for (const d of STORY.days) {
        const b = d.tags.findIndex((t) => t.place === place);
        if (b >= 0) return `d${d.day}.${b + 1}`;
      }
      throw new Error(`no beat at ${place}`);
    };
    const wreckBeat = STORY.days[1].tags.findIndex((t) => t.place === "wreck");
    expect(wreckBeat).toBeGreaterThanOrEqual(0);
    const atWreck = stepSpot(`d2.${wreckBeat + 1}`, 2, null);
    expect(Math.hypot(atWreck[0] - PLACES.wreck[0], atWreck[1] - PLACES.wreck[1])).toBeLessThanOrEqual(14);
    expect(heightAt(...atWreck)).toBeGreaterThan(-0.8);
    const door = DOORS.find((d) => d.key === "hut")!;
    const atHut = stepSpot(keyOf("hut"), 11, null);
    expect(Math.hypot(atHut[0] - door.at[0], atHut[1] - door.at[1])).toBeCloseTo(2, 5);
    const here = keyOf("here");
    const scene: [number, number] = [3, 4];
    expect(stepSpot(here, 40, scene)).toEqual(scene);
    expect(stepSpot(here, 40, null)).toEqual(PLACES.fire);
    expect(stepSpot("s1.3.40", 40, scene)).toEqual(scene);
    expect(stepSpot("s1.3.40", 40, null)).toEqual(PLACES.fire);
  });
});
