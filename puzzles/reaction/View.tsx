"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { mode: "simple" | "choice" | "gonogo"; boxes: number; trials: { delay: number; target: number; go: boolean }[] };
type Phase = "wait" | "go" | "early" | "gap";
type Result = { early: boolean; pick: number | null; ms: number | null };

const FIRST = { simple: "Click the moment the box turns green.", choice: "Click the box that turns green, as fast as you can.", gonogo: "Click when the box turns green. Do nothing when it turns red." };

export default function ReactionView({ question, busy, onSubmit }: ViewProps) {
  const { mode, boxes, trials } = question as Question;
  const [running, setRunning] = useState(false);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>("wait");
  const phaseRef = useRef<Phase>("wait");
  const results = useRef<Result[]>([]);
  const start = useRef(0);
  // The timer below submits with the latest onSubmit, kept after each render.
  const submitRef = useRef(onSubmit);
  useLayoutEffect(() => {
    submitRef.current = onSubmit;
  });

  const to = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  useEffect(() => {
    if (!running) return;
    const next = () => {
      if (i + 1 >= trials.length) submitRef.current({ trials: results.current });
      else {
        setI(i + 1);
        to("wait");
      }
    };
    let timer: ReturnType<typeof setTimeout>;
    if (phase === "wait") {
      timer = setTimeout(() => {
        start.current = performance.now();
        to("go");
      }, trials[i].delay);
    } else if (phase === "go") {
      timer = setTimeout(() => {
        results.current.push({ early: false, pick: null, ms: null });
        to("gap");
      }, 1500);
    } else timer = setTimeout(next, phase === "early" ? 1000 : 800);
    return () => clearTimeout(timer);
  }, [running, i, phase, trials]);

  // `at`: the press's own time stamp, on the same clock as performance.now().
  const press = (box: number, at: number) => {
    if (phaseRef.current === "wait") {
      results.current.push({ early: true, pick: box, ms: null });
      to("early");
    } else if (phaseRef.current === "go") {
      results.current.push({ early: false, pick: box, ms: Math.round(at - start.current) });
      to("gap");
    }
  };

  if (!running) {
    return (
      <div className="puzzle-form">
        <p className="puzzle-q">{FIRST[mode]}</p>
        <p className="muted">{trials.length} rounds. Wait for the change.</p>
        <div className="button-row">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setRunning(true)}>Start</button>
        </div>
      </div>
    );
  }
  const t = trials[i];
  return (
    <div className="puzzle-form">
      <div className={css["react-row"]}>
        {Array.from({ length: boxes }, (_, b) => {
          const live = phase === "wait" || phase === "go";
          const changed = phase === "go" && b === t.target;
          const cls = changed ? (t.go ? " go" : " stop") : "";
          return (
            <button key={b} type="button" className={`${css["react-box"]}${cls}`} onPointerDown={(e) => press(b, e.timeStamp)}>
              {!live ? "" : changed ? (t.go ? "Click!" : "Stop") : "Wait"}
            </button>
          );
        })}
      </div>
      <p className="muted">{phase === "early" ? "Too soon." : `Round ${i + 1} of ${trials.length}`}</p>
    </div>
  );
}
