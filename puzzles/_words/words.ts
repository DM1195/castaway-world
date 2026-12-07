import data from "./words.json";

// 12dicts (public domain, see LICENSE.md). WORDS: every word an answer may use. Common words are where puzzles start.
export const WORDS: ReadonlySet<string> = new Set(data.words);

const byLength = new Map<number, string[]>();
const commonByLength = new Map<number, string[]>();
const uniqueByLength = new Map<number, string[]>();

// Words of length n in ascending order (cached per n).
export function wordsOfLength(n: number): string[] {
  let list = byLength.get(n);
  if (!list) {
    list = data.words.filter((w) => w.length === n);
    byLength.set(n, list);
  }
  return list;
}

export function commonOfLength(n: number): string[] {
  let list = commonByLength.get(n);
  if (!list) {
    list = data.common.filter((w) => w.length === n);
    commonByLength.set(n, list);
  }
  return list;
}

// Every word in WORDS that differs from `word` in exactly one letter, ascending.
export function neighbours(word: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; i++) {
    for (let k = 0; k < 26; k++) {
      const letter = String.fromCharCode(97 + k);
      if (letter === word[i]) continue;
      const next = word.slice(0, i) + letter + word.slice(i + 1);
      if (WORDS.has(next)) out.push(next);
    }
  }
  return out.sort();
}

// The letters sorted: "pots" -> "opst".
export function anagramKey(word: string): string {
  return [...word].sort().join("");
}

// Common words of length n whose anagramKey no other word in WORDS shares, ascending (cached per n).
export function uniqueAnagrams(n: number): string[] {
  let list = uniqueByLength.get(n);
  if (!list) {
    const counts = new Map<string, number>();
    for (const w of wordsOfLength(n)) counts.set(anagramKey(w), (counts.get(anagramKey(w)) ?? 0) + 1);
    list = commonOfLength(n).filter((w) => counts.get(anagramKey(w)) === 1);
    uniqueByLength.set(n, list);
  }
  return list;
}

// Breadth-first search from `from` over neighbours (taken in ascending order; a word's parent is the word that
// reached it first). Maps every reachable word to its parent (null for the start) and its number of steps.
function search(from: string): Map<string, { parent: string | null; steps: number }> {
  const seen = new Map<string, { parent: string | null; steps: number }>([[from, { parent: null, steps: 0 }]]);
  let queue = [from];
  while (queue.length > 0) {
    const next: string[] = [];
    for (const word of queue) {
      for (const n of neighbours(word)) {
        if (seen.has(n)) continue;
        seen.set(n, { parent: word, steps: seen.get(word)!.steps + 1 });
        next.push(n);
      }
    }
    queue = next;
  }
  return seen;
}

// Every reachable word and its number of steps.
export function distances(from: string): Map<string, number> {
  return new Map([...search(from)].map(([word, v]) => [word, v.steps]));
}

// The shortest ladder from `from` to `to`, both included, or null when none.
export function shortestPath(from: string, to: string): string[] | null {
  const seen = search(from);
  if (!seen.has(to)) return null;
  const path: string[] = [];
  for (let w: string | null = to; w !== null; w = seen.get(w)!.parent) path.push(w);
  return path.reverse();
}
