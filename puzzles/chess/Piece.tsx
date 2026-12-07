import css from "./styles.module.css";
// One chess piece, drawn from the Chessnut set (public/pieces, Apache-2.0): white and black share one shape, so a
// pawn looks like a pawn on both sides. Text symbols did not: phones draw the black pawn as an emoji.
export function Piece({ piece }: { piece: string }) {
  const side = piece === piece.toUpperCase() ? "w" : "b";
  return <img className={css["chess-piece"]} src={`/pieces/${side}${piece.toUpperCase()}.svg`} alt="" draggable={false} />;
}
