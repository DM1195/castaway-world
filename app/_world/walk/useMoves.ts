// Moving between places: to a place from the map, in and out of a door, and from island to island. Every move
// runs through the store's fade, so a second click while one fades does nothing.
import type { BVHEcctrlApi } from "bvhecctrl";
import { useState } from "react";
import * as THREE from "three";
import { boatOn, doorsOn, PLACES, roomOn, type Door, type PlaceState, type Vec2 } from "../../../engine/island";
import { aboveView } from "./comfort";
import { routeTo } from "./path";
import { groundY, setActiveIsland, specOf } from "./ground";
import { boxOf, entry, inRoom, shotOf } from "./Inside";
import { landing, type Place } from "./places";
import type { InsideAt, Shot } from "./Player";
import { fade, useWalk } from "./store";

// A walk the island steers you along (TapWalk in Island.tsx): its waypoints, the shortest distance left so far and
// when it last got 0.3 closer, and what to do when it ends (`reached`: within 0.8 of the last waypoint). A move key
// cancels it.
export type Route = { points: Vec2[]; best: number; gained: number; then?: (reached: boolean) => void; cancelled: boolean };
// Where to put you once `collider` exists (and `without` is gone: removing a collider resets the walker, so you are
// placed only after the room you left is gone).
export type Landing = { collider: string; at: THREE.Vector3; without?: string };
// The island's handles the behaviours share, made once in Island.tsx.
export type Rig = {
  player: React.RefObject<BVHEcctrlApi | null>;
  yaw: React.RefObject<number>;
  shot: React.RefObject<Shot | null>;
  roomAt: React.RefObject<InsideAt | null>;
  // The level you stand on inside (the lighthouse has three).
  level: React.RefObject<number>;
  route: React.RefObject<Route | null>;
  landingAt: React.RefObject<Landing | null>;
  afterLanding: React.RefObject<(() => void) | null>;
  wake: () => void;
  // A story moment keeps the frame rate up (a fade, the fire lighting, a beat's burst).
  playScene: (on: boolean) => void;
};

// Where your feet are, or null before the walker exists.
export function feetOf(player: React.RefObject<BVHEcctrlApi | null>): THREE.Vector3 | null {
  const g = player.current?.group?.position;
  return g ? new THREE.Vector3(g.x, g.y - 0.85, g.z) : null;
}

const SAIL_SPEED = 14; // world units per second: about 20 seconds to Saltcomb

