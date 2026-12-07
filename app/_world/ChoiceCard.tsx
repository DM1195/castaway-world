"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ChoiceState } from "../../engine/choices";
import { makeChoiceAction } from "./actions";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// The story's open choice: a name to type or a line to pick. The first answer counts.
export default function ChoiceCard({ choice }: { choice: ChoiceState }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const answer = (value: string) =>
    start(async () => {
      const res = await makeChoiceAction(choice.key, value);
      if (res.ok) {
        setError(null);
        router.refresh();
      } else setError(res.error);
    });
  return (
    <section className="box" aria-label="A choice">
      <h2 className="box-title">{capitalize(choice.prompt)}</h2>
      {choice.kind === "name" ? (
        <form className="choice-form"
          onSubmit={(e) => {
            e.preventDefault();
            answer(name);
          }}
        >
          <input className="input" aria-label={capitalize(choice.prompt)} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Name it
          </button>
        </form>
      ) : (
        <div className="choice-options">
          {choice.options.map((o) => (
            <button key={o} type="button" className="btn btn-secondary" disabled={busy} onClick={() => answer(o)}>
              {o}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
