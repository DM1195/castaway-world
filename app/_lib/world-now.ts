// The World as it stands for this request: one moment, today's visit and side quests written first, then one replay
// of the story. React's `cache` runs it once per request, so the layout and the tab page share it.
import { cache } from "react";
import { comingBack, recordVisit, type ComingBack } from "../../engine/away";
import { getDb, type Db } from "../../engine/db";
import { postSideQuests } from "../../engine/quests";
import type { Seen } from "../../engine/seen";
import { readSeen } from "../../engine/seen-store";
import { getWorld, type WorldState } from "../../engine/world";

export const worldNow = cache(async (): Promise<{ db: Db; now: Date; world: WorldState; away: ComingBack | null; seen: Seen }> => {
  const db = await getDb();
  const now = new Date();
  // Coming back after 2 or more days finds something, then the board is filled from your open tasks.
  await recordVisit(db, now);
  await postSideQuests(db, now);
  const world = await getWorld(db, now);
  const [away, seen] = await Promise.all([comingBack(db, world.story, now), readSeen(db)]);
  return { db, now, world, away, seen };
});
