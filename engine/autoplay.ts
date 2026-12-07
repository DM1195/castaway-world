// Takes the story's steps the way a player would: after each piece of work up to `until`, in time order, every step
// the purse and the goods allow, 1 ms after that work, at its price (engine/progress.ts simulate, `play`). Work up to
// the timeline's last step counts as played along already. The demo seed and the tests use it; the app never does.
import { simulate, type Timeline } from "./progress";

export function playAlong(t: Timeline, until: Date): Timeline {
  const steps = [...t.steps];
  const after = steps.reduce((m, x) => Math.max(m, x.at.getTime()), -Infinity);
  const took = (key: string, price: number, at: Date) => {
    const id = `play-${String(steps.length + 1).padStart(5, "0")}`;
    steps.push({ id, at, key, price });
    return id;
  };
  // Simulated only to the last step it could take: 1 ms after the last work up to `until`.
  const last = t.work.reduce((m, w) => (w.at.getTime() <= until.getTime() ? Math.max(m, w.at.getTime() + 1) : m), -Infinity);
  if (last > after) simulate(t, new Date(last), { after, until: until.getTime(), took });
  return { ...t, steps };
}
