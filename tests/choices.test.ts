import { describe, expect, test } from "vitest";
import { choicePrompt, COMPANION_NAMES, CORVIN_LINES, forCompanion, validName } from "../engine/choices";
import { openDb } from "../engine/db";
import { ingest, type WorldEvent } from "../engine/events";
import { getStory } from "../engine/progress";
import { makeChoice, SetupError } from "../engine/setup";
import { playStored } from "./play";

const T0 = Date.parse("2026-11-02T09:00:00Z");
// `n` big tasks done one minute apart from the start of the story: 3 stars each, and an Act 1 day's six steps cost 12,
// so four big tasks are one day once the player takes the steps (playStored).
const bigTasks = (n: number, from = 0): WorldEvent[] =>
  Array.from({ length: n }, (_, i) => ({ id: `big${from + i}`, type: "task_done", project: "A", occurredAt: new Date(T0 + (from + i) * 60_000).toISOString(), source: "todo", meta: { taskId: `t${from + i}`, title: "Ship it", size: "big" } }) as WorldEvent);
const AFTER = new Date(T0 + 10 * 3_600_000);

describe("choices", () => {
  test("a choice opens on its day and takes the first answer", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, bigTasks(8));
    await playStored(db);
    const before = await getStory(db, AFTER);
    expect(before.day).toBe(3);
    expect(before.choices).toEqual([]);
    await ingest(db, bigTasks(4, 8));
    await playStored(db);
    const open = await getStory(db, AFTER);
    expect(open.day).toBe(4);
    expect(open.choices).toMatchObject([{ key: "companion", prompt: "name your dog.", kind: "name", value: null, defaulted: false, open: true }]);
    await makeChoice(db, "companion", "  Rex ", AFTER);
    await makeChoice(db, "companion", "Max", new Date(AFTER.getTime() + 60_000)).catch((e) => expect(e).toBeInstanceOf(SetupError));
    const answered = await getStory(db, AFTER);
    expect(answered).toMatchObject({ companionName: "Rex", choices: [{ value: "Rex", defaulted: false, open: false }] });
  });

  test("an unanswered choice uses its fallback once the next day opens", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, bigTasks(12));
    await playStored(db);
    expect((await getStory(db, AFTER)).choices[0]).toMatchObject({ value: null, open: true });
    await ingest(db, bigTasks(4, 12));
    await playStored(db);
    const next = await getStory(db, AFTER);
    expect(next.day).toBe(5);
    expect(next.choices[0]).toMatchObject({ key: "companion", value: "Biscuit", defaulted: true, open: false });
    expect(next.companionName).toBe("Biscuit");
    expect(next.islandName).toBeNull();
  });

  test("the companion's fallback name follows its type", () => {
    expect(COMPANION_NAMES).toEqual({ dog: "Biscuit", cat: "Pepper", parrot: "Kiwi", turtle: "Pebble" });
  });

  test("a closed choice and a bad name are refused", async () => {
    const db = await openDb({ kind: "pglite-memory" });
    await ingest(db, bigTasks(12));
    await playStored(db);
    await expect(makeChoice(db, "nothing", "x", AFTER)).rejects.toThrow("There is no choice called nothing.");
    await expect(makeChoice(db, "island", "Home", AFTER)).rejects.toThrow("That choice is closed.");
    await expect(makeChoice(db, "companion", "R3x", AFTER)).rejects.toThrow("A name is 1 to 30 letters.");
    await expect(makeChoice(db, "companion", "", AFTER)).rejects.toThrow("A name is 1 to 30 letters.");
    await ingest(db, bigTasks(4, 12));
    await playStored(db);
    await expect(makeChoice(db, "companion", "Rex", AFTER)).rejects.toThrow("That choice is closed.");
    expect(validName("Mary-Jane O'Neil.")).toBe(true);
    expect(validName("x".repeat(31))).toBe(false);
    expect(CORVIN_LINES).toHaveLength(3);
  });

  test("the prompt replaces [companion] and drops the bracketed note", () => {
    expect(choicePrompt(4, "dog")).toBe("name your dog.");
    expect(choicePrompt(4, "turtle")).toBe("name your sea turtle.");
    expect(choicePrompt(36, "dog")).toBe("who is right?");
    expect(choicePrompt(10, "cat")).toBe("name your island.");
  });
});

describe("the story's words for your companion", () => {
  test("a dog keeps the words as written; another companion gets its own verbs, only where the companion acts", () => {
    const line = "That night your fish rack is knocked over. Two fish are gone. Your [companion] barks at the dark.";
    expect(forCompanion(line, "dog")).toBe("That night your fish rack is knocked over. Two fish are gone. Your dog barks at the dark.");
    expect(forCompanion(line, "turtle")).toBe("That night your fish rack is knocked over. Two fish are gone. Your sea turtle hides in its shell and stares at the dark.");
    expect(forCompanion("Your [companion] lunges. The shape runs.", "parrot")).toBe("Your parrot swoops. The shape runs.");
    expect(forCompanion("It growls at him. It has never growled at anyone.", "cat")).toBe("It hisses at him. It has never hissed at anyone.");
    expect(forCompanion("Your [companion] digs.", "cat")).toBe("Your cat paws.");
  });
});
