// Takes a small set of chess tactics from the Lichess puzzle database (CC0) and writes puzzles/chess/positions.json.
// Run once by hand: node scripts/fetch-chess.mts. It streams only the start of the file and stops, so it reads
// a few megabytes, not the whole 300 MB. The app never downloads anything.
import { writeFileSync } from "node:fs";
import { createZstdDecompress } from "node:zlib";
import { Readable } from "node:stream";
import { Chess } from "chess.js";

const SOURCE = "https://database.lichess.org/lichess_db_puzzle.csv.zst";
const BANDS = [[600, 1000], [1000, 1400], [1400, 1800], [1800, 2200], [2200, 2600]] as const;
const PER_BAND = 60;

type Position = { id: string; fen: string; solution: string[]; rating: number; themes: string[] };

const picked: Position[][] = BANDS.map(() => []);
const full = () => picked.every((b) => b.length >= PER_BAND);

function take(line: string): void {
  const [id, fen, moves, rating, , popularity, plays, themes] = line.split(",");
  const r = Number(rating);
  const band = BANDS.findIndex(([lo, hi]) => r >= lo && r < hi);
  if (band < 0 || picked[band].length >= PER_BAND || Number(popularity) < 85 || Number(plays) < 500) return;
  const [setup, ...solution] = moves.split(" ");
  if (solution.length < 1 || solution.length > 5) return;
  const game = new Chess(fen);
  game.move({ from: setup.slice(0, 2), to: setup.slice(2, 4), promotion: setup[4] });
  picked[band].push({ id, fen: game.fen(), solution, rating: r, themes: themes.split(" ") });
}

const res = await fetch(SOURCE);
if (!res.ok || !res.body) throw new Error(`download failed: ${res.status}`);
// The file starts with a zstd "skippable frame" that Node's decoder stops at, so drop it first.
async function* withoutSkippableFrame(body: AsyncIterable<Uint8Array>) {
  let head = Buffer.alloc(0);
  let skipped = false;
  for await (const part of body) {
    if (skipped) {
      yield part;
      continue;
    }
    head = Buffer.concat([head, part]);
    if (head.length < 8) continue;
    const skippable = (head.readUInt32LE(0) & 0xfffffff0) === 0x184d2a50;
    const start = skippable ? 8 + head.readUInt32LE(4) : 0;
    if (head.length < start) continue;
    skipped = true;
    yield head.subarray(start);
  }
}
const stream = Readable.from(withoutSkippableFrame(res.body as unknown as AsyncIterable<Uint8Array>)).pipe(createZstdDecompress());
let rest = "";
let header = true;
for await (const chunk of stream) {
  const lines = (rest + chunk.toString("utf8")).split("\n");
  rest = lines.pop() ?? "";
  for (const line of lines) {
    if (header) {
      header = false;
      continue;
    }
    take(line);
  }
  if (full()) break;
}
stream.destroy();
const out = picked.flat().sort((a, b) => a.rating - b.rating);
writeFileSync(new URL("../puzzles/chess/positions.json", import.meta.url), JSON.stringify(out) + "\n");
console.log(`wrote ${out.length} positions`);
process.exit(0);
