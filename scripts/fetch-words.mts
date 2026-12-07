// Builds puzzles/_words/words.json from the 12dicts word lists (public domain, see puzzles/_words/LICENSE.md).
// Run once by hand: node scripts/fetch-words.mts. Needs the unzip command. The app never downloads anything.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SOURCE = "https://downloads.sourceforge.net/wordlist/12dicts-6.0.2.zip";
const SHA256 = "64ac1d35acb66b550c7ebc56e080b62e0bad8f5984d72059dc2e05ac48780e52";
// Lowercase a to z only, 3 to 8 letters: no names, abbreviations, hyphens or marked variants.
const WORD = /^[a-z]{3,8}$/;
const MAX = 30000;

const res = await fetch(SOURCE);
if (!res.ok) throw new Error(`download failed: ${res.status}`);
const zip = Buffer.from(await res.arrayBuffer());
const hash = createHash("sha256").update(zip).digest("hex");
if (hash !== SHA256) throw new Error(`unexpected file, sha256 ${hash}`);
const dir = mkdtempSync(path.join(tmpdir(), "words-"));
const file = path.join(dir, "12dicts.zip");
writeFileSync(file, zip);
const read = (name: string): string[] =>
  execFileSync("unzip", ["-p", file, name], { encoding: "latin1", maxBuffer: 16 * 1024 * 1024 })
    .split(/\r?\n/)
    .map((w) => w.trim())
    .filter((w) => WORD.test(w));
const common = [...new Set(read("American/3esl.txt"))].sort();
const words = [...new Set([...read("American/2of12.txt"), ...common])].sort();
rmSync(dir, { recursive: true, force: true });
if (words.length > MAX) throw new Error(`too many words: ${words.length}`);
const source = "12dicts 6.0.2 by Alan Beale (public domain): American/2of12.txt and American/3esl.txt";
writeFileSync(new URL("../puzzles/_words/words.json", import.meta.url), JSON.stringify({ source, words, common }) + "\n");
console.log(`wrote ${words.length} words (${common.length} common)`);
