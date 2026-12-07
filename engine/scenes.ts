// Staged scenes (11-written-content.md, section 6): which one you can watch now, and where it plays. Pure, no Node
// imports: the World tab uses it in the browser.
import { allyState, type Ally } from "./allies";
import { forCompanion, type CompanionType } from "./choices";
import { ROOMS, roomOn } from "./island";
import { seeded } from "./random";
import { STORY } from "./story";
import type { Scene, SceneLine } from "./story/types";

export type Playable = { scene: Scene; lines: SceneLine[]; place: string };

// Where a scene plays on `day`: its place, or, when its place is a room and the person you talk with is in another
// room that day (Elias moves to his new hut on Day 40), that room. Seated in the tavern counts only when the tavern
// is the scene's own place: everyone sits there, so it is never where a scene moves to.
export function placeFor(scene: Scene, day: number): string {
  if (!scene.with || !ROOMS[scene.place]) return scene.place;
  const there = (key: string, seated: boolean) => roomOn(key, day).people.some((p) => p.name === scene.with && (seated || !p.sit));
  if (there(scene.place, true)) return scene.place;
  return Object.keys(ROOMS).find((key) => there(key, false)) ?? scene.place;
}

// The scene you can watch now: today's, as far as its beats are done; before today's first line, yesterday's in
// full (its cliffhanger is told by then).
export function sceneNow(day: number, beatsDone: number): Playable | null {
  const today = STORY.written.scenes.find((s) => s.day === day);
  const lines = today ? today.lines.filter((l) => l.beat <= beatsDone) : [];
  if (today && lines.length > 0) return { scene: today, lines, place: placeFor(today, day) };
  const before = STORY.written.scenes.find((s) => s.day === day - 1);
  return before ? { scene: before, lines: before.lines, place: placeFor(before, day) } : null;
}

// A backstory chapter's scene, by its key ("chapter-elias-2"), once the chapter is open. `level` is the ally's side
// quest level.
export function chapterScene(key: string, day: number, level = 0): Playable | null {
  const scene = STORY.written.scenes.find((s) => s.key === key);
  const ch = scene?.chapter;
  if (!scene || !ch || !allyState(ch.ally as Ally, day, level).chapters.some((c) => c.level === ch.level)) return null;
  return { scene, lines: scene.lines, place: placeFor(scene, day) };
}

export const chapterKey = (ally: string, level: number) => `chapter-${ally.toLowerCase().replace(/ and /g, "-")}-${level}`;

// A scene's lines as you see them: the story's words for your companion (forCompanion), and [your answer] as the
// line you picked for Corvin on Day 172; until you pick one, that line is left out.
export function filled(p: Playable, companion: CompanionType, answer: string | null): Playable {
  const lines = p.lines.flatMap((l) => {
    if (l.text.includes("[your answer]") && answer === null) return [];
    return [{ ...l, text: forCompanion(l.text, companion).replace("[your answer]", answer ?? "") }];
  });
  return { ...p, lines };
}

// What someone says when you talk to them in a room: their voice lines from the bible and their job lines (section
// 3, without the "no food" line, and without any that call you "friend" or "Captain", which wait on the story).
// One talk a day gives one of them, picked by the day, so the same day always says the same thing.
export function talkLines(name: string): string[] {
  const job = (STORY.written.jobLines[name] ?? []).filter((_, i) => i !== 3).map((l) => l.replace(/^"|"$/g, ""));
  return [...(STORY.voices[name] ?? []), ...job].filter((l) => !/\b(friend|Captain)\b/.test(l));
}
export function talkLine(name: string, day: number, companion: CompanionType): string | null {
  const lines = talkLines(name);
  if (lines.length === 0) return null;
  return forCompanion(lines[Math.floor(seeded(name, `talk-${day}`)() * lines.length)], companion);
}
