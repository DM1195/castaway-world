import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import type { Story } from "../engine/story/types";
import { compileStory, SCRIPT_FILE, serialize, STORY_DIR } from "../scripts/story-build.mts";

// The story check. Every problem names where it is, so a failing test says what to fix in docs/story/.
const ACT_DAYS = [15, 40, 75, 115, 145, 180];
const ACT_BEATS = [90, 200, 350, 400, 360, 420];
const TOKEN_CLUES = [9, 15, 21, 24, 27];
// The story locks on backstory chapters: a chapter waits for its level AND this day.
const LOCKS = [
  { ally: "Elias", level: 5, day: 157 },
  { ally: "Mira and Teo", level: 4, day: 66 },
  { ally: "Bram", level: 4, day: 128 },
  { ally: "Bram", level: 5, day: 160 },
  { ally: "Oona", level: 4, day: 127 },
  { ally: "Oona", level: 5, day: 153 },
  { ally: "Nahla", level: 4, day: 146 },
  { ally: "Nahla", level: 5, day: 178 },
];
const ALLIES = ["Elias", "Mira and Teo", "Bram", "Oona", "Nahla"];
const SETTLERS = ["Elias", "Silas", "Mira", "Teo", "Ama", "Bram", "Oona", "Nahla", "Jory", "Pell", "Hana"];

function checkStory(s: Story, dir: string): string[] {
  const p: string[] = [];
  const bad = (cond: boolean, what: string) => cond || p.push(what);

  // 2. Days 1 to 180, in order, in the right acts.
  s.days.forEach((d, i) => bad(d.day === i + 1, `Day ${d.day} is in place ${i + 1}`));
  bad(s.days.length === 180, `${s.days.length} days, not 180`);
  bad(JSON.stringify(s.acts.map((a) => a.to)) === JSON.stringify(ACT_DAYS), `acts end on ${s.acts.map((a) => a.to)}`);
  for (const d of s.days) {
    const a = s.acts[d.act - 1];
    bad(!!a && d.day >= a.from && d.day <= a.to, `Day ${d.day} is outside Act ${d.act}`);
  }

  // 3. Beats per day and per act.
  for (const d of s.days) {
    const want = s.acts[d.act - 1]?.beatsPerDay;
    bad(d.beats.length === want, `Day ${d.day} has ${d.beats.length} beats; Act ${d.act} has ${want} per day`);
  }
  s.acts.forEach((a, i) => {
    const got = s.days.filter((d) => d.act === a.n).reduce((n, d) => n + d.beats.length, 0);
    bad(got === a.beats && a.beats === ACT_BEATS[i], `Act ${a.n} has ${got} beats; the rules table says ${a.beats}`);
  });
  bad(s.acts.reduce((n, a) => n + a.beats, 0) === 1820, "the acts do not add up to 1,820 beats");

  // 4. Clues and chests.
  bad(JSON.stringify(s.clues.map((c) => c.n)) === JSON.stringify(Array.from({ length: 36 }, (_, i) => i + 1)), "the bible's clue table is not Clue 1 to 36");
  const found = s.days.flatMap((d) => d.clues.map((c) => ({ n: c.n, day: d.day })));
  bad(found.length === 36, `the acts find ${found.length} clues, not 36`);
  for (const c of s.clues) {
    const at = found.filter((f) => f.n === c.n);
    bad(at.length === 1 && at[0].day === c.day, `Clue ${c.n}: the bible says Day ${c.day}, the acts say ${at.map((f) => `Day ${f.day}`).join(", ") || "nowhere"}`);
    bad(c.chest === (c.n % 3 === 0 ? c.n / 3 : null), `Clue ${c.n} has the wrong chest`);
  }
  const tokenClues = s.unlocks.filter((u) => /guaranteed/i.test(u.text)).map((u) => Number(u.text.match(/Clue (\d+)/)?.[1]));
  bad(JSON.stringify(tokenClues) === JSON.stringify(TOKEN_CLUES), `token chests are on clues ${tokenClues}, not ${TOKEN_CLUES}`);
  const tokenGate = s.days.flatMap((d) => d.gates.filter((g) => g.need.all.some((a) => a.good === "tidewrightTokens")).map((g) => ({ day: d.day, n: g.need.all[0].amount })));
  for (const g of tokenGate) {
    const before = TOKEN_CLUES.filter((n) => s.clues[n - 1].day < g.day).length;
    bad(before >= g.n, `Day ${g.day} needs ${g.n} Tidewright tokens but only ${before} token chests come before it`);
  }

  // 5. The unlock table against the acts.
  const rowDays = new Set(s.unlocks.map((u) => u.day));
  for (const u of s.unlocks) if (u.day !== "setup") bad(u.day >= 1 && u.day <= 180, `unlock row Day ${u.day} is not a story day`);
  for (const d of s.days) {
    if (d.unlocks && !rowDays.has(d.day)) bad(/\blevel \d/i.test(d.unlocks), `Day ${d.day} unlocks "${d.unlocks}" but the unlock table has no Day ${d.day}`);
    const row = s.unlocks.find((u) => u.day === d.day);
    const tableClues = [...(row?.text.matchAll(/Clue (\d+)/g) ?? [])].map((m) => Number(m[1]));
    bad(JSON.stringify(tableClues) === JSON.stringify(d.clues.map((c) => c.n)), `Day ${d.day}: the unlock table says clues ${tableClues}, the act says ${d.clues.map((c) => c.n)}`);
  }

  // 6. Gates: goods that exist by that day.
  for (const d of s.days) {
    for (const g of d.gates) {
      for (const a of [...g.need.all, ...(g.need.or ?? [])]) {
        const start = s.tuning.goodStarts[a.good];
        bad(start === undefined || start <= d.day, `Day ${d.day} beat ${g.beat} needs ${a.good}, which starts on Day ${start}`);
      }
    }
  }

  // 7. Keeper seasons.
  bad(s.seasons.events.length === 8, `${s.seasons.events.length} Keeper seasons, not 8`);
  bad(s.seasons.helm.length === 3, "the Helm choice table does not have 3 rows");
  bad(s.seasons.ships.length === 8, `${s.seasons.ships.length} ships for the Helm, not 8`);
  bad(s.seasons.helm.map((h) => h.choice).join("|") === "Let it in|Turn it away|Guide it to Saltcomb", "the Helm choices are not Let it in, Turn it away, Guide it to Saltcomb in that order");
  bad(s.tuning.stageBeats === 5 * s.tuning.groupBeats, "a stage is not 5 groups of beats");
  for (const e of s.seasons.events) {
    bad(e.stages.length === 3, `Season ${e.n} has ${e.stages.length} stages`);
    bad(!!e.ending && !!e.reward, `Season ${e.n} has no ending or reward`);
    bad(!!e.stages[0].cliffhanger && !!e.stages[1].cliffhanger, `Season ${e.n} stage 1 or 2 has no cliffhanger`);
    for (const [i, st] of e.stages.entries()) if (st.choice) bad(i < 2 && st.choice.replace(/\.$/, "").split(", or ").length === e.stages[i + 1].groups.length, `Season ${e.n} stage ${st.n}'s choice does not match the next stage's branches`);
    for (const st of e.stages) {
      bad(st.groups.length >= 1, `Season ${e.n} stage ${st.n} has no groups`);
      for (const g of st.groups) bad(g.items.length === 5, `Season ${e.n} stage ${st.n}${g.branch ? ` (${g.branch})` : ""} has ${g.items.length} groups, not 5`);
    }
  }

  // 8. Game text: no em dashes, no placeholder but [companion].
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".md"))) {
    const text = readFileSync(path.join(dir, f), "utf8");
    bad(!text.includes("—"), `${f} has an em dash`);
    for (const m of text.matchAll(/\[[a-z][a-z ]*\]/g)) bad(m[0] === "[companion]" || m[0] === "[your answer]", `${f} has the placeholder ${m[0]}`);
  }

  // 9. Written content.
  const w = s.written;
  bad(w.trials.length === 8, `${w.trials.length} trial puzzles written, not 8`);
  bad(["Bottles", "Elias", "Silas", "Mira", "Teo", "Bram", "Oona", "Nahla", "Jory", "Pell", "Hana"].every((g) => (w.requests[g] ?? []).length >= 3), "a giver has fewer than 3 request lines");
  bad(["Elias", "Mira", "Bram", "Oona", "Nahla"].every((g) => w.chains[g]?.length === 3), "a chain does not have 3 lines");
  bad(!!(w.missed.bottle && w.missed.door && w.missed.board), "a Missed line is empty");
  const puzzleTrials = new Set(s.days.flatMap((d) => d.trials.filter((t) => t.kind === "puzzle").map((t) => t.ally)));
  for (const ally of puzzleTrials) bad(w.trials.some((t) => t.title.startsWith(ally + ",")), `no Solve it yourself content for ${ally}`);
  bad(w.corvinLines.length === 3, "Day 172 needs 3 lines to Corvin");
  bad(w.verbs.every((r) => r.length === 4) && w.verbs.length > 0, "the base verb table needs 4 columns");
  bad(w.phrases.every((r) => r.length === 5) && w.phrases.length > 0, "the phrase table needs 5 columns");
  for (const name of SETTLERS) bad((w.jobLines[name]?.length ?? 0) >= 4, `${name} has fewer than 4 job lines`);
  for (const ally of ALLIES) {
    const levels = (w.backstory[ally] ?? []).map((c) => c.level);
    bad(JSON.stringify(levels) === "[2,3,4,5]", `${ally} has backstory levels ${levels}, not 2 to 5`);
  }
  bad(JSON.stringify(w.locks) === JSON.stringify(LOCKS), "the story locks differ from the written list");
  for (const c of s.collections) bad(c.items.length === c.size, `${c.name}: ${c.items.length} items named, the table says ${c.size}`);
  return p;
}

