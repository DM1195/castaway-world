"use client";

// The story over the world: your stars, the day and its steps, the next step with its price, the gate box, the
// day's trial, an open choice, and the mystery so far. Folded to one line until tapped, so it never covers the
// island on a phone.
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { Step, StoryView } from "../../engine/progress";
import type { SeasonView } from "../../engine/seasons";
import type { PublicSolve } from "../../engine/solve";
import { STORY, tuning } from "../../engine/story";
import type { Trial } from "../../engine/story/types";
import { takeStepAction } from "./actions";
import ChoiceCard from "./ChoiceCard";
import SolveIt from "./SolveIt";
import { amounts, dateLabel } from "./format";

// A row of steps: taken ones filled, the next one outlined; `gate` is the step (1-based) waiting on goods.
function Bar({ of, done, gate }: { of: number; done: number; gate: number | null }) {
  return (
    <ol className="beat-bar" aria-label={`${done} of ${of} steps`}>
      {Array.from({ length: of }, (_, i) => (
        <li key={i} data-fill={i < done ? "full" : i === done ? "next" : undefined} data-gate={gate === i + 1 || undefined} />
      ))}
    </ol>
  );
}

const starWord = (n: number) => `${n} ${Math.abs(n) === 1 ? "star" : "stars"}`;

// Why a step cannot be taken yet, or null when it can.
export function stepBlock(step: Step, purse: number): string | null {
  if (purse < 0) return `You owe ${starWord(-purse)}. Your next tasks pay it back.`;
  if (purse < step.price) return `${starWord(step.price)} needed, you have ${purse}.`;
  if (step.missing.length > 0) return `Still needs ${amounts(step.missing)}.`;
  return null;
}

// Your stars and the next step with its price: one button takes it.
function StepCard({ step, purse }: { step: Step | null; purse: number }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const block = step ? stepBlock(step, purse) : null;
  return (
    <div className="step-card">
      <p className="purse">{purse < 0 ? `You owe ${starWord(-purse)}` : starWord(purse)}</p>
      {step && (
        <>
          <p className="walk-beat">{step.text}</p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy || block !== null}
            onClick={() =>
              start(async () => {
                const res = await takeStepAction(step.key);
                setError(res.ok ? null : res.error);
                router.refresh();
              })
            }
          >
            {`Take this step (${starWord(step.price)})`}
          </button>
          {(error ?? block) && <p className="muted">{error ?? block}</p>}
        </>
      )}
    </div>
  );
}

// A Keeper season: its opening line, the stage and its current group of 8 beats, what it waits on, the Helm's bonus,
// and once the event ends, when the next season starts.
function SeasonBody({ season, lights, step, purse }: { season: SeasonView; lights: number | null; step: Step | null; purse: number }) {
  return (
    <>
      {season.variation && <p className="muted">{`${season.variation}.`}</p>}
      <p className="muted">{season.opening}</p>
      {season.ended ? (
        <p className="walk-beat">{`The next season starts on ${dateLabel(season.nextStart!)}.`}</p>
      ) : (
        <>
          <p className="label">{`Stage ${season.stage} of 3: ${season.stageTitle} · part ${season.group} of 5`}</p>
          <Bar of={tuning().groupBeats} done={season.groupBeatsDone} gate={season.gate ? tuning().groupBeats : null} />
          {season.waitingOnChoice ? <p className="walk-beat">Waiting on your choice.</p> : <StepCard step={step} purse={purse} />}
        </>
      )}
      {lights !== null && <p>{`The festival of lights, year ${lights}. The lanterns are lit, and a new set of decorations is yours.`}</p>}
      {season.helm && <p className="muted">{`${season.helm.choice}: ${season.helm.bonus}.`}</p>}
      {season.visitor && <p className="muted">{`The visitor works as ${season.visitor.job.toLowerCase()} this season.`}</p>}
    </>
  );
}

// A trial shows its progress on the day's beats: a puzzle lights one part per beat, a find closes in, a do adds a
// piece (docs/story/00-game-rules.md, "Trials").
function TrialView({ trial, beats, of }: { trial: Trial; beats: number; of: number }) {
  return (
    <div className="trial" data-kind={trial.kind}>
      <p className="muted">{trial.text}</p>
      <div className="trial-parts" aria-label={`${beats} of ${of}`}>
        {trial.kind === "find" ? (
          <span className="trial-track">
            <span className="trial-dot" style={{ left: `${(beats / of) * 100}%` }} />
          </span>
        ) : (
          Array.from({ length: of }, (_, i) => <span key={i} className="trial-part" data-on={i < beats || undefined} data-kind={trial.kind} />)
        )}
      </div>
    </div>
  );
}

