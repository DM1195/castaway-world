import Link from "next/link";
import { getDb, getSettings } from "../../../engine/db";
import { periodRange, recap, RecapError } from "../../../engine/recap";
import { getWorld } from "../../../engine/world";
import { requireOwner } from "../../_lib/owner";

export const dynamic = "force-dynamic";

// A monthly recap: what the month added, with the tasks done per project.
// /recap shows the last finished month; /recap?month=YYYY-MM any month up to the current one.
export default async function RecapPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireOwner("/recap");
  const { month } = await searchParams;
  const db = await getDb();
  const now = new Date();
  const settings = await getSettings(db);
  let range;
  try {
    range = periodRange("month", now, settings.timeZone, month);
  } catch (error) {
    if (!(error instanceof RecapError)) throw error;
    range = periodRange("month", now, settings.timeZone);
  }
  const end = range.partial ? now : range.end;
  const [r, world] = await Promise.all([recap(db, range, now), getWorld(db, end, end)]);
  const prevMonth = new Date(range.start.getTime() - 86_400_000).toISOString().slice(0, 7);
  const nextMonth = new Date(range.end.getTime() + 86_400_000).toISOString().slice(0, 7);
  // Tasks by project have their own box above.
  const lines = r.text.split("\n").slice(1).filter((l) => !l.startsWith("Tasks: "));
  return (
    <main className="shell">
      <header className="page-head">
        <p className="label">
          {world.story.islandName ?? "Your island"} · Monthly recap{r.partial ? " · So far" : ""}
        </p>
        <h1 className="page-h1">{r.label}</h1>
        <p className="lede">What the month added to your world, and where your tasks went.</p>
      </header>
      <p className="muted page-links">
        <Link href={`/recap?month=${prevMonth}`}>Earlier month</Link>
        {!r.partial && (
          <>
            {" · "}
            <Link href={`/recap?month=${nextMonth}`}>Later month</Link>
          </>
        )}
      </p>
      <section className="box">
        <h2 className="box-title">Tasks by project</h2>
        {r.projects.length === 0 ? (
          <p className="muted">No tasks done in this month.</p>
        ) : (
          <ul className="rows">
            {r.projects.map((p) => (
              <li key={p.project}>
                <span>{p.label}</span>
                <span className="muted">
                  {p.tasks} {p.tasks === 1 ? "task" : "tasks"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="box">
        <h2 className="box-title">What {r.label} added</h2>
        <ul className="rows">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
