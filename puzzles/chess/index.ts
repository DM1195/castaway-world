import { Chess } from "chess.js";
import { z } from "zod";
import { AnswerError, pickItem, rng, type Item, type PuzzleType } from "../_engine/kit";
import positions from "./positions.json";
import { how } from "./how";
import { themes } from "./themes";

// Tactics from the Lichess puzzle database (CC0, see LICENSE.md). The position is shown after the opponent's
// move; the owner finds the next move. The puzzle's move is right, and so is any other move that mates.

type Position = { id: string; fen: string; solution: string[]; rating: number; themes: string[] };
// Rating bands for difficulty 1 to 5.
const BANDS = [1000, 1400, 1800, 2200, Infinity];
// Lichess themes that say how long or which phase, not what the tactic is.
const NOT_TOPICS = new Set(["short", "long", "veryLong", "oneMove", "opening", "middlegame", "endgame", "crushing", "advantage", "equality", "master", "masterVsMaster", "superGM"]);

const ITEMS: Item[] = (positions as Position[]).map((p) => ({ ...p, topic: p.themes.find((t) => !NOT_TOPICS.has(t)) ?? "tactic", difficulty: BANDS.findIndex((b) => p.rating < b) + 1, fromWork: false }));

type Question = { fen: string; toMove: "White" | "Black" };
type Solution = { fen: string; move: string; rating: number; id: string; line: string[]; themes: string[] };

// A move as squares, "e2e4" or "e7e8q".
const answerSchema = z.object({ move: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/) });

const chess: PuzzleType = {
  meta: { name: "chess", title: "Chess tactics", description: "Real positions from the Lichess puzzle database. Find the best move.", skill: "Trains pattern spotting", seconds: 180, area: "Strategy" },
  how,
  themes,
  generate(difficulty, seed, context) {
    // A theme topic in the focus serves the positions with that theme; any position when none has it.
    const wanted = themes.filter((l) => context.focus.includes(l.topic)).map((l) => l.topic);
    const themed = ITEMS.filter((i) => wanted.some((t) => (i as Item & Position).themes.includes(t)));
    const p = pickItem(themed.length > 0 ? themed : ITEMS, difficulty, context, rng(seed))! as Item & Position;
    const question: Question = { fen: p.fen, toMove: p.fen.split(" ")[1] === "w" ? "White" : "Black" };
    const solution: Solution = { fen: p.fen, move: p.solution[0], rating: p.rating, id: p.id, line: p.solution, themes: p.themes };
    return { itemId: p.id, topic: p.topic, fromWork: false, question, solution };
  },
  score({ solution, answer }) {
    const a = answerSchema.safeParse(answer);
    if (!a.success) throw new AnswerError("Pick a piece, then the square it moves to.");
    const s = solution as Solution;
    const game = new Chess(s.fen);
    // The whole line in SAN, replayed from the position.
    const replay = new Chess(s.fen);
    const line = s.line.map((uci) => {
      const m = replay.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      return { uci, san: m.san };
    });
    let played: string | null = null;
    let mate = false;
    try {
      const m = a.data.move;
      played = game.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] ?? "q" }).san;
      mate = game.isCheckmate();
    } catch {
      played = null;
    }
    const ok = a.data.move.slice(0, 4) === s.move.slice(0, 4) || mate;
    const named = themes.find((l) => s.themes.includes(l.topic));
    const theme = named ? named.title : (s.themes.find((t) => !NOT_TOPICS.has(t)) ?? "tactic").replace(/([a-z])([A-Z0-9])/g, "$1 $2").toLowerCase();
    return {
      score: ok ? 1 : 0,
      correct: ok,
      detail: { rating: s.rating, legal: played !== null },
      card: {
        yours: played ?? "a move that is not legal here",
        right: line[0].san,
        why: [ok ? "That is the move." : played ? "That move lets the chance go." : "That move is not legal here.", `The full line: ${line.map((m, i) => `${i % 2 === 0 ? "You" : "They"}: ${m.san}`).join(". ")}.`, `Theme: ${theme}`],
        source: { label: `Lichess puzzle ${s.id}`, url: `https://lichess.org/training/${s.id}` },
        show: { fen: s.fen, line, played: played === null ? null : a.data.move },
      },
    };
  },
  stats(attempts) {
    if (attempts.length === 0) return { headline: null, metrics: [] };
    const solved = attempts.filter((a) => a.correct).map((a) => Number(a.detail.rating));
    return {
      headline: solved.length > 0 ? `${Math.max(...solved)} rating best` : "None solved yet",
      metrics: [{ label: "Solved", value: `${Math.round((solved.length / attempts.length) * 100)}%` }],
    };
  },
  hasWork: () => false,
};

export default chess;
