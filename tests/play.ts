// For tests that store work in a database: the steps a player would take after it (engine/autoplay.ts), stored as
// step_taken events, so the story moves the way it does for the owner.
import { playAlong } from "../engine/autoplay";
import type { Db } from "../engine/db";
import { ingest } from "../engine/events";
import { loadTimeline } from "../engine/progress";

export async function playStored(db: Db, until = new Date(8.64e15)): Promise<void> {
  const t = await loadTimeline(db);
  const fresh = playAlong(t, until).steps.slice(t.steps.length);
  if (fresh.length === 0) return;
  await ingest(db, fresh.map((x) => ({ id: `test-step-${x.at.getTime()}-${x.id}`, type: "step_taken" as const, occurredAt: x.at.toISOString(), source: "builtin", meta: { key: x.key, price: x.price } })));
}
