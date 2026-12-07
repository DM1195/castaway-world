// Watches a folder of JSON event files and sends each new or changed file. A file holds one event or an array.
//   node adapters/json-file/watch.mts <folder> [--once]
// Read-only: files are never moved or changed. What was sent is remembered (file name and content hash) in
// ~/.castaway-world/json-file-state.json, and event ids make a resend harmless.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, watch, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { postEvents, target, type Event } from "../_lib/post.mts";

export type State = Record<string, string>;

export function eventsIn(text: string): Event[] {
  const v = JSON.parse(text) as unknown;
  return (Array.isArray(v) ? v : [v]) as Event[];
}

export function hash(text: string): string {
  return createHash("sha1").update(text).digest("hex");
}

// Files whose contents changed since they were last sent.
export function pending(files: { name: string; text: string }[], state: State): { name: string; text: string }[] {
  return files.filter((f) => state[f.name] !== hash(f.text));
}

async function scan(dir: string, statePath: string): Promise<void> {
  const state: State = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {};
  const files = readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .map((name) => ({ name, text: readFileSync(path.join(dir, name), "utf8") }));
  for (const f of pending(files, state)) {
    try {
      const posted = await postEvents(target(), eventsIn(f.text));
      state[f.name] = hash(f.text);
      console.log(`${f.name}: ${posted.stored} stored, ${posted.duplicate} already there.`);
    } catch (e) {
      console.error(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  mkdirSync(path.dirname(statePath), { recursive: true });
  writeFileSync(statePath, JSON.stringify(state));
}

async function main(args: string[]): Promise<void> {
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir || !statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new Error("Use: node adapters/json-file/watch.mts <folder> [--once]");
  const statePath = path.join(homedir(), ".castaway-world", "json-file-state.json");
  await scan(dir, statePath);
  if (args.includes("--once")) return;
  console.log(`Watching ${dir}. Press Ctrl+C to stop.`);
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(dir, () => {
    clearTimeout(timer);
    timer = setTimeout(() => void scan(dir, statePath), 500);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
