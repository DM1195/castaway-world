"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AVATAR_COLORS, AVATAR_OPTIONS, lookOf, type AvatarChoice, type AvatarGroup } from "../../engine/avatar";
import { saveAvatarAction } from "./actions";
import CharacterPreview from "./walk/CharacterPreview";

// The avatar builder. None of the options is tied to gender, and no photo is ever asked for.
const GROUPS: { group: AvatarGroup; title: string; half: boolean }[] = [
  { group: "body", title: "Body shape", half: true },
  { group: "facialHair", title: "Facial hair", half: true },
  { group: "hair", title: "Hair or head covering", half: false },
];
const LATER: { group: AvatarGroup; title: string; half: boolean }[] = [
  { group: "outfit", title: "Outfit", half: true },
  { group: "accessory", title: "Accessory", half: false },
];
const COMPANIONS = [
  ["dog", "Dog"],
  ["cat", "Cat"],
  ["parrot", "Parrot"],
  ["turtle", "Sea turtle"],
] as const;

// "facialHair" -> "Facial hair", "none" -> "None".
function optionLabel(key: string): string {
  const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type AvatarDraft = { choice: AvatarChoice; companion: string };

// The preview and every option, the companion included. Setup's first step and /avatar both use it and save
// the draft with saveAvatarAction.
export function AvatarParts({ draft, onChange }: { draft: AvatarDraft; onChange: (d: AvatarDraft) => void }) {
  const { choice, companion } = draft;
  const set = (next: Partial<AvatarChoice>) => onChange({ ...draft, choice: { ...choice, ...next } });

  const options = ({ group, title, half }: { group: AvatarGroup; title: string; half: boolean }) => (
    <fieldset key={group} className={`avatar-group${half ? " half" : ""}`}>
      <legend className="label">{title}</legend>
      <div className="option-row">
        {AVATAR_OPTIONS[group].map((o) => (
          <button key={o} type="button" className={`btn btn-sm option ${choice[group] === o ? "btn-primary" : "btn-secondary"}`} aria-pressed={choice[group] === o} onClick={() => set({ [group]: o })}>
            {optionLabel(o)}
          </button>
        ))}
      </div>
    </fieldset>
  );

  const swatches = (title: string, list: string[], field: "skin" | "hairColor" | "outfitColor", half: boolean) => (
    <fieldset key={field} className={`avatar-group${half ? " half" : ""}`}>
      <legend className="label">{title}</legend>
      <div className="option-row">
        {list.map((c, i) => (
          <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`${title} ${i + 1}`} aria-pressed={choice[field] === i} onClick={() => set({ [field]: i })} />
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="avatar-grid">
      <CharacterPreview look={lookOf(choice)} className="avatar-stage" />
      <div className="avatar-groups">
        {swatches("Skin tone", AVATAR_COLORS.skin, "skin", false)}
        {GROUPS.map(options)}
        {swatches("Hair / scarf color", AVATAR_COLORS.hair, "hairColor", true)}
        {swatches("Outfit color", AVATAR_COLORS.outfit, "outfitColor", true)}
        {LATER.map(options)}
        <fieldset className="avatar-group">
          <legend className="label">Your companion</legend>
          <div className="option-row">
            {COMPANIONS.map(([type, label]) => (
              <button key={type} type="button" className={`btn btn-sm option ${companion === type ? "btn-primary" : "btn-secondary"}`} aria-pressed={companion === type} onClick={() => onChange({ ...draft, companion: type })}>
                {label}
              </button>
            ))}
          </div>
          <p className="muted">You find it on Day 4 and name it then.</p>
        </fieldset>
      </div>
    </div>
  );
}

// /avatar: the builder with Save and Back.
export default function AvatarBuilder({ initial }: { initial: AvatarDraft }) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="box">
      <AvatarParts draft={draft} onChange={setDraft} />
      <div className="button-row">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await saveAvatarAction(draft.choice, draft.companion);
              if (!res.ok) {
                setError(res.error);
                return;
              }
              router.push("/");
              router.refresh();
            })
          }
        >
          Save avatar
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => router.push("/")}>
          Back without saving
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
