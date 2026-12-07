"use client";

import { useState } from "react";
import type { ViewProps } from "../_engine/kit";
import css from "./styles.module.css";

type OrderQuestion = { kind: "order"; people: string[]; clues: string[] };
type RiverQuestion = { kind: "river"; items: string[]; capacity: number; conflicts: [number, number][]; rules: string[] };

function OrderView({ q, busy, onSubmit }: { q: OrderQuestion; busy: boolean; onSubmit: (answer: unknown) => void }) {
  const [order, setOrder] = useState<number[]>(q.people.map((_, i) => i));
  const swap = (i: number, j: number) => setOrder((o) => o.map((p, at) => (at === i ? o[j] : at === j ? o[i] : p)));
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); onSubmit({ order }); }}>
      <p className="puzzle-q">Put everyone in line, first to last.</p>
      <ol className="clue-list">
        {q.clues.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <ol className={css["order-list"]}>
        {order.map((person, i) => (
          <li key={person} className={css["order-item"]}>
            <span>{q.people[person]}</span>
            <button type="button" className="btn btn-secondary btn-sm" disabled={i === 0} onClick={() => swap(i, i - 1)}>Up</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={i === order.length - 1} onClick={() => swap(i, i + 1)}>Down</button>
          </li>
        ))}
      </ol>
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy}>Check</button>
      </div>
    </form>
  );
}

function RiverView({ q, busy, onSubmit }: { q: RiverQuestion; busy: boolean; onSubmit: (answer: unknown) => void }) {
  const k = q.items.length;
  const [trips, setTrips] = useState<number[][]>([]);
  const [ticked, setTicked] = useState<number[]>([]);
  const [note, setNote] = useState<string | null>(null);
  // Replay the trips: which items are on the far bank, and which bank you are on.
  let far: number[] = [];
  let side = 0;
  for (const trip of trips) {
    far = side === 0 ? [...far, ...trip] : far.filter((i) => !trip.includes(i));
    side = 1 - side;
  }
  const near = Array.from({ length: k }, (_, i) => i).filter((i) => !far.includes(i));
  const done = near.length === 0 && side === 1;
  const toggle = (i: number) => setTicked((t) => (t.includes(i) ? t.filter((x) => x !== i) : t.length < q.capacity ? [...t, i] : t));
  const cross = () => {
    const here = side === 0 ? near : far;
    const left = here.filter((i) => !ticked.includes(i));
    const bad = q.conflicts.find(([a, b]) => left.includes(a) && left.includes(b));
    if (bad) {
      setNote(`You cannot leave the ${q.items[bad[0]]} with the ${q.items[bad[1]]}.`);
      return;
    }
    setNote(null);
    setTrips((t) => [...t, [...ticked].sort((a, b) => a - b)]);
    setTicked([]);
  };
  const bank = (list: number[], mine: boolean) => (
    <>
      {mine && <span>You</span>}
      {list.map((i) => (
        <label key={i}>
          {mine && <input type="checkbox" checked={ticked.includes(i)} onChange={() => toggle(i)} />} {q.items[i]}
        </label>
      ))}
    </>
  );
  return (
    <form className="puzzle-form" onSubmit={(e) => { e.preventDefault(); if (done) onSubmit({ trips }); }}>
      <p className="puzzle-q">Get everything to the far bank.</p>
      <ul className="clue-list">
        {q.rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <div className={css["river"]}>
        <div className={css["river-bank"]}>
          <strong>Near bank</strong>
          {bank(near, side === 0)}
        </div>
        <div className={css["river-water"]}>
          <span>Boat</span>
          <span>{side === 0 ? ">" : "<"}</span>
        </div>
        <div className={css["river-bank"]}>
          <strong>Far bank</strong>
          {bank(far, side === 1)}
        </div>
      </div>
      {note && <p className="muted">{note}</p>}
      <div className="button-row">
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={cross}>Cross</button>
        <button type="button" className="btn btn-secondary" disabled={busy || trips.length === 0} onClick={() => { setTrips((t) => t.slice(0, -1)); setTicked([]); setNote(null); }}>Undo</button>
        <button type="button" className="btn btn-secondary" disabled={busy || trips.length === 0} onClick={() => { setTrips([]); setTicked([]); setNote(null); }}>Start over</button>
        <span>Trips: {trips.length}</span>
        <button type="submit" className="btn btn-primary" disabled={busy || !done}>Done</button>
      </div>
    </form>
  );
}

export default function SequencingView({ question, busy, onSubmit }: ViewProps) {
  const q = question as OrderQuestion | RiverQuestion;
  return q.kind === "order" ? <OrderView q={q} busy={busy} onSubmit={onSubmit} /> : <RiverView q={q} busy={busy} onSubmit={onSubmit} />;
}
