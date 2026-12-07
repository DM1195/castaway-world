import { afterEach, describe, expect, test, vi } from "vitest";
import { fade, useWalk } from "../app/_world/walk/store";

describe("store", () => {
  afterEach(() => vi.useRealTimers());

  test("a second fade while one runs is refused", () => {
    vi.useFakeTimers();
    const a = vi.fn();
    const b = vi.fn();
    useWalk.setState({ faded: true });
    expect(fade(450, a)).toBe(true);
    expect(fade(450, b)).toBe(false);
    expect(useWalk.getState().faded).toBe(false);
    vi.advanceTimersByTime(449);
    expect(a).not.toHaveBeenCalled();
    expect(useWalk.getState().faded).toBe(false);
    vi.advanceTimersByTime(1);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
    expect(useWalk.getState().fading).toBe(false);
  });

  test("the store starts with the island not loaded", () => {
    const s = useWalk.getInitialState();
    expect(s.actions).toBeNull();
    expect(s.faded).toBe(false);
    expect(s.at).toBe("home");
  });
});
