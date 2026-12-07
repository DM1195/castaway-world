import { MATERIALS, RARE_FINDS, started, STORES } from "../../engine/goods";
import type { StoryView } from "../../engine/progress";
import type { Good } from "../../engine/story/types";
import { amounts, GOOD_LABELS } from "./format";

// The island's goods: stores with their caps, materials, coins and rare finds. A good shows once its story day has
// come or once there is some of it.
export default function GoodsPanel({ story }: { story: StoryView }) {
  const shown = (g: Good) => started(g, story.day) || story.goods[g] > 0;
  const groups: { name: string; goods: Good[] }[] = [
    { name: "Stores", goods: STORES.filter(shown) },
    { name: "Materials", goods: MATERIALS.filter(shown) },
    { name: "Money", goods: (["coins"] as Good[]).filter(shown) },
    { name: "Rare finds", goods: RARE_FINDS.filter((g) => story.goods[g] > 0) },
  ].filter((g) => g.goods.length > 0 || (g.name === "Rare finds" && story.treats > 0));
  return (
    <section aria-label="Goods">
      <h2 className="box-title">Goods</h2>
      {story.stopped && <p className="short">A store is empty, so the settlers have stopped. Your next task fills it first.</p>}
      {groups.map((group) => (
        <div key={group.name}>
          <p className="goods-group">{group.name}</p>
          <dl className="goods-grid">
            {group.goods.map((g) => (
              <div key={g} className={`good${story.caps[g] !== undefined && story.goods[g] <= 0 ? " empty" : ""}`} data-good={g}>
                <dt>{GOOD_LABELS[g]}</dt>
                <dd>
                  {story.goods[g].toLocaleString("en-US")}
                  {story.caps[g] !== undefined && <small> / {story.caps[g]}</small>}
                </dd>
              </div>
            ))}
            {group.name === "Rare finds" && story.treats > 0 && (
              <div className="good">
                <dt>Companion treats</dt>
                <dd>{story.treats}</dd>
              </div>
            )}
          </dl>
          {group.name === "Stores" && story.use.length > 0 && <p className="muted">Tonight the colony uses {amounts(story.use)}.</p>}
        </div>
      ))}
    </section>
  );
}
