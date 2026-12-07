// Posting side quests (00-game-rules.md "Side quests"): World writes each one as a side_quest_posted event, worded as a
// request from someone you have met, holding up to 3 of your open tasks. The daily sync's requests and echo wordings
// (engine/sync.ts) are used first; the lines in 11-written-content.md section 7 are the fallback. Server only.
import { randomUUID } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { trackFrom, trackOf } from "./allies";
import type { Db } from "./db";
import { eventSchema, type QuestMeta } from "./events";
import { CONTRACT_AMOUNT, contractCoins, contractOptions, giversOn, perTask, placeOn, targetOpen } from "./life";
import { getStory } from "./progress";
import { seeded } from "./random";
import { events, tasks } from "./schema";
import { latestSync } from "./sync";
import { STORY, unlockDay } from "./story";

type QuestTask = QuestMeta["tasks"][number];
const H = 3_600_000;

// Posts side quests until the open count (plus today's let-go and missed ones) reaches targetOpen: echoes due first,
// then chain parts due, then the sync's requests whose giver can post today and whose tasks are all free, then new
// ones from the written lines.
// Inside one transaction holding the advisory lock, after a fresh read of the story. Returns how many it posted.
export async function postSideQuests(db: Db, now = new Date()): Promise<number> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7302)`);
    const story = await getStory(tx, now);
    const { day } = story;
    const today = story.market.today;
    if (day < (unlockDay("bottleQuests") as number)) return 0;
    const open = story.quests.filter((q) => q.state === "open");
    // A request let go or missed keeps its slot empty until the next owner-local day; a done one frees it at once.
    const goneToday = story.quests.filter((q) => (q.state === "dropped" || q.state === "missed") && q.endedToday).length;
    // Let it in: the tavern board holds one more request while the visitor stays (23-spec.md, 4.0, 4).
    let free = targetOpen(day, today) + (story.season?.bonus === "in" ? 1 : 0) - open.length - goneToday;
    if (free <= 0) return 0;

    // The open tasks no open quest holds, in per-project queues, projects by their oldest task.
    const busy = new Set(open.flatMap((q) => q.tasks.map((x) => `${x.source}\u0000${x.taskId}`)));
    const rows = await tx.select().from(tasks).where(eq(tasks.status, "open")).orderBy(asc(tasks.createdAt), asc(tasks.id));
    const queues = new Map<string, QuestTask[]>();
    for (const r of rows) {
      if (busy.has(`${r.source}\u0000${r.externalId}`)) continue;
      if (!queues.has(r.project)) queues.set(r.project, []);
      queues.get(r.project)!.push({ source: r.source, taskId: r.externalId, title: r.title, project: r.project });
    }
    const projects = [...queues.values()];
    let cursor = 0;
    const take = (n: number): QuestTask[] => {
      for (let k = 0; k < projects.length; k++) {
        const i = (cursor + k) % projects.length;
        if (projects[i].length > 0) {
          cursor = (i + 1) % projects.length;
          return projects[i].splice(0, n);
        }
      }
      return [];
    };

    const place = placeOn(day);
    const levelOf = (giver: string) => {
      const track = trackOf(giver);
      return track && day >= trackFrom(track) ? track : null;
    };
    const goodsFor = (n: number, factor: number) => [{ good: perTask(day).good, amount: perTask(day).amount * n * factor }];
    const { requests, chains } = STORY.written;
    const chainOpen = new Set(open.filter((q) => q.chain).map((q) => q.giver));
    const sync = await latestSync(tx, today);
    const usedTexts = new Set(story.quests.map((q) => q.text));
    const givers = giversOn(day);
    const pool = (sync?.requests ?? []).filter((r) => givers.includes(r.giver) && !usedTexts.has(r.text));
    // Takes exactly these tasks out of the queues, or none of them when any is not free.
    const takeExact = (refs: { source: string; taskId: string }[]): QuestTask[] | null => {
      const same = (r: { source: string; taskId: string }) => (x: QuestTask) => x.source === r.source && x.taskId === r.taskId;
      const queueOf = (r: { source: string; taskId: string }) => projects.find((q) => q.some(same(r)));
      if (refs.some((r) => !queueOf(r))) return null;
      return refs.map((r) => {
        const q = queueOf(r)!;
        return q.splice(q.findIndex(same(r)), 1)[0];
      });
    };
    const made: { id: string; meta: QuestMeta }[] = [];
    const echoes = [...story.echoDue];
    const parts = [...story.chainDue];

    while (free > 0) {
      const id = `builtin-quest-${randomUUID()}`;
      const line = (list: string[]) => list[Math.floor(seeded(id, "line")() * list.length)];
      const count = 1 + Math.floor(seeded(id, "count")() * 3);
      const until = (hours: number) => new Date(now.getTime() + hours * H).toISOString();
      const base = { place, deliver: null, coins: 0, chain: null, echoOf: null };
      let meta: QuestMeta;
      const e = echoes.shift();
      const c = e ? undefined : parts.shift();
      if (e) {
        const taken = take(Math.min(3, e.tasks + 1));
        if (taken.length === 0) break;
        meta = { ...base, giver: e.giver, kind: "echo", text: sync?.echoes[e.of] ?? line(requests[e.giver === "bottle" ? "Bottles" : e.giver]), tasks: taken, until: until(e.tasks >= 3 ? e.hours / 2 : e.hours), reward: { goods: [], rare: false, chest: false, level: e.level }, echoOf: e.of };
      } else if (c) {
        const taken = take(count);
        if (taken.length === 0) break;
        meta = { ...base, giver: c.giver, kind: "chain", text: chains[c.giver][c.part - 1], tasks: taken, until: until(48), reward: { goods: goodsFor(taken.length, 1), rare: false, chest: c.part === 3, level: levelOf(c.giver) }, chain: { id: c.chain, part: c.part } };
      } else {
        let synced: QuestTask[] | null = null;
        let r0: (typeof pool)[number] | undefined;
        while (!synced && (r0 = pool.shift())) synced = takeExact(r0.tasks);
        if (synced && r0) {
          const golden = seeded(id, "kind")() < 0.05;
          meta = { ...base, giver: r0.giver, kind: golden ? "golden" : "plain", text: r0.text, tasks: synced, until: until(golden ? 24 : synced.length === 1 ? 24 : 48), reward: { goods: goodsFor(synced.length, 1), rare: golden, chest: false, level: levelOf(r0.giver) } };
          made.push({ id, meta });
          free--;
          continue;
        }
        const giver = givers[Math.floor(seeded(id, "giver")() * givers.length)];
        const r = seeded(id, "kind")();
        const kind: QuestMeta["kind"] =
          r < 0.05 ? "golden"
          : r < 0.15 ? "flash"
          : r < 0.25 && place !== "bottle" && chains[giver] && !chainOpen.has(giver) ? "chain"
          : giver === "Oona" && day >= (unlockDay("tradeRoutes") as number) && r < 0.55 ? "contract"
          : "plain";
        if (kind === "contract") {
          const options = contractOptions(day);
          const o = options[Math.floor(seeded(id, "contract")() * options.length)];
          meta = { ...base, giver, kind, text: `${o.place.name} wants ${CONTRACT_AMOUNT} ${o.word} in 2 days.`, tasks: [], deliver: { good: o.good, amount: CONTRACT_AMOUNT }, coins: contractCoins(o.good), until: until(48), reward: { goods: [], rare: false, chest: false, level: levelOf("Oona") } };
        } else {
          const taken = take(kind === "flash" ? 1 : count);
          if (taken.length === 0) break;
          const hours = kind === "flash" ? 3 : kind === "golden" ? 24 : kind === "chain" ? 48 : taken.length === 1 ? 24 : 48;
          const text = kind === "chain" ? chains[giver][0] : line(requests[giver === "bottle" ? "Bottles" : giver]);
          meta = { ...base, giver, kind, text, tasks: taken, until: until(hours), reward: { goods: goodsFor(taken.length, kind === "flash" ? 2 : 1), rare: kind === "golden", chest: false, level: levelOf(giver) }, chain: kind === "chain" ? { id, part: 1 } : null };
          if (kind === "chain") chainOpen.add(giver);
        }
      }
      made.push({ id, meta });
      free--;
    }

    for (const { id, meta } of made) {
      const ev = eventSchema.parse({ id, type: "side_quest_posted", occurredAt: now.toISOString(), source: "builtin", meta });
      await tx.insert(events).values({ id: ev.id, type: ev.type, project: null, occurredAt: new Date(ev.occurredAt), source: ev.source, value: null, meta: ev.meta ?? null });
    }
    return made.length;
  });
}
