"use client";

// The World tab's shell: the story panel (a side panel, or a bottom sheet on a phone), the Menu and tools, the map,
// the tool panels and the words over the world. The 3D island (Island.tsx) loads only the first time the World tab
// opens, so Tasks, Journal, Puzzles and Stats opened first never load it; after that it stays loaded under the other
// tabs' sheet. The shell and the island share state through the store (store.ts).
import { Drawer } from "@base-ui/react/drawer";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Look } from "../../../engine/avatar";
import { COMPANION_NAMES, type CompanionType } from "../../../engine/choices";
import { boatOn, doorsOn, placesOn, type Vec2 } from "../../../engine/island";
import { PLACE_TITLES, TRADE_PLACES } from "../../../engine/life";
import type { StoryView } from "../../../engine/progress";
import { filled, sceneNow, type Playable } from "../../../engine/scenes";
import { fromLocal, LOCAL_AWAY, LOCAL_KEYS, mergeAll, mergeSeen, SEEN_KEYS, type Seen, type SeenKey } from "../../../engine/seen";
import type { PublicSolve } from "../../../engine/solve";
import { STORY, unlockDay } from "../../../engine/story";
import type { Trial } from "../../../engine/story/types";
import { markSeenAction, moveSeenAction, pollFeed } from "../actions";
import ComingBack, { type ComingBackView } from "../ComingBack";
import GoodsPanel from "../GoodsPanel";
import { IslandPanel, SettlerBox, TideLine, TradeBox } from "../IslandLife";
import SideQuests, { openRequests } from "../SideQuests";
import SoundButton from "../SoundButton";
import StoryPanel from "../StoryPanel";
import Tabs from "../Tabs";
import { loadSettings, lowPowerOn, SETTINGS_KEY, type WalkSettings } from "./comfort";
import { useBattery, useMedia, useStored, writeStored } from "./device";
import { specOf } from "./ground";
import IslandMap from "./IslandMap";
import Overlays from "./Overlays";
import Panels from "./Panels";
import { placesOf } from "./places";
import { namedPoints } from "./points";
import StarsToast from "./StarsToast";
import { CELL, explored, useWalk } from "./store";

const Island = dynamic(() => import("./Island"), { ssr: false, loading: () => null });

export type DayText = { title: string; scene: string | null; beats: string[]; cliffhanger: string };
export type WorldProps = {
  story: StoryView;
  today: DayText;
  trials: Trial[];
  // The day before today's cliffhanger, shown with today's scene when the day opens.
  previous: { day: number; cliffhanger: string } | null;
  levelUp: { name: string; ability: string } | null;
  look: Look;
  companion: CompanionType;
  timeZone: string;
  cursor: string;
  sunny: boolean;
  // Milestone beacons lit: they stand on the home island's east cliffs.
  beacons: number;
  demo: boolean;
  // The owner's projects, for the week's haul.
  projects: { project: string; label: string }[];
  // Today's trial puzzle to solve yourself, without its answers; null when there is none or it is solved.
  solve: PublicSolve | null;
  // Today's coming-back card (engine/away.ts), and the daily sync's line for each settler today.
  away: ComingBackView | null;
  chatter: Record<string, string>;
  // What the owner has already seen, on any device (engine/seen.ts).
  seen: Seen;
  // The other tabs' pages, shown as a sheet over the world.
  children?: React.ReactNode;
};

const POLL_MS = 10_000;
const PANEL_HIDDEN = "sw-panel-hidden";
const TAB_BAR = 56; // px, the phone tab bar's height above the safe area
const LINE = "76px", HALF = "300px", FULL = 0.8; // the story sheet's three heights

