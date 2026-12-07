// Seen marks (engine/seen.ts, engine/seen-store.ts): kept in the World, merged per key, moved once out of a browser.
import { describe, expect, test } from "vitest";
import { openDb } from "../engine/db";
import { EMPTY_SEEN, fromLocal, mergeSeen } from "../engine/seen";
import { markSeen, readSeen } from "../engine/seen-store";

describe("seen marks", () => {
  test("each key merges by its own rule", () => {
    expect(mergeSeen("day", 12, 9)).toBe(12);
    expect(mergeSeen("day", 9, 12)).toBe(12);
    expect(mergeSeen("scene", "day-12:7", "day-13:4")).toBe("day-13:4");
    expect(mergeSeen("scene", "day-12:7", null)).toBe("day-12:7");
    expect(mergeSeen("cutscenes", ["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
    expect(mergeSeen("talked", { on: "2026-12-06", names: ["Elias"] }, { on: "2026-12-06", names: ["Mira", "Elias"] })).toEqual({ on: "2026-12-06", names: ["Elias", "Mira"] });
    expect(mergeSeen("talked", { on: "2026-12-05", names: ["Elias"] }, { on: "2026-12-06", names: ["Mira"] })).toEqual({ on: "2026-12-06", names: ["Mira"] });
    expect(mergeSeen("talked", { on: "2026-12-06", names: ["Elias"] }, { on: "2026-12-05", names: ["Mira"] })).toEqual({ on: "2026-12-06", names: ["Elias"] });
    expect(mergeSeen("talked", null, { on: "2026-12-06", names: ["Mira"] })).toEqual({ on: "2026-12-06", names: ["Mira"] });
    expect(mergeSeen("explored", ["0,0"], ["0,0", "1,2"])).toEqual(["0,0", "1,2"]);
    const eleven = Array.from({ length: 11 }, (_, i) => `v${i}`);
    expect(mergeSeen("away", eleven.slice(0, 6), eleven.slice(6))).toEqual(eleven.slice(1));
    expect(mergeSeen("treat", "2026-12-06", "2026-12-05")).toBe("2026-12-06");
    expect(mergeSeen("treat", null, "2026-12-05")).toBe("2026-12-05");
  });

  test("a browser's old keys become marks; values that do not read are left out", () => {
    expect(
      fromLocal({
        "sw-walk-seen-day": "23",
        "sw-walk-scene-seen": "day-23:5",
        "sw-walk-cutscenes": "act-1;day-15;",
        "sw-talked": "2026-12-06|Elias,Mira",
        "sw-walk-explored": "0,0;1,-2",
        "sw-away-closed-v1": "1",
        "sw-away-closed-v2": "1",
        "sw-treat-day": "2026-12-06",
        "sw-panel-hidden": "1",
      }),
    ).toEqual({ day: 23, scene: "day-23:5", cutscenes: ["act-1", "day-15"], talked: { on: "2026-12-06", names: ["Elias", "Mira"] }, explored: ["0,0", "1,-2"], away: ["v1", "v2"], treat: "2026-12-06" });
    expect(fromLocal({ "sw-walk-seen-day": "x", "sw-talked": "garbage", "sw-treat-day": "today", "sw-away-closed-": "1" })).toEqual({});
  });

  test("two devices marking at once: the World keeps both", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    expect(await readSeen(db)).toEqual(EMPTY_SEEN);
    await Promise.all([markSeen(db, "cutscenes", ["act-1"]), markSeen(db, "cutscenes", ["day-15"])]);
    expect((await readSeen(db)).cutscenes.sort()).toEqual(["act-1", "day-15"]);
    await markSeen(db, "day", 23);
    await markSeen(db, "day", 20);
    expect((await readSeen(db)).day).toBe(23);
    await expect(markSeen(db, "day", "23")).rejects.toThrow();
    await expect(markSeen(db, "talked", { on: "today", names: [] })).rejects.toThrow();
  });
});
