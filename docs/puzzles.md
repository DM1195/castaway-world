# Puzzle types

The Puzzles tab (`/puzzles`) serves puzzles from the `/puzzles` folders. Each type is one folder. Adding a type means
adding one folder and nothing else: the Puzzles tab, the setup wizard (step 7), the daily sync summary and the stats
all list types by reading the folder.

## A type's folder

```
puzzles/<name>/
  index.ts     default export: PuzzleType (server side)
  View.tsx     default export: the answer form (browser side, "use client")
  how.ts       exports `how`: the "how it works" text shown before the first puzzle and from the card
  Result.tsx   optional: a picture of the result, drawn from `card.show` (browser side, "use client")
  Demo.tsx     the board drawn read only, for drawn examples (`how.ts` `show`) and lessons (every visual type has one)
  lessons.ts   optional: lessons served when the owner keeps missing the type (nim, go-capture, kenken, logic-grid,
               odds and paper-folding have them)
  styles.module.css  optional: the puzzle's own classes (shared classes stay in app/base.css)
  themes.ts    optional: themes to practise from the card (chess has them)
  bank.json    optional: items with answers, read by index.ts
```

Five multiple-choice types (flawed-argument, assumption-finder, strengthen-weaken, read-the-chart, misleading-stat) share _engine/choice.ts (bank schema, generate, score, stats), _engine/ChoiceView.tsx (their View.tsx re-exports it) and _engine/Chart.tsx (bar and line charts drawn from item data). Their index.ts is one choiceType(...) call.

`<name>` is lowercase letters, digits and dashes. Folders starting with `_` are not types (`_engine` holds the
shared interface).

## index.ts

```ts
import type { PuzzleType } from "../_engine/kit";
import { how } from "./how";

const myType: PuzzleType = {
  meta: { name: "<name>", title: "Card title", description: "One line.", skill: "Trains ...", seconds: 120, area: "Math" },
  how,
  themes,   // optional: [{ topic, title, text }], served first when the topic is in context.focus
  lessons,  // optional: [{ key, title, levels, steps, tryIt }], given first when the owner is stuck (engine/puzzles.ts)
  hint({ question, solution, partial }) { ... },  // optional: { text } or null when `partial` is all right
  generate(difficulty, seed, context) { ... },  // returns { itemId, topic, fromWork, question, solution }
  score({ question, solution, answer, seconds }) { ... },  // returns { score 0..1, correct, detail, card, copy? }
  stats(attempts) { ... },  // returns { headline, metrics }
  hasWork(context) { ... },  // true when today's puzzles can use the owner's own work
  itemSchema,  // optional: lets the daily sync post items of this type
};
export default myType;
```

- `generate` must be deterministic: the same difficulty, seed and context give the same puzzle. Use `rng(seed)`
  from `_engine/kit`. `question` is sent to the browser, so it must not contain the answer. `solution` stays on
  the server until the answer is in.
- `difficulty` is 1 to 5. The built-in rules move it up after three scores of 0.8 or more at one level, and down
  after two under 0.4. A training plan from the daily sync overrides them for its day.
- `area` is one of the ten brain areas in `AREAS` (`_engine/kit`). The Puzzles tab groups cards by area and the
  daily sync weights areas.
- `context` holds the daily sync's items for this type, today's focus topics and the item ids served in the last 30
  days. `pickItem` from `_engine/kit` picks an item using all of these.
- `score` throws `AnswerError` when the answer has the wrong shape; the puzzle stays open.
- `card` is what the owner sees after answering: `yours`, `right`, 1 to 6 `why` lines, a `source` (or null) and
  optional `show` data for the type's `Result.tsx`. The engine adds the verdict (Right, Close or Wrong).
- `hint` is optional. Each hint takes 15 points off the score (`HINT_COST`); a hint on an all-right answer is free.
- `detail` is stored with the attempt; `stats` reads it back. Keep it small: numbers, strings, booleans.
- `seconds` is the time limit. Time past it does not count toward the day's 15 minutes.

## View.tsx

Gets `{ question, busy, onSubmit, onHint, hints }` (`ViewProps` in `_engine/kit`). Calls `onSubmit(answer)` with the
shape `score` reads. `onHint` is null for a type without `hint`; `hints` are the hint texts received so far.

## Facts

Any item with a factual answer needs a real answer and an https `sourceUrl` (rule 14). Items the daily sync posts also
need a `checkUrl` on a different site; `itemSchema` enforces this, and the world refuses items without both.

Chart and stat items say "real": true (sourceUrl and checkUrl on different sites, every chart point confirmed within 5%) or "real": false (made-up numbers, no URLs, shown as made-up). Reasoning items are always made up and carry no sources.

## The types

