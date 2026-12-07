"use client";

// Stars that come in: one flies per star (at most 6) from your feet to the top left over 800 ms, then a "+N stars"
// line shows for 2 seconds. With Reduce motion, the line only.
import { useEffect, useState } from "react";
import { useWalk } from "./store";

export default function StarsToast({ purse, reduceMotion }: { purse: number; reduceMotion: boolean }) {
  const [last, setLast] = useState(purse);
  const [flight, setFlight] = useState<{ gain: number; id: number } | null>(null);
  const [earned, setEarned] = useState<number | null>(null);
  if (purse !== last) {
    setLast(purse);
    if (purse > last) setFlight({ gain: purse - last, id: (flight?.id ?? 0) + 1 });
  }
  useEffect(() => {
    if (!flight) return;
    const show = setTimeout(() => setEarned(flight.gain), reduceMotion ? 0 : 900);
    const hide = setTimeout(
      () => {
        setEarned(null);
        setFlight(null);
      },
      reduceMotion ? 2000 : 2900,
    );
    return () => [show, hide].forEach(clearTimeout);
  }, [flight, reduceMotion]);
  const hidden = useWalk((s) => s.byStep || !!s.door || s.sheet || !!s.card || !!s.playing || !!s.cut || !!s.stepRun || s.photo);
  return (
    <>
      {flight && !reduceMotion && (
        <div className="star-flight" key={flight.id} aria-hidden>
          {Array.from({ length: Math.min(6, flight.gain) }, (_, i) => (
            <span key={i} className="star-fly" style={{ animationDelay: `${i * 60}ms` }}>
              <span className="star-fly-y" style={{ animationDelay: `${i * 60}ms` }} />
            </span>
          ))}
        </div>
      )}
      {earned !== null && !hidden && (
        <section className="walk-toast box" aria-live="polite">
          <p className="label">{`+${earned} ${earned === 1 ? "star" : "stars"}`}</p>
          <p className="muted">{`You have ${purse}. Spend them on the next step.`}</p>
        </section>
      )}
    </>
  );
}
