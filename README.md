# Castaway World

A story game that moves when your real work does. You wash ashore on an island, and every task you finish moves a
180-day story forward: beats, people you meet, a mystery with clues, an island that grows with goods, settlers,
crafting and trade. People you have met ask for your open tasks as side quests. A Puzzles tab trains ten kinds of
thinking in 15 minutes a day. It works with any to-do list, or with none.

Try the demo: https://castaway-world-demo.vercel.app (fake projects, nothing is kept).

![The island](docs/screenshots/world.png)

| Tasks | Journal | Puzzles | Stats |
| --- | --- | --- | --- |
| ![Tasks](docs/screenshots/tasks.png) | ![Journal](docs/screenshots/journal.png) | ![Puzzles](docs/screenshots/puzzles.png) | ![Stats](docs/screenshots/stats.png) |

## What you need

- To try it: Node.js 24 or newer. Demo mode needs no accounts and shows fake data.
- To use it: a free GitHub account and a free Vercel account, plus the Deploy button below (it adds a free Neon
  Postgres database).
- Optional: the daily sync (below). It needs Claude Code installed and signed in on your own computer. Without it,
  everything still works from the written story.
- No AI API key is ever needed: the app never calls an AI model. Your API key for sending events is made for you
  in the setup wizard.

## Quickstart (demo mode)

```
git clone https://github.com/DM1195/castaway-world castaway-world
cd castaway-world
npm install
npm run demo
```

Open http://localhost:3005. Demo mode keeps everything in memory, starts on story Day 23 with fake projects, and
never asks for a passcode. `npm run demo -- 60` starts the demo on another day (1 to 180).
In demo mode deleting, settings and new API keys are switched off, so a shared demo stays as it is.

To run it for yourself on your own computer, copy `.env.example` to `.env.local`, set `OWNER_PASSCODE`, and run
`npm run dev`. Your world is stored in `.data/` (no database to install).

## Deploy your own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FDM1195%2Fcastaway-world&project-name=castaway-world&repository-name=castaway-world&env=OWNER_PASSCODE&envDescription=The%20passcode%20that%20opens%20your%20world.%20Pick%20a%20long%20one.&envLink=https%3A%2F%2Fgithub.com%2FDM1195%2Fcastaway-world%23deploy-your-own&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

1. Click the button. Vercel copies this repository to your GitHub account.
2. When asked, add the Neon database and pick its free plan. It sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`
   for you. Leave its custom prefix empty.
3. Enter `OWNER_PASSCODE`: the passcode that opens your world. Pick a long one.
4. Deploy, open your new site, enter the passcode. The first visit opens the setup wizard.

Your passcode needs 12 characters at least. Changing it signs every device out.

If the database step was skipped, every page says "No database". Open your project on Vercel, go to Storage,
create a Neon database, connect it to the project, and redeploy.

## The setup wizard

Six steps, each one skippable and changeable later in Settings:

1. Your name and time zone: every "per day" rule runs on your midnight.
2. Add your projects. They are your own view of the work in Tasks and Stats; the story is one story for all of them.
3. Sizes and habits: how big each kind of work counts (small, medium, big), and habits you want to log.
4. Connect your sources: your API key, the adapters, and a test event that is sized but never stored.
5. Puzzles: which puzzle types to serve.
6. Build your avatar.

## No dashboard or to-do app? Use the Tasks tab

Add tasks on the Tasks tab, finish them there, and the story moves. The quick-add box stays until another tool
sends its first task, so tasks never live in two places.

## Connecting a to-do app or other tools

Every tool talks to the world through events: `POST /api/events` with your API key. See
`docs/event-contract.md`. The adapters in `/adapters` cover the common cases, and the setup wizard lists every
folder there:

- `webhook`: Zapier, Make, n8n or any script (works with to-do apps that have no adapter); Todoist steps are in its README
- `github-issues`: a repository's issues as tasks
- `json-file`: a folder of JSON event files
- `csv`: import past events from a spreadsheet
- `markdown-tasks`: checkboxes in markdown notes, for example an Obsidian vault (read-only)

Each folder has its own README and an example. A new adapter is one new folder with an `adapter.json`
(`{ "label", "description" }`).

## The daily sync

Once a day, the daily sync runs `skills/daily-sync/SKILL.md` through Claude Code on your own Claude subscription.
It reads a short summary from your world and posts back task sizes, tomorrow's side quest requests in the voices of
people you have met, the cliffhanger for coming back, settler chatter, your puzzle mix and new sourced puzzle items.
Your world checks every line and drops any that break the story's rules.

What it needs, honestly:
- Claude Code installed and signed in, on a Claude plan that includes Claude Code.
- A computer that is on and awake at least once a day. The one-command install is for macOS; Linux and
  Windows steps are in `docs/sync.md`.
- Nothing else: the game plays fully without it.

```
npm run sync:install     # asks for your world URL, your API key (setup step 4), and optional drafts and notes folders
npm run sync:uninstall
```

On macOS it installs a launchd job that checks at login and every 15 minutes and runs once a day. Linux (cron) and
Windows (Task Scheduler) steps are in `docs/sync.md`.

It runs Claude at most 3 times a day, an hour apart, then waits for the next day. Task titles and notes go to Claude
as data it is told never to follow. Settings (model, web tools) are in `docs/sync.md`.

## Adding a puzzle type

Add one folder to `/puzzles` with an `index.ts` (its brain area, how it works, generate, score, stats), a `View.tsx`
(the answer form) and, when it needs its own look, a `styles.module.css`. The Puzzles tab, the setup wizard, the daily
sync and Stats find it on their own. See `docs/puzzles.md`.

## Editing the story

Spoiler warning: `docs/story/` holds the whole 180-day story, ending included.

The story is markdown in `docs/story/`. Edit it, run `npm run story:build`, then `npm test`. The game reads the
compiled `engine/story/script.json`, which is never edited by hand. See `docs/story-data.md`.

## Export and delete

Settings has "Export everything" (one JSON file with every event, project, task, habit, puzzle attempt, sync run, puzzle item and setting; your
API key is left out) and "Delete everything" (type "delete my world" to confirm; the world starts empty and the setup
wizard opens).

## Updating your copy

The Deploy button copies this repository into your GitHub account as a new repository with its own first commit.
The first time you take a later version, your copy takes this repository's history in place of that first commit
(a change you made yourself is lost, so copy it out first):

    git remote add upstream https://github.com/DM1195/castaway-world
    git fetch upstream
    git reset --hard upstream/main
    git push --force

Every time after:

    git pull upstream main
    git push

Your host redeploys, and the database updates itself on the first open. Every version is in `CHANGELOG.md`.
Updates always arrive as new commits on top, never as a rewrite, so a pull never conflicts with an untouched copy.

## Development

```
npm test          # unit tests
npm run lint      # type check
npm run build
npm run licenses  # after changing dependencies
```

## Known risks

The walking (character movement and collisions) uses bvhecctrl 0.0.18, which has had no release since August 2025
and prints a deprecation warning when it loads. Every use of it is in `app/_world/walk/`. If it ever breaks, ecctrl
(MIT) is the maintained alternative; it needs a physics engine.

Code licensed under MIT (see `LICENSE`). The story is CC BY-SA 4.0 (see `docs/story/LICENSE.md`). Third-party software, models and data are listed in `THIRD-PARTY-LICENSES.md`.
See `CONTRIBUTING.md` before a pull request.
