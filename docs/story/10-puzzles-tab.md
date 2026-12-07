# The Puzzles tab

Brain training, separate from the island. It is not a place in the world and it is never locked. The current
Observatory becomes this tab.

## What changes from the current build

- Name: "Puzzles" everywhere (tab, page, docs). "Observatory" is removed completely.
- No entry cost. Puzzles never cost anything.
- Puzzles still never earn island goods directly. But the daily 15-minute session counts as one completed task
  (below), so it moves the story like any task.
- The six existing types stay: fermi, calibration, mental-math, edit-drill, logic-grid, chess.

## The daily 15 minutes

- A built-in daily task, "15 minutes of puzzles", on the task list every day.
- Pressing Start begins a random mixed session. Puzzles come one after another until 15 minutes of puzzle time is
  used.
- The mix is weighted toward the player's weakest areas (stats below), with at least 3 different areas in every
  session so it never feels like a drill.
- Finishing the 15 minutes completes the task: it counts as a medium task (1 beat, 2 shares).
- The player can keep playing after 15 minutes. Extra time is free play and counts nothing extra.
- One "Solve it yourself" story puzzle (from a trial) can be played from here too, when one is open.

## Brain areas and puzzle types

Ten areas. Each existing type is mapped to one; new types fill the gaps. Every type is one folder in `/puzzles`,
auto-checked unless marked.

| Area | Types (existing in bold) |
|---|---|
| Problem solving | **logic-grid**, sequencing puzzles (river crossing, ordering), sudoku variants |
| Critical reasoning | flawed argument (spot the error), assumption finder, strengthen or weaken (LSAT style) |
| Math | **mental-math**, number sequences, KenKen |
| Analytics | **fermi**, **calibration**, read-the-chart questions, misleading stat (spot the trick) |
| Language | **edit-drill**, anagrams, word ladders, word groups (four groups of four) |
| Memory | n-back, pattern recall, card matching |
| Imagination | remote associates (three words, find the link), alternate uses (scored by the daily sync), what-if scenarios (scored by the daily sync) |
| Spatial | mental rotation, paper folding, tangram fit |
| Attention and speed | spot the difference, reaction tests, symbol search |
| Strategy | **chess**, Go problems, Nim-type games |

Types scored by the daily sync are answered now and scored overnight; the score shows the next day.

## Stats

- Score per area over time (0 to 100), with a weekly trend line.
- Accuracy and average speed per type.
- Strongest and weakest areas this month.
- Minutes played per week.
- No streak counter.

## How the mix adapts

- The daily sync reads the last 14 days of attempts and sets each area's weight for tomorrow: weaker areas get more
  weight, but no area drops below 5% and none goes above 30%.
- Difficulty per type keeps the current rule (up after three scores of 0.8 at a level, down after two under 0.4).
- The sync never writes a report for the player to read. Its only output is a better mix tomorrow.
