// Cutscenes (engine/cutscenes.ts). One plays when its moment has come and you are free: at home, outside, after the
// opening fade and the buildings have loaded, with nothing else open. The day's card waits under it. At the end (or
// on Skip, or Escape) you stand at the cutscene's resting place, facing open ground.
import { useEffect, useMemo } from "react";
import { cutsceneNow } from "../../../engine/cutscenes";
import type { StoryView } from "../../../engine/progress";
import type { Seen, SeenKey } from "../../../engine/seen";
import { groundY } from "./ground";
import { useWalk } from "./store";
import type { Rig } from "./useMoves";

export type Mark = <K extends SeenKey>(key: K, value: Seen[K]) => void;

export function useCutscenes({ player, yaw, shot, wake, playScene }: Rig, story: StoryView, cutSeen: string[], mark: Mark) {
  const preview = useWalk((s) => s.preview);
  const lastEnded = story.seasons.length > 0 ? story.seasons[story.seasons.length - 1] : null;
  const pendingCut = useMemo(() => (preview === "now" ? cutsceneNow({ finished: story.finished, act: story.act, season: story.season, lastEnded }, cutSeen) : null), [preview, cutSeen, story.finished, story.act, story.season, lastEnded]);
  const free = useWalk((s) => !s.cut && s.faded && s.stage >= 2 && s.at === "home" && !s.inside && !s.playing && !s.voyage && !s.sheet && !s.panel && !s.photo && !s.placing);
  useEffect(() => {
    if (!pendingCut || !free) return;
    playScene(true);
    useWalk.setState({ cut: { c: pendingCut, at: 0 }, rest: null });
  }, [pendingCut, free, playScene]);

  const endCut = () => {
    const cut = useWalk.getState().cut;
    if (!cut) return;
    const {
      at: [x, z],
      toward,
    } = cut.c.rest;
    const g = player.current?.group;
    if (g) {
      g.position.set(x, groundY(x, z) + 1.2, z);
      player.current?.resetLinVel();
      // The camera behind you, so Up walks toward `toward`.
      yaw.current = Math.atan2(x - toward[0], z - toward[1]);
    }
    shot.current = null;
    mark("cutscenes", [cut.c.key]);
    useWalk.setState({ cut: null });
    playScene(false);
    wake();
  };
  const nextShot = () => {
    const cut = useWalk.getState().cut;
    if (cut && cut.at + 1 < cut.c.shots.length) useWalk.setState({ cut: { ...cut, at: cut.at + 1 } });
    else endCut();
  };
  return { endCut, nextShot };
}
