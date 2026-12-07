// Compiles the story markdown in docs/story/ into engine/story/script.json, the only story data the game reads.
// The markdown is the source of truth; never edit script.json by hand. Plain Node, no packages.
//   npm run story:build            writes engine/story/script.json
// tests/story.test.ts compiles again and fails if the result differs from the committed file.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Act, Amount, BeatTag, Clue, Collection, Day, Gate, Good, Need, Scene, SceneLine, Season, SeasonStage, Size, Story, Trial, Tuning, UnlockRow, Written } from "../engine/story/types.ts";
import { ACTIONS, PLACE_KEYS, PROPS } from "../engine/names.ts";
import { UNLOCK_KEYS, type UnlockKey } from "../engine/story/unlock-keys.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const STORY_DIR = path.join(ROOT, "docs", "story");
export const SCRIPT_FILE = path.join(ROOT, "engine", "story", "script.json");
const INSTRUMENTAL_FILE = path.join(ROOT, "engine", "instrumental.ts");

class StoryError extends Error {}
const fail = (where: string, what: string): never => {
  throw new StoryError(`${where}: ${what}`);
};

// ---------- markdown helpers ----------

const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const plain = (s: string) => flat(s.replace(/\*\*?/g, ""));
const stop = (s: string) => s.replace(/\.$/, "");

// Every table in a text, as rows of cells (header row first, separator row dropped).
function tables(text: string): string[][][] {
  const out: string[][][] = [];
  let cur: string[][] | null = null;
  for (const line of text.split("\n")) {
    if (line.startsWith("|")) {
      const cells = line.slice(1, line.trimEnd().endsWith("|") ? line.trimEnd().length - 1 : undefined).split("|").map((c) => c.trim());
      if (cells.every((c) => /^-+$/.test(c))) continue;
      if (!cur) out.push((cur = []));
      cur.push(cells);
    } else cur = null;
  }
  return out;
}

// The one table in a file whose header starts with these cells; its rows without the header.
function table(file: string, text: string, header: string[]): string[][] {
  const found = tables(text).filter((t) => header.every((h, i) => t[0][i] === h));
  if (found.length !== 1) fail(file, `expected one table with header "${header.join(" | ")}", found ${found.length}`);
  return found[0].slice(1);
}

// Sections under headings of one level ("## " or "### "): title and body.
function sections(text: string, marks: string): { title: string; body: string }[] {
  const parts = text.split(new RegExp(`^${marks} `, "m")).slice(1);
  return parts.map((p) => {
    const nl = p.indexOf("\n");
    return { title: p.slice(0, nl).trim(), body: p.slice(nl + 1) };
  });
}

// List items ("- text"), with indented continuation lines joined on.
function listItems(body: string): string[] {
  const items: string[] = [];
  for (const line of body.split("\n")) {
    if (line.startsWith("- ")) items.push(line.slice(2).trim());
    else if (/^\s{2,}\S/.test(line) && items.length) items[items.length - 1] += " " + line.trim();
  }
  return items;
}

const int = (where: string, s: string): number => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : fail(where, `"${s}" is not a whole number`));

// ---------- goods and needs ----------

const GOOD_NAMES: Record<string, Good> = {
  food: "food",
  water: "water",
  firewood: "firewood",
  timber: "timber",
  stone: "stone",
  fibre: "fibre",
  iron: "iron",
  coin: "coins",
  coins: "coins",
  pearl: "pearls",
  pearls: "pearls",
  "sea glass": "seaGlass",
  "tidewright token": "tidewrightTokens",
  "tidewright tokens": "tidewrightTokens",
  "star chart": "starCharts",
  "star charts": "starCharts",
};

function goodKey(where: string, name: string): Good {
  const k = name.replace(/\([^)]*\)/g, "").trim().toLowerCase();
  return GOOD_NAMES[k] ?? fail(where, `unknown good "${name}"`);
}

function amounts(where: string, text: string): Amount[] {
  return text
    .split(/,| and /)
    .map((p) => p.replace(/\([^)]*\)/g, "").trim())
    .filter(Boolean)
    .map((p) => {
      const m = p.match(/^(\d+) (.+)$/) ?? fail(where, `cannot read the amount "${p}"`);
      return { good: goodKey(where, m[2]), amount: Number(m[1]) };
    });
}

