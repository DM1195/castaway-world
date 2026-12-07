"use client";

// The coming-back card (00-game-rules.md "Re-engagement"): after 2 or more real days away, the next beat as a
// cliffhanger, 3 quick tasks to come back with, the "while you were away" find, and the open choice.
import type { ComingBack as ComingBackView } from "../../engine/away";
import type { Find } from "../../engine/rewards";
import { logHabitAction } from "./actions";
import { amounts } from "./format";
import { CloseX } from "./Icon";
import { useAct } from "./IslandLife";

export type { ComingBackView };

function findLine(find: Find, companion: string | null): string {
  if ("treat" in find) return `A treat for ${companion ?? "your companion"}.`;
  return `${amounts([find])}.`;
}

const KIND_LABELS = { work: "Work", body: "Body", mind: "Mind" } as const;

export default function ComingBack({ away, companion, onClose }: { away: ComingBackView; companion: string | null; onClose: () => void }) {
  const { busy, act, alert } = useAct();
  return (
    <section className="box coming-back" aria-label="While you were away">
      <CloseX onClose={onClose} />
      <p className="label">{`While you were away · ${away.gap} days`}</p>
      <p>{away.cliffhanger}</p>
      <p>
        <span className="muted">You found:</span> {findLine(away.find, companion)}
      </p>
      <p className="muted">Come back with one of these:</p>
      <ul className="rows">
        {away.quick.map((q) => (
          <li key={q.kind}>
            <span className="muted">{KIND_LABELS[q.kind]}</span> {q.title}{" "}
            {q.habitId ? (
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(() => logHabitAction(q.habitId!))}>
                Log it
              </button>
            ) : (
              q.href && (
                <a className="btn btn-secondary btn-sm" href={q.href}>
                  Open
                </a>
              )
            )}
          </li>
        ))}
      </ul>
      {away.choice && (
        <p>
          <span className="muted">Before you go:</span> {away.choice}
        </p>
      )}
      {alert}
    </section>
  );
}
