// What the device says (screen size, touch, saved choices, the battery), read while rendering with
// useSyncExternalStore: the server and the first client render see null, and the real value follows at once with
// no effect. Saved choices are per device: they live in this browser's storage.
import { useCallback, useSyncExternalStore } from "react";

export function useMedia(query: string): boolean | null {
  const subscribe = useCallback(
    (on: () => void) => {
      const q = window.matchMedia(query);
      q.addEventListener("change", on);
      return () => q.removeEventListener("change", on);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => null);
}

// Written this visit: kept here too, so a choice lasts until the page closes when storage is blocked.
const memory = new Map<string, string>();
const watchers = new Map<string, Set<() => void>>();
const tell = (key: string) => watchers.get(key)?.forEach((f) => f());

export function readStored(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the value lasts until the page closes.
  }
  tell(key);
}

export function useStored(key: string): string | null {
  const subscribe = useCallback(
    (on: () => void) => {
      const set = watchers.get(key) ?? new Set();
      watchers.set(key, set.add(on));
      // Another tab changed it.
      const onStorage = (e: StorageEvent) => {
        if (e.key !== key && e.key !== null) return;
        memory.delete(key);
        on();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        set.delete(on);
        window.removeEventListener("storage", onStorage);
      };
    },
    [key],
  );
  return useSyncExternalStore(subscribe, () => readStored(key), () => null);
}

type BatteryManager = { charging: boolean; addEventListener: (t: string, f: () => void) => void };
let battery: { charging: boolean } | null = null;
let asked = false;
const batteryWatchers = new Set<() => void>();
function subscribeBattery(on: () => void) {
  batteryWatchers.add(on);
  if (!asked) {
    asked = true;
    // Safari and Firefox have no Battery API: the value stays null.
    void (navigator as Navigator & { getBattery?: () => Promise<BatteryManager> }).getBattery?.().then((b) => {
      const read = () => {
        battery = { charging: b.charging };
        batteryWatchers.forEach((f) => f());
      };
      read();
      b.addEventListener("chargingchange", read);
    });
  }
  return () => void batteryWatchers.delete(on);
}

export function useBattery(): { charging: boolean } | null {
  return useSyncExternalStore(subscribeBattery, () => battery, () => null);
}