// "60 timber and 10 iron", "1 pearl (or 30 coins)", "2 pearls or 30 coins", "none".
function need(where: string, text: string): Need | null {
  const t = stop(flat(text));
  if (/^none$/i.test(t)) return null;
  const paren = t.match(/^(.*?)\s*\(or (.*)\)$/);
  if (paren) return { all: amounts(where, paren[1]), or: amounts(where, paren[2]) };
  const or = t.split(/ or /);
  if (or.length === 2) return { all: amounts(where, or[0]), or: amounts(where, or[1]) };
  return { all: amounts(where, t), or: null };
}

// ---------- the acts ----------

const DAY_KEY = /^(Scene|Beats|Needs|Trial|The puzzle|Clue (\d+)|Unlocks|Choice|Cliffhanger):\s*(.*)$/;
const ALLY_SPLIT = /(?<=\.)\s+(?=[A-Z][a-z]+(?: and [A-Z][a-z]+)?, (?:reverse )?(?:puzzle|find|do)\b)/;

function trials(where: string, text: string): Trial[] {
  return text.split(ALLY_SPLIT).map((t) => {
    const m = t.match(/^(.+?), (reverse )?(puzzle|find|do)\b(.*)$/) ?? fail(where, `cannot read the trial "${t}"`);
    const part = m[4].match(/(\d+) of (\d+)/);
    return {
      ally: m[1],
      kind: m[3] as Trial["kind"],
      reverse: !!m[2],
      part: part ? Number(part[1]) : null,
      of: part ? Number(part[2]) : null,
      complete: /\bcomplete\b/i.test(m[4]),
      text: flat(t),
    };
  });
}

// The tag that ends every beat line, "{action place prop}", and the beat without it. The names are engine/names.ts.
const isOneOf = <T extends string>(list: readonly T[], s: string): s is T => (list as readonly string[]).includes(s);
export function tagOf(where: string, text: string): { tag: BeatTag; bare: string } {
  const m = text.match(/^(.*?)\s*\{(\S+) (\S+) (\S+)\}$/) ?? fail(where, `no {action place prop} tag on "${text}"`);
  const [, bare, action, place, prop] = m;
  if (!isOneOf(ACTIONS, action)) return fail(where, `unknown action "${action}"`);
  if (place !== "here" && !isOneOf(PLACE_KEYS, place)) return fail(where, `unknown place "${place}"`);
  if (prop !== "-" && !isOneOf(PROPS, prop)) return fail(where, `unknown prop "${prop}"`);
  return { tag: { action, place, prop: prop === "-" ? null : prop }, bare };
}

// Each beat's price in stars: the first 1, the last 3, the others 2, unless the beat's line ends with "(N star(s))".
// A day must average 1.5 to 2.5 stars a step, so the story's pace cannot drift by accident.
export function pricesOf(where: string, texts: string[]): { prices: number[]; bare: string[] } {
  const prices: number[] = [];
  const bare: string[] = [];
  texts.forEach((text, i) => {
    const m = text.match(/^(.*?)\s*\(([123]) stars?\)$/);
    prices.push(m ? Number(m[2]) : i === 0 ? 1 : i === texts.length - 1 ? 3 : 2);
    bare.push(m ? m[1] : text);
  });
  const mean = prices.reduce((a, b) => a + b, 0) / Math.max(1, prices.length);
  if (prices.length > 0 && (mean < 1.5 || mean > 2.5)) fail(where, `steps average ${mean.toFixed(2)} stars; keep it between 1.5 and 2.5`);
  return { prices, bare };
}

