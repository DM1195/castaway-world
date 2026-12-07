// The names a story step is built from: what your hands do, what you hold, and where. The story build checks every
// beat tag against these lists; the island draws from the same ones. No imports, so the build script can read it.
export const ACTIONS = ["pick", "carry", "dig", "chop", "hammer", "strike", "fish", "read", "talk", "search", "walk", "wade", "sit", "kneel", "wave", "point", "give", "cheer"] as const;
export type Action = (typeof ACTIONS)[number];
export const PROPS = ["flint", "driftwood", "rope", "shell", "plank", "log", "stone", "axe", "hammer", "shovel", "rod", "fish", "book", "map", "lamp", "basket"] as const;
export type Prop = (typeof PROPS)[number];
// Every place a story step can happen: the home island's places and its doors.
export const PLACE_KEYS = ["beach", "fire", "wreck", "spring", "ruins", "lighthouse", "hollow-wood", "sea-caves", "lean-to", "hut", "garden", "elias-hut", "elias-house", "tavern", "colony", "workshop", "dock", "market", "bunkhouse", "nahla-hut", "watchtower-south", "watchtower-north", "harbor-boom", "colony-1", "colony-2", "colony-3"] as const;
export type PlaceKey = (typeof PLACE_KEYS)[number];
