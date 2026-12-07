"use client";

// The 3D island, loaded only once the World tab opens (WalkWorld.tsx). You stand on one island at a time (drawn in
// full); the others are simple shapes on the horizon or fog. The canvas draws only when the governor says so
// (useGovernor). What the island does lives in its hooks: moving (useMoves), what you stand by (useSense), scenes
// (useScenes), cutscenes (useCutscenes) and story steps (useStepPlay). The HTML around it reads the shared store.
import { AdaptiveDpr, KeyboardControls, PerformanceMonitor } from "@react-three/drei";
import { advance, Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { Joystick, useEcctrlStore, useJoystickStore, type BVHEcctrlApi } from "bvhecctrl";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Look } from "../../../engine/avatar";
import { COMPANION_NAMES, COMPANION_WORDS, type CompanionType } from "../../../engine/choices";
import { settlerLine } from "../../../engine/life";
import { boatOn, BOTTLE_AT, CLIFF_BEACONS, doorsOn, firstDay, PLACES, placesOn, roomOn, type RoomThing, type ThingKind, type Vec2 } from "../../../engine/island";
import type { StoryView } from "../../../engine/progress";
import type { Playable } from "../../../engine/scenes";
import { talkLine } from "../../../engine/scenes";
import { STORY } from "../../../engine/story";
import type { Trial } from "../../../engine/story/types";
import { hourIn } from "../../../engine/time";
import { amounts } from "../format";
import { openRequests } from "../SideQuests";
import { CLIPS, placeOf, spotBefore, stepSpot } from "./actions";
import { setTint, shared } from "./art";
import { frameRate, SETTINGS_KEY, skyAt } from "./comfort";
import { CutShotPlayer } from "./Cutscene";
import { writeStored } from "./device";
import { groundY, HOME, setActiveIsland, specOf } from "./ground";
import { ROOM_AT, Room } from "./Inside";
import { Birds, Burst, Fireflies, Smoke, type BurstHandle } from "./Life";
import { Ground, Ocean, SkyDome } from "./Nature";
import type { Place, Voyage } from "./places";
import { CameraRig, Character, Companion, Player, START_YAW, SunShadow, type InsideAt, type Shot } from "./Player";
import { Beach, Fire, Forest } from "./Props";
import { SceneActors, SceneMarker, speakers, StepMarker, Tappable } from "./Scenes";
import { SetDown, StepActor } from "./StepPlay";
import { initialWalk, stopFade, useWalk, type Handy, type IslandActions } from "./store";
import { useCutscenes, type Mark } from "./useCutscenes";
import { KEYS, useGovernor } from "./useGovernor";
import { useMoves, type Landing, type Rig, type Route } from "./useMoves";
import { useScenes } from "./useScenes";
import { useSense } from "./useSense";
import { useStepPlay } from "./useStepPlay";
import { Beacon, Boat, Bottle, Buildings, CollectionRewards, Horizon, IslandDressing, Lanterns, Placed, Settlers, type Distant } from "./World";

export type IslandProps = {
  story: StoryView;
  today: { title: string; scene: string | null; beats: string[] };
  trials: Trial[];
  look: Look;
  companion: CompanionType;
  timeZone: string;
  sunny: boolean;
  // Milestone beacons lit: they stand on the home island's east cliffs.
  beacons: number;
  chatter: Record<string, string>;
  // The day shown (the story's, or a preview's) and the islands on it.
  day: number;
  places: Place[];
  // The scene you can watch now, the same one when it still has lines you have not seen, and its marker.
  available: Playable | null;
  fresh: Playable | null;
  markerAt: Vec2 | null;
  fill: (p: Playable | null) => Playable | null;
  // Seen marks: the cutscenes played and the people talked with today.
  cutSeen: string[];
  talked: string[];
  mark: Mark;
  // Where the joystick stands on a touch screen, or null when it is hidden.
  joystick: { bottom: string } | null;
};