function parseDay(file: string, act: number, raw: string): Day {
  const head = raw.slice(0, raw.indexOf("\n"));
  const hm = head.match(/^(\d+): (.+)$/) ?? fail(file, `cannot read the day heading "## Day ${head}"`);
  const where = `${file}, Day ${hm[1]}`;
  const fields: Record<string, string> = {};
  const beats: string[] = [];
  const clues: { n: number; text: string }[] = [];
  const notes: string[] = [];
  let inBeats = false;
  // Where a continuation line goes: the last field, beat, clue or note.
  let append: ((s: string) => void) | null = null;
  for (const line of raw.split("\n").slice(1)) {
    if (!line.trim()) {
      append = null;
      continue;
    }
    const key = line.match(DAY_KEY);
    const beat = inBeats ? line.match(/^(\d+)\. (.*)$/) : null;
    if (key) {
      inBeats = key[1] === "Beats";
      if (key[2]) {
        const c = { n: Number(key[2]), text: key[3] };
        clues.push(c);
        append = (s) => (c.text += " " + s);
      } else {
        const name = key[1];
        if (fields[name] !== undefined) fail(where, `"${name}:" appears twice`);
        fields[name] = key[3];
        append = name === "Beats" ? null : (s) => (fields[name] += " " + s);
      }
    } else if (beat) {
      if (Number(beat[1]) !== beats.length + 1) fail(where, `beat ${beat[1]} is out of order`);
      const i = beats.push(beat[2]) - 1;
      append = (s) => (beats[i] += " " + s);
    } else if (append) append(line.trim());
    else {
      const i = notes.push(line.trim()) - 1;
      append = (s) => (notes[i] += " " + s);
      inBeats = false;
    }
  }
  if (fields.Cliffhanger === undefined) fail(where, "no Cliffhanger");
  const gates: Gate[] = (fields.Needs ? stop(flat(fields.Needs)).split(";") : []).map((g) => {
    const m = g.trim().match(/^beat (\d+) needs (.+)$/) ?? fail(where, `cannot read the need "${g.trim()}"`);
    const beatN = Number(m[1]);
    if (beatN < 1 || beatN > beats.length) fail(where, `a need names beat ${beatN}, but the day has ${beats.length} beats`);
    return { beat: beatN, need: need(where, m[2]) ?? fail(where, "a need of none") };
  });
  const opt = (k: string) => (fields[k] === undefined ? null : flat(fields[k]));
  const tagged = beats.map((b, i) => tagOf(`${where}, beat ${i + 1}`, flat(b)));
  const { prices, bare } = pricesOf(where, tagged.map((t) => t.bare));
  return {
    day: Number(hm[1]),
    act,
    title: hm[2].trim(),
    scene: opt("Scene"),
    beats: bare,
    prices,
    tags: tagged.map((t) => t.tag),
    gates,
    trials: fields.Trial === undefined ? [] : trials(where, flat(fields.Trial)),
    puzzle: opt("The puzzle"),
    clues: clues.map((c) => ({ n: c.n, text: flat(c.text) })),
    unlocks: opt("Unlocks"),
    choice: opt("Choice"),
    cliffhanger: flat(fields.Cliffhanger),
    notes: notes.map(flat),
  };
}

