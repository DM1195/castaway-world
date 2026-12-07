import { puzzlesView } from "../../../engine/puzzles";
import { publicSolve, solveFor } from "../../../engine/solve";
import Puzzles from "../../_world/Puzzles";
import { requireOwner } from "../../_lib/owner";
import { worldNow } from "../../_lib/world-now";

export const dynamic = "force-dynamic";

export default async function PuzzlesPage() {
  await requireOwner("/puzzles");
  const { db, world } = await worldNow();
  const story = world.story;
  const view = await puzzlesView(db);
  const open = solveFor(story.day);
  return (
    <main className="shell">
      <header className="page-head">
        <p className="label">
          Castaway World · Puzzles{view.planned ? " · Tuned to your weak spots" : ""}
        </p>
        <h1 className="page-h1">Puzzles</h1>
        <p className="lede">Ten kinds of thinking. 15 minutes a day gives 2 stars, like a medium task.</p>
      </header>
      <Puzzles view={view} solve={open && !story.solved.includes(open.key) ? publicSolve(open) : null} />
    </main>
  );
}
