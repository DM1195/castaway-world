// Solve it yourself (11-written-content.md section 1): the eight trial puzzles as pick lists (and typed words for
// Ama's song), built from the written content. Pure, no Node imports: the World tab shows them in the browser, but
// only `publicSolve` (no answers) ever leaves the server.
import { STORY } from "./story";

type SolveField = { label: string; options: string[] | null }; // null: typed
type SolveRow = { prompt: string; fields: SolveField[] };
export type Solve = { key: string; ally: string; from: number; to: number; how: string; intro: string | null; rows: SolveRow[]; answers: string[][]; hints: string[]; reads: string | null; typed: boolean };
export type PublicSolve = Omit<Solve, "answers">;

type Trial = (typeof STORY.written.trials)[number];
const sorted = (list: string[]) => [...new Set(list)].sort((a, b) => a.localeCompare(b));
const para = (t: Trial, start: string) => t.paragraphs.find((p) => p.startsWith(start)) ?? "";
// The words after `phrase` in a paragraph: up to the final ".", split on ", ".
const wordsAfter = (paragraph: string, phrase: string) => paragraph.slice(paragraph.indexOf(phrase) + phrase.length).replace(/\.$/, "").split(", ");
const numbered = (t: Trial, speaker: string | null) =>
  t.paragraphs.flatMap((p) => {
    const m = /^\d+\. (.+)$/.exec(p);
    if (!m) return [];
    return [speaker && m[1].startsWith('"') ? `${speaker}: ${m[1]}` : m[1]];
  });

function build(key: string, prefix: string, how: string, make: (t: Trial, rows: string[][]) => Pick<Solve, "rows" | "answers" | "hints" | "intro">): Solve {
  const t = STORY.written.trials.find((x) => x.title.startsWith(prefix));
  if (!t) throw new Error(`no trial puzzle titled "${prefix}"`);
  const days = /\(Days? (\d+)(?: to (\d+))?\)/.exec(t.title)!;
  const reads = t.paragraphs.find((p) => p.startsWith("Reads: ") || p.startsWith("Answer: "));
  const from = Number(days[1]);
  return {
    key,
    ally: t.title.split(",")[0],
    from,
    to: days[2] ? Number(days[2]) : from,
    how,
    reads: reads ? reads.replace(/^(Reads|Answer): /, "") : null,
    typed: false,
    ...make(t, t.tables[0].slice(1)),
  };
}

// The cipher pattern: one picked word per mark, with the options given.
const cipher = (label: string, options: (t: Trial, answers: string[]) => string[], intro: (t: Trial) => string | null) => (t: Trial, rows: string[][]) => {
  const answers = rows.map((r) => r[2]);
  const list = sorted(options(t, answers));
  return { rows: rows.map((r) => ({ prompt: `Mark ${r[0]}: ${r[1]}`, fields: [{ label, options: list }] })), answers: answers.map((a) => [a]), hints: numbered(t, "Elias"), intro: intro(t) };
};

export const SOLVES: Solve[] = [
  build("cipher-1", "Elias, cipher 1", "Pick the word for each mark.", cipher("Word", (t) => wordsAfter(para(t, "Word list"), ": "), (t) => para(t, "Key row") || null)),
  build("silas-maps", "Silas, redraw his maps", "Put each piece where it goes.", (_, rows) => {
    const options = sorted(rows.map((r) => r[2]));
    return { rows: rows.map((r) => ({ prompt: `Piece ${r[0]}: ${r[1]}`, fields: [{ label: "Goes", options }] })), answers: rows.map((r) => [r[2]]), hints: [], intro: null };
  }),
  build("cipher-2", "Elias, cipher 2", "Pick the word for each mark.", cipher("Word", (t, a) => [...a, ...wordsAfter(para(t, "New words"), "from the list ")], () => null)),
  build("cipher-3", "Elias, cipher 3", "Pick the meaning of each mark.", cipher("Meaning", (t, a) => [...a, ...wordsAfter(para(t, "Meanings to place"), "fit nowhere: ")], () => null)),
  {
    ...build("riddle-song", "Mira and Teo, Ama's riddle-song", "Type the word each of Ama's lines hides.", (t, rows) => ({
      rows: rows.map((r) => ({ prompt: r[1], fields: [{ label: "Word", options: null }] })),
      answers: rows.map((r) => [r[2]]),
      hints: numbered(t, "Teo"),
      intro: null,
    })),
    typed: true,
  },
  build("knots", "Bram, sailor's knots", "Name each knot and pick its use.", (t, rows) => {
    const knots = sorted(rows.map((r) => r[0]));
    const uses = sorted(rows.map((r) => r[2]));
    return {
      rows: rows.map((r) => ({ prompt: r[1], fields: [{ label: "Knot", options: knots }, { label: "Use", options: uses }] })),
      answers: rows.map((r) => [r[0], r[2]]),
      hints: [...para(t, "Bram's lines").matchAll(/"[^"]*"/g)].map((m) => `Bram: ${m[0]}`),
      intro: null,
    };
  }),
  build("forgeries", "Oona, the forgeries", "Mark each good real or fake.", (t, rows) => ({
    rows: rows.map((r) => ({ prompt: `${r[0]}: ${r[1]}`, fields: [{ label: "Real or fake", options: ["Fake", "Real"] }] })),
    answers: rows.map((r) => [r[2].split(" ")[0]]),
    hints: numbered(t, null),
    intro: null,
  })),
  build("star-chart", "Nahla, the star chart", "Put each constellation on its lane.", (_, rows) => {
    const lanes = sorted(rows.map((r) => r[1]));
    return { rows: rows.map((r) => ({ prompt: r[0], fields: [{ label: "Lane", options: lanes }] })), answers: rows.map((r) => [r[1]]), hints: rows.map((r) => r[2]), intro: null };
  }),
];

export function publicSolve(s: Solve): PublicSolve {
  const { answers: _, ...rest } = s;
  return rest;
}

export const solveFor = (day: number): Solve | null => SOLVES.find((s) => s.from <= day && day <= s.to) ?? null;

const norm = (v: string) => v.toUpperCase().replace(/[^A-Z]/g, "").replace(/S$/, "");

// Rows with any field wrong (a missing answer is wrong). Picked fields compare exactly; typed ones after norm.
export function wrongRows(s: Solve, answers: string[][]): number {
  return s.rows.filter((row, i) =>
    row.fields.some((f, j) => {
      const given = answers[i]?.[j];
      if (given === undefined) return true;
      return f.options === null ? norm(given) !== norm(s.answers[i][j]) : given !== s.answers[i][j];
    }),
  ).length;
}