// `more` (the island's goods) shows with the rest when the panel is open. `watch` plays the scene you can watch now;
// `fresh` while it has lines you have not seen. `solve` is today's trial puzzle to solve yourself, until it is solved.
export default function StoryPanel({ story, trials, more, watch, fresh, solve }: { story: StoryView; trials: Trial[]; more?: ReactNode; watch?: () => void; fresh?: boolean; solve?: PublicSolve | null }) {
  const [open, setOpen] = useState(false);
  const [solving, setSolving] = useState(false);
  const sv = story.season;
  const choice = [...story.choices, ...(sv?.choices ?? [])].find((c) => c.open);
  return (
    <section className="box story-panel" aria-label="Story">
      <button type="button" className="story-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="label">
          {story.islandName ?? "Your island"} · {sv ? `Season ${sv.n} · ${sv.title}` : `Day ${story.day} · ${story.title}`}
        </span>
        <span className="muted">{open ? "Less" : "More"}</span>
      </button>
      {sv ? (
        <SeasonBody season={sv} lights={story.lights.today} step={story.step} purse={story.purse} />
      ) : (
        <>
          <Bar of={story.beatsPerDay} done={story.beatsDone} gate={story.gate?.beat ?? null} />
          <StepCard step={story.step} purse={story.purse} />
        </>
      )}
      {solve && (
        <button type="button" className="btn btn-secondary btn-sm" aria-expanded={solving} onClick={() => setSolving(!solving)}>
          Solve it yourself
        </button>
      )}
      {solve && solving && <SolveIt solve={solve} />}
      {watch && (
        <button type="button" className={`btn btn-sm ${fresh ? "btn-primary" : "btn-secondary"}`} onClick={watch}>
          {fresh ? "Watch the scene" : "Watch again"}
        </button>
      )}
      {choice?.key.endsWith(":helm") && (
        <ul className="rows">
          {STORY.seasons.helm.map((h) => (
            <li key={h.choice}>
              <span>{h.choice}</span>
              <span className="muted">{h.bonus}</span>
            </li>
          ))}
        </ul>
      )}
      {choice && <ChoiceCard choice={choice} />}
      {open && (
        <>
          {!sv && (
            <>
            <p className="muted">
              {story.beatsDone} of {story.beatsPerDay} steps. A small task gives 1 star, a medium one 2, a big one 3.
            </p>
            {story.gate && (
              <div className="gate-box">
                <p>
                  <strong>
                    Needs {amounts(story.gate.need.all)}
                    {story.gate.need.or ? ` (or ${amounts(story.gate.need.or)})` : ""}.
                  </strong>{" "}
                  Still missing {amounts(story.gate.missing)}.
                </p>
                <p className="muted">Your next tasks make it. Your stars wait with the step.</p>
              </div>
            )}
            {!story.gate && story.nextGate && (
              <p className="muted">
                Next, Day {story.nextGate.day} needs {amounts(story.nextGate.need.all)}
                {story.nextGate.need.or ? ` (or ${amounts(story.nextGate.need.or)})` : ""}. Goods from your tasks head there.
              </p>
            )}
            {trials.map((t, i) => (
              <TrialView key={i} trial={t} beats={story.beatsDone} of={story.beatsPerDay} />
            ))}
            </>
          )}
          {sv && !sv.ended && (
            <p className="muted">
              {`${sv.beatsDone} of ${sv.stageBeats} steps in this stage. A small task gives 1 star, a medium one 2, a big one 3.`}
              {sv.need ? ` This stage needs ${amounts(sv.need.all)} at its last step.` : ""}
            </p>
          )}
          {sv?.ended && <p className="muted">{`Reward: ${sv.reward}`}</p>}
          <p className="muted">Clues found: {story.clues.length}.</p>
          {story.clues.length > 0 && (
            <p className="muted">
              Latest: Clue {story.clues[story.clues.length - 1].n}, {story.clues[story.clues.length - 1].text}.
            </p>
          )}
          {story.chests.some((c) => !c.opened) && <p>A chest is waiting. Your next big task opens it, or two medium ones.</p>}
          {more}
        </>
      )}
    </section>
  );
}
