# Castaway World: game rules

How real tasks turn into story, island life and rewards. Read this before any act document. Names here are the
names used everywhere; the story bible (`01-story-bible.md`) holds the lore and characters.

## The documents

| File | What it holds |
|---|---|
| `00-game-rules.md` | This file: tasks, beats, sizing, trials, side quests, rewards, the daily sync, re-engagement |
| `01-story-bible.md` | Lore, places, characters, villains, what is secretly true, player levels, tools |
| `02-act-1-washed-ashore.md` | Days 1 to 15 |
| `03-act-2-the-hermit.md` | Days 16 to 40 |
| `04-act-3-the-colony.md` | Days 41 to 75 |
| `05-act-4-the-drift.md` | Days 76 to 115 |
| `06-act-5-betrayal.md` | Days 116 to 145 |
| `07-act-6-the-wrecker.md` | Days 146 to 180, then the Keeper seasons |
| `08-unlock-table.md` | What opens on which character day |
| `09-island-life.md` | Stores, settler jobs, crafting, trade islands, market day, collections |
| `10-puzzles-tab.md` | The Puzzles tab, the daily 15 minutes, brain areas, stats |

The acts are the script. Nothing in the plot is invented at run time. AI writes only the variable parts listed
under "The daily sync" below, and always inside the script.

## One world, one story

- There is one theme: the island story. No other themes.
- Every user plays the same story. It works for anyone with a to-do list; nothing in it depends on what the
  tasks are about.
- Projects still exist, for the owner's own view: Tasks and Stats show work by project. The world does not split
  by project: every task feeds the one story the same way, whether the owner has one project or many. The story
  happens on the home island and the story islands.

## Character days

- The story is 180 character days long. A character day is not a real day.
- A character day ends when its beats are all done. Then the next one starts at once.
- A steady player finishes about one character day per real day, so the story lasts about 6 months. A fast player
  can move faster, but the island life gates (below) and the size of later days slow them down.

## Beats

A beat is one small story step: find the flint, carry the driftwood, crack one symbol of a cipher.

- Every completed task earns stars by its size, and you spend stars to take the story's steps (see "Stars and
  steps" below).

| Task size | Stars | Island goods | Extra |
|---|---|---|---|
| Small | 1 star | 1 share | none |
| Medium | 2 stars | 2 shares | none |
| Big | 3 stars | 4 shares | rolls for a chest (see rewards) |

### Stars and steps

Finished work earns stars: a small task 1, a medium task 2, a big task 3, and the day's 15 minutes of puzzles 2.
The story moves only when you spend them. Each step of a day shows on the island with its price: the first step of
a day costs 1, the last costs 3, the others 2, so a day of six steps costs 12 stars. An act file can set one beat's
price by ending its line with "(1 star)", "(2 stars)" or "(3 stars)"; a day's steps must still average between 1.5
and 2.5 stars. A step that needs goods waits for them; your stars wait with it. Stars never run out and never
expire. Keeper season steps cost the same way over each stage.

Every beat line ends with its tag, `{action place prop}`, after any price marker, which says how the step plays
on the island: what your hands do, where, and what you hold. Example:
`5. Strike the flint. Sparks, then nothing. Again. (2 stars) {strike fire flint}`.

- Action, one of: pick, carry, dig, chop, hammer, strike, fish, read, talk, search, walk, wade. It is what your
  hands do in the line. A line about someone else is `talk` at the place they are, or `search here`. A line that
  is a thought or a sight is `search here -`.
- Place: where the line happens, one of the island's places (beach, fire, wreck, spring, ruins, lighthouse,
  hollow-wood, sea-caves, lean-to, hut, garden, elias-hut, elias-house, tavern, colony, colony-1, colony-2,
  colony-3, workshop, dock, market, bunkhouse, nahla-hut, watchtower-south, watchtower-north, harbor-boom), or
  `here` when the line names no place or happens off the home island.
- Prop, the thing held, one of: flint, driftwood, rope, shell, plank, log, stone, axe, hammer, shovel, rod, fish,
  book, map, lamp, basket; `-` for none.

The build fails when a beat has no tag or a tag names an unknown action, place or prop. The tag never shows as
text. Keeper season steps have no tags and play no action.

- Every task also produces island goods (`09-island-life.md`). Story and island life move together from the same
  tasks; a task is never split by the player.
- Beats per character day grow with the story:

| Act | Days | Beats per day | Beats in the act |
|---|---|---|---|
| 1 | 1 to 15 | 6 | 90 |
| 2 | 16 to 40 | 8 | 200 |
| 3 | 41 to 75 | 10 | 350 |
| 4 | 76 to 115 | 10 | 400 |
| 5 | 116 to 145 | 12 | 360 |
| 6 | 146 to 180 | 12 | 420 |

Total 1,820 beats. These are starting values; the owner can tune them.

- Each day in an act file lists its beats in order. Beat 1 plays first. A scene line plays when the day opens; the
  cliffhanger line plays when its last beat is done.

## Gates

Some beats need something from island life before they can complete, for example "Needs: 20 timber". The beat
shows what is missing. Tasks done while a beat is gated still earn stars and produce goods, so the gate fills; the
step is taken once the goods are there, and it pays them.

Gates are what tie the story to island life, and they slow down a player who only clicks through tasks without
the island growing.

## Trials

Every ally has three trials: one puzzle, one find, one do. A trial is a set of beats inside the day script. The
screen shows the trial visually while its beats fill:

