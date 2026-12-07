"use client";

// Island life in World (docs/story/09-island-life.md): the island panel (workshop, building, market day and the
// festival), a settler's box, the tide line and a trade island's box. Every action is one event World writes.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Spot } from "../../engine/deals";
import { craftEffect, started } from "../../engine/goods";
import { BUILDS, lotOf, priceOf, SELL_GOODS, type TradePlace } from "../../engine/life";
import type { StoryView } from "../../engine/progress";
import { STORY, tuning, unlockDay } from "../../engine/story";
import type { Good } from "../../engine/story/types";
import { beachcombAction, buildAction, buyFloatingAction, craftAction, festivalAction, moveSettlerAction, sellAction, type Result } from "./actions";
import { amounts, dateLabel, GOOD_LABELS } from "./format";
import { CloseX } from "./Icon";

const WORKSHOP = unlockDay("workshop") as number;
const MARKET_DAY = unlockDay("marketDay") as number;

// One action at a time: on success the page refreshes, a refusal shows as an alert. Side quests and Solve it
// yourself use it too.
export function useAct() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const act = (run: () => Promise<Result>, then?: () => void) =>
    start(async () => {
      const res = await run();
      if (res.ok) {
        setError(null);
        then?.();
        router.refresh();
      } else setError(res.error);
    });
  const alert = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );
  return { busy, act, alert };
}

// Goods to sell at `where`: what can be spared above tonight's use, at this week's price.
function SellRows({ story, where, goods }: { story: StoryView; where: string; goods: Good[] }) {
  const { busy, act, alert } = useAct();
  return (
    <>
      <ul className="rows">
        {goods.map((good) => {
          const lot = lotOf(good);
          const spare = story.goods[good] - (story.use.find((u) => u.good === good)?.amount ?? 0);
          const price = priceOf(good, story.market.week);
          const all = Math.floor(spare / lot) * lot;
          return (
            <li key={good}>
              <span>
                {GOOD_LABELS[good]} <span className="muted">{`${Math.max(0, spare)} spare · ${price} coins for ${lot}`}</span>
              </span>
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy || spare < lot} onClick={() => act(() => sellAction(where, good, lot))}>
                {`Sell ${lot}`}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy || spare < lot} onClick={() => act(() => sellAction(where, good, all))}>
                Sell all
              </button>
            </li>
          );
        })}
      </ul>
      {alert}
    </>
  );
}

type Section = "Make" | "Build" | "Market" | "Festival";

