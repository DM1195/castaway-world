import { headers } from "next/headers";
import { getDb, getSettings } from "../../engine/db";
import { listPuzzleTypes } from "../../puzzles/_engine/registry";
import { desc } from "drizzle-orm";
import { events, projects as projectRows, syncRuns } from "../../engine/schema";
import { archivedProjects, listAdapters, listHabits, maskKey, parseAvatar, sizeRows } from "../../engine/setup";
import { defaultAvatar } from "../../engine/avatar";
import { listProjects } from "../../engine/world";
import { SETUP_STEPS as STEPS } from "../_world/format";
import SetupWizard from "../_world/SetupWizard";
import { requireOwner } from "../_lib/owner";

export const dynamic = "force-dynamic";

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  await requireOwner("/setup");
  const { step: raw } = await searchParams;
  const step = Math.min(STEPS, Math.max(1, Math.trunc(Number(raw)) || 1));
  const db = await getDb();
  const settings = await getSettings(db);
  const [projects, archived, adapters, puzzleTypes, rows, habits, kinds, lastRun] = await Promise.all([
    listProjects(db),
    archivedProjects(db),
    listAdapters(),
    listPuzzleTypes(),
    db.select().from(projectRows),
    listHabits(db),
    db.selectDistinct({ type: events.type }).from(events),
    db.select({ day: syncRuns.day }).from(syncRuns).orderBy(desc(syncRuns.day)).limit(1),
  ]);
  // Sizes are shown only for the kinds of event this world has received; a new world shows none.
  const received = new Set(kinds.map((k) => k.type));
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost"}`;
  const key = settings.apiKey ?? process.env.WORLD_API_KEY ?? null;
  return (
    <main className="shell">
      <header className="page-head">
        <p className="label">
          World · Setup · Step {step} of {STEPS}
        </p>
        <h1 className="page-h1">Set up your world</h1>
        <p className="lede">{STEPS} quick steps. Skip any of them and change it later in settings.</p>
      </header>
      <SetupWizard
        step={step}
        playerName={settings.playerName}
        avatar={{ choice: parseAvatar(settings.avatar) ?? defaultAvatar(), companion: settings.companionType }}
        timeZone={settings.timeZone}
        setupDone={settings.setupDone}
        projects={projects}
        descriptions={Object.fromEntries(rows.filter((r) => r.description).map((r) => [r.key, r.description]))}
        archived={archived}
        sizes={sizeRows(settings.sizeOverrides).filter((r) => received.has(r.type))}
        habits={habits.map((h) => ({ id: h.id, name: h.name, size: h.size, perWeek: h.perWeek }))}
        adapters={adapters}
        apiKey={key ? { masked: maskKey(key), plain: key } : null}
        keyFromEnv={!!process.env.WORLD_API_KEY}
        puzzles={puzzleTypes.map((t) => ({ name: t.meta.name, title: t.meta.title, description: t.meta.description, area: t.meta.area, on: !settings.puzzlesOff.includes(t.meta.name) }))}
        lastSync={lastRun[0]?.day ?? null}
        origin={origin}
      />
    </main>
  );
}