| Type | Area | Scored by | Items |
| --- | --- | --- | --- |
| fermi | Analytics | factor off: full marks within 10%, right within 1.5x, zero at 3x | `fermi/bank.json` (40), the daily sync |
| calibration | Analytics | ranges: a miss is 0, a hit is 1 when both ends are within 10% (10 years for a year), less when wider; statements: 1 minus the Brier score, right at 70% on a true one or 30% on a false one | `calibration/bank.json` (23), the daily sync |
| mental-math | Math | right within 1% (or 0.1); five levels with target times of 10, 15, 25, 40 and 60 seconds; slower right answers score down to 0.5 | generated |
| edit-drill | Language | cut length: 30% to 60% scores 1; the daily sync adds a quality score later | `edit-drill/bank.json` (20), the owner's drafts via the daily sync |
| logic-grid | Problem solving | share of boxes right; levels 4 and 5 add houses in a row | generated; the solver proves exactly one solution |
| chess | Strategy | the puzzle's move, or any mate | `chess/positions.json` (300, Lichess, CC0) |
| sequencing | Problem solving | line order: share of places right; river: shortest trips / your trips, right at the shortest | generated; solver proves one order, search finds the shortest crossing |
| sudoku | Problem solving | share of empty squares right; hints cost 15 points | generated; solver proves exactly one solution |
| number-sequence | Math | right or wrong | generated; checked against every rule family so one next term fits |
| kenken | Math | share of squares right; hints cost 15 points | generated; solver proves exactly one solution |
| n-back | Memory | (matches minus false presses) / 6 | generated, exactly 6 matches |
| pattern-recall | Memory | share of lit squares found | generated |
| card-matching | Memory | full marks at 2 turns per pair, zero at 3 | generated |
| go-capture | Strategy | right or wrong | generated; a full search of White's replies proves one move |
| nim | Strategy | any winning move is right | generated; Bouton's rule, checked by brute force in the tests |
| mental-rotation | Spatial | right or wrong | generated; the shape differs from its mirror, so exactly one option is a turn of it |
| paper-folding | Spatial | right or wrong | generated; holes computed by unfolding |
| tangram-fit | Spatial | right or wrong | generated; exactly one piece matches the gap under turns and flips |
| spot-difference | Attention and speed | (found minus wrong marks) / differences, less for time past the target | generated |
| reaction | Attention and speed | share of rounds right, up to half the score for median speed | generated; times from the browser, capped and checked against the server's clock |
| symbol-search | Attention and speed | share of rows right, less for time past the target | generated |
| anagrams | Language | right or wrong, less for time past the target; hints cost 15 points | `_words/words.json` (12dicts, public domain); only letters that make exactly one word |
| word-ladder | Language | the shortest length / your length when valid; hints cost 15 points | `_words/words.json`; breadth-first search proves the ladder and its shortest length |
| flawed-argument | Critical reasoning | the one right option: 1 or 0 | `flawed-argument/bank.json` (17), the daily sync (made up, no sources) |
| assumption-finder | Critical reasoning | the one right option: 1 or 0 | `assumption-finder/bank.json` (16), the daily sync (made up, no sources) |
| strengthen-weaken | Critical reasoning | the one right option: 1 or 0 | `strengthen-weaken/bank.json` (16), the daily sync (made up, no sources) |
| read-the-chart | Analytics | the one right option: 1 or 0 | `read-the-chart/bank.json` (17, 9 real), the daily sync |
| misleading-stat | Analytics | the one right option: 1 or 0 | `misleading-stat/bank.json` (17, 2 real), the daily sync |
| odds | Analytics | within 3% of the exact chance: 1; within 15%: 0.5 | `odds/bank.json` (19) |
| word-groups | Language | a quarter per right group | `word-groups/bank.json` (15) |
| remote-associates | Imagination | the link word (case and spaces ignored): 1 or 0 | `remote-associates/bank.json` (20), the daily sync |
| alternate-uses | Imagination | for now min(1, uses / 8); the daily sync's quality replaces it | `alternate-uses/bank.json` (18), the daily sync |
| what-if | Imagination | for now min(1, effects / 5); the daily sync's quality replaces it | `what-if/bank.json` (17), the daily sync |

## Word list

`puzzles/_words/words.json` holds 21,584 words (12,224 of them "common") from the 12dicts lists by Alan Beale,
public domain (see `puzzles/_words/LICENSE.md`). `scripts/fetch-words.mts` built it once, checking the download's
SHA-256. Anagrams and word ladders read it through `puzzles/_words/words.ts`. Folders starting with `_` are not types.

## The Puzzles tab's rules

- Free to play: no entry cost and no cap on puzzles.
- The day's first 15 minutes of finished puzzle time write one `puzzles_done` event, which counts as one medium task
  for the story. An unanswered puzzle counts nothing.
- "Start", "Keep going", "Play more" and "Next puzzle" pick an area by weight (the daily sync's weights, or built-in
  weights that favour weak and untried areas), then a type in it. The first three puzzles of a day come from three
  different areas.
- Each hint takes 15 points off the score.
- Each attempt's time counts from its start until it is answered or reaches its type's limit.
- Puzzles make no goods. The one event they write is `puzzles_done`.

## Lessons and drawn examples

- A visual type draws its "how it works" examples: each example has `show: { board, answer }`, `board` in the
  question shape and `answer` in the answer shape, and `Demo.tsx` draws them (props `DemoProps` in _engine/kit.ts).
- A type can give lessons (`lessons.ts`). When the 3 newest finished puzzles of the type all scored under 0.4, or 3
  of the 5 newest did, the card says "A short lesson first" and its Start opens the lesson for the current level:
  3 to 6 steps on the type's own board (`LessonStep`: board, what to light, one sentence, the answer to tap or null),
  then one guided try with hints. Finishing or skipping it drops the type one level. Every tap and try must have
  exactly one right answer (tests/lessons.test.ts).
- A lesson board may carry what only the lesson needs (an `ask`, data rules); the Demo draws it and ignores it when
  absent.

