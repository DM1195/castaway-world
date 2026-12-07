import type { Theme } from "../_engine/kit";

// Each topic is a Lichess theme in positions.json.
export const themes: Theme[] = [
  { topic: "mateIn1", title: "Mate in one", text: "Checkmate: the king is in check, has no safe square, and nothing can block or take the checking piece. Try every check you have, then ask where the king can go." },
  { topic: "hangingPiece", title: "Free pieces", text: "A hanging piece is one nobody defends. Before anything clever, look for a piece you can simply take, and check that taking it is safe." },
  { topic: "fork", title: "Forks", text: "One piece attacks two at once, and the other side can save only one. Knights fork best because they jump: look for a square that hits the king and a big piece together." },
  { topic: "pin", title: "Pins", text: "A pinned piece cannot move without exposing a bigger piece behind it, often the king. Bishops, rooks and queens pin along lines. Attack the pinned piece again: it cannot run." },
  { topic: "skewer", title: "Skewers", text: "A pin in reverse: you attack a big piece, it has to move, and you take the piece behind it." },
  { topic: "discoveredAttack", title: "Discovered attacks", text: "Move one piece out of the way and the piece behind it attacks. If the piece that moved also attacks something, you make two threats with one move." },
  { topic: "backRankMate", title: "Back-row mates", text: "A king stuck behind its own pawns on the back row can be mated by a rook or queen on that row. Check whether that row is guarded." },
  { topic: "deflection", title: "Deflection", text: "Force a defender away from what it guards, often with a capture or a check, then take what it was guarding." },
];
