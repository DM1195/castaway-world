"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { SIZES } from "../../engine/event-types";
import type { AdapterInfo, Habit, SizeRow } from "../../engine/setup";
import { habitSize } from "../../engine/sizing";
import type { ProjectRef } from "../../engine/world";
import { AREAS, type Area } from "../../puzzles/_engine/kit";
import {
  addProjectAction,
  archiveProjectAction,
  describeProjectAction,
  finishSetupAction,
  newKeyAction,
  renameProjectAction,
  saveAvatarAction,
  saveBasicsAction,
  addHabitAction,
  archiveHabitAction,
  setPuzzleOnAction,
  setTypeSizeAction,
  testEventAction,
  type Result,
} from "./actions";
import { AvatarParts, type AvatarDraft } from "./AvatarBuilder";
import { eventLabel, SETUP_STEPS as STEPS } from "./format";
import { IconButton } from "./Icon";

// The browser's time zone does not change while the page is open.
const noChange = () => () => {};

export type WizardProps = {
  step: number;
  playerName: string;
  avatar: AvatarDraft;
  timeZone: string;
  setupDone: boolean;
  projects: ProjectRef[];
  // Project key to its one-line description; projects without one are missing.
  descriptions: Record<string, string>;
  archived: ProjectRef[];
  sizes: SizeRow[];
  habits: Pick<Habit, "id" | "name" | "size" | "perWeek">[];
  adapters: AdapterInfo[];
  // The key the API accepts: the one made here, else WORLD_API_KEY from the environment. Null when neither is set.
  apiKey: { masked: string; plain: string } | null;
  keyFromEnv: boolean;
  puzzles: { name: string; title: string; description: string; area: Area; on: boolean }[];
  // The day of the last daily sync run, or null when it has never run.
  lastSync: string | null;
  // This world's address, for the webhook line.
  origin: string;
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// The setup wizard: 7 steps shown one at a time, with Back, Skip and Next. Changes in a card save as they
// are made, except the avatar (step 1) and your name and time zone (step 2): Next saves those, Skip leaves them.
// Step 4 offers where tasks can come from; "tasks" is the built-in Tasks tab, the rest are adapters.
const BUILT_IN = "tasks";

// Finishing (Next or Skip on the last step) marks setup done.
export default function SetupWizard(p: WizardProps) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [step, setStep] = useState(p.step);
  const [message, setMessage] = useState<{ step: number; text: string; error: boolean } | null>(null);
  const [avatar, setAvatar] = useState(p.avatar);
  const [source, setSource] = useState<string | null>(null);
  const [name, setName] = useState(p.playerName);
  // The zone picked here, else the saved one; a first visit offers the browser's zone instead of UTC.
  const [chosenZone, setZone] = useState<string | null>(null);
  const browser = useSyncExternalStore(noChange, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => null);
  const zone = chosenZone ?? (p.setupDone || p.timeZone !== "UTC" ? p.timeZone : (browser ?? "UTC"));
  const [newProject, setNewProject] = useState<string | null>(null);
  // Renaming a project, or editing its one-line description.
  const [renaming, setRenaming] = useState<{ key: string; value: string; field: "label" | "description" } | null>(null);
  // The size follows the name (habitSize) until the owner picks one.
  const [habit, setHabit] = useState<{ name: string; size: string; perWeek: number; sizeTouched: boolean }>({ name: "", size: "small", perWeek: 3, sizeTouched: false });
  const [confirmKey, setConfirmKey] = useState(false);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const zones = useMemo(() => Intl.supportedValuesOf("timeZone"), []);

  const go = (n: number) => {
    setStep(n);
    router.replace(`/setup?step=${n}`, { scroll: false });
  };

  const act = <T,>(forStep: number, work: () => Promise<Result<T>>, success?: (value: T) => string, after?: (value: T) => void) =>
    start(async () => {
      const res = await work();
      if (res.ok) {
        setMessage(success ? { step: forStep, text: success(res.value), error: false } : null);
        after?.(res.value);
      } else setMessage({ step: forStep, text: res.error, error: true });
      router.refresh();
    });

  const advance = (save: boolean) =>
    start(async () => {
      if (save && (step === 1 || step === 2)) {
        const res = step === 1 ? await saveAvatarAction(avatar.choice, avatar.companion) : await saveBasicsAction(name, zone);
        if (!res.ok) {
          setMessage({ step, text: res.error, error: true });
          return;
        }
      }
      setMessage(null);
      if (step < STEPS) {
        go(step + 1);
        router.refresh();
        return;
      }
      // A first setup that skipped step 2 still gets the browser's time zone, not UTC.
      if (!p.setupDone && p.timeZone === "UTC") await saveBasicsAction(p.playerName || "Player", zone);
      await finishSetupAction();
      router.push("/");
    });

  // One step at a time: only the current step's card renders; Back and Next move between them.
  const card = (n: number, title: string, body: ReactNode) =>
    n === step && (
      <section key={n} className="box setup-card">
        <h2 className="box-title">{title}</h2>
        {body}
        {message?.step === n && (
          <p className={message.error ? "error" : "muted"} role={message.error ? "alert" : "status"}>
            {message.text}
          </p>
        )}
      </section>
    );

  const keyShown = freshKey ?? p.apiKey?.plain ?? null;
  const picked = source === BUILT_IN ? { name: BUILT_IN, run: null } : (p.adapters.find((a) => a.name === source) ?? null);

  // Your key with Copy and Make a key; steps 4 and 6 both need it.
  const keyBlock = (forStep: number) => (
    <div className="key-block">
      <p className="key-box">{freshKey ?? p.apiKey?.masked ?? "No key yet"}</p>
      {freshKey && <p className="muted">Your new key. Copy it now; after this it shows masked.</p>}
      {p.keyFromEnv && <p className="muted">The key set in WORLD_API_KEY on your host keeps working until you remove it there.</p>}
      <div className="button-row">
        <button type="button" className="btn btn-primary btn-sm" disabled={!keyShown} onClick={() => keyShown && navigator.clipboard.writeText(keyShown).then(() => setMessage({ step: forStep, text: "Key copied.", error: false }))}>
          Copy key
        </button>
        {confirmKey ? (
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(forStep, newKeyAction, () => "New key made. The old one no longer works.", (k) => { setFreshKey(k); setConfirmKey(false); })}>
            Yes, make a new key
          </button>
        ) : (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmKey(true)}>
            {p.apiKey ? "New key" : "Make a key"}
          </button>
        )}
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(forStep, testEventAction, (size) => (size ? `Test event OK: it would count as a ${size} task. Nothing was stored.` : "Test event OK. Nothing was stored."))}>
          Send test event
        </button>
      </div>
    </div>
  );

  return (
    <div className="setup-step">
      <div className="steps" aria-label={`Step ${step} of ${STEPS}`}>
        {Array.from({ length: STEPS }, (_, i) => (
          <span key={i} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-now" : undefined} />
        ))}
      </div>
        {card(
          1,
          "Build your avatar",
          <>
            <p className="muted">This is you on the island, and the companion you find on Day 4. Mix anything: nothing here is tied to gender.</p>
            <AvatarParts draft={avatar} onChange={setAvatar} />
          </>,
        )}
        {card(
          2,
          "Your name and time zone",
          <>
            <label className="field">
              <span>Your name</span>
              <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              <span>Time zone</span>
              <select className="input" value={zone} onChange={(e) => setZone(e.target.value)}>
                {!zones.includes(zone) && <option value={zone}>{zone}</option>}
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </label>
            <p className="muted">Daily use on the island and the daily sync go by your midnight.</p>
          </>,
        )}
        {card(
          3,
          "Add your projects",
          <>
            <p className="muted">Each project becomes an island. Describe one in a line and the daily sync writes puzzles about its market.</p>
            <ul className="rows">
              {p.projects.map((pr) => (
                <li key={pr.key}>
                  {renaming?.key === pr.key ? (
                    <form
                      className="task-edit"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (renaming.field === "label") act(3, () => renameProjectAction(pr.key, renaming.value), () => "Renamed.", () => setRenaming(null));
                        else act(3, () => describeProjectAction(pr.key, renaming.value), () => "Description saved.", () => setRenaming(null));
                      }}
                    >
                      <input
                        className="input"
                        aria-label={renaming.field === "label" ? "New name" : "What it sells and to whom"}
                        placeholder={renaming.field === "label" ? undefined : "For example: meal kits for busy parents in the US"}
                        value={renaming.value}
                        maxLength={renaming.field === "label" ? 64 : 200}
                        autoFocus
                        onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                      />
                      <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                        Save
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRenaming(null)}>
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <span>
                        {pr.label}
                        {p.descriptions[pr.key] && <span className="muted"> · {p.descriptions[pr.key]}</span>}
                      </span>
                      <span className="task-actions">
                        <IconButton icon="pencil" label="Rename" onClick={() => setRenaming({ key: pr.key, value: pr.label, field: "label" })} />
                        <IconButton icon="text" label="Describe" onClick={() => setRenaming({ key: pr.key, value: p.descriptions[pr.key] ?? "", field: "description" })} />
                        <IconButton icon="archive" label="Archive" disabled={busy} onClick={() => act(3, () => archiveProjectAction(pr.key, true), () => `Archived ${pr.label}. Its history stays.`)} />
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {newProject === null ? (
              <button type="button" className="btn btn-dashed" onClick={() => setNewProject("")}>
                + Add project
              </button>
            ) : (
              <form
                className="task-edit"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(3, () => addProjectAction(newProject), () => `Added ${newProject.trim()}.`, () => setNewProject(null));
                }}
              >
                <input className="input" aria-label="Project name" value={newProject} maxLength={64} autoFocus onChange={(e) => setNewProject(e.target.value)} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                  Add
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setNewProject(null)}>
                  Cancel
                </button>
              </form>
            )}
            {p.archived.length > 0 && (
              <p className="muted">
                Archived:{" "}
                {p.archived.map((a, i) => (
                  <span key={a.key}>
                    {i > 0 && ", "}
                    {a.label} (
                    <button type="button" className="link-btn" disabled={busy} onClick={() => act(3, () => archiveProjectAction(a.key, false), () => `Restored ${a.label}.`)}>
                      restore
                    </button>
                    )
                  </span>
                ))}
              </p>
            )}
          </>,
        )}
        {card(
          4,
          "Where do your tasks live?",
          <>
            <div className="pick-grid" role="group" aria-label="Where your tasks live">
              {[{ name: BUILT_IN, label: "Only here", description: "The Tasks tab on the island. Nothing to connect." }, ...p.adapters].map((a) => (
                <button key={a.name} type="button" className={`pick${source === a.name ? " is-picked" : ""}`} aria-pressed={source === a.name} onClick={() => setSource(a.name)}>
                  <strong>{a.label}</strong>
                  <span className="muted">{a.description}</span>
                </button>
              ))}
            </div>
            {picked && picked.name === BUILT_IN && <p>You are set. Add tasks in the Tasks tab, and they count the moment you finish them.</p>}
            {picked && picked.name !== BUILT_IN && (
              <ol className="how-steps">
                <li>
                  Make your key and copy it.
                  {keyBlock(4)}
                </li>
                {picked.run?.startsWith("POST") ? (
                  <li>
                    In your tool, send events to <code className="key-box">{p.origin}/api/events</code> with the header <code className="key-box">Authorization: Bearer your-key</code>
                  </li>
                ) : (
                  <>
                    <li>Open Terminal in the castaway-world folder.</li>
                    <li>
                      Run this, with your own path:
                      <code className="key-box">{picked.run}</code>
                      <span className="muted">Before the daily sync is set up (step 6), start the line with WORLD_URL={p.origin} WORLD_API_KEY=your-key</span>
                    </li>
                  </>
                )}
              </ol>
            )}
            {picked?.name === "markdown-tasks" && <p className="muted">To keep it current by itself, give this folder to the daily sync in step 6. It reads it every 15 minutes.</p>}
            {p.sizes.length > 0 && (
              <>
                <p className="label">How much each kind counts</p>
                <p className="muted">Small gives 1 star, medium 2, big 3. Stars pay for the story's steps.</p>
                <ul className="rows">
                  {p.sizes.map((r) => (
                    <li key={r.type}>
                      <span>{r.type === "task_done" ? "A task with no clue in its name" : capitalize(eventLabel(r.type))}</span>
                      <span className="size-row" role="group" aria-label={`Size of ${eventLabel(r.type)}`}>
                        {SIZES.map((size) => (
                          <button key={size} type="button" className={`btn btn-sm ${size === r.size ? "btn-primary" : "btn-secondary"}`} aria-pressed={size === r.size} disabled={busy} onClick={() => act(4, () => setTypeSizeAction(r.type, size), () => `${capitalize(eventLabel(r.type))} is ${size} now.`)}>
                            {size}
                          </button>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>,
        )}
        {card(
          5,
          "Habits",
          <>
            <p className="muted">Things you log by hand, like a run or 20 pages, every day or a few times a week. Each one counts as a task of its size, and its goods go to food.</p>
            {p.habits.length > 0 && (
              <ul className="rows">
                {p.habits.map((h) => (
                  <li key={h.id}>
                    <span>
                      {h.name} <span className="muted">{`· ${h.size} · ${often(h.perWeek)}`}</span>
                    </span>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(5, () => archiveHabitAction(h.id), () => `${h.name} removed.`)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="add-task add-habit"
              onSubmit={(e) => {
                e.preventDefault();
                act(5, () => addHabitAction(habit.name, habit.size, habit.perWeek), () => `${habit.name.trim()} added.`);
                setHabit({ name: "", size: "small", perWeek: 3, sizeTouched: false });
              }}
            >
              <label className="sr-only" htmlFor="habit-name">
                Habit
              </label>
              <input id="habit-name" className="input" value={habit.name} onChange={(e) => setHabit({ ...habit, name: e.target.value, size: habit.sizeTouched ? habit.size : habitSize(e.target.value) })} placeholder="A run" maxLength={80} required />
              <label className="sr-only" htmlFor="habit-size">
                Size
              </label>
              <select id="habit-size" className="input" value={habit.size} onChange={(e) => setHabit({ ...habit, size: e.target.value, sizeTouched: true })}>
                {SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <select className="input" aria-label="How often" value={habit.perWeek} onChange={(e) => setHabit({ ...habit, perWeek: Number(e.target.value) })}>
                {[7, 6, 5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {often(n)}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Add
              </button>
            </form>
          </>,
        )}
        {card(
          6,
          "Make your world smart",
          <>
            <p className="muted">Once a day, Claude Code on your own subscription writes the next part of your story from what you did. Optional: everything works without it.</p>
            <p className="key-box">{p.lastSync ? `Last daily sync: ${p.lastSync}.` : "The daily sync has not run yet."}</p>
            <ol className="how-steps">
              <li>
                Make your key and copy it. The installer asks for it.
                {keyBlock(6)}
              </li>
              <li>Open Terminal in the castaway-world folder.</li>
              <li>
                Run this and answer its questions. From then on it runs by itself.
                <code className="key-box">npm run sync:install</code>
              </li>
            </ol>
          </>,
        )}
        {card(
          7,
          "Puzzles",
          <>
            <p className="muted">All are on. Untick any you do not want; hover a name to see what it is.</p>
            <div className="area-grid">
              {AREAS.map((area) => {
                const list = p.puzzles.filter((pz) => pz.area === area);
                if (list.length === 0) return null;
                const allOn = list.every((pz) => pz.on);
                return (
                  <fieldset key={area} className="area-box">
                    <legend className="sr-only">{area}</legend>
                    <label className="check area-head">
                      <input
                        type="checkbox"
                        checked={allOn}
                        ref={(el) => {
                          if (el) el.indeterminate = !allOn && list.some((pz) => pz.on);
                        }}
                        disabled={busy}
                        onChange={() => act(7, () => setPuzzleOnAction(list.map((pz) => pz.name), !allOn), () => `${area}: all ${allOn ? "off" : "on"}.`)}
                      />
                      <span className="label">{area}</span>
                    </label>
                    <ul className="area-list">
                      {list.map((pz) => (
                        <li key={pz.name}>
                          <label className="check" title={pz.description}>
                            <input type="checkbox" checked={pz.on} aria-description={pz.description} disabled={busy} onChange={() => act(7, () => setPuzzleOnAction([pz.name], !pz.on), () => `${pz.title} ${pz.on ? "off" : "on"}.`)} />
                            <span>{pz.title}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                );
              })}
            </div>
          </>,
        )}
      <div className="setup-foot">
        {step > 1 ? (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => { setMessage(null); go(step - 1); }}>
            Back
          </button>
        ) : (
          <span />
        )}
        <span className="button-row">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => advance(false)}>
            Skip
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => advance(true)}>
            {step === STEPS ? "Finish" : "Next"}
          </button>
        </span>
      </div>
    </div>
  );
}

// A habit's target: 7 a week is a daily habit.
function often(perWeek: number): string {
  return perWeek === 7 ? "every day" : `${perWeek} a week`;
}
