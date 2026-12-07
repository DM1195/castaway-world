import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { compileStory, STORY_DIR } from "../scripts/story-build.mts";

// Compiles a copy of docs/story with one file changed, the way npm run story:build does with STORY_DIR.
function compileEdited(file: string, edit: (text: string) => string): () => unknown {
  return () => {
    const copy = mkdtempSync(path.join(tmpdir(), "story-"));
    try {
      cpSync(STORY_DIR, copy, { recursive: true });
      const at = path.join(copy, file);
      const before = readFileSync(at, "utf8");
      const after = edit(before);
      expect(after).not.toBe(before);
      writeFileSync(at, after);
      return compileStory(copy);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  };
}

describe("story numbers and lookups", () => {
  test("a missing number names its file and key", () => {
    expect(compileEdited("00-game-rules.md", (t) => t.replace(', "bigDayTasks": 5', ""))).toThrow('00-game-rules.md: Numbers the game reads has no "bigDayTasks"');
    expect(compileEdited("07b-keeper-seasons.md", (t) => t.replace('"groupBeats": 8', '"groupBeats": "eight"'))).toThrow('07b-keeper-seasons.md: "groupBeats" is "eight", not a whole number');
  });

  test("a scene shortened under a caption is refused", () => {
    const shorten = (t: string) => t.replace("Scene: Morning. The tide is low enough to wade out to the wreck. The name on the bow reads *Halcyon*.", "Scene: Morning. The tide is low enough to wade out to the wreck.");
    expect(compileEdited("02-act-1-washed-ashore.md", shorten)).toThrow(
      /^02-act-1-washed-ashore\.md, Day 2: the cutscene caption SCENE\(2, 2\) \(engine\/instrumental\.ts line \d+\) needs sentence 3; the scene has 2$/,
    );
  });

  test("an ambiguous unlock phrase is refused", () => {
    expect(compileEdited("08-unlock-table.md", (t) => t.replace("| 28 | Lighthouse lit, firewood daily use |", "| 28 | Lighthouse lit, firewood daily use, the fire pit |"))).toThrow(
      '08-unlock-table.md: unlock "fire" ("the fire") matches 2 rows',
    );
  });
});
