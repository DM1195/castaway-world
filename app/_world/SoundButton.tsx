"use client";

import { MUTE_KEY, setMuted, unlockAudio } from "./feel";
import { useStored } from "./walk/device";

// The one mute button. Sound is on by default.
export default function SoundButton() {
  const muted = useStored(MUTE_KEY) === "1";
  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      aria-pressed={!muted}
      onClick={() => {
        setMuted(!muted);
        unlockAudio();
      }}
    >
      {muted ? "Sound off" : "Sound on"}
    </button>
  );
}
