"use client";

import { useRouter } from "next/navigation";
import { createElement, lazy, Suspense, useEffect, useState, useTransition, type ComponentType } from "react";
import type { Card, PuzzlesView, Result as PuzzleResult, Served } from "../../engine/puzzles";
import type { PublicSolve } from "../../engine/solve";
import type { ResultProps, ViewProps } from "../../puzzles/_engine/kit";
import { hintPuzzleAction, nextPickAction, startPuzzleAction, submitAnswerAction, type Result } from "./actions";
import HowItWorks from "./HowItWorks";
import LessonRun from "./LessonRun";
import SolveIt from "./SolveIt";

// Each type's answer form and result view live in its own folder, so a new type needs no change here.
const views = new Map<string, ComponentType<ViewProps>>();
function viewFor(type: string): ComponentType<ViewProps> {
  let v = views.get(type);
  if (!v) {
    v = lazy(() => import(`../../puzzles/${type}/View.tsx`));
    views.set(type, v);
  }
  return v;
}
const results = new Map<string, ComponentType<ResultProps>>();
function resultFor(type: string): ComponentType<ResultProps> {
  let v = results.get(type);
  if (!v) {
    v = lazy(() => import(`../../puzzles/${type}/Result.tsx`));
    results.set(type, v);
  }
  return v;
}
// A type's answer form and result view. The same component every render for a type (made once, kept above).
function TypeView({ type, ...props }: ViewProps & { type: string }) {
  return createElement(viewFor(type), props);
}
function TypeResult({ type, ...props }: ResultProps & { type: string }) {
  return createElement(resultFor(type), props);
}

const DAILY_MINUTES = 15;

