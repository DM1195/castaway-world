// Scenes. The one you can watch now shows a soft marker at its place (and a Watch button in the story panel) until
// you have watched it as far as it goes. Watching takes you there first: into the room, or a few steps from the
// place. A scene told "here", or a page you read, plays where you stand.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useLatest } from "../latest";
import * as THREE from "three";
import { LEVEL_RISE, roomOn, type Door, type DoorState, type PlaceState } from "../../../engine/island";
import { chapterScene, type Playable } from "../../../engine/scenes";
import { aboveView } from "./comfort";
import { groundY } from "./ground";
import { boxOf, inRoom, shotOf } from "./Inside";
import { readShot, shotFor, speakers, standInside, standOutside } from "./Scenes";
import { useWalk } from "./store";
import type { Mark } from "./useCutscenes";
import { feetOf, type Moves, type Rig } from "./useMoves";

type Inputs = {
  day: number;
  storyDay: number;
  doors: DoorState[];
  places: PlaceState[];
  // The scene you can watch now, and the companion's and Corvin's words filled in.
  available: Playable | null;
  fill: (p: Playable | null) => Playable | null;
  mark: Mark;
};

export function useScenes({ player, yaw, shot, level, wake }: Rig, { goIn, goTo, viewIn, setFloorShown }: Moves, { day, storyDay, doors, places, available, fill, mark }: Inputs) {
  const router = useRouter();

  const begin = (p: Playable, room: Door | null) => {
    const you = feetOf(player);
    if (!you) return;
    const { settings } = useWalk.getState();
    const facing = new THREE.Vector3(-Math.sin(yaw.current), 0, -Math.cos(yaw.current));
    const place = places.find((x) => x.place.key === p.place);
    if (place && !room) facing.set(place.place.at[0] - you.x, 0, place.place.at[1] - you.z);
    const r = room ? roomOn(room.key, day) : null;
    // Inside, the scene plays on the level of the one you talk with (or yours, when they are not in this room).
    const on = r?.people.find((q) => q.name === speakers(p)[0])?.level ?? level.current;
    const box = room && r ? boxOf(room, r.glass, on) : null;
    if (room) setFloorShown(on);
    const staging =
      room && r
        ? standInside(p, room.room, inRoom([0, 0], on * LEVEL_RISE), box!.ceiling - box!.floor, r.people.filter((q) => q.level === on), r.stage, settings.inside === "above" ? shotOf(aboveView(box!, settings.fov, window.innerWidth / window.innerHeight)) : null)
        : standOutside(p, you, facing);
    for (const a of room ? [] : staging.actors) a.at.y = Math.max(0, groundY(a.at.x, a.at.z));
    shot.current = p.scene.kind === "read" ? readShot(you, facing) : shotFor(p.lines[0], staging);
    useWalk.setState({ panel: null, rest: null, playing: { p, at: 0, staging } });
    wake();
  };
  const watch = (p: Playable) => {
    const s = useWalk.getState();
    const d = doors.find((x) => x.door.key === p.place && x.open);
    const place = places.find((x) => x.place.key === p.place);
    if (p.scene.kind === "read" || s.at !== "home" || s.inside || (!d && !place)) return begin(p, s.inside);
    if (d) return goIn(d.door, () => begin(p, d.door));
    goTo(place!, () => begin(p, null));
  };
  const nextLine = () => {
    const { playing, inside } = useWalk.getState();
    if (!playing) return;
    const at = playing.at + 1;
    if (playing.p.scene.kind === "talk" && at < playing.p.lines.length) {
      shot.current = shotFor(playing.p.lines[at], playing.staging);
      useWalk.setState({ playing: { ...playing, at } });
    } else {
      if (inside) viewIn(inside, level.current);
      else shot.current = null;
      useWalk.setState({ playing: null });
      if (playing.p === available || playing.p.scene.key === available?.scene.key) mark("scene", `${playing.p.scene.key}:${playing.p.lines.length}`);
    }
    wake();
  };

  // Changing the inside view (Comfort, or V while inside) cuts to it at once; a scene keeps its own shots.
  const view = useWalk((s) => s.settings.inside);
  const fov = useWalk((s) => s.settings.fov);
  const recut = useLatest(() => {
    const { inside, playing } = useWalk.getState();
    if (inside && !playing) viewIn(inside, level.current);
  });
  useEffect(() => recut(), [view, fov, recut]);

  // A backstory chapter opened from the Journal (/?scene=chapter-elias-2) plays when you come back to the world.
  const sheet = useWalk((s) => s.sheet);
  const fromJournal = useLatest(() => {
    const key = new URLSearchParams(window.location.search).get("scene");
    if (!key) return;
    router.replace("/");
    const p = fill(chapterScene(key, storyDay));
    if (p) watch(p);
  });
  useEffect(() => {
    if (!sheet) fromJournal();
  }, [sheet, fromJournal]);

  return { begin, watch, nextLine };
}
