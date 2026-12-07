"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

type Question = { n: number; letters: string[]; ms: number };

export default function NBackView({ question, busy, onSubmit }: ViewProps) {
  const { n, letters, ms } = question as Question;
  const length = letters.length;
  const [running, setRunning] = useState(false);
  const [i, setI] = useState(0);
  // The index of the letter last hidden: the letter showing is hidden once its time is nearly up.
  const [hidden, setHidden] = useState(-1);
  const visible = hidden !== i;
  const [pressed, setPressed] = useState<number[]>([]);
  const pressedRef = useRef<number[]>([]);
  // The timer below submits with the latest onSubmit, kept after each render.
  const submitRef = useRef(onSubmit);
  useLayoutEffect(() => {
    submitRef.current = onSubmit;
  });

  const press = (at: number) => {
    if (pressedRef.current.includes(at)) return;
    pressedRef.current = [...pressedRef.current, at];
    setPressed(pressedRef.current);
  };

  useEffect(() => {
    if (!running) return;
    const hide = setTimeout(() => setHidden(i), ms - 500);
    const next = setTimeout(() => {
      if (i + 1 >= length) submitRef.current({ pressed: [...pressedRef.current].sort((a, b) => a - b) });
      else setI(i + 1);
    }, ms);
    return () => {
      clearTimeout(hide);
      clearTimeout(next);
    };
  }, [running, i, ms, length]);

  useEffect(() => {
    if (!running) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      e.preventDefault();
      press(i);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running, i]);

  if (!running) {
    return (
      <div className="puzzle-form">
        <p className="puzzle-q">Press Match when a letter is the same as the one {n} back.</p>
        <p className="muted">{length} letters, one every {ms / 1000} seconds. Space works too.</p>
        <div className="button-row">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setRunning(true)}>Start</button>
        </div>
      </div>
    );
  }
  const done = pressed.includes(i);
  return (
    <div className="puzzle-form">
      <p className={css["big-letter"]}>{visible ? letters[i] : ""}</p>
      <p className="muted">Letter {i + 1} of {length}</p>
      <div className="button-row">
        <button type="button" className="btn btn-primary" disabled={done} onClick={() => press(i)}>{done ? "Matched" : "Match"}</button>
      </div>
    </div>
  );
}
