"use client";

// The words over the world: the toast for what you stand by (a door, the next step, the bottle, a seat, a room and
// its furniture, a place), the card (the day's opening, or what you read or hear), a step's line, a scene's words and
// a cutscene's caption. Everything comes from the store: before the island loads, nothing shows.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { furnitureProblem } from "../../../engine/life";
import type { StoryView } from "../../../engine/progress";
import type { Playable } from "../../../engine/scenes";
import { furnishAction, takeStepAction } from "../actions";
import { stepBlock } from "../StoryPanel";
import { useWalk, type IslandActions } from "./store";

export default function Overlays({ story, onCloseCard }: { story: StoryView; onCloseCard: () => void }) {
  const router = useRouter();
  const actions = useWalk((s) => s.actions);
  const sheet = useWalk((s) => s.sheet);
  const card = useWalk((s) => s.card);
  const requests = useWalk((s) => s.requests);
  const panel = useWalk((s) => s.panel);
  const photo = useWalk((s) => s.photo);
  const playing = useWalk((s) => s.playing);
  const cut = useWalk((s) => s.cut);
  const stepRun = useWalk((s) => s.stepRun);
  const door = useWalk((s) => s.door);
  const near = useWalk((s) => s.near);
  const handy = useWalk((s) => s.handy);
  const rest = useWalk((s) => s.rest);
  const inside = useWalk((s) => s.inside);
  const byStep = useWalk((s) => s.byStep);
  const byBottle = useWalk((s) => s.byBottle);
  const [stepping, startStep] = useTransition();
  const [stepError, setStepError] = useState<string | null>(null);
  if (!actions) return null;
  // A toast shows only while nothing else is over the world.
  const quiet = !sheet && !card && !requests && !panel && !playing && !cut && !stepRun && !photo;
  const openRequests = () => useWalk.setState({ requests: true });
  const getUp = () => useWalk.setState({ rest: null });

  const takeStep = () => {
    const step = story.step;
    if (!step) return;
    startStep(async () => {
      const res = await takeStepAction(step.key);
      setStepError(res.ok ? null : res.error);
      router.refresh();
    });
  };

  return (
    <>
      {stepRun && !sheet && <StepCaption line={stepRun.line} onSkip={actions.endStep} />}
      {playing && !sheet && <SceneText playing={playing.p} at={playing.at} onNext={actions.nextLine} />}
      {cut && !sheet && (
        <section className="scene-line box" aria-live="polite">
          <p>{cut.c.shots[cut.at].caption}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={actions.endCut}>
            Skip
          </button>
        </section>
      )}

      {door && !rest && quiet && (
        <section className="walk-toast box" aria-live="polite">
          <p className="label">{door.door.name}</p>
          {door.open ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => actions.goIn(door.door)}>
              Go in
            </button>
          ) : (
            <p>{door.door.locked}</p>
          )}
          {story.questPlace === "door" && (door.door.key === "elias-hut" || door.door.key === "elias-house") && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={openRequests}>
              Read the note
            </button>
          )}
        </section>
      )}

      {byStep && story.step && !door && !rest && quiet && (
        <section className="walk-toast box" aria-live="polite">
          <p className="label">The next step</p>
          <p>{story.step.text}</p>
          <button type="button" className="btn btn-primary btn-sm" disabled={stepping || stepBlock(story.step, story.purse) !== null} onClick={takeStep}>
            {`Take this step (${story.step.price} ${story.step.price === 1 ? "star" : "stars"})`}
          </button>
          {(stepError ?? stepBlock(story.step, story.purse)) && <p className="muted">{stepError ?? stepBlock(story.step, story.purse)}</p>}
        </section>
      )}

      {byBottle && !byStep && !door && !rest && quiet && (
        <section className="walk-toast box" aria-live="polite">
          <p className="label">A bottle</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openRequests}>
            Read it
          </button>
        </section>
      )}

      {!inside && (rest || (handy && !door && !byBottle)) && quiet && (
        <section className="walk-toast box" aria-live="polite">
          <p className="label">{rest?.label === "Sit by the fire" ? "The fire" : "A bench"}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => (rest ? getUp() : handy && actions.act(handy))}>
            {rest ? "Get up" : handy?.use.label}
          </button>
        </section>
      )}

      {inside && quiet && <InsideToast key={inside.key} story={story} actions={actions} />}

      {near && !door && !byBottle && !byStep && !handy && !rest && quiet && (
        <section className="walk-toast box" aria-live="polite">
          <p className="label">{near.place.name}</p>
          {!near.open && <p>{near.place.locked}</p>}
        </section>
      )}

      {card && !sheet && !cut && !stepRun && !photo && (
        <section className="walk-card box" aria-label="Story">
          <p className="label">{card.label}</p>
          {card.lines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
          <button type="button" className="btn btn-primary btn-sm" onClick={onCloseCard}>
            {card.close ?? "Look around"}
          </button>
        </section>
      )}
    </>
  );
}

