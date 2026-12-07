// How big a piece of work is: small, medium or big (docs/story/00-game-rules.md, "Beats").
// No Node imports: the setup page uses this file too.
//
// Rules first, then the owner's overrides. A task gets its size from the rules the moment it arrives, and it shows at
// once. The daily sync may correct the size of a task that is still open, once (a task_sized event); after that the
// size is fixed. A task done before any sync keeps its rules size.
import { z } from "zod";
import { SIZES, type EventType, type Size } from "./event-types";

// Event types that are work of a fixed size. task_done is sized per task; habit_done carries its habit's size.
// metric, milestone, task_opened, task_dropped and the story's own events are not work: no beats, no goods.
export const TYPE_SIZES = {
  outreach_sent: "small",
  post_published: "medium",
  learning_done: "medium",
  interview_practice: "medium",
  article_written: "big",
  shipped: "big",
  sale_or_client: "big",
} as const satisfies Partial<Record<EventType, Size>>;
type FixedType = keyof typeof TYPE_SIZES;

// The owner's sizes: one per fixed type, and for task_done the size a task gets when no rule matches its title.
export const OVERRIDABLE = ["task_done", ...(Object.keys(TYPE_SIZES) as FixedType[])] as const;
export const sizeOverridesSchema = z.partialRecord(z.enum(OVERRIDABLE), z.enum(SIZES));
type SizeOverrides = z.infer<typeof sizeOverridesSchema>;

export const DEFAULT_TASK_SIZE: Size = "medium";

// The first word of a title found here decides its size. Words are matched without a trailing "s", "es", "ed" or
// "ing" (and a doubled last letter), so "emails", "drafted", "shipping" and "planned" count. Titles usually start with their verb, so "Email the launch
// list" is small (email), not big (launch).
const WORDS: Record<Size, string[]> = {
  small: ["email", "reply", "respond", "send", "message", "text", "ping", "dm", "book", "schedule", "pay", "invoice", "confirm", "check", "remind", "follow", "share", "rsvp", "renew", "cancel", "order"],
  medium: ["draft", "call", "meet", "meeting", "write", "plan", "prep", "prepare", "research", "edit", "fix", "review", "record", "design", "outline", "interview", "practice", "study", "learn", "read", "test", "update"],
  big: ["ship", "launch", "publish", "release", "deploy", "finish", "submit", "pitch", "present", "build"],
};
const WORD_SIZE = new Map<string, Size>(SIZES.flatMap((s) => WORDS[s].map((w) => [w, s] as const)));

function wordSize(title: string): Size | null {
  for (const token of title.toLowerCase().match(/[a-z]+/g) ?? []) {
    const bare = token.replace(/(ed|ing)$/, "");
    for (const stem of [token, token.replace(/(es|s|ed|ing)$/, ""), `${bare}e`, bare.replace(/(.)\1$/, "$1")]) {
      const size = WORD_SIZE.get(stem);
      if (size) return size;
    }
  }
  return null;
}

// Under 20 minutes is small, up to 90 is medium, longer is big.
function minutesSize(minutes: number): Size {
  return minutes < 20 ? "small" : minutes <= 90 ? "medium" : "big";
}

export type Weight = "light" | "normal" | "heavy";

function shift(size: Size, weight: Weight): Size {
  const i = SIZES.indexOf(size) + (weight === "heavy" ? 1 : weight === "light" ? -1 : 0);
  return SIZES[Math.max(0, Math.min(SIZES.length - 1, i))];
}

// A task's rules size. The source's own size wins, then its time estimate, then the words of its title, then the
// owner's task_done size. The project's weight moves a word or fallback size one step; a size or estimate the
// source gave is taken as it is.
export function taskSize(task: { title: string; size?: Size; minutes?: number }, weight: Weight = "normal", overrides: SizeOverrides = {}): Size {
  if (task.size) return task.size;
  if (task.minutes !== undefined) return minutesSize(task.minutes);
  return shift(wordSize(task.title) ?? overrides.task_done ?? DEFAULT_TASK_SIZE, weight);
}

// The size of a fixed-size event type, after the owner's override. Null for anything that is not work of a fixed size.
export function typeSize(type: string, overrides: SizeOverrides = {}): Size | null {
  if (!(type in TYPE_SIZES)) return null;
  return overrides[type as FixedType] ?? TYPE_SIZES[type as FixedType];
}

// The size suggested for a new habit (suggested; the owner can change it). A number of minutes or
// hours in its name first ("30 minutes of Apple Fitness+" is medium, "Sleep 8 hours" big), then its words, else small.
export function habitSize(name: string): Size {
  const m = /(\d+)\s*(min|mins|minute|minutes|h|hr|hrs|hour|hours)\b/i.exec(name);
  if (m) return minutesSize(Number(m[1]) * (/^h/i.test(m[2]) ? 60 : 1));
  return wordSize(name) ?? "small";
}
