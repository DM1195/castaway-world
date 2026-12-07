import { describe, expect, test } from "vitest";
import { checkApiKey } from "../app/_lib/api-key";
import { safeNext } from "../app/_lib/auth";

describe("auth helpers", () => {
  test("safeNext", async () => {
    expect(safeNext("/stats?x=1")).toBe("/stats?x=1");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "", null, undefined, "/login?next=/"]) {
      expect(safeNext(bad)).toBe("/");
    }
  });

  test("checkApiKey accepts only the exact bearer key", () => {
    expect(checkApiKey("Bearer k1", "k1")).toBe(true);
    expect(checkApiKey("Bearer k2", "k1")).toBe(false);
    expect(checkApiKey("k1", "k1")).toBe(false);
    expect(checkApiKey(null, "k1")).toBe(false);
    expect(checkApiKey("Bearer ", undefined)).toBe(false);
    expect(checkApiKey("Bearer ", "")).toBe(false);
  });
});
