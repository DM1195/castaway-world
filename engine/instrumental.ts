// The hand-made scenes: 21 story moments played as short films in place of the step that brings them,
// the first time, with the cutscene player (engine/cutscenes.ts). Fixed shots only, never a moving camera; every
// caption is the story's own words (the day's beat lines, scene or cliffhanger in docs/story), so a scene can never
// drift from the script. "[companion]" in a caption is filled by the World with your companion's name.
// Each scene is one entry below; drop or add any. Pure, no Node imports: the World tab uses it in the browser.
import { secondsFor, type CutShot, type Cutscene } from "./cutscenes";
import { HOME_STRUCTURES, PLACES, type Vec2 } from "./island";
import { STORY } from "./story";

export type Instrumental = { day: number; beat: number; shots: CutShot[]; rest: Cutscene["rest"] };

const plain = (s: string) => s.replace(/\*/g, "");
// Beat `b` of day `d`; a day's scene, cliffhanger or title; one sentence of any of them (0 is the first).
const L = (d: number, b: number) => plain(STORY.days[d - 1].beats[b - 1]);
const sentence = (text: string, i: number) => plain(text).match(/[^.!?]+[.!?]+["']?/g)![i].trim();
const SCENE = (d: number, i: number) => sentence(STORY.days[d - 1].scene!, i);
const CLIFF = (d: number, i: number) => sentence(STORY.days[d - 1].cliffhanger, i);
const TITLE = (d: number) => plain(STORY.days[d - 1].title);

const add = (a: Vec2, b: Vec2, k = 1): Vec2 => [a[0] + b[0] * k, a[1] + b[1] * k];
const toward = (a: Vec2, b: Vec2, k: number): Vec2 => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [a[0] + ((b[0] - a[0]) / d) * k, a[1] + ((b[1] - a[1]) / d) * k];
};
const at = (key: string) => HOME_STRUCTURES.find((s) => s.key === key)!;
// The ground in front of a building (its door side), `k` units out and `side` units across.
const front = (key: string, k: number, side = 0): Vec2 => {
  const s = at(key);
  return add(add(s.at, [Math.sin(s.turn), Math.cos(s.turn)], k), [Math.cos(s.turn), -Math.sin(s.turn)], side);
};

type Act = NonNullable<CutShot["act"]>;
type Shot = { cam: [from: Vec2, high: number, look: Vec2]; caption: string; act?: [Act["action"], Act["prop"], Vec2, Vec2]; you?: [Vec2, Vec2]; pet?: [Vec2, Vec2]; ship?: [Vec2, Vec2]; people?: CutShot["people"] };
const shots = (list: Shot[]): CutShot[] =>
  list.map((s) => ({
    from: s.cam[0],
    high: s.cam[1],
    look: s.cam[2],
    you: s.you ?? null,
    ship: s.ship ?? null,
    act: s.act ? { action: s.act[0], prop: s.act[1], at: s.act[2], face: s.act[3] } : null,
    pet: s.pet ?? null,
    people: s.people ?? [],
    caption: s.caption,
    seconds: secondsFor(s.caption),
  }));
const person = (name: string, where: Vec2, face: Vec2, pose: "walk" | "lie" | "sit" = "walk") => ({ name, at: where, face, pose });

const F = PLACES.fire;
const W = PLACES.wreck;
const LH = PLACES.lighthouse;
export const SHORE: Vec2 = [8, 57];
export const HILL: Vec2 = [10, 14];
// Beside the wreck in the shallows, clear of its hull (the hull reaches about 8 from its middle).
export const WRECK_SIDE: Vec2 = [11, 70];
// The shore by the harbor boom (the boom itself is a chain across the water).
const BOOM = at("harbor-boom").at;
export const QUAY: Vec2 = [22, 56];
export const CORVIN: Vec2 = [24, 58.5];

export const INSTRUMENTAL: Record<string, Instrumental> = {
  // You kneel by the pit with the flints: a strike, sparks, nothing; again, and it catches; then the light comes up.
  "day-1-fire": {
    day: 1,
    beat: 6,
    shots: shots([
      { cam: [add(F, [-1.2, 3.2]), 1.4, F], act: ["strike", "flint", add(F, [-1.1, 0]), F], caption: L(1, 5) },
      { cam: [add(F, [1.4, 1.4]), 0.9, F], act: ["strike", "flint", add(F, [-1.1, 0]), F], caption: L(1, 6) },
      { cam: [add(F, [9, 9]), 5, F], act: ["search", null, add(F, [1.6, -0.8]), F], caption: CLIFF(1, 0) },
    ]),
    rest: { at: add(F, [-2, 2]), toward: add(F, [-8, 6]) },
  },
  // Wading out at low tide; the name on the bow.
  "day-2-wreck": {
    day: 2,
    beat: 1,
    shots: shots([
      { cam: [add(SHORE, [-10, -4]), 4, add(W, [-2, -6])], you: [SHORE, add(SHORE, [4, 12])], caption: SCENE(2, 1) },
      { cam: [add(WRECK_SIDE, [5, -5]), 1.6, W], act: ["wade", null, WRECK_SIDE, W], caption: SCENE(2, 2) },
      { cam: [add(WRECK_SIDE, [-6, -3]), 2.5, W], act: ["wade", null, WRECK_SIDE, W], caption: L(2, 1) },
    ]),
    rest: { at: SHORE, toward: W },
  },
  // A sound from the hold; a crate shifted; your companion, soaked and shaking; it follows you ashore.
  "day-4-companion": {
    day: 4,
    beat: 4,
    shots: shots([
      { cam: [add(WRECK_SIDE, [4, -6]), 2.5, W], act: ["search", null, WRECK_SIDE, W], caption: L(4, 2) },
      { cam: [add(WRECK_SIDE, [-4, 1]), 1.6, WRECK_SIDE], act: ["carry", "plank", WRECK_SIDE, W], caption: L(4, 3) },
      { cam: [add(WRECK_SIDE, [-3, -2]), 1.4, add(WRECK_SIDE, [1.5, 2])], act: ["search", null, WRECK_SIDE, add(WRECK_SIDE, [1.5, 2])], pet: [add(WRECK_SIDE, [1.5, 2]), add(WRECK_SIDE, [1.2, 1.6])], caption: L(4, 4) },
      { cam: [add(SHORE, [-8, 0]), 3, add(SHORE, [2, 6])], you: [add(SHORE, [3, 10]), SHORE], pet: [add(SHORE, [4.2, 11]), add(SHORE, [1.2, 0.9])], caption: TITLE(4) },
    ]),
    rest: { at: SHORE, toward: F },
  },
  // The bare hilltop; the island; the dark tower on the east cliff, the ruins far off.
  "day-7-lighthouse": {
    day: 7,
    beat: 4,
    shots: shots([
      { cam: [add(HILL, [-6, 8]), 3, HILL], you: [add(HILL, [-5, 6]), HILL], caption: L(7, 2) },
      { cam: [add(HILL, [3, 4]), 4, PLACES.ruins], act: ["search", null, HILL, PLACES.ruins], caption: L(7, 3) },
      { cam: [toward(HILL, LH, -4), 3.5, LH], act: ["search", null, HILL, LH], caption: L(7, 4) },
    ]),
    rest: { at: HILL, toward: LH },
  },
  // The roof goes on; you carry your things in; the hut stands.
  "day-11-hut": {
    day: 11,
    beat: 6,
    shots: shots([
      { cam: [front("hut", 7, 3), 3, at("hut").at], act: ["hammer", "hammer", front("hut", 2.6, 1.6), at("hut").at], caption: L(11, 5) },
      { cam: [front("hut", 6, -4), 2.5, front("hut", 2)], you: [front("hut", 6), front("hut", 1.6)], caption: L(11, 6) },
      { cam: [front("hut", 14, 2), 6, at("hut").at], act: ["search", null, front("hut", 3), at("hut").at], caption: TITLE(11) },
    ]),
    rest: { at: front("hut", 3), toward: front("hut", 10) },
  },
  // Act 1 ends: the logbook. You sit on the beach with it.
  "day-15-logbook": {
    day: 15,
    beat: 6,
    shots: shots([
      { cam: [add(WRECK_SIDE, [4, -3]), 1.8, WRECK_SIDE], act: ["read", "book", WRECK_SIDE, W], caption: L(15, 5) },
      { cam: [add(SHORE, [-3, -6]), 2, add(SHORE, [0, 10])], act: ["read", "book", SHORE, W], caption: L(15, 6) },
      { cam: [add(SHORE, [-14, -10]), 6, SHORE], act: ["read", "book", SHORE, W], caption: CLIFF(15, 0) },
    ]),
    rest: { at: SHORE, toward: F },
  },
  // Into the Hollow Wood; the hut between the trees; the fish left on the step.
  "day-17-offering": {
    day: 17,
    beat: 7,
    shots: shots([
      { cam: [add(PLACES.hollowWood, [-4, 10]), 2.5, PLACES.hollowWood], you: [add(PLACES.hollowWood, [-2, 9]), PLACES.hollowWood], caption: L(17, 3) },
      { cam: [front("elias-hut", 9), 3, at("elias-hut").at], caption: L(17, 5) },
      { cam: [front("elias-hut", 4, 2.5), 1.6, front("elias-hut", 1.6)], act: ["pick", "fish", front("elias-hut", 2), at("elias-hut").at], caption: L(17, 7) },
    ]),
    rest: { at: front("elias-hut", 3), toward: PLACES.hollowWood },
  },
  // The oil carried up; the lamp catches; the beam sweeps the sea.
  "day-28-light": {
    day: 28,
    beat: 7,
    shots: shots([
      { cam: [add(LH, [-10, 6]), 3, LH], you: [add(LH, [-12, 2]), add(LH, [-4.4, 0])], caption: L(28, 3) },
      { cam: [add(LH, [-7, -2]), 2.2, add(LH, [-4.4, 0])], act: ["strike", "flint", add(LH, [-4.4, 0]), LH], caption: L(28, 5) },
      { cam: [add(LH, [-22, 10]), 8, LH], caption: L(28, 6) },
      { cam: [add(LH, [-26, -14]), 10, add(LH, [20, 0])], caption: L(28, 7) },
    ]),
    rest: { at: add(LH, [-5, 0]), toward: add(LH, [-14, 0]) },
  },
  // A man in the shallows at the north end of the beach; you drag him onto the sand.
  "day-30-castaway": {
    day: 30,
    beat: 3,
    shots: shots([
      { cam: [add(PLACES.start, [-6, -4]), 2.5, add(PLACES.start, [-12, 4])], you: [PLACES.start, add(PLACES.start, [-10, 3])], caption: L(30, 1) },
      { cam: [add(PLACES.start, [-6, 0]), 1.8, add(PLACES.start, [-12, 5])], people: [person("Silas", add(PLACES.start, [-12, 5]), add(PLACES.start, [-12, 0]), "lie")], caption: L(30, 2) },
      { cam: [add(PLACES.start, [-5, 1]), 1.8, add(PLACES.start, [-11, 3])], act: ["carry", null, add(PLACES.start, [-10, 3]), add(PLACES.start, [-12, 5])], people: [person("Silas", add(PLACES.start, [-12, 4]), add(PLACES.start, [-12, 0]), "lie")], caption: L(30, 3) },
    ]),
    rest: { at: add(PLACES.start, [-9, 2]), toward: F },
  },
  // Act 2 ends: Elias's hut beside yours, and he calls you friend.
  "day-40-friend": {
    day: 40,
    beat: 8,
    shots: shots([
      { cam: [front("elias-house", 9, 3), 3, at("elias-house").at], act: ["hammer", "plank", front("elias-house", 1.8), at("elias-house").at], caption: L(40, 6) },
      { cam: [front("elias-house", 5, -3), 1.8, front("elias-house", 2.5)], act: ["talk", null, front("elias-house", 3, 0.8), front("elias-house", 3, -0.8)], people: [person("Elias", front("elias-house", 3, -0.8), front("elias-house", 3, 0.8)), person("Silas", front("elias-house", 4.2, 0), front("elias-house", 3, 0))], caption: L(40, 7) },
      { cam: [front("elias-house", 4.6, 1.6), 1.6, front("elias-house", 3, -0.8)], act: ["talk", null, front("elias-house", 3, 0.8), front("elias-house", 3, -0.8)], people: [person("Elias", front("elias-house", 3, -0.8), front("elias-house", 3, 0.8))], caption: L(40, 8) },
    ]),
    rest: { at: front("elias-house", 4), toward: front("elias-house", 10) },
  },
  // The raft, pushed into the surf. It floats.
  "day-46-raft": {
    day: 46,
    beat: 10,
    shots: shots([
      { cam: [add(SHORE, [-6, -3]), 1.8, SHORE], act: ["hammer", "plank", SHORE, add(SHORE, [0, 4])], people: [person("Silas", add(SHORE, [2, -1]), SHORE, "sit")], caption: L(46, 5) },
      { cam: [add(SHORE, [-5, -1]), 2, add(SHORE, [0, 4])], act: ["talk", null, SHORE, add(SHORE, [2, 0])], people: [person("Silas", add(SHORE, [2, 0]), SHORE), person("Elias", add(SHORE, [1, -2]), SHORE)], caption: L(46, 9) },
      { cam: [add(SHORE, [-8, -2]), 2.4, add(SHORE, [2, 6])], act: ["carry", "log", add(SHORE, [1, 4]), add(SHORE, [2, 10])], caption: L(46, 10) },
    ]),
    rest: { at: SHORE, toward: F },
  },
  // Six people: the colony eats together at the tavern.
  "day-65-colony": {
    day: 65,
    beat: 6,
    shots: shots([
      { cam: [front("colony", 10, 4), 4, at("colony").at], act: ["hammer", "hammer", front("colony", 3), at("colony").at], caption: L(65, 3) },
      { cam: [front("tavern", 9, 3), 3, front("tavern", 3)], act: ["talk", "basket", front("tavern", 3, 1.5), front("tavern", 3)], people: [person("Elias", front("tavern", 3, -1.5), front("tavern", 3)), person("Silas", front("tavern", 4.5, -0.5), front("tavern", 3)), person("Bram", front("tavern", 4.5, 1), front("tavern", 3)), person("Mira", front("tavern", 2, -0.6), front("tavern", 3)), person("Teo", front("tavern", 2, 0.8), front("tavern", 3))], caption: SCENE(65, 0) },
      { cam: [front("tavern", 6, -2), 2, front("tavern", 3)], act: ["talk", "basket", front("tavern", 3, 1.5), front("tavern", 3)], people: [person("Elias", front("tavern", 3, -1.5), front("tavern", 3)), person("Silas", front("tavern", 4.5, -0.5), front("tavern", 3)), person("Bram", front("tavern", 4.5, 1), front("tavern", 3)), person("Mira", front("tavern", 2, -0.6), front("tavern", 3)), person("Teo", front("tavern", 2, 0.8), front("tavern", 3))], caption: L(65, 6) },
    ]),
    rest: { at: front("tavern", 6), toward: F },
  },
  // The first festival: lanterns, the stones song, the night.
  "day-73-festival": {
    day: 73,
    beat: 6,
    shots: shots([
      { cam: [front("tavern", 8, 3), 3, at("tavern").at], act: ["hammer", "shell", front("tavern", 2, 1), at("tavern").at], caption: L(73, 1) },
      { cam: [add(at("dock").at, [-8, -6]), 3, add(at("dock").at, [4, 10])], act: ["search", null, add(at("dock").at, [-2, -2]), add(at("dock").at, [4, 10])], caption: L(73, 3) },
      { cam: [front("tavern", 7, -2), 2.2, front("tavern", 3)], people: [person("Ama", front("tavern", 3, 0), front("tavern", 6)), person("Mira", front("tavern", 4.5, -1), front("tavern", 3)), person("Teo", front("tavern", 4.5, 1), front("tavern", 3))], act: ["search", null, front("tavern", 5, 1.8), front("tavern", 3)], caption: L(73, 6) },
    ]),
    rest: { at: front("tavern", 6), toward: F },
  },
  // Act 3 ends: from the lamp room, a square sail on the horizon.
  "day-75-sail": {
    day: 75,
    beat: 10,
    shots: shots([
      { cam: [add(LH, [-10, 4]), 3, LH], act: ["carry", "log", add(LH, [-5, 0]), LH], caption: L(75, 8) },
      { cam: [add(LH, [-6, -2]), 4, add(LH, [60, 10])], act: ["search", null, add(LH, [-4.4, 0]), add(LH, [40, 0])], caption: L(75, 9) },
      { cam: [add(LH, [4, 0]), 6, add(LH, [70, 10])], ship: [add(LH, [90, 20]), add(LH, [80, 30])], caption: L(75, 10) },
    ]),
    rest: { at: add(LH, [-5, 0]), toward: add(LH, [-14, 0]) },
  },
  // The sloop launched; sails filling, out of the harbor.
  "day-76-sloop": {
    day: 76,
    beat: 4,
    shots: shots([
      { cam: [front("workshop", 8, 2), 3, at("workshop").at], act: ["search", null, front("workshop", 3), at("workshop").at], people: [person("Bram", front("workshop", 2.5, -1.4), front("workshop", 3))], caption: L(76, 2) },
      { cam: [add(at("dock").at, [-8, 2]), 2.6, add(at("dock").at, [4, 8])], act: ["carry", "rope", add(at("dock").at, [-2, -1]), add(at("dock").at, [4, 8])], ship: [add(at("dock").at, [4, 8]), add(at("dock").at, [8, 16])], caption: L(76, 4) },
      { cam: [add(at("dock").at, [-14, -6]), 5, add(at("dock").at, [12, 30])], ship: [add(at("dock").at, [8, 16]), add(at("dock").at, [20, 44])], caption: L(76, 6) },
    ]),
    rest: { at: add(at("dock").at, [-2, -2]), toward: F },
  },
  // The sea caves: a lamp in the dark, and Nahla.
  "day-97-caves": {
    day: 97,
    beat: 10,
    shots: shots([
      { cam: [add(PLACES.seaCaves, [-6, 14]), 3, PLACES.seaCaves], you: [add(PLACES.seaCaves, [-3, 14]), add(PLACES.seaCaves, [0, 6])], caption: SCENE(97, 0) },
      { cam: [add(PLACES.seaCaves, [3, 9]), 1.8, add(PLACES.seaCaves, [0, 5.5])], act: ["search", "lamp", add(PLACES.seaCaves, [0, 6.5]), PLACES.seaCaves], people: [person("Nahla", add(PLACES.seaCaves, [0, 5]), add(PLACES.seaCaves, [0, 7]))], caption: L(97, 6) },
      { cam: [add(PLACES.seaCaves, [-3, 9]), 1.6, add(PLACES.seaCaves, [0, 5.5])], act: ["search", "lamp", add(PLACES.seaCaves, [0, 6.5]), PLACES.seaCaves], people: [person("Nahla", add(PLACES.seaCaves, [0, 5]), add(PLACES.seaCaves, [0, 7]))], pet: [add(PLACES.seaCaves, [0.8, 6.6]), add(PLACES.seaCaves, [0.4, 5.6])], caption: L(97, 8) },
      { cam: [add(PLACES.seaCaves, [2, 8.5]), 1.6, add(PLACES.seaCaves, [0, 5])], act: ["talk", "lamp", add(PLACES.seaCaves, [0, 6.5]), PLACES.seaCaves], people: [person("Nahla", add(PLACES.seaCaves, [0, 5]), add(PLACES.seaCaves, [0, 7]))], caption: L(97, 10) },
    ]),
    rest: { at: add(PLACES.seaCaves, [0, 8]), toward: add(PLACES.seaCaves, [0, 16]) },
  },
  // Act 4 ends: the midnight lamp, turned east; a shape slips into the trees.
  "day-115-lamp": {
    day: 115,
    beat: 10,
    shots: shots([
      { cam: [add(LH, [-12, 4]), 3, LH], you: [add(LH, [-14, 2]), add(LH, [-4.4, 0])], caption: L(115, 3) },
      { cam: [add(LH, [-6, 2]), 3.2, LH], act: ["carry", "lamp", add(LH, [-4.4, 0]), LH], caption: L(115, 8) },
      { cam: [add(LH, [-8, -4]), 2.5, add(LH, [-20, -2])], act: ["search", null, add(LH, [-6, 0]), add(LH, [-20, -2])], people: [person("Silas", add(LH, [-18, -1]), add(LH, [-30, -2]))], caption: L(115, 9) },
    ]),
    rest: { at: add(LH, [-6, 0]), toward: add(LH, [-14, 0]) },
  },
  // Act 5 ends: Silas's journal, and Nahla reads it.
  "day-145-journal": {
    day: 145,
    beat: 12,
    shots: shots([
      { cam: [add(SHORE, [-4, -4]), 1.8, SHORE], act: ["pick", "book", SHORE, add(SHORE, [0, 4])], pet: [add(SHORE, [1, 3]), add(SHORE, [0.8, 1.2])], caption: L(145, 1) },
      { cam: [front("tavern", 6, 2), 2, front("tavern", 3)], act: ["read", "book", front("tavern", 3, 1), front("tavern", 3, -1)], people: [person("Elias", front("tavern", 3, -1), front("tavern", 3, 1))], caption: L(145, 10) },
      { cam: [front("tavern", 5, -2), 1.8, front("tavern", 3, -1)], act: ["search", null, front("tavern", 3, 1), front("tavern", 3, -1)], people: [person("Nahla", front("tavern", 3, -1), front("tavern", 3, 1))], caption: L(145, 12) },
    ]),
    rest: { at: front("tavern", 6), toward: F },
  },
  // The harbor boom: the chain pulled across.
  "day-154-boom": {
    day: 154,
    beat: 11,
    shots: shots([
      { cam: [front("workshop", 7, 2), 2.6, at("workshop").at], act: ["hammer", "hammer", front("workshop", 2.5), at("workshop").at], people: [person("Bram", front("workshop", 2.5, 1.6), at("workshop").at)], caption: L(154, 3) },
      { cam: [add(QUAY, [-8, -4]), 3, BOOM], act: ["carry", "rope", QUAY, BOOM], caption: L(154, 8) },
      { cam: [add(QUAY, [-12, -8]), 6, add(BOOM, [4, 4])], ship: [add(BOOM, [16, 22]), add(BOOM, [6, 8])], caption: L(154, 11) },
    ]),
    rest: { at: QUAY, toward: F },
  },
  // The parley: Corvin's ship off the harbor, and your answer.
  "day-172-parley": {
    day: 172,
    beat: 10,
    shots: shots([
      { cam: [add(QUAY, [-10, -6]), 5, add(BOOM, [8, 16])], ship: [add(BOOM, [20, 40]), add(BOOM, [12, 24])], caption: SCENE(172, 1) },
      { cam: [add(QUAY, [-3, -4]), 1.8, CORVIN], act: ["search", null, QUAY, CORVIN], people: [person("Corvin", CORVIN, QUAY)], caption: L(172, 3) },
      { cam: [add(CORVIN, [1, -2.5]), 1.8, QUAY], act: ["talk", null, QUAY, CORVIN], people: [person("Corvin", CORVIN, QUAY), person("Nahla", add(QUAY, [-1.5, -1]), CORVIN)], caption: L(172, 9) },
      { cam: [add(QUAY, [-4, -1]), 2, add(QUAY, [1, 1])], act: ["talk", null, QUAY, CORVIN], people: [person("Corvin", CORVIN, QUAY)], caption: L(172, 10) },
    ]),
    rest: { at: add(QUAY, [-1, -1]), toward: F },
  },
  // Act 6 ends: the colony at the fire names you Keeper of the Drift.
  "day-180-keeper": {
    day: 180,
    beat: 12,
    shots: shots([
      { cam: [add(at("dock").at, [-8, -6]), 3, at("dock").at], you: [add(at("dock").at, [0, 0]), add(at("dock").at, [-3, -3])], people: [person("Bram", add(at("dock").at, [-3, -3.5]), at("dock").at)], caption: L(180, 1) },
      { cam: [add(F, [6, -6]), 3, F], act: ["search", null, add(F, [0, 2.2]), F], people: [person("Elias", add(F, [-2, 1]), F), person("Nahla", add(F, [2, 1]), F), person("Bram", add(F, [-2, -1.5]), F), person("Mira", add(F, [2, -1.5]), F), person("Teo", add(F, [0, -2.3]), F)], caption: L(180, 8) },
      { cam: [add(F, [0, 6]), 2, F], act: ["talk", null, add(F, [0, 2.2]), F], people: [person("Elias", add(F, [-2, 1]), F), person("Nahla", add(F, [2, 1]), F), person("Bram", add(F, [-2, -1.5]), F), person("Mira", add(F, [2, -1.5]), F), person("Teo", add(F, [0, -2.3]), F)], caption: L(180, 12) },
    ]),
    rest: { at: add(F, [0, 3.5]), toward: add(F, [0, 10]) },
  },
};

// The scene that plays in place of this step, the first time: its key, or null.
export function instrumentalFor(day: number, beat: number, seen: string[]): string | null {
  const key = Object.keys(INSTRUMENTAL).find((k) => INSTRUMENTAL[k].day === day && INSTRUMENTAL[k].beat === beat);
  return key && !seen.includes(key) ? key : null;
}