function parseActs(dir: string, actRows: string[][]): { acts: Act[]; days: Day[]; fileOf: Map<number, string> } {
  const files = readdirSync(dir).filter((f) => /^0[2-7]-act-\d-.*\.md$/.test(f)).sort();
  if (files.length !== actRows.length) fail("docs/story", `${files.length} act files, but the rules table has ${actRows.length} acts`);
  const acts: Act[] = [];
  const days: Day[] = [];
  const fileOf = new Map<number, string>();
  files.forEach((file, i) => {
    const text = readFileSync(path.join(dir, file), "utf8");
    const tm = text.match(/^# Act (\d+): (.+?) \(Days (\d+) to (\d+)\)$/m) ?? fail(file, "cannot read the act heading");
    const perDay = text.match(/^(\d+) beats per day\./m) ?? fail(file, 'no "N beats per day." line');
    const row = actRows[i];
    const [from, to] = (row[1].match(/^(\d+) to (\d+)$/) ?? fail("00-game-rules.md", `cannot read days "${row[1]}"`)).slice(1).map(Number);
    if (Number(tm[1]) !== i + 1 || int(file, row[0]) !== i + 1) fail(file, "acts are out of order");
    if (Number(tm[3]) !== from || Number(tm[4]) !== to) fail(file, `the heading says Days ${tm[3]} to ${tm[4]}, the rules table says ${from} to ${to}`);
    if (Number(perDay[1]) !== int("00-game-rules.md", row[2])) fail(file, `${perDay[1]} beats per day here, ${row[2]} in the rules table`);
    acts.push({ n: i + 1, title: tm[2], from, to, beatsPerDay: int("00-game-rules.md", row[2]), beats: int("00-game-rules.md", row[3]) });
    const body = text.split(/^## Day /m).slice(1).map((p) => p.split(/^(?:---$|## (?!Day )|End of Act)/m)[0]);
    for (const raw of body) {
      const d = parseDay(file, i + 1, raw);
      days.push(d);
      fileOf.set(d.day, file);
    }
  });
  return { acts, days, fileOf };
}

// ---------- the other files ----------

function parseSizes(rows: string[][]): Story["sizes"] {
  const sizes = {} as Story["sizes"];
  for (const [name, stars, goods, extra] of rows) {
    const where = "00-game-rules.md, size table";
    const st = Number((stars.match(/^(\d+) stars?$/) ?? fail(where, `cannot read "${stars}"`))[1]);
    const size = name.toLowerCase() as Size;
    if (!["small", "medium", "big"].includes(size)) fail(where, `unknown size "${name}"`);
    const shares = Number((goods.match(/^(\d+) shares?$/) ?? fail(where, `cannot read "${goods}"`))[1]);
    sizes[size] = { stars: st, shares, chest: /chest/.test(extra) };
  }
  return sizes;
}

// A file's "## Numbers the game reads" section: one fenced json block, named as Tuning names them. The prose around
// it says the same numbers in words; only the block is read.
function numbers(file: string, text: string): Record<string, unknown> {
  const sec = sections(text, "##").find((x) => x.title === "Numbers the game reads") ?? fail(file, 'no "## Numbers the game reads" section');
  const m = sec.body.match(/```json\n([\s\S]*?)\n```/) ?? fail(file, "Numbers the game reads has no json block");
  try {
    return JSON.parse(m[1]);
  } catch (e) {
    return fail(file, `Numbers the game reads: ${(e as Error).message}`);
  }
}

// One value of a Numbers block by its dotted name, checked by hand: "count" a whole number of at least 0,
// "fraction" a number from 0 to 1.
function value(file: string, block: Record<string, unknown>, key: string): unknown {
  let v: unknown = block;
  for (const k of key.split(".")) v = v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined;
  return v === undefined ? fail(file, `Numbers the game reads has no "${key}"`) : v;
}
function count(file: string, block: Record<string, unknown>, key: string): number {
  const v = value(file, block, key);
  return Number.isInteger(v) && (v as number) >= 0 ? (v as number) : fail(file, `"${key}" is ${JSON.stringify(v)}, not a whole number`);
}
function fraction(file: string, block: Record<string, unknown>, key: string): number {
  const v = value(file, block, key);
  return typeof v === "number" && v >= 0 && v <= 1 ? v : fail(file, `"${key}" is ${JSON.stringify(v)}, not a number from 0 to 1`);
}

function parseTuning(rules: string, life: string, seasons: string, goodRows: string[][]): Tuning {
  const R = "00-game-rules.md";
  const L = "09-island-life.md";
  const S = "07b-keeper-seasons.md";
  const r = numbers(R, rules);
  const l = numbers(L, life);
  const s = numbers(S, seasons);
  const cost = value(L, l, "festival.cost");
  const goods = value(L, l, "life.workshop.goods");
  if (!Array.isArray(goods) || goods.length === 0) fail(L, `"life.workshop.goods" is ${JSON.stringify(goods)}, not a list of goods`);
  const goodStarts: Partial<Record<Good, number>> = {};
  for (const [group, names, starts] of goodRows) {
    const list = names.split(",").map((g) => g.trim());
    for (const m of starts.matchAll(/Day (\d+) \(([^)]+)\)/g)) {
      const g = list.length === 1 ? goodKey(L, list[0]) : goodKey(L, m[2].split(/[ ,]/)[0]);
      goodStarts[g] = Number(m[1]);
    }
    if (!/Day \d/.test(starts) && !/^Rare/.test(group)) fail(L, `no start day for ${group}`);
  }
  return {
    shareUnits: count(L, l, "shareUnits"),
    roll: { base: fraction(R, r, "roll.base"), big: fraction(R, r, "roll.big") },
    bigDayTasks: count(R, r, "bigDayTasks"),
    goodStarts,
    festival: {
      everyDays: count(L, l, "festival.everyDays"),
      cost: typeof cost === "string" ? (need(L, cost) ?? fail(L, "a festival that costs nothing")) : fail(L, `"festival.cost" is ${JSON.stringify(cost)}, not a cost like "50 food and 20 coins"`),
    },
    life: {
      eat: { food: count(L, l, "life.eat.food"), water: count(L, l, "life.eat.water") },
      lighthouse: { from: count(L, l, "life.lighthouse.from"), firewood: count(L, l, "life.lighthouse.firewood") },
      colonyFirewood: {
        from: count(L, l, "life.colonyFirewood.from"),
        firewood: count(L, l, "life.colonyFirewood.firewood"),
        perPeople: count(L, l, "life.colonyFirewood.perPeople"),
      },
      settlers: { from: count(L, l, "life.settlers.from"), shares: count(L, l, "life.settlers.shares"), bestFactor: count(L, l, "life.settlers.bestFactor") },
      workshop: {
        from: count(L, l, "life.workshop.from"),
        bonus: fraction(L, l, "life.workshop.bonus"),
        goods: (goods as unknown[]).map((g) => (typeof g === "string" ? goodKey(L, g) : fail(L, `"life.workshop.goods" has ${JSON.stringify(g)}`))),
      },
      net: { from: count(L, l, "life.net.from"), fisherFactor: count(L, l, "life.net.fisherFactor") },
      healerFrom: count(L, l, "life.healerFrom"),
    },
    seasonDays: count(S, s, "seasonDays"),
    stageBeats: count(S, s, "stageBeats"),
    groupBeats: count(S, s, "groupBeats"),
  };
}

// Every key in engine/story/unlock-keys.ts resolved to its one row of 08-unlock-table.md, so the game never searches.
function unlockDays(rows: UnlockRow[]): Record<UnlockKey, number | "setup"> {
  const out = {} as Record<UnlockKey, number | "setup">;
  for (const key of Object.keys(UNLOCK_KEYS) as UnlockKey[]) {
    const phrase = UNLOCK_KEYS[key];
    const found = rows.filter((u) => u.text.toLowerCase().includes(phrase.toLowerCase()));
    if (found.length !== 1) fail("08-unlock-table.md", `unlock "${key}" ("${phrase}") matches ${found.length} rows`);
    out[key] = found[0].day;
  }
  return out;
}

// The cutscene captions in engine/instrumental.ts quote the story by place: L(day, beat), SCENE(day, sentence),
// CLIFF(day, sentence), TITLE(day). Each must use whole-number literals and name a line that exists, so editing the
// story can never break a scene. Sentences split as instrumental.ts splits them.
function checkCaptions(days: Day[], fileOf: Map<number, string>, source: string): void {
  const sentences = (text: string) => text.replace(/\*/g, "").match(/[^.!?]+[.!?]+["']?/g)?.length ?? 0;
  source.split("\n").forEach((line, i) => {
    for (const m of line.matchAll(/\b(L|SCENE|CLIFF|TITLE)\(([^)]*)\)/g)) {
      const call = m[0];
      const here = `(engine/instrumental.ts line ${i + 1})`;
      const nums = m[2].split(",").map((x) => x.trim());
      if (nums.length !== (m[1] === "TITLE" ? 1 : 2) || !nums.every((x) => /^\d+$/.test(x))) fail("engine/instrumental.ts", `line ${i + 1}: the cutscene caption ${call} needs whole-number literals`);
      const [d, n] = nums.map(Number);
      const day = days.find((x) => x.day === d) ?? fail("docs/story", `the cutscene caption ${call} ${here} names Day ${d}, and there is none`);
      const where = `${fileOf.get(d)}, Day ${d}`;
      if (m[1] === "L" && (n < 1 || n > day.beats.length)) fail(where, `the cutscene caption ${call} ${here} needs beat ${n}; the day has ${day.beats.length}`);
      if (m[1] === "SCENE" || m[1] === "CLIFF") {
        const what = m[1] === "SCENE" ? "scene" : "cliffhanger";
        const has = sentences((m[1] === "SCENE" ? day.scene : day.cliffhanger) ?? "");
        if (n + 1 > has) fail(where, `the cutscene caption ${call} ${here} needs sentence ${n + 1}; the ${what} has ${has}`);
      }
    }
  });
}

// The Helm's ships, in order, from "Each season the ship is different (a trader, a family, ...)".
function parseShips(text: string): string[] {
  const m = flat(text).match(/Each season the ship is different \(([^)]+)\)/) ?? fail("07b-keeper-seasons.md", "no list of ships");
  return m[1].split(", ").map((x) => x.trim());
}

function parseSeasons(text: string): Season[] {
  return sections(text, "##")
    .filter((sec) => /^Season \d+: /.test(sec.title))
    .map((sec) => {
      const tm = sec.title.match(/^Season (\d+): (.+)$/)!;
      const where = `07b-keeper-seasons.md, Season ${tm[1]}`;
      const scene = sec.body.match(/^Scene: ([\s\S]*?)\n\n/m) ?? fail(where, "no Scene");
      let ending = "";
      let reward = "";
      const stages: SeasonStage[] = sections("\n" + sec.body.replace(/^Stage /gm, "#### Stage "), "####").map((st) => {
        const sm = st.title.match(/^Stage (\d+): (.+)$/) ?? fail(where, `cannot read "${st.title}"`);
        const stage: SeasonStage = { n: Number(sm[1]), title: sm[2], groups: [], need: null, choice: null, cliffhanger: null };
        for (const item of listItems(st.body)) {
          const m = item.match(/^(Groups(?: \(([^)]+)\))?|Needs|Choice|Cliffhanger|Ending|Reward): (.*)$/) ?? fail(where, `cannot read "- ${item}"`);
          const v = flat(m[3]);
          if (m[1].startsWith("Groups")) stage.groups.push({ branch: m[2] ?? null, items: stop(v).split(";").map((g) => g.trim()) });
          else if (m[1] === "Needs") stage.need = need(where, v);
          else if (m[1] === "Choice") stage.choice = v;
          else if (m[1] === "Cliffhanger") stage.cliffhanger = v;
          else if (m[1] === "Ending") ending = v;
          else reward = v;
        }
        return stage;
      });
      return { n: Number(tm[1]), title: tm[2], scene: flat(scene[1]), stages, ending, reward };
    });
}

