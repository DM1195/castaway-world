// Sound is made in code with Web Audio (no audio files): the island's ambient sound (walk/ambient.ts) plays through
// the context made here. Browsers allow sound only after the first tap, so nothing plays until then. Sound is on by
// default; one mute button turns it off and the choice is remembered on this device.

import { readStored, writeStored } from "./walk/device";

export const MUTE_KEY = "sw-muted";
let ctx: AudioContext | null = null;

export function isMuted(): boolean {
  return readStored(MUTE_KEY) === "1";
}

export function setMuted(muted: boolean): void {
  writeStored(MUTE_KEY, muted ? "1" : "0");
}

// Call from a tap or click. Creates the audio context the first time, as browsers require.
export function unlockAudio(): void {
  if (typeof AudioContext === "undefined") return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
}

// The shared audio context, once a tap has created it. The walkable island's ambient sound plays through it.
export function audioContext(): AudioContext | null {
  return ctx;
}