describe("the story", () => {
  const dir = process.env.STORY_DIR ?? STORY_DIR;
  const story = compileStory(dir);

  test("engine/story/script.json is what docs/story compiles to (run npm run story:build)", () => {
    expect(serialize(story) === readFileSync(SCRIPT_FILE, "utf8")).toBe(true);
  });

  test("docs/story agrees with itself", () => {
    expect(checkStory(story, dir)).toEqual([]);
  });

  test("a changed beat is caught, naming the day", () => {
    const copy = mkdtempSync(path.join(tmpdir(), "story-"));
    try {
      cpSync(STORY_DIR, copy, { recursive: true });
      const file = path.join(copy, "02-act-1-washed-ashore.md");
      writeFileSync(file, readFileSync(file, "utf8").replace(/^6\. Carry water back in a shell.*\n/m, ""));
      expect(checkStory(compileStory(copy), copy)).toContain("Day 5 has 5 beats; Act 1 has 6 per day");
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });

  test("a broken need is refused, naming the day", () => {
    const copy = mkdtempSync(path.join(tmpdir(), "story-"));
    try {
      cpSync(STORY_DIR, copy, { recursive: true });
      const file = path.join(copy, "02-act-1-washed-ashore.md");
      writeFileSync(file, readFileSync(file, "utf8").replace("Needs: beat 6 needs 5 timber.", "Needs: beat 6 needs 5 gold."));
      expect(() => compileStory(copy)).toThrow('02-act-1-washed-ashore.md, Day 3: unknown good "gold"');
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });
});
