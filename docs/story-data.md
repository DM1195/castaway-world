# The story as data

The story lives in `docs/story/` as markdown. That markdown is the only source of truth. The game reads
`engine/story/script.json`, which is made from it and never edited by hand.

## Changing the story

1. Edit the markdown in `docs/story/`. Keep the formats the files already use: `## Day N: Title`, then `Scene:`,
   `Beats:` (numbered), `Needs:`, `Trial:`, `The puzzle:`, `Clue N:`, `Unlocks:`, `Choice:` and `Cliffhanger:`.
2. Run `npm run story:build`. It rewrites `engine/story/script.json`, or stops with the file and day it cannot read.
3. Run `npm test`. `tests/story.test.ts` fails if `script.json` is out of date or if the files disagree with each
   other: 180 days, the beats per day of each act, the 36 clues on the bible's days, the unlock table, gates that
   name real goods, unlock keys, the Keeper seasons, no em dashes, and the written content.

## Where things come from

| Data | File |
|---|---|
| Task sizes, acts and beats per day, roll chances | `00-game-rules.md` |
| Clues, levels, tools | `01-story-bible.md` |
| Days | `02` to `07` act files |
| Keeper seasons, the Helm choice, repeats | `07b-keeper-seasons.md` |
| Unlock days | `08-unlock-table.md` |
| Goods, jobs, crafting, trade, collections, project islands, festivals | `09-island-life.md` |
| Brain areas and puzzle types | `10-puzzles-tab.md` |
| Trial puzzles, companion verbs, job lines, backstory chapters and locks, collection items | `11-written-content.md` |

Code asks for an unlock by name (`unlockDay("tavern")`). `engine/story/unlock-keys.ts` maps each name to a phrase
that must match exactly one row of the unlock table. Typed access is in `engine/story/index.ts`.
