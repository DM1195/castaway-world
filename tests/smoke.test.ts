import { describe, expect, test } from "vitest";
import { dbTargetFromEnv, getSettings, openDb } from "../engine/db";

describe("smoke", () => {
  test("fresh database returns the default owner settings, once", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    const first = await getSettings(db);
    const second = await getSettings(db);
    expect(first).toMatchObject({ id: 1, playerName: "", companionType: "dog", timeZone: "UTC", sizeOverrides: {}, puzzlesOff: [], setupDone: false });
    expect(second.id).toBe(1);
  });

  test("demo mode ignores DATABASE_URL; owner mode picks Postgres or PGlite files", () => {
    expect(dbTargetFromEnv({ DEMO_MODE: "1", DATABASE_URL: "postgres://x" })).toEqual({ kind: "pglite-memory" });
    expect(dbTargetFromEnv({ DATABASE_URL: "postgres://x" })).toEqual({ kind: "postgres", url: "postgres://x", migrateUrl: "postgres://x" });
    expect(dbTargetFromEnv({ DEMO_MODE: "true" }).kind).toBe("pglite-file");
  });
});
