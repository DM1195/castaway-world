"use client";

// Side quests (00-game-rules.md "Side quests"): requests from people you have met, each holding a few of your open
// tasks, with a timer. Read where they are posted (a bottle on the sand, Elias's door, the tavern board) or from the
// one line on the left. Only open requests show: one let go or missed is gone, and its slot refills tomorrow.
import { useState } from "react";
import { giverLabel, PLACE_TITLES } from "../../engine/life";
import type { QuestView, StoryView } from "../../engine/progress";
import { deliverContractAction, dropQuestAction } from "./actions";
import { amounts } from "./format";
import { CloseX } from "./Icon";
import { useAct } from "./IslandLife";

function rewardLine(q: QuestView): string | null {
  const parts = [
    ...(q.reward.goods.length > 0 ? [amounts(q.reward.goods)] : []),
    ...(q.reward.rare ? ["a rare find"] : []),
    ...(q.reward.chest ? ["a chest"] : []),
    ...(q.reward.level ? [`${q.reward.level} level progress`] : []),
  ];
  return parts.length > 0 ? `Reward: ${parts.join(", ")}` : null;
}

const ECHO = (
  <svg width="14" height="10" viewBox="0 0 14 10" role="img" aria-label="Echo">
    <path d="M0 6 Q 3.5 1 7 6 T 14 6" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export const openRequests = (story: StoryView) => story.quests.filter((q) => q.state === "open");

export default function SideQuests({ story, onClose }: { story: StoryView; onClose: () => void }) {
  const { busy, act, alert } = useAct();
  const [letting, setLetting] = useState<string | null>(null);
  const open = openRequests(story);
  return (
    <section className="walk-card requests box" aria-label="Side quests">
      <CloseX onClose={onClose} />
      <p className="label">{PLACE_TITLES[story.questPlace!]}</p>
      {open.length === 0 ? (
        <p className="muted">No requests right now. They come from your open tasks.</p>
      ) : (
        <ul className="rows">
          {open.map((q) => {
            const reward = rewardLine(q);
            return (
              <li key={q.id} className="quest">
                <p>
                  <strong>{giverLabel(q.giver)}</strong>
                  {q.kind === "flash" && <span className="tag tag-sm">Flash</span>}
                  {q.kind === "golden" && <span className="tag tag-sm">Golden</span>}
                  {q.kind === "chain" && q.chain && <span className="tag tag-sm">{`Chain ${q.chain.part} of 3`}</span>}
                  {q.kind === "echo" && (
                    <>
                      {" "}
                      {ECHO}
                      <span className="tag tag-sm">Echo</span>
                    </>
                  )}
                </p>
                <p>{q.text}</p>
                {q.tasks.map((t) => (
                  <p key={`${t.source}:${t.taskId}`}>
                    <span className="muted">{t.done ? "Done" : "To do"}</span> {t.title}
                  </p>
                ))}
                {q.deliver && (
                  <p>
                    {`Deliver ${amounts([q.deliver])} for ${q.coins} coins.`}{" "}
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(() => deliverContractAction(q.id))}>
                      Deliver
                    </button>
                  </p>
                )}
                {reward && <p className="muted">{reward}</p>}
                <p className="muted">{q.hoursLeft <= 1 ? "Under an hour left." : `${q.hoursLeft} hours left.`}</p>
                {letting === q.id ? (
                  <p>
                    <span className="muted">Let it go? A new one comes tomorrow.</span>{" "}
                    <button type="button" className="link-btn danger" disabled={busy} onClick={() => act(() => dropQuestAction(q.id), () => setLetting(null))}>
                      Let it go
                    </button>{" "}
                    <button type="button" className="link-btn" onClick={() => setLetting(null)}>
                      Keep it
                    </button>
                  </p>
                ) : (
                  <p>
                    <button type="button" className="link-btn" onClick={() => setLetting(q.id)}>
                      Let it go
                    </button>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {alert}
    </section>
  );
}
