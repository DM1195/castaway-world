// What you are standing by, checked twice a second: a place, a door, something to use or someone to talk to, the
// bottle, the next step's marker, and where to put the piece of furniture you are placing. The map's fog lifts where
// you walk. Ambient sound starts on the first tap or key and follows where you stand (ambient.ts placeLevels); a button
// tap clicks.
import { useEffect, useLayoutEffect, useRef } from "react";
import { BOTTLE_AT, LEVEL_RISE, levelOf, PLACES, restOn, usableAs, type DoorState, type PlaceState, type RoomPerson, type RoomThing, type Vec2 } from "../../../engine/island";
import type { StoryView } from "../../../engine/progress";
import { unlockAudio } from "../feel";
import { placeLevels, playSound, startAmbient } from "./ambient";
import { groundY } from "./ground";
import { ROOM_AT } from "./Inside";
import { CELL, explored, useWalk, type Handy } from "./store";
import type { Rig } from "./useMoves";

export type Room = { key: string; things: RoomThing[]; people: RoomPerson[]; day: number; levels: number };
export type Senses = {
  // The fire is lit (it crackles).
  lit: boolean;
  // Night by the sky (crickets).
  night: boolean;
  // Where the next step's marker stands, when it shows.
  stepAt: Vec2 | null;
  // The bottle lies on the sand.
  bottle: boolean;
  room: Room | null;
  doors: DoorState[];
  places: PlaceState[];
  placed: StoryView["placed"];
  // People talked with today, and the people a waiting talk scene is with in the room you are in.
  talked: string[];
  waiting: string[];
};

export function useSense({ player, yaw }: Pick<Rig, "player" | "yaw">, senses: Senses) {
  // The interval reads the latest values; they are written after each render, never during it.
  const now = useRef(senses);
  useLayoutEffect(() => {
    now.current = senses;
  });

  useEffect(() => {
    let ambient: ReturnType<typeof startAmbient> = null;
    const start = () => {
      unlockAudio();
      ambient ??= startAmbient();
    };
    const click = (e: MouseEvent) => (e.target as Element | null)?.closest?.(".btn") && playSound("click");
    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);
    document.addEventListener("click", click);
    const id = setInterval(() => {
      const p = player.current?.group?.position;
      if (!p) return;
      const s = useWalk.getState();
      const n = now.current;
      const atHome = s.at === "home";
      const inside = s.inside !== null;
      if (ambient) ambient.set(placeLevels({ x: p.x, z: p.z, atHome, inside, lit: n.lit, night: n.night }));
      const byBottle = n.bottle && !inside && Math.hypot(BOTTLE_AT[0] - p.x, BOTTLE_AT[1] - p.z) < 2.5;
      const byStep = !!n.stepAt && atHome && !inside && Math.hypot(n.stepAt[0] - p.x, n.stepAt[1] - p.z) < 2.5;
      if (byBottle !== s.byBottle || byStep !== s.byStep) useWalk.setState({ byBottle, byStep });
      const setHandy = (best: Handy | null) => {
        if (useWalk.getState().handy?.key !== best?.key) useWalk.setState({ handy: best });
      };
      if (!atHome || inside) {
        if (s.near || s.door) useWalk.setState({ near: null, door: null });
        // Inside: the nearest person (within 1.5) or thing you can use (within 1.3).
        const r = n.room;
        const x = p.x - ROOM_AT[0];
        const z = p.z - ROOM_AT[1];
        const lvl = levelOf(p.y - 0.85, r?.levels ?? 1);
        const choices: (Handy & { d: number })[] = [];
        for (const q of (r?.people ?? []).filter((q) => q.level === lvl)) if (!n.talked.includes(q.name) || n.waiting.includes(q.name)) choices.push({ key: `talk:${q.name}`, use: { label: `Talk to ${q.name}`, note: "" }, person: q.name, d: Math.hypot(q.at[0] - x, q.at[1] - z) - 0.2 });
        const here = (r?.people ?? []).filter((q) => q.level === lvl).map((q) => q.at);
        for (const t of (r?.things ?? []).filter((t) => (t.level ?? 0) === lvl)) {
          const d = Math.hypot(t.at[0] - x, t.at[1] - z);
          const use = usableAs(t.kind, r!.key, r!.day);
          if (use) choices.push({ key: `${t.kind}:${t.at.join(",")}:${use.label}`, use, person: null, d });
          const seat = restOn(t.kind, t.at, t.turn ?? 0, [x, z], here);
          if (seat) choices.push({ key: `rest:${t.kind}:${t.at.join(",")}`, use: { label: seat.label, rest: { ...seat, at: [ROOM_AT[0] + seat.at[0], ROOM_AT[1] + seat.at[1]], y: lvl * LEVEL_RISE + seat.y } }, person: null, d });
        }
        const best = choices.filter((c) => c.d < (c.person ? 1.5 : 1.3)).sort((a, b) => a.d - b.d)[0] ?? null;
        setHandy(best && { key: best.key, use: best.use, person: best.person });
        const pl = s.placing;
        if (pl) {
          const r5 = (v: number) => Math.round(v / 0.05) * 0.05;
          const spot: Vec2 = [r5(x - Math.sin(yaw.current) * 0.9), r5(z - Math.cos(yaw.current) * 0.9)];
          if (spot[0] !== pl.at[0] || spot[1] !== pl.at[1]) useWalk.setState({ placing: { ...pl, at: spot } });
        }
        return;
      }
      // Where you walk, the map's fog lifts.
      explored.add(`${Math.round(p.x / CELL)},${Math.round(p.z / CELL)}`);
      // At a door: Go in, or why it is locked.
      const d = n.doors.find((x) => Math.hypot(x.door.at[0] - p.x, x.door.at[1] - p.z) < 1.8) ?? null;
      if (s.door?.door.key !== d?.door.key || s.door?.open !== d?.open) useWalk.setState({ door: d });
      // By a bench you built (within 1.3 of its middle): Sit down.
      const bench = n.placed.filter((b) => b.item === "bench").find((b) => Math.hypot(b.x - p.x, b.z - p.z) < 1.3);
      const seat = bench ? restOn("bench", [bench.x, bench.z], bench.turn, [p.x, p.z], []) : null;
      setHandy(bench && seat ? { key: `rest:${bench.id}`, use: { label: seat.label, rest: { ...seat, y: groundY(...seat.at) + seat.y } }, person: null } : null);
      // Standing by a place names it, and a locked one says why.
      const close = n.places.find((x) => Math.hypot(x.place.at[0] - p.x, x.place.at[1] - p.z) < (x.place.key === "wreck" ? 30 : 9)) ?? null;
      if (s.near?.place.key !== close?.place.key || s.near?.open !== close?.open) useWalk.setState({ near: close });
    }, 500);
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      document.removeEventListener("click", click);
      clearInterval(id);
      ambient?.stop();
    };
  }, [player, yaw]);
}