export default function WalkWorld(props: WorldProps) {
  const router = useRouter();
  const { story } = props;

  // What you have seen (engine/seen.ts): kept in the World so every device knows it. Marks show at once here and
  // merge on the server; a refresh merges the server's marks in, so nothing seen comes back.
  const [local, setLocal] = useState<Seen>(props.seen);
  const seen = useMemo(() => mergeAll(local, props.seen), [local, props.seen]);
  const mark = useCallback(<K extends SeenKey>(key: K, value: Seen[K]) => {
    setLocal((s) => ({ ...s, [key]: mergeSeen(key, s[key], value) }));
    void markSeenAction(key, value).catch(() => {});
  }, []);
  // Once per browser: marks this browser kept before 28b move into the World, then leave the browser.
  useEffect(() => {
    try {
      const kept: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && ((Object.values(LOCAL_KEYS) as string[]).includes(k) || k.startsWith(LOCAL_AWAY))) kept[k] = localStorage.getItem(k) ?? "";
      }
      if (Object.keys(kept).length === 0) return;
      const marks = fromLocal(kept);
      void moveSeenAction(kept)
        .then((r) => {
          setLocal((s) => {
            const out = { ...s };
            for (const k of SEEN_KEYS) if (marks[k] !== undefined) (out as Record<SeenKey, unknown>)[k] = mergeSeen(k, s[k] as never, marks[k] as never);
            return out;
          });
          if (r.ok) for (const k of Object.keys(kept)) localStorage.removeItem(k);
        })
        .catch(() => {});
    } catch {
      // Storage blocked: nothing was kept here to move.
    }
  }, []);

  // On any other tab the world stays loaded under its sheet but draws nothing and takes no keys.
  const sheet = usePathname() !== "/";
  // The island loads the first time the World tab shows, and stays.
  const [islandWanted, setIslandWanted] = useState(false);
  if (!sheet && !islandWanted) setIslandWanted(true);

  // What this device says: reduced motion, saved settings, battery, a touch screen, a phone-sized screen.
  const reduce = useMedia("(prefers-reduced-motion: reduce)") ?? false;
  const savedSettings = useStored(SETTINGS_KEY);
  const settings = useMemo(() => loadSettings(savedSettings, reduce), [savedSettings, reduce]);
  const battery = useBattery();
  const touch = useMedia("(pointer: coarse)") ?? false;
  const lowPower = lowPowerOn(settings, battery, touch);
  const update = (patch: Partial<WalkSettings>) => writeStored(SETTINGS_KEY, JSON.stringify({ ...settings, ...patch }));
  useLayoutEffect(() => {
    useWalk.setState({ settings, lowPower, sheet });
  }, [settings, lowPower, sheet]);
  // For the browser test (e2e/island.spec.ts), in demo mode only.
  useEffect(() => {
    if (props.demo) (window as Window & { __walk?: typeof useWalk }).__walk = useWalk;
  }, [props.demo]);

  // Phones get the story as a bottom sheet instead of the side panel. Null on the server, so neither flashes.
  const phone = useMedia("(max-width: 640px)");
  const panelHidden = useStored(PANEL_HIDDEN) === "1";
  const hidePanel = (hidden: boolean) => writeStored(PANEL_HIDDEN, hidden ? "1" : "0");
  // The sheet's height: line or half is remembered through the panel-hidden key; FULL never is.
  const [full, setFull] = useState(false);
  const snap = full ? FULL : panelHidden ? LINE : HALF;
  const dock = useRef<HTMLDivElement>(null);
  // Phones: the tabs and tools fold into one Menu in a bar across the top.
  const [menu, setMenu] = useState(false);

  const preview = useWalk((s) => s.preview);
  const panel = useWalk((s) => s.panel);
  const points = useWalk((s) => s.points);
  const card = useWalk((s) => s.card);
  const requests = useWalk((s) => s.requests);
  const photo = useWalk((s) => s.photo);
  const at = useWalk((s) => s.at);
  const voyage = useWalk((s) => s.voyage);
  const inside = useWalk((s) => s.inside);
  const playing = useWalk((s) => s.playing);
  const cut = useWalk((s) => s.cut);
  const stepRun = useWalk((s) => s.stepRun);
  const picked = useWalk((s) => s.picked);
  const faded = useWalk((s) => s.faded);
  const actions = useWalk((s) => s.actions);
  const busy = !!playing || !!cut || !!stepRun;

  // The day as the story has it, or as previewed, and the islands on it.
  const day = preview === "day1" ? 1 : preview === "day4" ? Math.max(4, story.day) : story.day;
  const places = useMemo(() => placesOf(story.islandName, day), [story.islandName, day]);
  const here = places.find((p) => p.id === at) ?? places[0];
  const atHome = here.id === "home";
  const spec = useMemo(() => specOf(here), [here]);
  const boatKind = boatOn(day);
  const mapPlaces = useMemo(() => placesOn(day), [day]);
  const doors = useMemo(() => doorsOn(day), [day]);

  // The scene you can watch now (StoryPanel's Watch button, the map and the island's marker all show it).
  const corvinLine = story.choices.find((c) => c.key === "corvinLine")?.value ?? null;
  const fill = useCallback((p: Playable | null) => p && filled(p, props.companion, corvinLine), [props.companion, corvinLine]);
  const available = useMemo(() => (preview === "now" ? fill(sceneNow(story.day, story.beatsDone)) : null), [preview, story.day, story.beatsDone, fill]);
  const fresh = available && seen.scene !== `${available.scene.key}:${available.lines.length}` ? available : null;
  const freshDoor = fresh ? doors.find((d) => d.door.key === fresh.place && d.open) : undefined;
  const freshPlace = fresh ? mapPlaces.find((x) => x.place.key === fresh.place) : undefined;
  const markerAt: Vec2 | null = freshDoor ? freshDoor.door.at : freshPlace ? freshPlace.place.at : null;
  const talked = useMemo(() => (seen.talked?.on === story.market.today ? seen.talked.names : []), [seen.talked, story.market.today]);

  // When a day opens: yesterday's cliffhanger, the level reached, and today's scene, once per day.
  useEffect(() => {
    if (preview !== "now" || seen.day === story.day) return;
    const lines: string[] = [];
    if (props.previous) lines.push(props.previous.cliffhanger);
    if (props.levelUp) lines.push(`You are now a ${props.levelUp.name}. ${props.levelUp.ability}.`);
    if (props.today.scene) lines.push(props.today.scene);
    if (lines.length > 0) useWalk.setState({ card: { label: `Day ${story.day} · ${props.today.title}`, lines } });
  }, [story.day, preview, props.previous, props.levelUp, props.today, seen.day]);
  // The day's first finished puzzle gave the companion a treat: a card once per owner-local day, after any other card.
  // The mark goes to the World at once; this visit remembers it here until the next refresh brings it back.
  const treatShown = useRef<string | null>(null);
  useEffect(() => {
    const today = story.market.today;
    if (!story.treatToday || story.day < 4 || card || seen.treat === today || treatShown.current === today) return;
    treatShown.current = today;
    const name = story.companionName ?? COMPANION_NAMES[props.companion];
    useWalk.setState({ card: { label: name, lines: [`${name} had a treat for today's puzzle.`], close: "Done" } });
    void markSeenAction("treat", today).catch(() => {});
  }, [story.treatToday, story.day, story.market.today, story.companionName, props.companion, card, seen.treat]);
  const closeCard = () => {
    useWalk.setState({ card: null });
    if (preview === "now" && !card?.close) mark("day", story.day);
  };

  // New work arrives through the feed; the page reloads its story and the bursts play.
  useEffect(() => {
    let cursor = props.cursor;
    const id = setInterval(async () => {
      if (document.hidden) return;
      const feed = await pollFeed(cursor).catch(() => null);
      if (!feed) return;
      cursor = feed.cursor;
      if (feed.events.length > 0) router.refresh();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [props.cursor, router]);

  // The map's walked cells, kept in the World: written at most every 10 seconds, and when the page goes away.
  useEffect(() => {
    for (const c of seen.explored) explored.add(c);
  }, [seen.explored]);
  useEffect(() => {
    let written = explored.size;
    const flush = () => {
      if (explored.size === written) return;
      written = explored.size;
      void markSeenAction("explored", [...explored]).catch(() => {});
    };
    const id = setInterval(flush, 10_000);
    window.addEventListener("pagehide", flush);
    return () => {
      clearInterval(id);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);
  // The map, as it stood when it opened: the cells walked and where you stand.
  const [mapView, setMapView] = useState<{ explored: Vec2[]; you: Vec2 | null }>({ explored: [], you: null });
  const openMap = () => {
    setMapView({ explored: [...explored].map((c) => c.split(",").map((n) => Number(n) * CELL) as Vec2), you: actions?.you() ?? null });
    useWalk.setState({ panel: panel === "map" ? null : "map" });
  };
  const togglePanel = (p: "chart" | "workshop" | "settings") => useWalk.setState({ panel: panel === p ? null : p });

  const requestsOpen = openRequests(story);
  const labels = Object.fromEntries(props.projects.map((p) => [p.project, p.label]));
  const showFestival = () => useWalk.setState({ card: { label: "Festival", lines: [STORY.days[(unlockDay("festival") as number) - 1].scene ?? ""] } });
  const trade = TRADE_PLACES.find((p) => p.id === here.id);

  // The story: in the side panel on wider screens, in the bottom sheet on a phone.
  const storyBits = (
    <>
      {props.demo && (
        <p className="demo-note">
          <span className="tag">Demo</span> Demo mode shows fake data only.
        </p>
      )}
      {props.away && !seen.away.includes(props.away.id) && <ComingBack away={props.away} companion={story.companionName} onClose={() => props.away && mark("away", [props.away.id])} />}
      <StoryPanel story={story} trials={props.trials} more={<GoodsPanel story={story} />} watch={available && actions ? () => actions.watch(available) : undefined} fresh={!!fresh} solve={props.solve} />
      {story.questPlace && requestsOpen.length > 0 && (
        <section className="box walk-requests" aria-label="Side quests">
          <p>{`${requestsOpen.length} ${requestsOpen.length === 1 ? "request" : "requests"} · ${PLACE_TITLES[story.questPlace]}`}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => useWalk.setState({ requests: true })}>
            Read
          </button>
        </section>
      )}
      {!atHome && !voyage && (
        <section className="box" aria-label={here.name}>
          <p className="label">Island</p>
          <h2 className="box-title">{here.name}</h2>
          {trade && day >= here.reach && <TradeBox story={story} place={trade} />}
          {actions && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => actions.sail(places[0])}>
              {boatKind && !settings.reduceMotion ? "Sail home" : "Go home"}
            </button>
          )}
        </section>
      )}
      {picked && atHome && <SettlerBox name={picked} job={story.settlers.find((x) => x.name === picked)?.job ?? null} onClose={() => useWalk.setState({ picked: null })} />}
      {story.beachcomb && atHome && !voyage && <TideLine comb={story.beachcomb} />}
      {voyage && (
        <section className="box">
          <p className="label">Sailing</p>
          <p>To {voyage.to.name}.</p>
        </section>
      )}
    </>
  );

  const joystick = touch && !settings.tapToWalk && !voyage && !sheet && !busy && !photo && !(phone && snap === FULL) ? { bottom: phone ? `calc(${TAB_BAR}px + env(safe-area-inset-bottom) + ${snap === LINE ? 76 : 300}px)` : "0" } : null;

  return (
    <div className="walk">
      <h1 className="sr-only">Your island</h1>
      <div className="walk-canvas">
        {islandWanted && (
          <Island
            story={story}
            today={props.today}
            trials={props.trials}
            look={props.look}
            companion={props.companion}
            timeZone={props.timeZone}
            sunny={props.sunny}
            beacons={props.beacons}
            chatter={props.chatter}
            day={day}
            places={places}
            available={available}
            fresh={fresh}
            markerAt={markerAt}
            fill={fill}
            cutSeen={seen.cutscenes}
            talked={talked}
            mark={mark}
            joystick={joystick}
          />
        )}
        <div className="walk-fade" data-done={faded || undefined} data-quick={settings.reduceMotion || undefined} aria-hidden />
      </div>

      {sheet && <div className="walk-sheet">{props.children}</div>}

      <div className="walk-bar" hidden={sheet || photo}>
        <button type="button" className="btn btn-secondary btn-sm" aria-expanded={menu} aria-controls="walk-tools" onClick={() => setMenu(!menu)}>
          {menu ? "Close" : "Menu"}
        </button>
      </div>

      {phone === false && (
        <div className="walk-left" hidden={sheet || busy || photo}>
          <button type="button" className="btn btn-secondary btn-sm walk-hide" aria-expanded={!panelHidden} onClick={() => hidePanel(!panelHidden)}>
            {panelHidden ? "Show panel" : "Hide"}
          </button>
          {!panelHidden && storyBits}
        </div>
      )}
      <div className="walk-dock" ref={dock} />
      {phone && !sheet && !busy && !photo && !menu && (
        <Drawer.Root
          open
          modal={false}
          disablePointerDismissal
          snapPoints={[LINE, HALF, FULL]}
          snapPoint={snap}
          onSnapPointChange={(p) => {
            const s = p ?? LINE;
            setFull(s === FULL);
            hidePanel(s === LINE);
          }}
          onOpenChange={(open, d) => {
            if (!open) d.cancel();
          }}
        >
          <Drawer.Portal container={dock}>
            <Drawer.Viewport className="dock-viewport">
              <Drawer.Popup className="dock-popup box" aria-label="Story" data-quick={settings.reduceMotion || undefined} initialFocus={false} finalFocus={false}>
                <span className="dock-handle" aria-hidden />
                {storyBits}
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      )}

      {photo && !sheet && (
        <div className="walk-photo">
          {actions && (
            <button type="button" className="btn btn-primary btn-sm" onClick={actions.savePhoto}>
              Save picture
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => useWalk.setState({ photo: false })}>
            Done
          </button>
        </div>
      )}

      <div
        id="walk-tools"
        className="walk-tools"
        hidden={photo && !sheet}
        data-open={menu || undefined}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a, button")) setMenu(false);
        }}
      >
        <Tabs />
        <span className="walk-tool-row" hidden={sheet || busy}>
          <SoundButton />
          {inside ? (
            actions && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => actions.goOut()}>
                Go out
              </button>
            )
          ) : (
            <button type="button" className="btn btn-secondary btn-sm" aria-expanded={panel === "map"} onClick={openMap}>
              Map
            </button>
          )}
          {story.day >= (unlockDay("marketDay") as number) && (
            <button type="button" className="btn btn-secondary btn-sm" aria-expanded={panel === "workshop"} onClick={() => togglePanel("workshop")}>
              Workshop
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" aria-expanded={panel === "chart"} onClick={() => togglePanel("chart")}>
            Chart
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => useWalk.setState({ panel: null, photo: true })}>
            Photo
          </button>
          <button type="button" className="btn btn-secondary btn-sm" aria-expanded={panel === "settings"} onClick={() => togglePanel("settings")}>
            Settings
          </button>
        </span>
      </div>
      <Tabs bar hidden={busy || (photo && !sheet)} />

      {panel === "map" && !sheet && (
        <IslandMap
          spec={spec}
          name={here.name}
          places={atHome ? mapPlaces : []}
          explored={atHome ? mapView.explored : []}
          you={mapView.you}
          scene={markerAt && fresh ? fresh.place.replace(/-\d$/, "") : null}
          points={points ? namedPoints() : null}
          onGo={(p) => actions?.goTo(p)}
          onClose={() => useWalk.setState({ panel: null })}
        />
      )}

      <StarsToast purse={story.purse} reduceMotion={settings.reduceMotion} />
      <Overlays story={story} onCloseCard={closeCard} />
      {requests && story.questPlace && !sheet && !photo && <SideQuests story={story} onClose={() => useWalk.setState({ requests: false })} />}
      <Panels places={places} day={day} boat={boatKind} battery={battery} touch={touch} lowPower={lowPower} update={update} />
      {panel === "workshop" && !sheet && actions && <IslandPanel story={story} atHome={atHome} spot={actions.spot} labels={labels} onFestival={showFestival} onClose={() => useWalk.setState({ panel: null })} />}
    </div>
  );
}