// Free play, as much as you like. The first 15 minutes of a day give 2 stars, like a medium task.
export default function Puzzles({ view, solve }: { view: PuzzlesView; solve: PublicSolve | null }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [served, setServed] = useState<Served | null>(null);
  const [result, setResult] = useState<PuzzleResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  // The card whose "how it works" is open, and what Start does after it. Cards seen this page session.
  const [how, setHow] = useState<{ card: Card; then: (() => void) | null } | null>(null);
  const [themesOf, setThemesOf] = useState<Card | null>(null);
  // A stuck card's lesson, open before its next puzzle.
  const [lessonOf, setLessonOf] = useState<Card | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());

  const cards = view.areas.flatMap((a) => a.cards);

  const call = async <T,>(work: () => Promise<Result<T>>): Promise<T | null> => {
    setError(null);
    const res = await work();
    if (res.ok) return res.value;
    setError(res.error);
    return null;
  };

  const launch = async (type: string, topic?: string) => {
    const s = await call(() => startPuzzleAction(type, topic));
    if (!s) return;
    setServed(s);
    setResult(null);
    setCopied(false);
    setHints([]);
  };

  // `type` null picks by the area weights. A type never tried shows its "how it works" first.
  const begin = (type: string | null, topic?: string) =>
    start(async () => {
      const name = type ?? (await call(() => nextPickAction()));
      if (!name) return;
      const card = cards.find((c) => c.name === name);
      if (card?.lesson && topic === undefined) {
        setLessonOf(card);
        return;
      }
      if (card && !card.tried && !seen.has(name)) {
        setSeen(new Set([...seen, name]));
        setHow({ card, then: () => start(() => launch(name, topic)) });
        return;
      }
      await launch(name, topic);
    });

  const submit = (answer: unknown) =>
    served &&
    start(async () => {
      const r = await call(() => submitAnswerAction(served.attemptId, answer));
      if (!r) return;
      setResult(r);
      router.refresh();
    });

  const hint = (partial: unknown) =>
    served &&
    start(async () => {
      const h = await call(() => hintPuzzleAction(served.attemptId, partial));
      if (h) setHints((prev) => [...prev, h.text]);
    });

  const minutes = Math.floor(view.daily.seconds / 60);

  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {served && <Puzzle served={served} result={result} busy={busy} copied={copied} hints={hints} onSubmit={submit} onHint={served.canHint ? hint : null} onCopy={(text) => navigator.clipboard.writeText(text).then(() => setCopied(true))} onNext={() => begin(null)} onClose={() => setServed(null)} />}

      {!served && how && (
        <HowItWorks
          type={how.card.name}
          title={how.card.title}
          how={how.card.how}
          onClose={() => setHow(null)}
          startLabel={how.then ? "Start the puzzle" : null}
          onStart={
            how.then
              ? () => {
                  const go = how.then!;
                  setHow(null);
                  go();
                }
              : null
          }
        />
      )}

      {!served && !how && lessonOf?.lesson && (
        <LessonRun
          type={lessonOf.name}
          title={lessonOf.title}
          lesson={lessonOf.lesson}
          onDone={() => {
            const name = lessonOf.name;
            setLessonOf(null);
            router.refresh();
            start(() => launch(name));
          }}
        />
      )}

      {!served && !how && !lessonOf && themesOf && (
        <section className="box" aria-label={`${themesOf.title} themes`}>
          <h2 className="box-title">{themesOf.title}: practice a theme</h2>
          <ul className="rows">
            {themesOf.themes.map((l) => (
              <li key={l.topic} className="quest">
                <strong>{l.title}</strong>
                <span>{l.text}</span>
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => { setThemesOf(null); begin(themesOf.name, l.topic); }}>
                  Practice
                </button>
              </li>
            ))}
          </ul>
          <div className="button-row">
            <button type="button" className="btn btn-secondary" onClick={() => setThemesOf(null)}>
              Close
            </button>
          </div>
        </section>
      )}

      {!served && !how && !lessonOf && !themesOf && (
        <>
          {view.areas.length === 0 ? (
            <section className="box">
              <p className="muted">Every puzzle type is off. Turn some on in setup, step 7.</p>
            </section>
          ) : (
            <>
              <section className="box">
                <h2 className="box-title">15 minutes of puzzles</h2>
                <p>{`${minutes} of ${DAILY_MINUTES} minutes`}</p>
                <div className="daily-bar">
                  <span style={{ width: `${Math.min(100, view.daily.seconds / 9)}%` }} />
                </div>
                {view.daily.done && <p className="muted">Done for today: 2 stars.</p>}
                <div className="button-row">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => begin(null)}>
                    {view.daily.done ? "Play more" : view.daily.seconds === 0 ? "Start" : "Keep going"}
                  </button>
                </div>
              </section>
              {solve && <SolveIt solve={solve} />}
              {view.areas.map((a) => (
                <section key={a.area} className="puzzle-area">
                  <h2 className="label">{a.area}</h2>
                  <div className="puzzle-grid">
                    {a.cards.map((c) => (
                      <section key={c.name} className="box puzzle-card">
                        <div className="puzzle-head">
                          <h3 className="box-title">{c.title}</h3>
                          {c.fromWork && <span className="tag">From your work</span>}
                        </div>
                        <p className="muted">{c.description}</p>
                        {c.lesson && <p>You missed the last few. A short lesson first.</p>}
                        <div className="puzzle-foot">
                          <span>{c.headline ? <strong>{c.headline}</strong> : <span className="muted">Not tried yet</span>}</span>
                          <span className="muted">{c.skill}</span>
                        </div>
                        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => begin(c.name)}>
                          {c.lesson ? "Start the lesson" : "Start"}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => setHow({ card: c, then: null })}>
                          How it works
                        </button>
                        {c.themes.length > 0 && (
                          <button type="button" className="btn btn-secondary" onClick={() => setThemesOf(c)}>
                            Practice a theme
                          </button>
                        )}
                      </section>
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}

function Puzzle(p: { served: Served; result: PuzzleResult | null; busy: boolean; copied: boolean; hints: string[]; onSubmit: (a: unknown) => void; onHint: ((partial: unknown) => void) | null; onCopy: (text: string) => void; onNext: () => void; onClose: () => void }) {
  const [secondsLeft, setSecondsLeft] = useState(p.served.seconds);
  useEffect(() => {
    if (p.result) return;
    const started = Date.now();
    const timer = setInterval(() => setSecondsLeft(Math.max(0, p.served.seconds - Math.round((Date.now() - started) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [p.served, p.result]);
  const card = p.result?.card;
  return (
    <section className="box puzzle-now puzzle-run" aria-live="polite">
      <div className="puzzle-bar">
        <h2 className="puzzle-bar-title">{p.served.title}</h2>
        {!p.result && (
          <span className="puzzle-clock" aria-label="Time left">
            {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
          </span>
        )}
        <button type="button" className="btn btn-secondary btn-sm" onClick={p.onClose}>
          {p.result ? "Close" : "Quit"}
        </button>
      </div>
      <p className="muted">
        Level {p.served.difficulty} · {p.served.area}
        {p.served.fromWork && " · From your work"}
      </p>
      {p.result && card ? (
        <>
          <p className="puzzle-verdict">
            {p.result.verdict} · score {Math.round(p.result.score * 100)}
          </p>
          <p>Your answer: {card.yours}</p>
          <p>Right answer: {card.right}</p>
          <ul className="clue-list">
            {card.why.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {card.show !== undefined && (
            <Suspense fallback={<p className="muted">Loading the result.</p>}>
              <TypeResult type={p.served.type} show={card.show} />
            </Suspense>
          )}
          <div className="button-row">
            {p.result.copy && (
              <button type="button" className="btn btn-secondary" onClick={() => p.onCopy(p.result!.copy!.text)}>
                {p.copied ? "Copied" : p.result.copy.label}
              </button>
            )}
            <button type="button" className="btn btn-primary" disabled={p.busy} onClick={p.onNext}>
              Next puzzle
            </button>
            <button type="button" className="btn btn-secondary" onClick={p.onClose}>
              Back to puzzles
            </button>
          </div>
          {card.source && (
            <p className="puzzle-source muted">
              Source:{" "}
              <a href={card.source.url} target="_blank" rel="noreferrer">
                {card.source.label}
              </a>
            </p>
          )}
        </>
      ) : (
        <>
          {p.served.theme && (
            <div className="puzzle-quote">
              <strong>{p.served.theme.title}</strong>
              <p>{p.served.theme.text}</p>
            </div>
          )}
          <Suspense fallback={<p className="muted">Loading the puzzle.</p>}>
            <TypeView type={p.served.type} question={p.served.question} busy={p.busy} onSubmit={p.onSubmit} onHint={p.onHint} hints={p.hints} />
          </Suspense>
        </>
      )}
    </section>
  );
}
