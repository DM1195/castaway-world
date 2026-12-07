"use client";

import { plain, type ResultProps } from "../_engine/kit";

type Show = { guess: number; answer: number; unit: string };

// The guess against the answer on a log scale from a third of the answer to three times it. Dark green: within 10%.
// Light green: within 1.5x.
export default function FermiResult({ show }: ResultProps) {
  const { guess, answer, unit } = show as Show;
  const low = Math.log(answer / 3);
  const span = Math.log(answer * 3) - low;
  const at = (x: number) => Math.min(1, Math.max(0, (Math.log(x) - low) / span)) * 100;
  const off = guess < answer / 3 || guess > answer * 3;
  return (
    <div>
      <svg className="curve" viewBox="0 0 100 20" role="img" aria-label={`You guessed ${plain(guess)} ${unit}. The answer is ${plain(answer)} ${unit}.`}>
        <rect x={0} y={6} width={100} height={8} fill="var(--color-cream-dark)" />
        <rect x={at(answer / 1.5)} y={6} width={at(answer * 1.5) - at(answer / 1.5)} height={8} fill="var(--color-green)" opacity={0.4} />
        <rect x={at(answer / 1.1)} y={6} width={at(answer * 1.1) - at(answer / 1.1)} height={8} fill="var(--color-green)" />
        <line x1={50} x2={50} y1={2} y2={18} stroke="var(--color-navy)" strokeWidth={1} />
        <line x1={at(guess)} x2={at(guess)} y1={2} y2={18} stroke="var(--color-red)" strokeWidth={1} />
      </svg>
      <p>
        <strong>Answer</strong> {plain(answer)} {unit}
      </p>
      <p>
        <strong>You</strong> {plain(guess)} {unit}
        {off ? " (off the scale)" : ""}
      </p>
    </div>
  );
}
