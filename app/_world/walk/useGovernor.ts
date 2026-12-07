// The governor: our own frame loop drives the canvas (frameloop "never"). Full rate while you move, sail or a story
// moment plays, 10 to 20 frames standing still, nothing when the tab is hidden, another tab's sheet is open, or after
// 2 minutes idle. It also keeps the keys held down for the walker and Q and E.
import { advance } from "@react-three/fiber";
import { characterStatus, useJoystickStore } from "bvhecctrl";
import { useCallback, useEffect, useRef, useState } from "react";
import { shared } from "./art";
import { frameRate, holds60 } from "./comfort";
import { useWalk } from "./store";
import type { Route } from "./useMoves";

export type Live = { moving: boolean; scene: boolean; hidden: boolean; lastInput: number; holds60: boolean; samples: number[] };

export const KEYS = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "backward", keys: ["ArrowDown", "KeyS"] },
  { name: "leftward", keys: ["ArrowLeft", "KeyA"] },
  { name: "rightward", keys: ["ArrowRight", "KeyD"] },
  { name: "run", keys: ["Shift"] },
];
const MOVE_CODES = new Set(KEYS.flatMap((k) => k.keys));

export function useGovernor({ route, dragging }: { route: React.RefObject<Route | null>; dragging: React.RefObject<boolean> }) {
  const live = useRef<Live>({ moving: false, scene: true, hidden: false, lastInput: 0, holds60: true, samples: [] });
  const keys = useRef(new Set<string>());
  const wakeRef = useRef<() => void>(() => {});
  // Whether moving draws at 60 (false once this device has shown it cannot).
  const [holds, setHolds] = useState(true);
  const wake = useCallback(() => wakeRef.current(), []);
  // A story moment keeps the frame rate up (a fade, the fire lighting, a beat's burst).
  const playScene = useCallback((on: boolean) => {
    live.current.scene = on;
    if (on) wakeRef.current();
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    let sampling = false;
    const l = live.current;
    l.lastInput = performance.now();
    const loop = (t: number) => {
      const s = useWalk.getState();
      const speed = Math.hypot(characterStatus.linvel.x, characterStatus.linvel.z);
      l.moving = speed > 0.05 || keys.current.size > 0 || dragging.current || route.current !== null || useJoystickStore.getState().joystickActive;
      if (l.moving) l.lastInput = t;
      // A cutscene, a scene or a step playing keeps the frame rate up whatever the sparks are doing.
      const busy = !!s.cut || !!s.stepRun || !!s.playing;
      const fps = frameRate({ hidden: l.hidden || s.sheet, idleMs: t - l.lastInput, moving: l.moving, scene: l.scene || busy, lowPower: s.lowPower, holds60: l.holds60 });
      if (fps === 0) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(loop);
      if (t - last < 1000 / fps - 3) return;
      // Only frames drawn back to back while you move count: the opening scene loads models, and a pause would
      // read as one long frame.
      if (fps === 60 && l.moving && sampling) {
        l.samples.push(t - last);
        if (l.samples.length > 60) l.samples.shift();
        // Once it cannot hold 60, it stays at 30: a steady rate is calmer than one that jumps.
        if (!holds60(l.samples)) {
          l.holds60 = false;
          setHolds(false);
        }
      }
      sampling = fps === 60 && l.moving;
      last = t;
      shared.time.value = t / 1000;
      // The 3D clock runs in seconds (every frame's delta, the walker, the camera, the legs).
      advance(t / 1000);
    };
    const wakeNow = () => {
      l.lastInput = performance.now();
      if (!raf) {
        sampling = false;
        raf = requestAnimationFrame(loop);
      }
    };
    wakeRef.current = wakeNow;
    const onVisible = () => {
      l.hidden = document.hidden;
      if (!l.hidden) wakeNow();
    };
    const onKey = (e: KeyboardEvent) => {
      if (useWalk.getState().sheet) return;
      if (e.type === "keydown" && (MOVE_CODES.has(e.code) || e.code === "KeyQ" || e.code === "KeyE")) {
        keys.current.add(e.code);
        // A move key takes over from a walk: it ends where you are.
        if (route.current) route.current.cancelled = true;
      }
      if (e.type === "keyup") keys.current.delete(e.code);
      wakeNow();
    };
    const onBlur = () => keys.current.clear();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("pointerdown", wakeNow);
    window.addEventListener("pointermove", wakeNow);
    window.addEventListener("blur", onBlur);
    wakeNow();
    return () => {
      cancelAnimationFrame(raf);
      wakeRef.current = () => {};
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("pointerdown", wakeNow);
      window.removeEventListener("pointermove", wakeNow);
      window.removeEventListener("blur", onBlur);
    };
  }, [dragging, route]);

  // On another tab the world draws nothing and takes no keys; back on the World it wakes.
  const sheet = useWalk((s) => s.sheet);
  useEffect(() => {
    keys.current.clear();
    if (!sheet) wake();
  }, [sheet, wake]);

  return { wake, playScene, keys, live, holds };
}
