"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteWorldAction } from "./actions";

// Delete everything, behind a typed phrase. The app keeps working with an empty world afterwards.
export default function DeleteWorld({ phrase, after }: { phrase: string; after: string }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim().toLowerCase() === phrase;
  return (
    <section className="box danger-box">
      <h2 className="box-title">Delete everything</h2>
      <p className="muted">
        Removes every event, task, purchase, quest, project and setting. This cannot be undone. Export first if you want a copy. Type <strong>{phrase}</strong> to confirm.
      </p>
      <form
        className="task-edit"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await deleteWorldAction(typed);
            if (!res.ok) {
              setError(res.error);
              return;
            }
            router.push(after);
            router.refresh();
          });
        }}
      >
        <input className="input" aria-label="Confirmation" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={phrase} autoComplete="off" />
        <button type="submit" className="btn btn-danger" disabled={!ready || busy}>
          Delete everything
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
