import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Real positions from real games. Find the best move for the side to move.",
  steps: [
    "King: one square in any direction.",
    "Queen: any distance in a straight line or along a diagonal.",
    "Rook: any distance in a straight line.",
    "Bishop: any distance along a diagonal.",
    "Knight: an L, two squares one way and one to the side. It jumps over pieces.",
    "Pawn: one square forward, two on its first move. It takes one square diagonally forward. On the last row it becomes a queen (or another piece).",
    "You take a piece by moving onto its square.",
    "Check: the king is attacked. You must get out of check at once.",
    "Checkmate: the king is in check and cannot escape. That wins the game.",
    "You can never make a move that leaves your own king in check.",
    "Rough values: pawn 1, knight 3, bishop 3, rook 5, queen 9.",
    "In a puzzle, look at checks first, then captures, then threats.",
  ],
  examples: [
    { question: "White: king g1, rook a1. Black: king g8, pawns f7, g7, h7. White to move.", answer: "Rook a8, checkmate.", why: "The rook checks along the back row and the black king is walled in by its own pawns.", show: { board: { fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", toMove: "White" }, answer: { move: "a1a8" } } },
    { question: "Your knight can move to a square that attacks the enemy king and queen at once.", answer: "Play it.", why: "That is a fork. The king must move, and you take the queen next.", show: { board: { fen: "q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1", toMove: "White" }, answer: { move: "d5c7" } } },
  ],
};
