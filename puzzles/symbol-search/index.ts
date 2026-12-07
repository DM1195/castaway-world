import { z } from "zod";
import { AnswerError, levelStats, rng, shuffle, speedFactor, type PuzzleType, type Scored } from "../_engine/kit";
import { how } from "./how";

// A glyph is three strokes on a 3 by 3 grid of dots, a 12-bit mask. Bits 0 to 5 are horizontal strokes (row r 0..2,
// column c 0..1: bit r * 2 + c); bits 6 to 11 are vertical strokes (row r 0..1, column c 0..2: bit 6 + r * 3 + c).
type Question = { targets: number[]; rows: number[][] };
type Solution = { yes: boolean[]; target: number };

const LEVELS: Record<number, { rows: number; targets: number; glyphs: number; look: "none" | "half" | "all"; target: number }> = {
  1: { rows: 8, targets: 1, glyphs: 3, look: "none", target: 30 },
  2: { rows: 10, targets: 1, glyphs: 4, look: "none", target: 40 },
  3: { rows: 10, targets: 2, glyphs: 4, look: "none", target: 45 },
  4: { rows: 12, targets: 2, glyphs: 5, look: "half", target: 60 },
  5: { rows: 14, targets: 2, glyphs: 5, look: "all", target: 70 },
};
const bits = (m: number) => m.toString(2).split("1").length - 1;
const ALL: number[] = [];
for (let m = 0; m < 4096; m++) if (bits(m) === 3) ALL.push(m);
// The masks that differ from `m` in exactly 2 bits: one stroke moved.
const similar = (m: number) => ALL.filter((o) => bits(o ^ m) === 2);

const symbolSearch: PuzzleType = {
  meta: { name: "symbol-search", title: "Symbol search", description: "Is a target symbol in the row? Answer every row fast.", skill: "Trains visual scanning", seconds: 120, area: "Attention and speed" },
  how,
  generate(difficulty, seed) {
    const rand = rng(seed);
    const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
    const { rows: count, targets: t, glyphs, look: lookMode, target } = LEVELS[difficulty];
    const targets = shuffle(ALL, rand).slice(0, t);
    const yesRows = new Set(shuffle(Array.from({ length: count }, (_, i) => i), rand).slice(0, Math.floor(count / 2)));
    const plain = ALL.filter((m) => !targets.includes(m));
    const look = [...new Set(targets.flatMap(similar))].filter((m) => !targets.includes(m)).sort((a, b) => a - b);
    const rows: number[][] = [];
    const yes: boolean[] = [];
    for (let i = 0; i < count; i++) {
      const row: number[] = yesRows.has(i) ? [pick(targets)] : [];
      const free = glyphs - row.length;
      const fromLook = lookMode === "all" ? free : lookMode === "half" ? Math.floor(free / 2) : 0;
      for (let k = 0; k < free; k++) {
        const pool = k < fromLook ? look : plain;
        let m = pick(pool);
        while (row.includes(m)) m = pick(pool);
        row.push(m);
      }
      rows.push(shuffle(row, rand));
      yes.push(yesRows.has(i));
    }
    const question: Question = { targets, rows };
    const solution: Solution = { yes, target };
    return { itemId: null, topic: `${count} rows`, fromWork: false, question, solution };
  },
  score({ question, solution, answer, seconds }): Scored {
    const q = question as Question;
    const s = solution as Solution;
    const a = z.object({ yes: z.array(z.boolean()).length(q.rows.length) }).safeParse(answer);
    if (!a.success) throw new AnswerError("Answer every row first.");
    const rows = q.rows.length;
    let right = 0;
    const problems: string[] = [];
    s.yes.forEach((want, i) => {
      if (a.data.yes[i] === want) right++;
      else if (want) problems.push(`Row ${i + 1}: a target was there, symbol ${q.rows[i].findIndex((m) => q.targets.includes(m)) + 1} of ${q.rows[i].length}.`);
      else problems.push(`Row ${i + 1}: no target there.`);
    });
    return {
      score: (right / rows) * speedFactor(seconds, s.target, 120),
      correct: right / rows >= 0.9,
      detail: { right, rows },
      card: {
        yours: `${right} of ${rows} rows right in ${seconds} seconds`,
        right: `Every row in ${s.target} seconds or less`,
        why: [...problems.slice(0, 4), `Full speed marks up to ${s.target} seconds. You took ${seconds}.`, "Look for the target's most unusual stroke first, then check the rest."],
        source: null,
      },
    };
  },
  stats: levelStats,
  hasWork: () => false,
};

export default symbolSearch;