// Inside a room: its name, what you stand by, and in your hut the furniture you can place.
function InsideToast({ story, actions }: { story: StoryView; actions: IslandActions }) {
  const router = useRouter();
  const inside = useWalk((s) => s.inside)!;
  const rest = useWalk((s) => s.rest);
  const handy = useWalk((s) => s.handy);
  const placing = useWalk((s) => s.placing);
  const [choosing, setChoosing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [placeBusy, startPlace] = useTransition();
  const problem = placing && furnitureProblem(placing.piece, placing.at[0], placing.at[1], story.day, story.furnished);
  return (
    <section className="walk-toast box" aria-live="polite">
      <p className="label">{inside.name}</p>
      {rest ? (
        <button type="button" className="btn btn-primary btn-sm" onClick={() => useWalk.setState({ rest: null })}>
          Get up
        </button>
      ) : (
        !placing &&
        handy &&
        ("note" in handy.use && !handy.person ? (
          <p>
            {handy.use.label}. {handy.use.note}
          </p>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => actions.act(handy)}>
            {handy.use.label}
          </button>
        ))
      )}
      {inside.key === "hut" && !placing && story.furniture.some((f) => !f.placed) && (
        <button type="button" className="btn btn-secondary btn-sm" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          Place furniture
        </button>
      )}
      {inside.key === "hut" && !placing && choosing && (
        <div className="choice-options">
          {story.furniture
            .filter((f) => !f.placed)
            .map((f) => (
              <button
                key={f.piece}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setChoosing(false);
                  setPlaceError(null);
                  actions.startPlacing(f.piece);
                }}
              >
                {f.label}
              </button>
            ))}
        </div>
      )}
      {placing && (
        <>
          <p>{story.furniture.find((f) => f.piece === placing.piece)?.label ?? placing.piece}</p>
          {problem && <p className="muted">{problem}</p>}
          <div className="choice-options">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => useWalk.setState({ placing: { ...placing, turn: placing.turn + Math.PI / 2 } })}>
              Turn
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={problem !== null || placeBusy}
              onClick={() =>
                startPlace(async () => {
                  const res = await furnishAction(placing.piece, placing.at[0], placing.at[1], placing.turn);
                  if (res.ok) {
                    setPlaceError(null);
                    router.refresh();
                    useWalk.setState({ placing: null });
                  } else setPlaceError(res.error);
                })
              }
            >
              Place here
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => useWalk.setState({ placing: null })}>
              Cancel
            </button>
          </div>
          {placeError && (
            <p className="error" role="alert">
              {placeError}
            </p>
          )}
        </>
      )}
    </section>
  );
}

// The step's line at the foot, as a cutscene caption, with Skip.
function StepCaption({ line, onSkip }: { line: string; onSkip: () => void }) {
  return (
    <section className="scene-line box" aria-live="polite">
      <p>{line}</p>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onSkip}>
        Skip
      </button>
    </section>
  );
}

// The words of a scene over the world: one line at a time for a talk, the whole page for a read.
function SceneText({ playing, at, onNext }: { playing: Playable; at: number; onNext: () => void }) {
  if (playing.scene.kind === "read") {
    return (
      <div className="scene-read" role="dialog" aria-label="A page" onClick={onNext}>
        <article className="scene-page">
          {playing.lines.map((l, i) => (
            <p key={i}>{l.text}</p>
          ))}
          <button type="button" className="btn btn-secondary btn-sm" onClick={(e) => (e.stopPropagation(), onNext())}>
            Put it away
          </button>
        </article>
      </div>
    );
  }
  const line = playing.lines[at];
  const last = at === playing.lines.length - 1;
  return (
    <section className="scene-line box" aria-live="polite" onClick={onNext}>
      {line.speaker && <p className="label">{line.speaker}</p>}
      <p>{line.text}</p>
      <button type="button" className="btn btn-primary btn-sm" onClick={(e) => (e.stopPropagation(), onNext())}>
        {last ? "Done" : "Next"}
      </button>
    </section>
  );
}