// Who may speak a line in a scene: you and the people of the story. Any other "Word: " opens a told line.
const SPEAKERS = new Set(["You", "Elias", "Silas", "Mira", "Teo", "Ama", "Bram", "Oona", "Nahla", "Corvin", "Jory", "Pell", "Hana"]);

// One scripted line: "Name: words" is spoken by Name, anything else is told (the wide view). Spoken lines carry no
// quote marks or speech tags, since the speaker's name is on screen.
function sceneLine(F: string, title: string, beat: number, text: string): SceneLine {
  const m = text.match(/^([A-Z][a-z]+): (.+)$/);
  const speaker = m && SPEAKERS.has(m[1]) ? m[1] : null;
  const words = speaker ? m![2] : text;
  if (/[\u2014"]/.test(words)) fail(F, `${title}: no quote marks or em dashes in "${words}"`);
  if (speaker && /,\s*(he|she|they|I|you) (says|said|asks|asked|replies|exclaims)\b/i.test(words)) fail(F, `${title}: no speech tags in "${words}"`);
  return { beat, speaker, text: words };
}

// Section 6: the scripts of the staged scenes. A talk day is written line by line, each under the beat that opens
// it ("7: Elias: Sit, please."); a read day lists the beats whose text is its page ("6: page"); a backstory chapter
// is its lines in order, told in the ally's own words.
function parseScenes(body: string, days: Day[], backstory: Written["backstory"]): Scene[] {
  const F = "11-written-content.md";
  return sections(body, "###").map((s): Scene => {
    const h = s.title.match(/^(.+) \((talk|read)(?:, ([a-z-]+))?\)$/) ?? fail(F, `cannot read the scene "${s.title}"`);
    const [, name, kind, place = "here"] = h as unknown as [string, string, "talk" | "read", string | undefined];
    const items = listItems(s.body);
    const day = name.match(/^Day (\d+): (.+)$/);
    if (day) {
      const d = days.find((x) => x.day === Number(day[1])) ?? fail(F, `${s.title}: no such day`);
      let last = 0;
      const lines = items.map((item) => {
        const m = item.match(/^(\d+|cliffhanger): (.+)$/) ?? fail(F, `${s.title}: cannot read "${item}"`);
        const beat = m[1] === "cliffhanger" ? d.beats.length + 1 : Number(m[1]);
        if (beat < 1 || beat > d.beats.length + 1) fail(F, `${s.title}: Day ${d.day} has no beat ${m[1]}`);
        if (beat < last) fail(F, `${s.title}: beat ${m[1]} comes after a later beat`);
        last = beat;
        if (kind === "read") return { beat, speaker: null, text: beat > d.beats.length ? d.cliffhanger : d.beats[beat - 1] };
        return sceneLine(F, s.title, beat, m[2]);
      });
      return { key: `day-${d.day}`, kind, day: d.day, chapter: null, with: kind === "talk" ? day[2] : null, place, lines };
    }
    const ch = name.match(/^(.+), level (\d+)$/) ?? fail(F, `cannot read the scene "${s.title}"`);
    const level = Number(ch[2]);
    if (!(backstory[ch[1]] ?? fail(F, `${s.title}: no backstory for ${ch[1]}`)).some((c) => c.level === level)) fail(F, `${s.title}: no level ${level}`);
    const lines = items.map((item) => sceneLine(F, s.title, 0, item));
    return { key: `chapter-${ch[1].toLowerCase().replace(/ and /g, "-")}-${level}`, kind, day: null, chapter: { ally: ch[1], level }, with: ch[1], place, lines };
  });
}

// A trial section's paragraphs: runs of non-blank lines that are not table rows and not "---", joined with one space;
// a line starting "1. " (any number) or "- " always starts a new paragraph.
function paragraphs(body: string): string[] {
  const out: string[] = [];
  let open = false;
  for (const raw of body.split("\n")) {
    const l = raw.trim();
    if (!l || l.startsWith("|") || l === "---") {
      open = false;
      continue;
    }
    if (open && !/^(\d+\. |- )/.test(l)) out[out.length - 1] += " " + l;
    else out.push(l);
    open = true;
  }
  return out;
}

function parseWritten(text: string, days: Day[]): { written: Written; items: Record<string, string[]> } {
  const top = sections(text, "##");
  const part = (n: string) => (top.find((s) => s.title.startsWith(n)) ?? fail("11-written-content.md", `no "## ${n}" section`)).body;
  const trialsOut = sections(part("1."), "###").map((s) => ({
    title: s.title,
    tables: tables(s.body),
    paragraphs: paragraphs(s.body),
  }));
  const verbsPart = part("2.");
  const jobLines: Record<string, string[]> = {};
  for (const s of sections(part("3."), "###")) jobLines[s.title.replace(/ \(.*$/, "")] = listItems(s.body).map(flat);
  const backstory: Written["backstory"] = {};
  for (const s of sections(part("4."), "###")) {
    backstory[s.title.includes(" and ") ? s.title : s.title.split(" ")[0]] = listItems(s.body).map((item) => {
      const m = item.match(/^Level (\d+), ([^:]+): "(.*)"$/) ?? fail("11-written-content.md", `cannot read the chapter "${item}"`);
      return { level: Number(m[1]), title: m[2], text: flat(m[3]) };
    });
  }
  const corvinLines = [...part("Day 172").matchAll(/^\d+\. "(.*)"\s*$/gm)].map((m) => m[1]);
  if (corvinLines.length !== 3) fail("11-written-content.md", "Day 172 needs 3 lines to Corvin");
  const requests: Record<string, string[]> = {};
  const chains: Record<string, string[]> = {};
  let missed: Written["missed"] | null = null;
  for (const s of sections(part("7."), "###")) {
    if (s.title === "Missed") {
      const rows = new Map(table("11-written-content.md", s.body, ["Where", "Line"]).map(([where, line]) => [where.toLowerCase(), line]));
      const [bottle, door, board] = ["bottle", "door", "board"].map((k) => rows.get(k) ?? "");
      if (!bottle || !door || !board) fail("11-written-content.md", "Missed needs Bottle, Door and Board");
      missed = { bottle, door, board };
    } else if (s.title.endsWith(" chain")) {
      const giver = s.title.slice(0, -" chain".length);
      chains[giver] = [...s.body.matchAll(/^\d+\. (".*")\s*$/gm)].map((m) => m[1]);
      if (chains[giver].length !== 3) fail("11-written-content.md", `${s.title} needs 3 lines`);
    } else {
      requests[s.title] = listItems(s.body).map(flat);
      if (requests[s.title].length < 3) fail("11-written-content.md", `${s.title} needs at least 3 request lines`);
    }
  }
  if (!missed) fail("11-written-content.md", "Missed needs Bottle, Door and Board");
  const items: Record<string, string[]> = {};
  for (const s of sections(part("5."), "###")) {
    const firstPara = s.body.trim().split(/\n\s*\n/)[0];
    items[s.title.replace(/ \(\d+\)$/, "")] = firstPara.startsWith("|") ? [] : stop(flat(firstPara)).split(", ").map((x) => plain(x));
  }
  return {
    written: {
      trials: trialsOut,
      verbs: table("11-written-content.md", verbsPart, ["Dog (as written)", "Cat", "Parrot", "Sea turtle"]),
      phrases: table("11-written-content.md", verbsPart, ["Where", "Dog (as written)"]),
      jobLines,
      backstory,
      locks: table("11-written-content.md", part("4."), ["Ally", "Level", "Not before Day"]).map(([ally, level, day]) => ({
        ally,
        level: int("11-written-content.md", level),
        day: int("11-written-content.md", day),
      })),
      keepsakes: table("11-written-content.md", part("5."), ["Person", "Keepsake"]).map(([person, keepsake]) => ({ person, keepsake })),
      corvinLines,
      scenes: parseScenes(part("6."), days, backstory),
      requests,
      chains,
      missed: missed!,
    },
    items,
  };
}

// The bible's Characters: each person's Voice lines, by first name ("  - Mira: "...""" names its speaker).
function parseVoices(bible: string): Record<string, string[]> {
  const part = sections(bible, "##").find((x) => x.title === "Characters") ?? fail("01-story-bible.md", "no Characters section");
  const voices: Record<string, string[]> = {};
  for (const c of sections(part.body, "###")) {
    for (const m of c.body.matchAll(/^\s+- (?:([A-Z][a-z]+): )?"(.+)"\s*$/gm)) (voices[m[1] ?? c.title.split(/[ ,]/)[0]] ??= []).push(m[2]);
  }
  return voices;
}

// ---------- everything ----------

export function compileStory(dir: string = STORY_DIR): Story {
  const read = (f: string) => readFileSync(path.join(dir, f), "utf8");
  const rules = read("00-game-rules.md");
  const bible = read("01-story-bible.md");
  const unlockText = read("08-unlock-table.md");
  const life = read("09-island-life.md");
  const seasonText = read("07b-keeper-seasons.md");
  const { acts, days, fileOf } = parseActs(dir, table("00-game-rules.md", rules, ["Act", "Days", "Beats per day", "Beats in the act"]));
  const { written, items } = parseWritten(read("11-written-content.md"), days);
  const clues: Clue[] = table("01-story-bible.md", bible, ["#", "Day", "Clue"]).map(([n, day, text]) => ({
    n: int("01-story-bible.md", n),
    day: int("01-story-bible.md", day),
    text: plain(text),
    chest: int("01-story-bible.md", n) % 3 === 0 ? int("01-story-bible.md", n) / 3 : null,
  }));
  const goodRows = table("09-island-life.md", life, ["Group", "Goods", "Starts on"]);
  const unlocks: UnlockRow[] = table("08-unlock-table.md", unlockText, ["Day", "Unlocks"]).map(([day, text]) => ({
    day: day === "Setup" ? ("setup" as const) : int("08-unlock-table.md", day),
    text: plain(text),
  }));
  checkCaptions(days, fileOf, readFileSync(INSTRUMENTAL_FILE, "utf8"));
  const collections: Collection[] = table("09-island-life.md", life, ["Collection", "How it fills", "Reward"]).map(([c, fills, reward]) => {
    const m = c.match(/^(.+) \((\d+)\)$/) ?? fail("09-island-life.md", `cannot read the collection "${c}"`);
    const name = m[1];
    const list = name === "Ally keepsakes" ? written.keepsakes.map((k) => k.keepsake) : (items[name.replace("Sea glass colors", "Sea glass colours")] ?? []);
    return { name, size: Number(m[2]), fills, reward, items: list };
  });

  return {
    sizes: parseSizes(table("00-game-rules.md", rules, ["Task size", "Stars", "Island goods", "Extra"])),
    acts,
    days,
    clues,
    levels: table("01-story-bible.md", bible, ["Level", "Day", "Ability"]).map(([name, day, ability]) => ({ name, day: int("01-story-bible.md", day), ability })),
    tools: table("01-story-bible.md", bible, ["Tool", "Day", "What it does"]).map(([name, day, does]) => ({ name: plain(name), day: int("01-story-bible.md", day), does })),
    unlocks,
    jobs: table("09-island-life.md", life, ["Job", "Good", "Who is good at it (double shares)"]).map(([job, goods, best]) => ({ job, goods, best })),
    crafting: table("09-island-life.md", life, ["Item", "Cost", "Effect"]).map(([item, cost, effect]) => ({
      item,
      cost: need(`09-island-life.md, ${item}`, cost) ?? fail("09-island-life.md", `${item} costs nothing`),
      effect,
    })),
    trade: table("09-island-life.md", life, ["Island", "Opens", "Buys", "Sells"]).map(([island, opens, buys, sells]) => ({ island, opens, buys, sells })),
    collections,
    unlockDays: unlockDays(unlocks),
    tuning: parseTuning(rules, life, seasonText, goodRows),
    seasons: {
      helm: table("07b-keeper-seasons.md", seasonText, ["Choice", "Season bonus"]).map(([choice, bonus]) => ({ choice, bonus })),
      ships: parseShips(seasonText),
      events: parseSeasons(seasonText),
      repeats: table("07b-keeper-seasons.md", seasonText, ["Repeat", "Variation"]).map(([repeat, variation]) => ({ repeat, variation })),
    },
    voices: parseVoices(bible),
    written,
  };
}

export const serialize = (story: Story) => JSON.stringify(story, null, 1) + "\n";

if (import.meta.main) {
  const dir = process.env.STORY_DIR ?? STORY_DIR;
  writeFileSync(SCRIPT_FILE, serialize(compileStory(dir)));
  console.log(`Wrote ${path.relative(ROOT, SCRIPT_FILE)} from ${path.relative(ROOT, dir) || dir}.`);
}
