import { getSettings } from "../../../engine/db";
import { AREA_MIN, habitStats, puzzleStats, storyWeeks, WEEKS } from "../../../engine/stats";
import { clock } from "../../../puzzles/_engine/kit";
import { amounts } from "../../_world/format";
import { CalibrationCurve, WeekBars, WeekCounts } from "../../_world/StatsCharts";
import { requireOwner } from "../../_lib/owner";
import { worldNow } from "../../_lib/world-now";

export const dynamic = "force-dynamic";

const ARROW = { up: "↑", down: "↓", flat: "→" } as const;
// A project with no work for this many days says so: the one nudge about a quiet project (it replaced the mist over
// project islands, which were dropped on 2026-11-30).
const QUIET_DAYS = 7;

export default async function StatsPage() {
  await requireOwner("/stats");
  const { db, now, world } = await worldNow();
  const story = world.story;
  const settings = await getSettings(db);
  const [s, habits] = await Promise.all([puzzleStats(db, now), habitStats(db, now)]);
  const weeks = storyWeeks(story.moved, story.opened, now, settings.timeZone);
  const labels = new Map(world.projects.map((p) => [p.project, p.label]));
  const hauled = [...story.weekHaul.projects.flatMap((p) => p.goods), ...story.weekHaul.settlers.flatMap((x) => x.goods), ...story.weekHaul.habits];
  const made = hauled.reduce((t, a) => t + a.amount, 0);
  const met = habits.filter((h) => h.thisWeek >= h.perWeek).length;
  return (
    <main className="shell">
      <header className="page-head">
        <p className="label">
          Castaway World · Stats · Last {WEEKS} weeks
        </p>
        <h1 className="page-h1">Stats</h1>
        <p className="lede">Your week: your story, your habits, what the island made, and how your thinking is improving.</p>
      </header>
      <section className="box stats-summary" aria-label="This week">
        <div>
          <p className="stat-big">{weeks.beats[WEEKS - 1]}</p>
          <p className="muted">Beats this week</p>
        </div>
        <div>
          <p className="stat-big">{weeks.days[WEEKS - 1]}</p>
          <p className="muted">Character days this week</p>
        </div>
        <div>
          <p className="stat-big">{habits.length === 0 ? "-" : `${met} of ${habits.length}`}</p>
          <p className="muted">Habit targets met</p>
        </div>
        <div>
          <p className="stat-big">{made}</p>
          <p className="muted">Goods made</p>
        </div>
      </section>
      <section className="box">
        <h2 className="box-title">Habits and activities</h2>
        {habits.length === 0 ? (
          <p className="muted">No habits yet. Add them in setup, step 5.</p>
        ) : (
          <ul className="rows">
            {habits.map((h) => (
              <li key={h.id}>
                <span>
                  {h.name} <span className="muted">{`${h.thisWeek} of ${h.perWeek} this week · met in ${h.met} of ${WEEKS} weeks`}</span>
                </span>
                <WeekCounts weeks={h.weeks} target={h.perWeek} title={h.name} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="box">
        <h2 className="box-title">This week&apos;s haul</h2>
        <p className="muted">Goods made since Monday, by project, by settler, and from habits and puzzles.</p>
        {made === 0 ? (
          <p className="muted">Nothing made yet this week.</p>
        ) : (
          <ul className="rows">
            {story.weekHaul.projects.length > 0 && <li className="label">By project</li>}
            {story.weekHaul.projects.map((p) => (
              <li key={p.project}>
                <span>{labels.get(p.project) ?? p.project}</span>
                <span className="muted">{amounts(p.goods)}</span>
              </li>
            ))}
            {story.weekHaul.settlers.length > 0 && <li className="label">By settler</li>}
            {story.weekHaul.settlers.map((x) => (
              <li key={x.name}>
                <span>{x.name}</span>
                <span className="muted">{amounts(x.goods)}</span>
              </li>
            ))}
            {story.weekHaul.habits.length > 0 && (
              <li>
                <span>Habits and puzzles</span>
                <span className="muted">{amounts(story.weekHaul.habits)}</span>
              </li>
            )}
          </ul>
        )}
      </section>
      <section className="box">
        <h2 className="box-title">Your story by week</h2>
        <p className="muted">Monday to Sunday, oldest first. The dashed line is one character day a day.</p>
        <ul className="rows">
          <li>
            <span>
              Beats <span className="muted">{`${weeks.beats[WEEKS - 1]} this week`}</span>
            </span>
            <WeekCounts weeks={weeks.beats} target={7 * story.beatsPerDay} title="Beats" />
          </li>
          <li>
            <span>
              Character days <span className="muted">{`${weeks.days[WEEKS - 1]} this week`}</span>
            </span>
            <WeekCounts weeks={weeks.days} target={7} title="Character days" />
          </li>
        </ul>
      </section>
      {world.projects.length > 0 && (
        <section className="box">
          <h2 className="box-title">Projects</h2>
          <ul className="rows">
            {world.projects.map((p) => (
              <li key={p.project}>
                <span>{p.label}</span>
                <span className={p.quietDays >= QUIET_DAYS ? "short" : "muted"}>
                  {p.tasks} {p.tasks === 1 ? "task" : "tasks"}
                  {p.quietDays >= QUIET_DAYS ? ` · Quiet for ${p.quietDays} days` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {s.done === 0 ? (
        <section className="box">
          <p className="muted">No puzzles yet. Your stats start with your first puzzle.</p>
        </section>
      ) : (
        <>
          <section className="box stats-summary">
            <div>
              <p className="stat-big">{s.done}</p>
              <p className="muted">Puzzles done</p>
            </div>
            <div>
              <p className="stat-big">{s.minutesWeek}</p>
              <p className="muted">Minutes this week</p>
            </div>
            <div>
              {s.strongest && s.weakest ? (
                <>
                  <span className="tag">Strongest: {s.strongest.area}</span> <span className="tag">Weakest: {s.weakest.area}</span>
                  <p className="muted">Average score {s.strongest.score} and {s.weakest.score} over the last 4 weeks. Puzzles serve the weakest area more often.</p>
                </>
              ) : (
                <p className="muted">Strongest and weakest show after {AREA_MIN} puzzles in two areas in 4 weeks.</p>
              )}
            </div>
          </section>
          <div className="stats-grid">
            <section className="box">
              <h2 className="box-title">By brain area</h2>
              <div className="stats-table" role="table" aria-label="Score by brain area">
                <div className="stats-row stats-head" role="row">
                  <span role="columnheader">Area</span>
                  <span role="columnheader">Score (last 4 weeks)</span>
                  <span role="columnheader">Last 7 days</span>
                  <span role="columnheader">Minutes</span>
                  <span role="columnheader">{WEEKS} weeks</span>
                </div>
                {s.areas.map((r) => {
                  const last = r.weekly[WEEKS - 1];
                  return (
                    <div key={r.area} className="stats-row" role="row">
                      <span role="cell">
                        {r.area}
                        {r.types.map((t) => (
                          <span key={t.name} className="stats-more">
                            {`${t.title}: ${t.accuracy === null ? "-" : `${t.accuracy}% right`} · average ${t.averageSeconds === null ? "-" : clock(t.averageSeconds)}`}
                            {t.metrics.map((m) => ` · ${m.label} ${m.value}`).join("")}
                          </span>
                        ))}
                      </span>
                      <strong role="cell">{r.score === null ? "-" : r.score}</strong>
                      <span role="cell">{last === null ? "-" : `${last}${r.trend ? ` ${ARROW[r.trend]}` : ""}`}</span>
                      <span role="cell">
                        <WeekCounts weeks={r.minutes} target={105} title={r.area} />
                      </span>
                      <span role="cell">
                        <WeekBars weekly={r.weekly} title={r.area} />
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
            <section className="box">
              <h2 className="box-title">Calibration curve</h2>
              <p className="muted">What you said vs how often you were right. On the dashed line means well calibrated.</p>
              {s.curve.length === 0 ? <p className="muted">Shows after your first calibration puzzle.</p> : <CalibrationCurve points={s.curve} />}
            </section>
          </div>
        </>
      )}
    </main>
  );
}
