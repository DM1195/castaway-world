// Shared by the json-file, csv and markdown-tasks adapters: where the world is, and posting events to it.
// Plain Node, no packages. The world URL and key come from WORLD_URL and WORLD_API_KEY, or else from
// ~/.castaway-world/config.json (the file `npm run sync:install` writes).
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export type Target = { url: string; key: string };
export type Event = { id: string; type: string; project?: string; occurredAt: string; source: string; value?: number; meta?: Record<string, unknown> };
export type Posted = { stored: number; duplicate: number };

export const BATCH = 500;

export function target(env: Record<string, string | undefined> = process.env, home = homedir()): Target {
  if (env.WORLD_URL && env.WORLD_API_KEY) return { url: env.WORLD_URL.replace(/\/+$/, ""), key: env.WORLD_API_KEY };
  try {
    const c = JSON.parse(readFileSync(path.join(home, ".castaway-world", "config.json"), "utf8")) as { worldUrl?: string; apiKey?: string };
    if (c.worldUrl && c.apiKey) return { url: c.worldUrl.replace(/\/+$/, ""), key: c.apiKey };
  } catch {
    // No config file: fall through to the message below.
  }
  throw new Error("Set WORLD_URL and WORLD_API_KEY, or run npm run sync:install once to save them.");
}

// Posts in batches of 500 to /api/events/batch. Each batch is all or nothing on the world's side; a refused
// batch stops the run with the world's reason, and batches already sent stay stored (ids make reruns safe).
export async function postEvents(t: Target, list: Event[], send: typeof fetch = fetch): Promise<Posted> {
  const total: Posted = { stored: 0, duplicate: 0 };
  for (let i = 0; i < list.length; i += BATCH) {
    const res = await send(`${t.url}/api/events/batch`, { method: "POST", headers: { authorization: `Bearer ${t.key}`, "content-type": "application/json" }, body: JSON.stringify(list.slice(i, i + BATCH)) });
    const body = (await res.json().catch(() => ({}))) as { stored?: number; duplicates?: number; error?: string; issues?: { path: string; message: string }[] };
    if (!res.ok) throw new Error(`The world refused events ${i + 1} to ${Math.min(i + BATCH, list.length)} (${res.status}): ${body.issues?.map((x) => `${x.path} ${x.message}`).join("; ") ?? body.error ?? ""}`);
    total.stored += body.stored ?? 0;
    total.duplicate += body.duplicates ?? 0;
  }
  return total;
}
