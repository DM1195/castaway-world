// Typed access to the compiled story (engine/story/script.json, made by npm run story:build from docs/story/).
// No Node imports: the browser uses this file too.
import raw from "./script.json";
import type { Act, Clue, Day, Story, Tuning } from "./types";
import type { UnlockKey } from "./unlock-keys";

export const STORY = raw as Story;

export function day(n: number): Day {
  return STORY.days[n - 1] ?? fail(`there is no Day ${n}`);
}

export function act(n: number): Act {
  return STORY.acts[n - 1] ?? fail(`there is no Act ${n}`);
}

export function clue(n: number): Clue {
  return STORY.clues[n - 1] ?? fail(`there is no Clue ${n}`);
}

export function tuning(): Tuning {
  return STORY.tuning;
}

// The unlock day a key names, resolved by the story build. "setup" means open from the start.
export function unlockDay(key: UnlockKey): number | "setup" {
  return STORY.unlockDays[key];
}

function fail(what: string): never {
  throw new Error(what);
}
