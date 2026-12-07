import type { z } from "zod";
import { STORY_EVENT_TYPES } from "../../engine/event-types";
import { BUILTIN_SOURCE } from "../../engine/tasks";

type Issue = { path: string; message: string };

export function issuesOf(error: z.ZodError): Issue[] {
  return error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

// Built-in tasks and the story's own events are written only by World itself, so an adapter can never overwrite a
// task or make a choice for the owner.
export function builtinIssues(list: { source: string; type: string }[], prefix: (i: number) => string): Issue[] {
  return list.flatMap((e, i) => [
    ...(e.source === BUILTIN_SOURCE ? [{ path: `${prefix(i)}source`, message: `"${BUILTIN_SOURCE}" is reserved for World's own tasks` }] : []),
    ...((STORY_EVENT_TYPES as readonly string[]).includes(e.type) ? [{ path: `${prefix(i)}type`, message: `"${e.type}" is written by World itself` }] : []),
  ]);
}

export async function readJson(req: Request): Promise<{ ok: true; body: unknown } | { ok: false }> {
  try {
    return { ok: true, body: await req.json() };
  } catch {
    return { ok: false };
  }
}
