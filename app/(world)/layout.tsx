import { redirect } from "next/navigation";
import { defaultAvatar, lookOf } from "../../engine/avatar";
import { getBeacons } from "../../engine/beacons";
import { forCompanion } from "../../engine/choices";
import { getDb, getSettings } from "../../engine/db";
import { parseAvatar } from "../../engine/setup";
import { STORY } from "../../engine/story";
import { publicSolve, solveFor } from "../../engine/solve";
import { latestSync } from "../../engine/sync";
import { dayKey } from "../../engine/time";
import { isDemo } from "../_lib/auth";
import { worldNow } from "../_lib/world-now";
import { requireOwner } from "../_lib/owner";
import WalkWorld from "../_world/walk/WalkWorld";

export const dynamic = "force-dynamic";

// The five tabs share this layout: the walkable archipelago stays loaded underneath, and Tasks, Journal, Puzzles,
// Stats and the recap open as a sheet over it, so switching tabs never reloads the world and the tab bar never moves.
export default async function WorldLayout({ children }: { children: React.ReactNode }) {
  await requireOwner("/");
  const settings = await getSettings(await getDb());
  // First login: the setup wizard. Demo mode has its own fake setup.
  if (!settings.setupDone && !isDemo()) redirect("/setup");
  const { db, now, world, away, seen } = await worldNow();
  const beacons = await getBeacons(db);
  const { story } = world;
  const d = STORY.days[story.day - 1];
  const lit = beacons.filter((b) => b.litAt);
  const level = STORY.levels.find((l) => l.day === story.day && l.day > 1);
  // The story's words for your companion: its word for [companion], and its own verbs for a dog's.
  const pet = settings.companionType;
  const say = (text: string) => forCompanion(text, pet);
  const open = solveFor(story.day);
  const sync = await latestSync(db, dayKey(now, world.timeZone));
  return (
    <WalkWorld
      // The ledger's entries and the moved list are long and not drawn here.
      story={{ ...story, entries: [], moved: [], quests: story.quests.map((q) => ({ ...q, text: say(q.text) })) }}
      today={{ title: d.title, scene: d.scene && say(d.scene), beats: d.beats.map(say), cliffhanger: say(d.cliffhanger) }}
      trials={d.trials.map((t) => ({ ...t, text: say(t.text) }))}
      previous={story.day > 1 ? { day: story.day - 1, cliffhanger: say(STORY.days[story.day - 2].cliffhanger) } : null}
      levelUp={level ? { name: level.name, ability: level.ability } : null}
      look={lookOf(parseAvatar(settings.avatar) ?? defaultAvatar())}
      companion={pet}
      timeZone={world.timeZone}
      cursor={world.cursor}
      sunny={world.sunny}
      beacons={lit.length}
      demo={isDemo()}
      projects={world.projects.map((p) => ({ project: p.project, label: p.label }))}
      solve={open && !story.solved.includes(open.key) ? publicSolve(open) : null}
      away={away}
      chatter={sync?.chatter ?? {}}
      seen={seen}
    >
      {children}
    </WalkWorld>
  );
}