export function IslandPanel({ story, atHome, spot, labels, onFestival, onClose }: { story: StoryView; atHome: boolean; spot: () => Spot | null; labels: Record<string, string>; onFestival: () => void; onClose: () => void }) {
  const open: Section[] = [
    ...(story.day >= WORKSHOP ? (["Make", "Build"] as const) : []),
    ...(story.day >= MARKET_DAY ? (["Market"] as const) : []),
    ...(story.festival.last !== null ? (["Festival"] as const) : []),
  ];
  const [chosen, setChosen] = useState<Section | null>(null);
  const section = chosen && open.includes(chosen) ? chosen : (open[0] ?? null);
  const { busy, act, alert } = useAct();
  const selling = SELL_GOODS.filter((g) => started(g, story.day));
  const { market, haul } = story;
  return (
    <section className="walk-settings box" aria-label="Workshop">
      <CloseX onClose={onClose} />
      <h2 className="box-title">Workshop</h2>
      <div className="walk-options" role="group" aria-label="Workshop sections">
        {open.map((s) => (
          <button key={s} type="button" className={`btn ${s === section ? "btn-primary" : "btn-secondary"} btn-sm`} aria-pressed={s === section} onClick={() => setChosen(s)}>
            {s}
          </button>
        ))}
      </div>

      {section === "Make" && (
        <ul className="rows">
          {STORY.crafting.map((c) => {
            const made = Object.keys(craftEffect(c.effect)).length > 0 && story.crafted.includes(c.item);
            return (
              <li key={c.item}>
                <span>
                  {c.item} <span className="muted">{`${amounts(c.cost.all)}${c.cost.or ? ` (or ${amounts(c.cost.or)})` : ""} · ${c.effect}`}</span>
                </span>
                {made ? (
                  <span className="muted">Made</span>
                ) : (
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(() => craftAction(c.item))}>
                    Make
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {section === "Build" &&
        (!atHome ? (
          <p className="muted">Build on your home island: walk to the spot, then build.</p>
        ) : (
          <>
            <p className="muted">It is built where you stand, facing the way you face, and stays for good.</p>
            <ul className="rows">
              {BUILDS.filter((b) => story.day >= b.from).map((b) => (
                <li key={b.key}>
                  <span>
                    {b.label} <span className="muted">{amounts(b.cost)}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy}
                    onClick={() => {
                      const s = spot();
                      if (s) act(() => buildAction(b.key, s.x, s.z, s.turn));
                    }}
                  >
                    Build here
                  </button>
                </li>
              ))}
            </ul>
          </>
        ))}

      {section === "Market" &&
        (!market.open ? (
          <>
            <p className="muted">{`Market day is Sunday${story.day < MARKET_DAY ? `, from Day ${MARKET_DAY}` : ""}.`}</p>
            <p className="muted">This week&apos;s prices for 5: {selling.map((g) => `${GOOD_LABELS[g]} ${market.prices[g]}`).join(", ")}</p>
          </>
        ) : (
          <>
            <p className="muted">{`Market day ${market.square ? "in the square" : "on the beach"}.`}</p>
            <SellRows story={story} where="market" goods={[...selling]} />
            <h3 className="box-title">This week&apos;s haul</h3>
            {haul && haul.settlers.length + haul.projects.length + haul.habits.length > 0 ? (
              <ul className="rows">
                {haul.settlers.length > 0 && <li className="label">By settler</li>}
                {haul.settlers.map((s) => (
                  <li key={`s${s.name}`}>{`${s.name}: ${amounts(s.goods)}`}</li>
                ))}
                {haul.projects.length > 0 && <li className="label">By project</li>}
                {haul.projects.map((p) => (
                  <li key={`p${p.project}`}>{`${labels[p.project] ?? p.project}: ${amounts(p.goods)}`}</li>
                ))}
                {haul.habits.length > 0 && <li>{`Habits: ${amounts(haul.habits)}`}</li>}
              </ul>
            ) : (
              <p className="muted">Nothing made this week yet.</p>
            )}
          </>
        ))}

      {section === "Festival" &&
        (story.festival.open ? (
          <>
            <p className="muted">{`Costs ${amounts(tuning().festival.cost.all)}. Every settler gets a level bonus on their next side quest, and a chest opens.`}</p>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act(() => festivalAction(), onFestival)}>
              Hold a festival
            </button>
          </>
        ) : (
          <p className="muted">{`The next festival is from ${dateLabel(story.festival.next!)}.`}</p>
        ))}
      {alert}
    </section>
  );
}

export function SettlerBox({ name, job, onClose }: { name: string; job: string | null; onClose: () => void }) {
  const { busy, act, alert } = useAct();
  return (
    <section className="box" aria-label={name}>
      <CloseX onClose={onClose} />
      <h2 className="box-title">{name}</h2>
      <p className="muted">{`Today: ${job ?? "no job"}.`}</p>
      <div className="choice-options">
        {STORY.jobs.map((j) => (
          <button key={j.job} type="button" className={`btn ${j.job === job ? "btn-primary" : "btn-secondary"} btn-sm`} aria-pressed={j.job === job} disabled={busy} onClick={() => act(() => moveSettlerAction(name, j.job))}>
            {j.job}
          </button>
        ))}
      </div>
      <p className="muted">A move holds for today. Tomorrow they pick again.</p>
      {alert}
    </section>
  );
}

export function TideLine({ comb }: { comb: NonNullable<StoryView["beachcomb"]> }) {
  const { busy, act, alert } = useAct();
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <section className="box" aria-label="The tide line">
      <h2 className="box-title">The tide line</h2>
      <p className="muted">Something washed up. Pick one.</p>
      <div className="choice-options">
        {comb.options.map((o) => (
          <button key={o.pick} type="button" className="btn btn-secondary" disabled={busy || picked !== null} onClick={() => act(() => beachcombAction(o.pick), () => setPicked(o.label))}>
            {o.label}
          </button>
        ))}
      </div>
      {picked && <p className="muted">{`You picked up ${picked.toLowerCase()}.`}</p>}
      {alert}
    </section>
  );
}

export function TradeBox({ story, place }: { story: StoryView; place: TradePlace }) {
  const { busy, act, alert } = useAct();
  return (
    <>
      <p className="muted">{`Buys: ${place.buys}.`}</p>
      <p className="muted">{`Sells: ${place.sells}.`}</p>
      {story.day < place.opens ? (
        <p className="muted">{`Trades from Day ${place.opens}.`}</p>
      ) : place.sundays && !story.market.sunday ? (
        <p className="muted">Here on Sundays only.</p>
      ) : (
        <>
          <SellRows story={story} where={place.id} goods={place.goods} />
          {place.id === "floating-market" && (
            <ul className="rows">
              {story.market.floating.map((f) => (
                <li key={f.index}>
                  <span>
                    {GOOD_LABELS[f.good]} <span className="muted">{`${f.price} coins`}</span>
                  </span>
                  {f.bought ? (
                    <span className="muted">Bought</span>
                  ) : (
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(() => buyFloatingAction(f.index))}>
                      Buy
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {alert}
        </>
      )}
    </>
  );
}
