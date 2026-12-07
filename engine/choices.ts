// The story's choices: a name or a pick on a set day. A choice is open while its day is the story's current day; the
// first answer in that window counts, and with none the fallback is used once the next day has opened.
// Pure, no Node imports.
import { STORY } from "./story";

export type CompanionType = "dog" | "cat" | "parrot" | "turtle";
export type Choice = { key: string; day: number; kind: "name" | "pick"; options: string[]; fallback: string };

export const COMPANION_NAMES: Record<CompanionType, string> = { dog: "Biscuit", cat: "Pepper", parrot: "Kiwi", turtle: "Pebble" };
export const COMPANION_WORDS: Record<CompanionType, string> = { dog: "dog", cat: "cat", parrot: "parrot", turtle: "sea turtle" };
// The three lines from the "Day 172: what you say to Corvin" section of docs/story/11-written-content.md.
export const CORVIN_LINES: string[] = STORY.written.corvinLines;

export const CHOICES: Choice[] = [
  { key: "companion", day: 4, kind: "name", options: [], fallback: "" },
  { key: "island", day: 10, kind: "name", options: [], fallback: "Landfall" },
  { key: "whoIsRight", day: 36, kind: "pick", options: ["Elias", "Silas"], fallback: "Elias" },
  { key: "hutFirst", day: 54, kind: "pick", options: ["Mira and Teo", "Silas"], fallback: "Mira and Teo" },
  { key: "chestWhen", day: 71, kind: "pick", options: ["At daylight", "Tonight"], fallback: "At daylight" },
  { key: "secondSloop", day: 124, kind: "name", options: [], fallback: "Gull" },
  { key: "defenceLead", day: 150, kind: "pick", options: ["Bram", "Mira"], fallback: "Bram" },
  { key: "corvinLine", day: 172, kind: "pick", options: CORVIN_LINES, fallback: CORVIN_LINES[0] },
];

// A name: 1 to 30 characters, letters, spaces, apostrophes, hyphens and full stops, trimmed.
export function validName(value: string): boolean {
  return value === value.trim() && /^[\p{L} '.-]{1,30}$/u.test(value);
}

export type ChoiceState = { key: string; day: number; prompt: string; kind: "name" | "pick"; options: string[]; value: string | null; defaulted: boolean; open: boolean };

// Story text for your companion (11-written-content.md, section 2). The acts are written with a dog's verbs: each
// phrase row swaps its exact text wherever it is (its "Where" column is only a guide: Day 6's cliffhanger holds a
// Day 9 row), then the base verbs are swapped only in sentences that name the companion (so "The shape runs" stays as
// written), and [companion] becomes the companion's word ("your cat").
const COLUMN: Record<CompanionType, number> = { dog: 0, cat: 1, parrot: 2, turtle: 3 };
export function forCompanion(text: string, companion: CompanionType): string {
  if (companion === "dog") return text.replaceAll("[companion]", COMPANION_WORDS.dog);
  const col = COLUMN[companion];
  let out = text;
  for (const row of STORY.written.phrases) out = out.replaceAll(row[1], row[1 + col]);
  out = out
    .split(/(?<=[.!?]"?)\s+/)
    .map((sentence) => {
      if (!sentence.includes("[companion]")) return sentence;
      let swapped = sentence;
      for (const row of STORY.written.verbs) {
        const dog = row[0].split(", ");
        const other = row[col].split(", ");
        dog.forEach((word, i) => (swapped = swapped.replace(new RegExp(`\\b${word}\\b`, "g"), other[i] ?? other[0])));
      }
      return swapped;
    })
    .join(" ");
  return out.replaceAll("[companion]", COMPANION_WORDS[companion]);
}

// The day's "Choice:" text without its bracketed note, for your companion.
export function choicePrompt(day: number, companion: CompanionType): string {
  return forCompanion((STORY.days[day - 1].choice ?? "").replace(/ \(.*$/, ""), companion);
}

// Every choice the story has reached. `answers` holds the first answer given inside each window.
export function choiceStates(day: number, answers: Record<string, string>, companion: CompanionType): ChoiceState[] {
  return CHOICES.filter((c) => c.day <= day).map((c) => {
    const given = answers[c.key];
    const open = c.day === day && given === undefined;
    const closed = c.day < day;
    const fallback = c.key === "companion" ? COMPANION_NAMES[companion] : c.fallback;
    return {
      key: c.key,
      day: c.day,
      prompt: choicePrompt(c.day, companion),
      kind: c.kind,
      options: c.options,
      value: given ?? (closed ? fallback : null),
      defaulted: given === undefined && closed,
      open,
    };
  });
}
