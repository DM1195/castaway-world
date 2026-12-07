// Step play (StepPlay.tsx). A step taken while you watch is queued (several at once while away: only the newest) and
// plays when you are free and stand on the ground: its hand-made scene the first time if it has one
// (engine/instrumental.ts), else you walk (or fade, from far) to the spot it is done from, then do it with its prop in
// hand while its line shows. Inside a room, off the home island, with Reduce motion or for a place not yet open, it
// plays where you stand (with Reduce motion as a still figure). Skip or Escape ends it at once.
import { useJoystickStore } from "bvhecctrl";
import { useEffect, useRef, useState } from "react";
import { useLatest } from "../latest";
import type * as THREE from "three";
import { forCompanion, type CompanionType } from "../../../engine/choices";
import type { Vec2 } from "../../../engine/island";
import { INSTRUMENTAL, instrumentalFor } from "../../../engine/instrumental";
import type { Action, Prop } from "../../../engine/names";
import type { StoryView } from "../../../engine/progress";
import { STORY } from "../../../engine/story";
import type { BeatTag } from "../../../engine/story/types";
import { actSeconds, clipFor, CLIPS, listenerFor, placeOf, seasonAction, SET_DOWN_MS, settlerAt, spotBefore, WALK_UP_TO } from "./actions";
import { playSound } from "./ambient";
import { shared } from "./art";
import { groundY } from "./ground";
import type { BurstHandle } from "./Life";
import type { StepRun } from "./StepPlay";
import { useWalk } from "./store";
import { feetOf, type Moves, type Rig } from "./useMoves";

