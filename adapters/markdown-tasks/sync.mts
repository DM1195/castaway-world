// Reads checkboxes in markdown files (Obsidian vaults and plain notes) and sends task events. Read-only: it never
// changes a file.
//   node adapters/markdown-tasks/sync.mts <folder> [--dry-run]
// "- [ ] text" sends task_opened, "- [x] text" sends task_done. Only changes since the last run are sent; what was
// sent is remembered in ~/.castaway-world/markdown-tasks-state.json.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { postEvents, target, type Event, type Target } from "../_lib/post.mts";

export const SOURCE = "markdown";
const BOX = /^\s*[-*+]\s+\[( |x|X)\]\s+(.+?)\s*$/;

export type Box = { taskId: string; title: string; done: boolean; project: string; file: string };
// Per task id: its last sent status and how many times it changed, so each change gets a new event id.
export type State = Record<string, { done: boolean; n: number }>;

// project: front matter, else the name of the folder the file is in.
function projectOf(text: string, rel: string, root: string): string {
  const fm = text.match(/^---\n([\s\S]*?)\n---/);
  const named = fm?.[1].match(/^project:\s*["']?(.+?)["']?\s*$/m)?.[1];
  if (named) return named.slice(0, 64);
  const dir = path.dirname(rel);
  return (dir === "." ? path.basename(root) : path.basename(dir)).slice(0, 64);
}

// Every checkbox in one file. The task id is the file's path inside the folder plus the box's text, so editing a
// box's text makes it a new task.
export function boxesIn(text: string, rel: string, root: string): Box[] {
  const project = projectOf(text, rel, root);
  const out: Box[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(BOX);
    if (!m) continue;
    const title = m[2].slice(0, 300);
    out.push({ taskId: createHash("sha1").update(`${rel}\n${title}`).digest("hex").slice(0, 16), title, done: m[1] !== " ", project, file: rel });
  }
  return out;
}

// Events for boxes whose status differs from what was last sent. Returns them and the new state.
export function changes(boxes: Box[], state: State, now: Date): { events: Event[]; next: State } {
  const next: State = { ...state };
  const events: Event[] = [];
  for (const b of boxes) {
    const was = state[b.taskId];
    if (was && was.done === b.done) continue;
    if (!was && b.done) {
      // A box first seen already checked: open it, then mark it done, so the task has its title.
      events.push({ id: `md-${b.taskId}-1`, type: "task_opened", project: b.project, occurredAt: new Date(now.getTime() - 1000).toISOString(), source: SOURCE, meta: { taskId: b.taskId, title: b.title } });
      events.push({ id: `md-${b.taskId}-2`, type: "task_done", project: b.project, occurredAt: now.toISOString(), source: SOURCE, meta: { taskId: b.taskId, title: b.title } });
      next[b.taskId] = { done: true, n: 2 };
      continue;
    }
    const n = (was?.n ?? 0) + 1;
    events.push({ id: `md-${b.taskId}-${n}`, type: b.done ? "task_done" : "task_opened", project: b.project, occurredAt: now.toISOString(), source: SOURCE, meta: { taskId: b.taskId, title: b.title } });
    next[b.taskId] = { done: b.done, n };
  }
  return { events, next };
}

export function markdownFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".") || e.name === "node_modules") continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".md")) out.push(path.relative(root, p));
    }
  };
  walk(root);
  return out.sort();
}

// What changed in a notes folder since the last pass, and the state to remember once it is sent.
function pending(root: string, home: string, now: Date) {
  if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`${root} is not a folder`);
  const abs = path.resolve(root);
  const statePath = path.join(home, ".castaway-world", "markdown-tasks-state.json");
  const state: State = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {};
  const boxes = markdownFiles(abs).flatMap((rel) => boxesIn(readFileSync(path.join(abs, rel), "utf8"), rel, abs));
  return { boxes: boxes.length, statePath, ...changes(boxes, state, now) };
}

// One pass over a notes folder: sends what changed since the last pass and remembers it. Also run every 15 minutes by
// the daily sync when its config names a notes folder (scripts/sync.mts).
export async function syncNotes(root: string, to: Target, home = homedir(), send: typeof fetch = fetch, now = new Date()): Promise<{ boxes: number; sent: number; stored: number }> {
  const { boxes, statePath, events, next } = pending(root, home, now);
  const posted = events.length ? await postEvents(to, events, send) : { stored: 0, duplicate: 0 };
  mkdirSync(path.dirname(statePath), { recursive: true });
  writeFileSync(statePath, JSON.stringify(next));
  return { boxes, sent: events.length, stored: posted.stored };
}

async function main(args: string[]): Promise<void> {
  const root = args.find((a) => !a.startsWith("--"));
  if (!root || !statSync(root, { throwIfNoEntry: false })?.isDirectory()) throw new Error("Use: node adapters/markdown-tasks/sync.mts <folder> [--dry-run]");
  if (args.includes("--dry-run")) {
    const { boxes, events } = pending(root, homedir(), new Date());
    console.log(`${boxes} boxes, ${events.length} events to send. Nothing sent.`);
    for (const e of events.slice(0, 5)) console.log(`${e.type} ${e.project}: ${String(e.meta?.title)}`);
    return;
  }
  const r = await syncNotes(root, target());
  console.log(`${r.boxes} boxes. Sent ${r.sent} events: ${r.stored} stored, ${r.sent - r.stored} already there.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
