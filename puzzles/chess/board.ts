// The board from a FEN, shared by the puzzle (View.tsx) and its result (Result.tsx).
export const NAMES: Record<string, string> = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
const FILES = "abcdefgh";

// Rows of squares, shown from the side to move.
export function board(fen: string, white: boolean): { square: string; piece: string | null; dark: boolean }[][] {
  const rows = fen.split(" ")[0].split("/").map((r, i) => {
    const out: { square: string; piece: string | null; dark: boolean }[] = [];
    for (const ch of r) {
      if (/\d/.test(ch)) for (let n = 0; n < Number(ch); n++) out.push({ square: "", piece: null, dark: false });
      else out.push({ square: "", piece: ch, dark: false });
    }
    return out.map((s, f) => ({ ...s, square: `${FILES[f]}${8 - i}`, dark: (f + i) % 2 === 1 }));
  });
  return white ? rows : rows.reverse().map((r) => r.reverse());
}