export function useStepPlay(rig: Rig, { walkTo }: Pick<Moves, "walkTo">, story: StoryView, companion: CompanionType, cutSeen: string[], burst: React.RefObject<BurstHandle | null>) {
  const { player, yaw, route, wake, playScene } = rig;
  const preview = useWalk((s) => s.preview);
  // The newest step taken while you watch.
  const n = story.day * 100 + story.beatsDone;
  const [lastBeats, setLastBeats] = useState(n);
  // `season`: a Keeper season step's text (null for a day's step).
  const [pendingStep, setPendingStep] = useState<{ day: number; beat: number; n: number; season: string | null } | null>(null);
  if (n !== lastBeats) {
    setLastBeats(n);
    if (n > lastBeats && (preview === "now" || preview === "day1")) setPendingStep(story.beatsDone > 0 ? { day: story.day, beat: story.beatsDone, n, season: null } : { day: story.day - 1, beat: STORY.days[story.day - 2].beats.length, n, season: null });
  }
  // The newest Keeper season step (a day's n is at most 18099, so the two never collide), with the step text shown
  // before it was taken.
  const sn = story.season ? 1_000_000 + story.season.n * 10000 + story.season.stage * 100 + story.season.beatsDone : 0;
  const [lastSeason, setLastSeason] = useState(sn);
  const [seasonLine, setSeasonLine] = useState(story.step?.text ?? null);
  if (sn !== lastSeason) {
    setLastSeason(sn);
    if (sn > lastSeason && preview === "now" && seasonLine !== null) setPendingStep({ day: story.day, beat: 0, n: sn, season: seasonLine });
  } else if ((story.step?.text ?? null) !== seasonLine) setSeasonLine(story.step?.text ?? null);
  // The queued step that has started playing: it plays once, whatever it waits on changes after.
  const played = useRef(-1);
  const [setDown, setSetDown] = useState<{ prop: Prop; at: Vec2; face: Vec2 } | null>(null);
  const stepTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const setDownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      stepTimers.current.forEach(clearTimeout);
      if (setDownTimer.current) clearTimeout(setDownTimer.current);
    },
    [],
  );

  const endStep = () => {
    const run = useWalk.getState().stepRun;
    stepTimers.current.forEach(clearTimeout);
    stepTimers.current = [];
    if (route.current) {
      route.current = null;
      useJoystickStore.getState().resetJoystick();
    }
    if (!run) return;
    useWalk.setState({ stepRun: null, faded: true });
    playScene(false);
    if (run.phase === "act" && run.acting && run.tag.prop && run.tag.action !== "strike") {
      setSetDown({ prop: run.tag.prop, at: run.at, face: run.face });
      if (setDownTimer.current) clearTimeout(setDownTimer.current);
      setDownTimer.current = setTimeout(() => setSetDown(null), SET_DOWN_MS);
    }
    wake();
  };
  const doStep = (run: StepRun) => {
    const you = feetOf(player);
    const at: Vec2 = you ? [you.x, you.z] : run.at;
    const next: StepRun = { ...run, phase: "act", at, face: run.with ? run.with.meet : run.face, acting: useWalk.getState().settings.reduceMotion ? null : { clip: CLIPS[run.does], started: performance.now() } };
    useWalk.setState({ stepRun: next });
    // A listener walking over (1.6 m a second) has time to arrive and gesture 2.5 seconds before the line goes.
    const i = run.with ? story.settlers.findIndex((x) => x.name === run.with!.name) : -1;
    const from = i >= 0 ? settlerAt(story.settlers[i].job, i, shared.time.value) : null;
    const walk = from && run.with ? Math.hypot(from[0] - run.with.meet[0], from[1] - run.with.meet[1]) / 1.6 + 2.5 : 0;
    stepTimers.current.push(setTimeout(endStep, Math.max(actSeconds(run.does, run.line), walk) * 1000));
    wake();
  };
  const onActionLoop = (action: Action, loop: number, hand: THREE.Vector3, last: boolean) => {
    const sound = CLIPS[action].sound;
    if (sound) playSound(sound);
    if (action === "strike" && (last || loop % 2 === 1)) burst.current?.play(hand.clone().setY(hand.y - 0.6));
  };

  const play = useLatest(() => {
    // A step is never lost: with no position yet (the island still loading) it waits for you to stand on the ground.
    const you = feetOf(player);
    if (!pendingStep || !you) return;
    const { day: d, beat: b } = pendingStep;
    played.current = pendingStep.n;
    const s = useWalk.getState();
    const here: Vec2 = [you.x, you.z];
    const ahead: Vec2 = [you.x - Math.sin(yaw.current) * 3, you.z - Math.cos(yaw.current) * 3];
    if (pendingStep.season !== null) {
      const said = forCompanion(pendingStep.season, companion);
      const upper = said.charAt(0).toUpperCase() + said.slice(1);
      const line = /[.!?"]$/.test(upper) ? upper : `${upper}.`;
      const tag: BeatTag = { action: seasonAction(pendingStep.season), place: "here", prop: null };
      playScene(true);
      useWalk.setState({ panel: null, rest: null });
      return doStep({ day: d, beat: b, tag, line, phase: "walk", at: here, face: ahead, acting: null, does: tag.action, with: null });
    }
    const key = instrumentalFor(d, b, cutSeen);
    if (key) {
      const scene = INSTRUMENTAL[key];
      playScene(true);
      useWalk.setState({ panel: null, rest: null, cut: { c: { key, shots: scene.shots.map((x) => ({ ...x, caption: forCompanion(x.caption, companion) })), rest: scene.rest }, at: 0 } });
      return;
    }
    const tag = STORY.days[d - 1].tags[b - 1];
    const place = s.at === "home" && !s.inside && !s.settings.reduceMotion ? placeOf(tag.place, d) : null;
    const spot = place ? spotBefore(place, here) : null;
    const listener = tag.action === "talk" && s.at === "home" && !s.inside && !s.settings.reduceMotion && preview === "now" ? listenerFor(story.settlers, spot ?? here, shared.time.value) : null;
    const run: StepRun = { day: d, beat: b, tag, line: forCompanion(STORY.days[d - 1].beats[b - 1], companion), phase: "walk", at: here, face: place?.at ?? ahead, acting: null, does: clipFor(tag.action, d, b), with: listener };
    playScene(true);
    useWalk.setState({ panel: null, rest: null });
    if (!place || !spot) return doStep(run);
    const far = Math.hypot(spot[0] - here[0], spot[1] - here[1]);
    const facePlace = () => void (yaw.current = Math.atan2(spot[0] - place.at[0], spot[1] - place.at[1]));
    const putAt = () => {
      const g = player.current?.group;
      if (!g) return;
      g.position.set(spot[0], groundY(...spot) + 1.2, spot[1]);
      player.current?.resetLinVel();
    };
    if (far < 0.8) {
      facePlace();
      return doStep(run);
    }
    useWalk.setState({ stepRun: run });
    if (far > WALK_UP_TO) {
      useWalk.setState({ faded: false });
      stepTimers.current.push(
        setTimeout(() => {
          putAt();
          facePlace();
          useWalk.setState({ faded: true });
          doStep(run);
        }, 450),
      );
      return;
    }
    // Walking there by yourself, the view behind you facing the way you walk. A walk that gives up (something in the
    // way, or the sea too deep) more than 1.5 from the spot puts you there.
    yaw.current = Math.atan2(here[0] - spot[0], here[1] - spot[1]);
    walkTo(spot, () => {
      if (useWalk.getState().stepRun !== run) return;
      const p = player.current?.group?.position;
      if (p && Math.hypot(p.x - spot[0], p.z - spot[1]) > 1.5) putAt();
      facePlace();
      doStep(run);
    });
  });
  const free = useWalk((s) => !s.stepRun && !s.cut && !s.playing && !s.voyage && !s.sheet && s.faded && s.ready);
  useEffect(() => {
    if (pendingStep && free && played.current !== pendingStep.n) play();
  }, [pendingStep, free, play]);

  return { endStep, onActionLoop, setDown };
}
