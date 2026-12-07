# The daily sync

Once a day the daily sync does the writing the story needs: it sizes new tasks, writes tomorrow's side quest
requests and echo quests in the voices of people you have met, the cliffhanger for coming back, a line of chatter
per settler, the puzzle mix per brain area, and sourced puzzle items. It runs through Claude Code on your existing
Claude subscription; the app itself never calls an AI model and never needs an AI key.

Without it, everything still works: tasks keep their rules size, side quests use the written lines in
`docs/story/11-written-content.md`, the cliffhanger is the script's own, settlers say their job lines, and puzzles
adapt with the built-in rules.

## What it does

0. If the config names a notes folder, every check first reads its markdown checkboxes and sends what changed as
   tasks (the Markdown tasks adapter, `adapters/markdown-tasks`). It logs only when something was sent or failed,
   and a missing folder never stops the daily run.
1. `scripts/sync.mts run` checks a stamp file. If today's run (your time zone) is done, it exits at once.
2. It fetches a compact summary from `GET /api/sync` (API key needed): the story day and its next beats, the people
   you have met and their voices, tasks new since the last run, every open task (and whether a request holds it), side quests, the last 14 days of
   puzzles by brain area, and answers to score.
3. It runs `claude -p --model sonnet --max-turns 40` with `skills/daily-sync/SKILL.md` and the summary as the
   prompt. Claude gets only read and web tools (Read, Glob, Grep, WebFetch, WebSearch), plus read access to your
   drafts folder when you set one. It cannot run commands or write files.
4. The runner posts Claude's JSON reply to `POST /api/sync`. The world checks every line on its own and drops (and
   logs, in `sync_runs.dropped` and the reply) any line that names someone you have not met, a day past your
   current one, a task that is not open, or a factual item without two sources on different sites.
5. Offline, or Claude Code signed out: it logs the reason and tries again at the next check.

Files, all in `~/.castaway-world/`: `config.json` (world URL, key, time zone, drafts folder, path to claude),
`sync-state.json` (time of the last run), `sync-stamp` (day of the last run), `sync.log` (last 30 days).

## Install (macOS)

```
npm run sync:install
```

It asks for the world URL, the API key (setup step 4), an optional drafts folder and an optional notes folder, checks the key against the
world, and installs a launchd agent (`~/Library/LaunchAgents/com.castaway-world.sync.plist`) that checks at login
and every 15 minutes. `npm run sync:uninstall` removes the agent and keeps your config and log.

## Linux (cron)

Run `npm run sync:install` once to write the config (it skips launchd on Linux), then add to `crontab -e`:

```
@reboot  cd /path/to/castaway-world && /usr/bin/node scripts/sync.mts run
0 * * * * cd /path/to/castaway-world && /usr/bin/node scripts/sync.mts run
```

## Windows (Task Scheduler)

Run `npm run sync:install` once to write the config, then in PowerShell:

```
$action = New-ScheduledTaskAction -Execute "node.exe" -Argument "scripts\sync.mts run" -WorkingDirectory "C:\path\to\castaway-world"
$triggers = @((New-ScheduledTaskTrigger -AtLogOn), (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Hours 1)))
Register-ScheduledTask -TaskName "Castaway World daily sync" -Action $action -Trigger $triggers
```

## Settings

Optional keys in `~/.castaway-world/config.json`:

- `model` (default "sonnet"): any model name Claude Code accepts.
- `web` (default true): false leaves out web pages, and then no sourced puzzle items are written.
- `passes`: absolute paths of modules run at every check, each exporting `pass(ctx)` that returns lines to log. See
  `PassContext` in `scripts/sync.mts`.

Limits: one run at a time (a lock file, freed after 40 minutes), and at most 3 Claude runs a day, an hour apart.

## The daily sync's endpoint

- `GET /api/sync?since=<ISO time>` returns the summary the skill reads: `today`, `timeZone`, `story` (the day, its
  title, today's unplayed beats, the cliffhanger, tomorrow's beats and the companion), `characters`, `givers`,
  `settlers`, `newTasks`, `openTasks`, `quests`, `echoDue`, `projects`, `types` (each type's brain area, whether it is
  on and whether it takes items), `areas` (the last 14 days per brain area), `last` (the last plan and area
  weights), `attempts` finished after `since` (at most 500), `toScore` (answers waiting for a quality
  score, at most 20; oldest first, of the sync-scored types edit-drill, alternate-uses and what-if), `itemCounts` and `draftItemIds`. The exact list is in `skills/daily-sync/SKILL.md`, "Input".
  Never the solutions.
- `POST /api/sync` takes `{ sizes?, requests?, echoes?, cliffhanger?, chatter?, areaWeights?, plan?, items?, scores? }`
  and replies with `SyncResult`: `plan` and `areaWeights` and `cliffhanger` are true when kept, `sizes`, `requests`,
  `echoes` and `chatter` are counts kept, `items` is `{ stored, duplicate }`, `scores` is `{ stored, skipped }`, and
  `dropped` lists each line the world refused as `{ kind, line, reason }`. A plan naming an unknown type is a 400.
  Every other part is checked line by line, so one bad line never blocks the rest. A quality is set once per answer. For alternate-uses and what-if it also replaces the answer's score, and correct becomes quality >= 0.5; an edit drill keeps its length score.