export function useMoves(rig: Rig, day: number, places: Place[]) {
  const { player, yaw, shot, roomAt, level, landingAt, afterLanding, playScene } = rig;
  // The floor the view from above shows.
  const [floorShown, setFloorShown] = useState(0);
  const ms = () => (useWalk.getState().settings.reduceMotion ? 0 : 450);

  // The view inside on floor `n`: from above, a fixed shot of that floor; at eye level, the camera follows you inside
  // the walls.
  const viewIn = (d: Door, n: number) => {
    const { settings } = useWalk.getState();
    const box = boxOf(d, roomOn(d.key, day).glass, n);
    setFloorShown(n);
    if (settings.inside === "above") {
      roomAt.current = null;
      shot.current = shotOf(aboveView(box, settings.fov, window.innerWidth / window.innerHeight));
    } else {
      shot.current = null;
      roomAt.current = { origin: inRoom([0, 0]), box };
    }
  };

  // Going to a place from the map: a short fade, then you stand a few steps from it on dry ground, facing it.
  const goTo = (p: PlaceState, then?: () => void) => {
    const started = fade(ms(), () => {
      const g = player.current?.group;
      // A building with a door: you stand at its door, the camera out front.
      const d = doorsOn(day).find((x) => x.door.key === p.place.key || x.door.key === `${p.place.key}-2`)?.door;
      if (g && d) {
        g.position.set(d.at[0], groundY(...d.at) + 1.2, d.at[1]);
        player.current?.resetLinVel();
        yaw.current = d.out;
      } else if (g) {
        const [tx, tz] = p.place.at;
        const away = new THREE.Vector2(PLACES.start[0] - tx, PLACES.start[1] - tz).normalize();
        let k = 6;
        while (k < 80 && groundY(tx + away.x * k, tz + away.y * k) < 0.4) k += 2;
        const x = tx + away.x * k;
        const z = tz + away.y * k;
        g.position.set(x, groundY(x, z) + 1.2, z);
        player.current?.resetLinVel();
        yaw.current = Math.atan2(x - tx, z - tz);
      }
      useWalk.setState({ near: p, faded: true, rest: null });
      playScene(false);
      then?.();
    });
    if (!started) return;
    useWalk.setState({ panel: null });
    playScene(true);
  };

  // Going in and out: a short fade (none with Reduce motion), then you stand a step inside the door, or just outside
  // it with the camera out front. Inside, the room is lit by its lamp whatever the hour (Island.tsx sets the tint).
  const goIn = (d: Door, then?: () => void) => {
    const started = fade(ms(), () => {
      useWalk.setState({ inside: d, handy: null, door: null, near: null, rest: null });
      level.current = 0;
      yaw.current = 0;
      viewIn(d, 0);
      afterLanding.current = then ?? null;
      landingAt.current = { collider: "room", at: entry(d) };
    });
    if (started) playScene(true);
  };
  const goOut = (then?: () => void) => {
    const d = useWalk.getState().inside;
    if (!d) return;
    const started = fade(ms(), () => {
      shot.current = null;
      roomAt.current = null;
      useWalk.setState({ inside: null, placing: null, handy: null, rest: null });
      yaw.current = d.out;
      afterLanding.current = then ?? null;
      landingAt.current = { collider: "home", without: "room", at: new THREE.Vector3(d.at[0], groundY(...d.at) + 1.2, d.at[1]) };
    });
    if (started) playScene(true);
  };

  // Landing waits until the new island's ground collider exists (Lander in Island.tsx), so you never stand on nothing.
  // The ground you are about to stand on is set before `at` changes, so nothing reads the old island's height.
  const arrive = (to: Place) => {
    const [x, z] = landing(to);
    setActiveIsland(specOf(to));
    landingAt.current = { collider: to.id, at: new THREE.Vector3(x, Math.max(0.5, groundY(x, z)) + 1.2, z) };
    useWalk.setState({ at: to.id, voyage: null });
  };

  // Sailing. With a boat, it sails at a calm speed and the camera follows it; before the raft, or with Reduce
  // motion, the chart takes you there under a fade.
  const sail = (to: Place) => {
    const s = useWalk.getState();
    useWalk.setState({ panel: null });
    if (to.id === s.at) return;
    const here = places.find((p) => p.id === s.at) ?? places[0];
    if (!boatOn(day) || s.settings.reduceMotion) {
      const started = fade(600, () => {
        arrive(to);
        useWalk.setState({ faded: true });
      });
      if (started) {
        useWalk.setState({ rest: null });
        playScene(true);
      }
      return;
    }
    playScene(true);
    const dir = new THREE.Vector2(to.at[0] - here.at[0], to.at[1] - here.at[1]).normalize();
    const from = new THREE.Vector3(here.at[0] + dir.x * (here.radius + 6), 0, here.at[1] + dir.y * (here.radius + 6));
    const dest = new THREE.Vector3(to.at[0] - dir.x * (to.radius + 6), 0, to.at[1] - dir.y * (to.radius + 6));
    useWalk.setState({ rest: null, voyage: { to, from, dest, start: performance.now(), seconds: from.distanceTo(dest) / SAIL_SPEED } });
  };

  // Walking somewhere by yourself, as a tap on the ground walks you: around what is in the way on the home island,
  // straight in a room or on a small island (or when no walk around exists). It gives up when you stop getting
  // closer (TapWalk), and `then` is told whether you got there.
  const walkTo = (to: Vec2, then?: (reached: boolean) => void) => {
    const s = useWalk.getState();
    const you = feetOf(player);
    const points = s.at === "home" && !s.inside && you ? (routeTo([you.x, you.z], to, day) ?? [to]) : [to];
    rig.route.current = { points, best: Infinity, gained: performance.now(), then, cancelled: false };
    rig.wake();
  };
  // A tap's walk: nothing while a scene, a cutscene, a step or a voyage plays, or a sheet is open.
  const walkUp = (to: Vec2, then?: (reached: boolean) => void) => {
    const s = useWalk.getState();
    if (s.stepRun || s.cut || s.playing || s.voyage || s.sheet) return;
    walkTo(to, then);
  };

  // Stand at a point on the home island at once, landed the way goOut lands you at a door. For the browser test only
  // (exposed in demo mode): a runner with no graphics card walks too slowly to cross the island in time.
  const placeAt = (at: Vec2) => {
    landingAt.current = { collider: "home", without: "room", at: new THREE.Vector3(at[0], groundY(...at) + 1.2, at[1]) };
    rig.wake();
  };

  return { goTo, goIn, goOut, viewIn, sail, arrive, walkTo, walkUp, placeAt, floorShown, setFloorShown };
}

export type Moves = ReturnType<typeof useMoves>;
