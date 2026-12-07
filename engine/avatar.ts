// The avatar builder's options and colors. Every option is drawn by the walkable world's block character
// (app/_world/walk/Player.tsx). Nothing is tied to gender, and no photo is ever asked for. The companion is chosen
// in setup (`owner_settings.companion_type`), not here.
export const AVATAR_OPTIONS = {
  body: ["slim", "curvy", "broad", "round"],
  hair: ["short", "long", "bun", "curly", "coily", "braids", "locs", "shaved", "hijab", "none"],
  facialHair: ["none", "stubble", "beard", "moustache"],
  outfit: ["trousers", "skirt", "dress", "kurta"],
  accessory: ["none", "glasses", "headset", "bindi", "earrings", "turban"],
} as const;
export type AvatarGroup = keyof typeof AVATAR_OPTIONS;

export const AVATAR_COLORS = {
  skin: ["#f3d3bd", "#e9c09b", "#d7a275", "#c08a5f", "#a8734a", "#8a5a3a", "#6b4228", "#4a2e1d"],
  hair: ["#2b1d18", "#5a3a22", "#b07b3c", "#e3c27a", "#9a9ea6", "#7a5aa0"],
  outfit: ["#cc9a48", "#1f2a44", "#7c9468", "#b8573c", "#f7f4ee", "#4f6e90"],
};

export type AvatarChoice = Record<AvatarGroup, string> & { skin: number; hairColor: number; outfitColor: number };

export function defaultAvatar(): AvatarChoice {
  return { body: "slim", hair: "short", facialHair: "none", outfit: "trousers", accessory: "none", skin: 0, hairColor: 0, outfitColor: 0 };
}

// The choice with its colors resolved, as the 3D character draws it. An unknown option or color index falls back
// to the first, so an old saved avatar always draws.
export type Look = { body: string; hair: string; facialHair: string; outfit: string; accessory: string; skin: string; hairColor: string; outfitColor: string };
export function lookOf(a: AvatarChoice): Look {
  const opt = (g: AvatarGroup) => ((AVATAR_OPTIONS[g] as readonly string[]).includes(a[g]) ? a[g] : AVATAR_OPTIONS[g][0]);
  const pick = (list: string[], i: number) => list[i] ?? list[0];
  return {
    body: opt("body"),
    hair: opt("hair"),
    facialHair: opt("facialHair"),
    outfit: opt("outfit"),
    accessory: opt("accessory"),
    skin: pick(AVATAR_COLORS.skin, a.skin),
    hairColor: pick(AVATAR_COLORS.hair, a.hairColor),
    outfitColor: pick(AVATAR_COLORS.outfit, a.outfitColor),
  };
}
