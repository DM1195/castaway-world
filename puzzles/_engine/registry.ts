// Server only. Finds every puzzle type: each folder in /puzzles whose name does not start with "_".
import { readdir } from "node:fs/promises";
import path from "node:path";
import { AREAS, type PuzzleType } from "./kit";

const PUZZLES_DIR = path.join(process.cwd(), "puzzles");
const NAME = /^[a-z][a-z0-9-]{0,39}$/;

let cached: Promise<PuzzleType[]> | null = null;

async function load(): Promise<PuzzleType[]> {
  const entries = await readdir(PUZZLES_DIR, { withFileTypes: true });
  const names = entries.filter((e) => e.isDirectory() && NAME.test(e.name)).map((e) => e.name).sort();
  const out: PuzzleType[] = [];
  for (const name of names) {
    const mod = (await import(`../${name}/index.ts`)) as { default?: PuzzleType };
    const type = mod.default;
    if (!type?.meta || typeof type.generate !== "function" || typeof type.score !== "function" || typeof type.stats !== "function" || typeof type.hasWork !== "function" || !AREAS.includes(type.meta.area) || !type.how || type.how.examples.length < 1) {
      throw new Error(`puzzles/${name}/index.ts must export default { meta (with an area from AREAS), how, generate, score, stats, hasWork }`);
    }
    if (type.meta.name !== name) throw new Error(`puzzles/${name} says its name is "${type.meta.name}"`);
    out.push(type);
  }
  return out;
}

export function listPuzzleTypes(): Promise<PuzzleType[]> {
  cached ??= load().catch((error: unknown) => {
    cached = null;
    throw error;
  });
  return cached;
}

export async function getPuzzleType(name: string): Promise<PuzzleType | null> {
  return (await listPuzzleTypes()).find((t) => t.meta.name === name) ?? null;
}
