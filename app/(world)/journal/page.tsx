import Link from "next/link";
import { getSettings } from "../../../engine/db";
import { getBeacons } from "../../../engine/beacons";
import { chapterKey } from "../../../engine/scenes";
import { STORY, unlockDay } from "../../../engine/story";
import { listProjects } from "../../../engine/world";
import { day } from "../../_world/format";
import { requireOwner } from "../../_lib/owner";
import { worldNow } from "../../_lib/world-now";

export const dynamic = "force-dynamic";

// The Journal: the mystery so far, your levels and tools, the allies and their stories, the collections, and the
// milestone beacons.
export default async function JournalPage() {
  await requireOwner("/journal");
  const { db, world } = await worldNow();
  const story = world.story;
  const settings = await getSettings(db);
  const [all, projects] = await Promise.all([getBeacons(db), listProjects(db)]);
  const labels = new Map(projects.map((p) => [p.key, p.label]));
  const lit = all.filter((l) => l.litAt).sort((a, b) => Date.parse(b.litAt!) - Date.parse(a.litAt!));
  const dark = all.filter((l) => !l.litAt && !l.hidden);
  const secret = all.filter((l) => !l.litAt && l.hidden).length;
  const joined = story.allies.filter((a) => a.joined);
  const scenes = new Set(STORY.written.scenes.map((x) => x.key));
  return (
    <main className="shell">
      <header className="page-head">
        <p className="label">
          {story.islandName ?? "Your island"} · Day {story.day} · Journal
        </p>
        <h1 className="page-h1">Journal</h1>
        <p className="lede">What you have found out, who you have met, and what stays for good.</p>
      </header>
      <section className="box">
        <h2 className="box-title">The mystery</h2>
        <p className="muted">{story.clues.length === 0 ? "No clues yet." : `${story.clues.length} ${story.clues.length === 1 ? "clue" : "clues"} found.`}</p>
        {story.clues.length > 0 && (
          <ol className="rows">
            {story.clues.map((c) => (
              <li key={c.n}>
                <span>
                  Clue {c.n}: {c.text}
                </span>
                <span className="muted nowrap">Day {c.day}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {story.finished && (
        <section className="box">
          <h2 className="box-title">Keeper seasons</h2>
          {story.season && !story.season.ended && <p className="muted">{`Now: Season ${story.season.n}, ${story.season.title}. Stage ${story.season.stage} of 3: ${story.season.stageTitle}.`}</p>}
          {story.seasons.length > 0 && (
            <ol className="rows">
              {story.seasons.map((x) => (
                <li key={x.n}>
                  <span>
                    {`Season ${x.n}: ${x.title}${x.name ? ` · ${x.name}` : ""}`}
                    <br />
                    <span className="muted">{x.ending}</span>
                    <br />
                    <span className="muted">{`Reward: ${x.reward}`}</span>
                  </span>
                  <span className="muted">{[x.helm, x.branch].filter((v) => v !== null).join(" · ")}</span>
                </li>
              ))}
            </ol>
          )}
          {story.newcomers > 0 && <p className="muted">{`Newcomers who stayed: ${story.newcomers}.`}</p>}
          {story.lights.years.length > 0 && <p className="muted">{`Festival of lights decorations: ${story.lights.years.map((y) => `year ${y}`).join(", ")}.`}</p>}
        </section>
      )}
      <section className="box">
        <h2 className="box-title">Levels</h2>
        <ul className="rows">
          {story.levels.map((l) => (
            <li key={l.name}>
              <span>{l.name}</span>
              <span className="muted">{`Day ${l.day} · ${l.ability}`}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="box">
        <h2 className="box-title">Tools</h2>
        <ul className="rows">
          {STORY.tools
            .filter((t) => t.day <= story.day)
            .map((t) => (
              <li key={t.name}>
                <span>{t.name}</span>
                <span className="muted">{`Day ${t.day} · ${t.does}`}</span>
              </li>
            ))}
        </ul>
      </section>
      <section className="box">
        <h2 className="box-title">Allies</h2>
        {joined.length === 0 ? (
          <p className="muted">No allies yet.</p>
        ) : (
          joined.map((a) => (
            <div key={a.ally}>
              <h3 className="box-title">{`${a.ally} · level ${a.level}`}</h3>
              {a.chapters.map((c) => {
                const text = STORY.written.backstory[a.ally]?.find((b) => b.level === c.level)?.text ?? "";
                const key = chapterKey(a.ally, c.level);
                return (
                  <p key={c.level}>
                    <strong>{`Level ${c.level}: ${c.title}.`}</strong> {text}{" "}
                    {scenes.has(key) && <Link href={`/?scene=${key}`}>Watch</Link>}
                  </p>
                );
              })}
            </div>
          ))
        )}
        {story.silas && (
          <div>
            <h3 className="box-title">
              {`Silas · level ${story.silas.level}`} {story.silas.cracked && <span className="tag tag-sm">Cracked</span>}
            </h3>
            {story.silas.cracked && <p className="muted">{`His bar cracked on Day ${unlockDay("silasCracks")}.`}</p>}
          </div>
        )}
      </section>
      <section className="box">
        <h2 className="box-title">Collections</h2>
        <ul className="rows">
          {story.collections.map((c) => (
            <li key={c.name}>
              <span>
                {`${c.name}: ${c.have.length} of ${c.size}`}
                {c.have.length > 0 && (
                  <>
                    <br />
                    <span className="muted">{c.have.join(", ")}</span>
                  </>
                )}
              </span>
              <span className="muted">
                {`Reward: ${c.reward}.`} {c.done && <span className="tag tag-sm">Earned</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="box">
        <h2 className="box-title">Milestone beacons lit</h2>
        <p className="muted">
          {lit.length} of {all.length}. Each one stands on your home island's east cliffs.
        </p>
        {lit.length === 0 ? (
          <p className="muted">None yet. Your first shipped thing or first paid client lights one.</p>
        ) : (
          <ul className="rows">
            {lit.map((l) => (
              <li key={l.id}>
                <span>
                  {l.title} {l.hidden && <span className="tag tag-sm">Hidden</span>}
                </span>
                <span className="muted">
                  {labels.get(l.place) ?? (l.place === "home" ? "Home" : l.place)} · {day(l.litAt!, settings.timeZone)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="box">
        <h2 className="box-title">Still dark</h2>
        {dark.length === 0 ? (
          <p className="muted">Every beacon you can see is lit.</p>
        ) : (
          <ul className="rows">
            {dark.map((l) => (
              <li key={l.id}>
                <span>{l.title}</span>
                <span className="muted">{l.goal !== null ? `${l.progress} of ${l.goal}` : "Not yet"}</span>
              </li>
            ))}
          </ul>
        )}
        {secret > 0 && (
          <p className="muted">
            {secret} hidden {secret === 1 ? "beacon is" : "beacons are"} still out there. {secret === 1 ? "It lights" : "They light"} when you find {secret === 1 ? "it" : "them"}.
          </p>
        )}
      </section>
    </main>
  );
}