const TURN_RATE = 1.1; // radians per second for Q and E: the turn speed cap for the camera
const GET_UP_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Escape"];
const ACTION_NAMES = ["goTo", "goIn", "goOut", "sail", "watch", "nextLine", "endCut", "endStep", "act", "walkUp", "you", "placeAt", "spot", "savePhoto", "showBeat", "startPlacing"] as const;
// The store fields the island sets, back to their start when it goes away.
const ISLAND_FIELDS = { actions: null, ready: false, faded: false, fading: false, stage: 1, at: "home", voyage: null, inside: null, near: null, door: null, handy: null, rest: null, byStep: false, byBottle: false, playing: null, cut: null, stepRun: null, placing: null, picked: null } as const satisfies Partial<typeof initialWalk>;

export default function Island(props: IslandProps) {
  const { story, day, places, companion } = props;
  const settings = useWalk((s) => s.settings);
  const lowPower = useWalk((s) => s.lowPower);
  const sheet = useWalk((s) => s.sheet);
  const preview = useWalk((s) => s.preview);
  const hourOverride = useWalk((s) => s.hourOverride);
  const at = useWalk((s) => s.at);
  const inside = useWalk((s) => s.inside);
  const voyage = useWalk((s) => s.voyage);
  const playing = useWalk((s) => s.playing);
  const cut = useWalk((s) => s.cut);
  const stepRun = useWalk((s) => s.stepRun);
  const rest = useWalk((s) => s.rest);
  const placing = useWalk((s) => s.placing);
  const stage = useWalk((s) => s.stage);

  const player = useRef<BVHEcctrlApi>(null);
  const yaw = useRef(START_YAW);
  const shot = useRef<Shot | null>(null);
  // Inside at eye level: the room the camera stays in (CameraRig); your figure, hidden when the camera is at your head.
  const roomAt = useRef<InsideAt | null>(null);
  const body = useRef<THREE.Group | null>(null);
  const level = useRef(0);
  const route = useRef<Route | null>(null);
  const landingAt = useRef<Landing | null>(null);
  const afterLanding = useRef<(() => void) | null>(null);
  const dragging = useRef(false);
  const dragX = useRef(0);
  const boat = useRef<THREE.Group>(null);
  const burst = useRef<BurstHandle>(null);
  const gl = useRef<THREE.WebGLRenderer | null>(null);
  const [strong, setStrong] = useState(true);
  const [dpr, setDpr] = useState(1.5);

  const { wake, playScene, keys, live, holds } = useGovernor({ route, dragging });
  const rig = useMemo<Rig>(() => ({ player, yaw, shot, roomAt, level, route, landingAt, afterLanding, wake, playScene }), [wake, playScene]);
  const effects = strong && !lowPower;

  // The sky follows the owner's local time, rechecked every minute; a quiet week is overcast.
  const [hour, setHour] = useState(() => hourIn(props.timeZone));
  useEffect(() => {
    const id = setInterval(() => setHour(hourIn(props.timeZone)), 60_000);
    return () => clearInterval(id);
  }, [props.timeZone]);
  const sky = useMemo(() => skyAt(hourOverride ?? hour, props.sunny), [hour, hourOverride, props.sunny]);
  // Inside, the room is lit by its lamp whatever the hour.
  useEffect(() => {
    setTint(inside ? "#fff1dc" : sky.tint);
    wake();
  }, [sky.tint, inside, wake]);
  useEffect(() => {
    shared.sway.value = settings.reduceMotion ? 0 : 1;
  }, [settings.reduceMotion]);
  // A changed setting draws at once.
  useEffect(() => wake(), [settings, wake]);
  useEffect(() => {
    shared.clear.value = voyage ? 9 : 1.5;
  }, [voyage]);

  const here = places.find((p) => p.id === at) ?? places[0];
  const atHome = here.id === "home";
  const spec = useMemo(() => specOf(here), [here]);
  const boatKind = boatOn(day);
  const mapPlaces = useMemo(() => placesOn(day), [day]);
  const doors = useMemo(() => doorsOn(day), [day]);

  // Day 1 while you watch: the flints and driftwood appear by the pit a beat apart, then the fire lights on the sixth
  // (step play shows you doing each one). A preview going back shows its beats at once.
  const real = firstDay(story);
  const day1 = preview === "day1" ? { beatsDone: 0, fireLit: false } : preview === "day4" ? { beatsDone: 6, fireLit: true } : real;
  const [beats, setBeats] = useState(day1.beatsDone);
  const [lit, setLit] = useState(day1.fireLit);
  const [shownFor, setShownFor] = useState(day1);
  if (shownFor.beatsDone !== day1.beatsDone || shownFor.fireLit !== day1.fireLit) {
    setShownFor(day1);
    if (day1.beatsDone < beats || (!day1.fireLit && lit)) {
      setBeats(day1.beatsDone);
      setLit(day1.fireLit);
    }
  }
  const counting = useRef(false);
  useEffect(() => {
    if (beats < day1.beatsDone) {
      const t = setTimeout(
        () => {
          setBeats(beats + 1);
          if (beats + 1 === 6) setLit(true);
        },
        counting.current ? 1200 : 0,
      );
      counting.current = true;
      return () => clearTimeout(t);
    }
    counting.current = false;
    if (day1.fireLit && !lit) {
      const t = setTimeout(() => setLit(true), 0);
      return () => clearTimeout(t);
    }
  }, [beats, lit, day1.beatsDone, day1.fireLit]);

  const moves = useMoves(rig, day, places);
  const { goTo, goIn, goOut, viewIn, sail, arrive, walkUp, placeAt, floorShown } = moves;
  const scenes = useScenes(rig, moves, { day, storyDay: story.day, doors, places: mapPlaces, available: props.available, fill: props.fill, mark: props.mark });
  const { endCut, nextShot } = useCutscenes(rig, story, props.cutSeen, props.mark);
  const steps = useStepPlay(rig, moves, story, companion, props.cutSeen, burst);

  // The next story step's marker: where the step is done from, else where today's scene happens, else the fire.
  const stepAt = useMemo<Vec2 | null>(() => {
    if (!story.step || preview !== "now") return null;
    const key = STORY.written.scenes.find((x) => x.day === story.day && x.place !== "here")?.place;
    const d = key ? doors.find((x) => x.door.key === key) : undefined;
    const p = key ? mapPlaces.find((x) => x.place.key === key) : undefined;
    return stepSpot(story.step.key, day, d ? d.door.at : p ? p.place.at : null);
  }, [story.step, story.day, preview, day, doors, mapPlaces]);

  const room = inside ? roomOn(inside.key, day) : null;
  // Your hut also holds the furniture you placed.
  const roomThings = inside && room ? (inside.key === "hut" ? [...room.things, ...story.furnished.map((f): RoomThing => ({ kind: f.piece as ThingKind, at: [f.x, f.z], turn: f.turn, from: 0 }))] : room.things) : [];
  const fresh = props.fresh;
  const waiting = fresh && inside && fresh.scene.kind === "talk" && fresh.place === inside.key ? speakers(fresh) : [];
  const showBottle = atHome && story.questPlace === "bottle" && openRequests(story).length > 0;
  useSense(rig, {
    lit: day > 1 || lit,
    night: sky.night,
    stepAt,
    bottle: showBottle && !voyage,
    room: inside && room ? { key: inside.key, things: roomThings, people: room.people, day, levels: inside.room.levels ?? 1 } : null,
    doors,
    places: mapPlaces,
    placed: story.placed,
    talked: props.talked,
    waiting,
  });

  // Using what you stand by. Talking plays the scene waiting with that person here, if there is one. Otherwise they say
  // one thing a day: their open request and what is left of it, or else one of their lines. Sitting or lying down: you
  // are drawn on the seat while the walker waits, hidden, where you stood; any move key, Escape or Get up stands you up.
  const act = (h: Handy) => {
    const s = useWalk.getState();
    if ("rest" in h.use) return useWalk.setState({ rest: h.use.rest });
    if (h.person) {
      if (waiting.includes(h.person) && fresh && s.inside) return scenes.begin(fresh, s.inside);
      const q = openRequests(story).find((x) => x.giver === h.person);
      const left = q ? q.tasks.filter((t) => !t.done).length : 0;
      const line = q ? `${q.text} ${q.deliver ? `Deliver ${amounts([q.deliver])}.` : `${left} ${left === 1 ? "task" : "tasks"} to go.`}` : talkLine(h.person, day, companion);
      if (!line) return;
      props.mark("talked", { on: story.market.today, names: [...new Set([...props.talked, h.person])] });
      useWalk.setState({ card: { label: h.person, lines: [line], close: "Done" } });
      return;
    }
    if (!("act" in h.use)) return;
    if (h.use.act === "chart") return useWalk.setState({ panel: "chart" });
    if (h.use.act === "clues") {
      const lines = story.clues.map((c) => c.text);
      return useWalk.setState({ card: { label: "Chalk copies of the carvings", lines: lines.length > 0 ? lines : ["No carvings copied yet."], close: "Done" } });
    }
    if (h.use.act === "trials" && (story.questPlace === "board" || (story.questPlace === "door" && s.inside?.key === "elias-hut"))) return useWalk.setState({ requests: true });
    if (h.use.act === "trials") {
      const lines = props.trials.filter((t) => !t.complete).map((t) => t.text);
      return useWalk.setState({ card: { label: "The board", lines: lines.length > 0 ? lines : ["Nothing pinned up today."], close: "Done" } });
    }
    const lines = props.today.beats.slice(0, story.beatsDone);
    useWalk.setState({ card: { label: `Day ${story.day} · ${props.today.title}`, lines: lines.length > 0 ? lines : [props.today.scene ?? "Nothing has happened yet today."], close: "Done" } });
  };

  // Settlers' bubbles: whoever changed jobs since yesterday (everyone when the stores ran empty) says their line for
  // 12 seconds; a tap on a settler walks you up to them, opens their box and shows their line again for 12 seconds.
  const lines = Object.fromEntries(story.settlers.map((x) => [x.name, props.chatter[x.name] ?? settlerLine(x.name, x.job, story.stopped, story.day, story.companionName ?? COMPANION_WORDS[companion])]));
  const jobsKey = `${story.day}:${story.stopped}:${story.settlers.map((x) => `${x.name}:${x.job}:${x.before}`).join(",")}`;
  const [dayBubbles, setDayBubbles] = useState({ key: jobsKey, on: true });
  if (dayBubbles.key !== jobsKey) setDayBubbles({ key: jobsKey, on: true });
  useEffect(() => {
    wake();
    const t = setTimeout(() => setDayBubbles((b) => ({ ...b, on: false })), 12_000);
    return () => clearTimeout(t);
  }, [jobsKey, wake]);
  const [tapped, setTapped] = useState<Set<string>>(new Set());
  const bubbleTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = bubbleTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);
  const bubbles = new Set([...(dayBubbles.on ? story.settlers.filter((x) => story.stopped || x.job !== x.before).map((x) => x.name) : []), ...tapped]);
  const onPick = (name: string) => {
    useWalk.setState({ picked: name });
    setTapped((b) => new Set([...b, name]));
    wake();
    const timers = bubbleTimers.current;
    const was = timers.get(name);
    if (was) clearTimeout(was);
    timers.set(
      name,
      setTimeout(() => {
        timers.delete(name);
        setTapped((b) => new Set([...b].filter((n) => n !== name)));
      }, 12_000),
    );
  };

  // Taps on what stands on the island. Each one walks you up first; none works while something plays or a sheet is open.
  const you = (): Vec2 | null => {
    const p = player.current?.group?.position;
    return p ? [p.x, p.z] : null;
  };
  const petName = story.companionName ?? COMPANION_NAMES[companion];
  const petCard = () => useWalk.setState({ card: { label: petName, lines: [`You pet ${petName}.`], close: "Done" } });
  const onPet = (point: Vec2) => {
    const s = useWalk.getState();
    const me = you();
    if (s.stepRun || s.cut || s.playing || s.voyage || s.sheet || !me) return;
    if (Math.hypot(point[0] - me[0], point[1] - me[1]) <= 3) return petCard();
    walkUp(point, petCard);
  };
  const onFire = () => {
    const me = you();
    if (!me) return;
    const spot = spotBefore({ at: PLACES.fire, out: null }, me);
    walkUp(spot, (reached) => {
      if (reached) useWalk.setState({ rest: { pose: "sit", label: "Sit by the fire", at: spot, y: groundY(...spot), turn: Math.atan2(PLACES.fire[0] - spot[0], PLACES.fire[1] - spot[1]) } });
    });
  };
  const onWreck = () => {
    const me = you();
    if (me) walkUp(spotBefore(placeOf("wreck", 2) ?? { at: PLACES.wreck, out: null }, me));
  };

  const savePhoto = () => {
    const canvas = gl.current?.domElement;
    if (!canvas) return;
    // The picture is read straight after a frame is drawn (at the last frame's time), while the canvas still holds it.
    advance(shared.time.value);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${(story.islandName ?? "island").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-day-${story.day}.png`;
    a.click();
  };

  // What the HTML around the island can ask of it, registered once; each call runs this render's version.
  const latest: IslandActions = {
    goTo,
    goIn,
    goOut,
    sail,
    watch: scenes.watch,
    nextLine: scenes.nextLine,
    endCut,
    endStep: steps.endStep,
    act,
    walkUp,
    you,
    placeAt,
    spot: () => {
      const p = player.current?.group?.position;
      return p ? { x: p.x, z: p.z, turn: yaw.current } : null;
    },
    savePhoto,
    showBeat: () => burst.current?.play(player.current?.group?.position.clone() ?? new THREE.Vector3()),
    startPlacing: (piece) => {
      const p = player.current?.group?.position;
      useWalk.setState({ placing: { piece, turn: 0, at: p ? [p.x - ROOM_AT[0], p.z - ROOM_AT[1]] : [0, 0] } });
    },
  };
  const impl = useRef<IslandActions | null>(null);
  useLayoutEffect(() => {
    impl.current = latest;
  });
  useEffect(() => {
    const call = (name: (typeof ACTION_NAMES)[number]) => (...a: unknown[]) => (impl.current![name] as (...x: unknown[]) => unknown)(...a);
    useWalk.setState({ actions: Object.fromEntries(ACTION_NAMES.map((n) => [n, call(n)])) as IslandActions });
    // A preview hour from the address (?hour=22).
    const params = new URLSearchParams(window.location.search);
    const h = Number(params.get("hour"));
    if (params.has("hour") && h >= 0 && h < 24) useWalk.setState({ hourOverride: h });
    if (params.get("points") === "1") useWalk.setState({ points: true });
    // The scene fades in where you stand. The rest of the world loads after the first island has drawn.
    const timers = [setTimeout(() => useWalk.setState({ faded: true }), 50), setTimeout(() => useWalk.setState({ stage: 2 }), 1500), setTimeout(() => playScene(false), 1800)];
    return () => {
      timers.forEach(clearTimeout);
      stopFade();
      setActiveIsland(HOME);
      useWalk.setState(ISLAND_FIELDS);
    };
  }, [playScene]);

  // The island's keys: Escape ends a cutscene, else a step, else closes the open panel; V switches the inside view;
  // a move key or Escape stands you up.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useWalk.getState();
      if (s.sheet) return;
      if (e.key === "Escape") {
        if (s.cut) s.actions?.endCut();
        else if (s.stepRun) s.actions?.endStep();
        else if (s.panel) useWalk.setState({ panel: null });
      }
      if (e.code === "KeyV" && !e.repeat && s.inside && !s.playing && !(e.target instanceof HTMLInputElement)) writeStored(SETTINGS_KEY, JSON.stringify({ ...s.settings, inside: s.settings.inside === "eye" ? "above" : "eye" }));
      if (s.rest && GET_UP_KEYS.includes(e.code)) useWalk.setState({ rest: null });
    };
    // In the capture phase: the phone's story sheet (a Base UI drawer) stops Escape on its way up.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // Dragging turns the camera, at most a small step per move so a fast swipe never whips it round.
  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    dragX.current = e.clientX;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const dx = e.clientX - dragX.current;
    dragX.current = e.clientX;
    yaw.current -= Math.max(-0.06, Math.min(0.06, dx * 0.005));
  };
  const endDrag = () => {
    dragging.current = false;
  };
  const onTap = settings.tapToWalk && !voyage ? (point: THREE.Vector3) => walkUp([point.x, point.z]) : undefined;
  const target = useCallback(() => (voyage ? boat.current?.position : player.current?.group?.position), [voyage]);

  // The first shot of the Day 1 fire scene is before it catches.
  const firstSpark = cut?.c.key === "day-1-fire" && cut.at < 1;
  const fireLit = (day > 1 || lit) && !firstSpark;
  const distant: Distant[] = places.filter((p) => p.id !== here.id).map((p) => ({ id: p.id, at: p.at, radius: p.radius, fog: p.fog }));
  const free = !inside && !playing && !stepRun && !cut && atHome;

  return (
    <>
      <KeyboardControls map={KEYS}>
        <Canvas
          frameloop="never"
          flat
          dpr={lowPower ? 1 : [1, dpr]}
          shadows={effects ? "percentage" : "basic"}
          camera={{ fov: settings.fov, near: 0.3, far: 1400, position: [PLACES.start[0], 8, PLACES.start[1] + 8] }}
          gl={{ antialias: !lowPower, powerPreference: lowPower ? "low-power" : "high-performance" }}
          onCreated={({ scene, gl: renderer }) => {
            scene.fog = new THREE.Fog(sky.horizon, 90, 620);
            gl.current = renderer;
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          onPointerCancel={endDrag}
        >
          <PerformanceMonitor
            factor={0.8}
            bounds={() => {
              const s = useWalk.getState();
              const busy = !!s.cut || !!s.stepRun || !!s.playing;
              const rate = frameRate({ hidden: live.current.hidden || s.sheet, idleMs: 0, moving: live.current.moving, scene: live.current.scene || busy, lowPower: s.lowPower, holds60: live.current.holds60 }) || 20;
              return [rate * 0.7, rate * 0.95];
            }}
            onChange={({ factor }) => {
              setDpr(Math.round((1 + 0.5 * factor) * 10) / 10);
              setStrong(factor >= 0.6);
            }}
          />
          <AdaptiveDpr />
          <FogColor color={sky.horizon} />
          <group visible={!inside}>
            <SkyDome sky={sky} reduceMotion={settings.reduceMotion} />
            <Ocean sky={sky} spec={spec} />
            <Ground spec={spec} onTap={onTap} />
            {atHome && (
              <Suspense fallback={null}>
                <Beach />
                <Tappable onTap={fireLit ? onFire : undefined}>
                  <Fire beatsDone={day > 1 ? 6 : beats} lit={fireLit} night={sky.night} reduceMotion={settings.reduceMotion} />
                </Tappable>
              </Suspense>
            )}
            {atHome && <Smoke lit={fireLit} />}
          </group>
          <Player ref={player} body={body} look={props.look} pace={settings.pace} hidden={!!voyage || !!playing || !!cut || !!rest || stepRun?.phase === "act"} paused={sheet || stepRun?.phase === "act"} rate={lowPower || !holds ? 30 : 60} />
          {rest && (
            <group position={[rest.at[0], rest.y, rest.at[1]]} rotation-y={rest.turn}>
              <Character look={props.look} pose={rest.pose} />
            </group>
          )}
          {cut && <CutShotPlayer key={`${cut.c.key}:${cut.at}`} shot={cut.c.shots[cut.at]} look={props.look} companion={companion} camera={shot} onEnd={nextShot} onLoop={(a, i, hand) => steps.onActionLoop(a, i, hand, false)} />}
          {stepRun?.phase === "act" && <StepActor run={stepRun} look={props.look} onLoop={(i, hand) => steps.onActionLoop(stepRun.does, i, hand, i === CLIPS[stepRun.does].loops - 1)} />}
          {steps.setDown && <SetDown prop={steps.setDown.prop} at={steps.setDown.at} face={steps.setDown.face} />}
          {playing && playing.p.scene.kind === "talk" && <SceneActors staging={playing.staging} look={props.look} speaking={settings.reduceMotion ? null : (playing.p.lines[playing.at]?.speaker ?? null)} />}
          {stepAt && story.step && free && (
            <Tappable onTap={() => walkUp(stepAt)}>
              <StepMarker at={new THREE.Vector3(stepAt[0], Math.max(0, groundY(...stepAt)), stepAt[1])} label={`${story.step.price} ${story.step.price === 1 ? "star" : "stars"}`} />
            </Tappable>
          )}
          {atHome &&
            !inside &&
            doors.map((d) => (
              <Tappable key={d.door.key} onTap={() => walkUp(d.door.at)}>
                <mesh position={[d.door.at[0], groundY(...d.door.at) + 1, d.door.at[1]]}>
                  <boxGeometry args={[1.4, 2.2, 1.4]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
                </mesh>
              </Tappable>
            ))}
          {atHome && !inside && (
            <Tappable onTap={onWreck}>
              <mesh position={[PLACES.wreck[0], groundY(...PLACES.wreck) + 3, PLACES.wreck[1]]}>
                <boxGeometry args={[12, 6, 12]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
              </mesh>
            </Tappable>
          )}
          {props.markerAt && free && <SceneMarker at={new THREE.Vector3(props.markerAt[0], Math.max(0, groundY(...props.markerAt)), props.markerAt[1])} />}
          <CameraRig settings={settings} target={target} yaw={yaw} shot={shot} room={roomAt} body={body} />
          <SunShadow player={player} sun={sky.sun} soft={effects} />
          <Turn keys={keys} yaw={yaw} />
          <TapWalk route={route} player={player} />
          <Lander
            pending={landingAt}
            player={player}
            onLanded={() => {
              playScene(false);
              useWalk.setState({ faded: true, ready: true });
              const then = afterLanding.current;
              afterLanding.current = null;
              then?.();
            }}
          />
          <Burst ref={burst} reduceMotion={settings.reduceMotion} onPlaying={playScene} />
          {voyage && boatKind && <Sailing voyage={voyage} boat={boat} kind={boatKind} onArrive={arrive} />}
          {stage >= 2 && (
            <Suspense fallback={null}>
              <group visible={!inside}>
                <Horizon islands={distant} pillars={day >= 79} />
                {atHome && (
                  <>
                    <Forest />
                    <Buildings day={day} />
                    <Settlers settlers={preview === "now" ? story.settlers : []} lines={lines} bubbles={bubbles} onPick={(name, point) => walkUp(point, () => onPick(name))} />
                    {preview === "now" && (
                      <>
                        <Placed items={story.placed} />
                        <CollectionRewards done={story.collections.filter((c) => c.done).map((c) => c.name)} />
                        {story.crafted.includes("Lanterns") && <Lanterns day={day} night={sky.night} />}
                        {showBottle && (
                          <Tappable onTap={() => walkUp(BOTTLE_AT)}>
                            <Bottle />
                          </Tappable>
                        )}
                      </>
                    )}
                    <Fireflies night={sky.night} />
                    {CLIFF_BEACONS.slice(0, props.beacons).map((b, i) => (
                      <Beacon key={i} at={b} />
                    ))}
                  </>
                )}
                {!atHome && <IslandDressing id={here.id} center={here.at} radius={here.radius} />}
                <Birds hidden={sky.night} />
              </group>
              {inside && room && (
                <Room
                  door={inside}
                  glass={room.glass}
                  floor={room.floor}
                  things={roomThings}
                  ghost={placing && { kind: placing.piece, at: placing.at, turn: placing.turn, from: 0 }}
                  people={room.people.filter((q) => !playing?.staging.actors.some((a) => a.name === q.name))}
                  sky={sky}
                  player={player}
                  view={settings.inside}
                  shown={floorShown}
                  onLeave={() => goOut()}
                  cave={room.cave}
                  rocks={room.rocks}
                  flights={room.flights}
                  onLevel={(n) => {
                    level.current = n;
                    if (!useWalk.getState().playing) viewIn(inside, n);
                  }}
                />
              )}
              {day >= 4 && !voyage && !cut && <Companion type={companion} player={player} pace={settings.pace} onFloor={!!inside} onTap={onPet} />}
            </Suspense>
          )}
          {effects && (
            <EffectComposer multisampling={0}>
              <Bloom intensity={0.7} luminanceThreshold={1} mipmapBlur />
            </EffectComposer>
          )}
        </Canvas>
      </KeyboardControls>
      {props.joystick && (
        <Joystick joystickWrapperStyle={{ left: "calc(50% - 100px)", bottom: props.joystick.bottom }} joystickBaseStyle={{ background: "rgba(255, 255, 255, 0.18)", border: "2px solid rgba(26, 39, 65, 0.45)" }} />
      )}
    </>
  );
}

// The boat crossing: eases out of the harbor and into the landing, at a steady speed between.
function Sailing({ voyage, boat, kind, onArrive }: { voyage: Voyage; boat: React.RefObject<THREE.Group | null>; kind: "raft" | "sloop"; onArrive: (p: Place) => void }) {
  const done = useRef(false);
  useFrame(() => {
    const g = boat.current;
    if (!g) return;
    const t = Math.min(1, (performance.now() - voyage.start) / 1000 / voyage.seconds);
    const ease = t < 0.1 ? (t * t) / 0.2 : t > 0.9 ? 1 - ((1 - t) * (1 - t)) / 0.2 : t;
    g.position.lerpVectors(voyage.from, voyage.dest, Math.min(1, ease));
    g.rotation.y = Math.atan2(voyage.dest.x - voyage.from.x, voyage.dest.z - voyage.from.z);
    if (t >= 1 && !done.current) {
      done.current = true;
      onArrive(voyage.to);
    }
  });
  return (
    <Suspense fallback={null}>
      <Boat kind={kind} boat={boat} />
    </Suspense>
  );
}

function FogColor({ color }: { color: string }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    (scene.fog as THREE.Fog | null)?.color.set(color);
  }, [scene, color]);
  return null;
}

// Puts you down once the ground you are landing on (an island, or a room) has its collider. The first frame with a
// walker marks you as standing on the ground.
function Lander({ pending, player, onLanded }: { pending: React.RefObject<Landing | null>; player: React.RefObject<BVHEcctrlApi | null>; onLanded: () => void }) {
  useFrame(() => {
    const to = pending.current;
    const g = player.current?.group;
    if (g && !to && !useWalk.getState().ready) useWalk.setState({ ready: true });
    if (!to || !g) return;
    const names = useEcctrlStore.getState().colliderMeshesArray.map((m) => m.name);
    if (!names.includes(to.collider) || (to.without && names.includes(to.without))) return;
    pending.current = null;
    g.position.copy(to.at);
    player.current?.resetLinVel();
    onLanded();
  });
  return null;
}

// Q and E turn the camera at a capped rate.
function Turn({ keys, yaw }: { keys: React.RefObject<Set<string>>; yaw: React.RefObject<number> }) {
  useFrame((_, delta) => {
    const k = keys.current;
    if (k.has("KeyQ")) yaw.current += TURN_RATE * delta;
    if (k.has("KeyE")) yaw.current -= TURN_RATE * delta;
  });
  return null;
}

// Tap to walk: steers through the joystick input along the route's waypoints. It ends at the last one (within 0.6),
// when a move key takes over, or when 2 seconds pass without getting 0.3 closer (something in the way, or the sea too
// deep): `then` is told whether you got within 0.8.
function TapWalk({ route, player }: { route: React.RefObject<Route | null>; player: React.RefObject<BVHEcctrlApi | null> }) {
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    const r = route.current;
    const p = player.current?.group?.position;
    if (!r || !p) return;
    const js = useJoystickStore.getState();
    const end = r.points[r.points.length - 1];
    // The way left: to the next waypoint, then along the rest of the route.
    let left = Math.hypot(r.points[0][0] - p.x, r.points[0][1] - p.z);
    for (let i = 1; i < r.points.length; i++) left += Math.hypot(r.points[i][0] - r.points[i - 1][0], r.points[i][1] - r.points[i - 1][1]);
    const now = performance.now();
    if (left < r.best - 0.3) {
      r.best = left;
      r.gained = now;
    }
    const toEnd = Math.hypot(end[0] - p.x, end[1] - p.z);
    if (r.cancelled || toEnd < 0.6 || now - r.gained > 2000) {
      route.current = null;
      js.resetJoystick();
      r.then?.(toEnd < 0.8);
      return;
    }
    if (r.points.length > 1 && Math.hypot(r.points[0][0] - p.x, r.points[0][1] - p.z) < 0.6) r.points.shift();
    const dir = new THREE.Vector3(r.points[0][0] - p.x, 0, r.points[0][1] - p.z).normalize();
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    js.setJoystick(dir.dot(right), dir.dot(fwd));
  });
  return null;
}