- Puzzle: the puzzle appears (a cipher, a knot board, a star chart). Each beat cracks one part with a small
  animation. The last beat reveals the answer.
- Find: a dig or search. Each beat moves the companion or the player closer; the last beat finds it.
- Do: something being built or done. Each beat adds a plank, a fish, a night of watch; the last beat finishes it.

Every puzzle trial also has a "Solve it yourself" button. Solving it for real gives a rare find. Ignoring it is
fine: tasks still finish it. The puzzle content for each trial is written in the act file.

## Side quests

Side quests are the quick, time-limited hook. They come from the player's real tasks, dressed as island requests.

- Where they show: before Day 20, as messages in bottles on the beach. Days 20 to 56, as requests pinned on Elias's
  door. From Day 57, on the tavern board.
- 3 to 5 open at a time. Each is one to three real tasks from the player's list, worded as a request from a
  character ("Mira needs 10 fish before the tide turns" = finish two named tasks).
- Each has a timer: a few hours to 2 days.
- Some chain into 3-part mini stories with a small chest at the end.
- Flash quests: now and then one appears for a few hours only.
- Golden quests: rare, with a guaranteed rare find.
- Completing a side quest gives its listed reward on top of the task's normal beats and goods.

### Missed side quests

- When the timer runs out, the reward is gone for good, and the player sees it go: the merchant sails, the chest
  washes out, the visitor leaves.
- If the reward was a story item (a map piece, a key part, a clue), it comes back later as an echo quest: a
  different request, harder (more tasks or a shorter timer), and at least 2 character days later. The player
  still gets it, just later. Echo quests are marked with a small wave icon.
- Plain rewards (coins, goods, cosmetic items) do not come back.

## Rewards

### Fixed (every task)

Stars and island goods, as in the table above.

### Variable

- Every task rolls for a bonus: rare find, companion treat, coins, or nothing. Base chance 15%. Big tasks 35%.
- Rare finds: pearls, sea glass, Tidewright tokens, star charts. Uses in `09-island-life.md`.
- Chests: every third clue marks a chest on the map. It opens on the player's next big task, or after two medium
  tasks. Chest contents: coins, rare finds, sometimes an outfit or a companion accessory. Big days (5 or more
  medium-or-bigger tasks in one real day) double the chance of a rare find in the chest.
- Golden quests: guaranteed rare find.

### Clues

Clues are numbered (Clue 1 to Clue 36) and listed in the act files where they are found. They live in the
player's journal under "The mystery". Every third clue gives a chest.

## Levels

Player levels come from the story, not from points (details in the bible):

| Level | Reached on | Unlocks |
|---|---|---|
| Castaway | Day 1 | Basic actions |
| Survivor | Day 16 | Shelter upgrades, the spyglass, Elias's requests |
| Settler | Day 41 | Settlers, jobs, crafting, raft |
| Captain | Day 76 | The sloop, trade routes, diving later in the act |
| Keeper of the Drift | Day 180 | The Helm, Keeper seasons |

Ally levels: each ally has 5 levels. Level 1 is joining. Levels 2 to 5 come from that ally's own side quests
(about 4 per level). Each level unlocks one skill, one upgrade to their home, and one chapter of their backstory
(written in the bible).

## The daily sync

Tasks sync once a day. The same run does everything AI is needed for, on the owner's Claude subscription
(`claude -p`), never the API:

1. Size every new task: small, medium or big. Rules first (estimated time, words like "draft", "ship", "call",
   project weight), and the AI corrects them. A task's size is fixed once shown.
2. Write the next real day's side quests: pick 3 to 5 real tasks, write each as a request from a character who is
   present at the player's current character day, in that character's voice from the bible. Never mention a
   character the player has not met.
3. Write echo quests for any missed story rewards.
4. Write the cliffhanger message for the day (re-engagement below), based on the next beat in the script.
5. Write settler chatter for the island (one line per present settler, in voice).
6. Reweight the Puzzles tab mix (`10-puzzles-tab.md`).

The AI never writes plot. It may only reword lines inside the script and write requests, chatter and cliffhangers
that point at what the script says happens next.

## Re-engagement

Uses the Hooked loop: trigger, action, variable reward, investment.

- Trigger: if the player has not opened the world for 2 or more real days, the sync sends a cliffhanger message
  built from the next unplayed beat. Example: "Your dog found something buried by the lighthouse. It is still
  digging." The message names the companion by the name the player gave it.
- Action: the message offers 3 quick tasks to come back with, picked from the player's list and their activities:
  one tiny work task (send 4 messages), one body task (a 20-minute run or walk), one mind task (20 pages, or the
  15 minutes of puzzles). Doing any one of them plays the next beat.
- Variable reward: coming back after 2 or more days always opens a "while you were away" find: one roll with
  double rare-find odds.
- Investment: every session ends on a small choice that loads the next one: name something, choose who gets the
  new hut, pick what to craft next, choose which settler goes to the market. Choices are listed in the act files
  as "Choice:".

## Things that never happen

- No streak counters and no streak penalties.
- Nothing on the home island is ever destroyed.
- No plot written by AI.
- No real money anywhere.
- A missed side quest is the only thing that is lost, and only its non-story reward.

## Numbers the game reads

The game reads these numbers, not the sentences above. Change both together.

```json
{ "roll": { "base": 0.15, "big": 0.35 }, "bigDayTasks": 5 }
```
