// A stable function that always runs the latest version of `fn`: for effects and timers that must see this render's
// values without starting again when they change. (React 19.2's useEffectEvent does the same, but Next 15.3 ships an
// earlier React for the app router.) The latest version is kept after each render, never during it.
import { useCallback, useLayoutEffect, useRef } from "react";

export function useLatest<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...a: A) => ref.current(...a), []);
}
