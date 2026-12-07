# Event contract

Everything in your world comes from events. An event is one thing that really happened: a task finished, a post
published, an article written. Events are append-only: once stored, they are never changed or deleted (the database
refuses).

Every piece of work counts as a task of a size: small, medium or big. Its size earns stars (1, 2 or 3), which the
owner spends on the story's steps, and makes goods for the island (1, 2 or 4 shares). The rules are in `docs/story/00-game-rules.md` and
`docs/story/09-island-life.md`; the code is `engine/sizing.ts`, `engine/progress.ts` and `engine/goods.ts`.

Only `task_done` is needed: send `task_opened` too and side quests can ask for your open tasks. The other work types
(outreach, interviews, posts and the rest) are there for people who track them; leave them out if you do not.

The schema lives in `engine/events.ts` (zod). This page explains it.

## Shape

```json
{
  "id": "todoist-1234-done",
  "type": "task_done",
  "project": "Bakery",
  "occurredAt": "2026-11-20T07:00:00-08:00",
  "source": "todoist",
  "value": 1,
  "meta": { "taskId": "1234", "title": "Email the flour supplier", "minutes": 10 }
}
```

| Field | Rules |
|---|---|
| `id` | Required. 1 to 128 letters, digits, `.` `:` `-` `_`. Your own id. Sending the same id twice stores it once. Prefix it with your source (`todoist-1234`) so two tools never collide. |
| `type` | Required. One of the types below. |
| `project` | Required for work types, left out for habits and `task_sized`. 1 to 64 characters. The project island it belongs to. |
| `occurredAt` | Required. ISO 8601 date and time with a time zone (`Z` or `-08:00`). Not more than 1 hour in the future. Past dates are fine (backfill). |
| `source` | Required. 1 to 64 lowercase letters, digits, `-` `_`. Which tool sent it. `builtin` is reserved for World's own tasks and refused by the API. |
| `value` | Optional number. Stored as given; it changes nothing. |
| `meta` | Optional object, at most 4096 bytes as JSON. Required for some types, see below. |

## Types

| Type | Counts as | Needs in `meta` |
|---|---|---|
| `task_opened` | nothing (the task shows, with its size) | `taskId` (the tool's own id), `title`; optional `size`, `minutes` |
| `task_done` | the task's size | `taskId`, `title`; optional `size`, `minutes` |
| `task_dropped` | nothing (the task leaves the open list) | `taskId`, `title` |
| `outreach_sent` | small | |
| `post_published`, `learning_done`, `interview_practice` | medium | |
| `article_written`, `shipped`, `sale_or_client` | big | |
| `metric` | nothing | `name` (for example `CAC`), `value` (number), `unit` (for example `$`) |
| `milestone` | nothing | |
| `habit_done` | the habit's size; no project, goods go to food | `habitId`, `name`, `size` |
| `task_sized` | nothing (corrects an open task's size once) | `taskSource`, `taskId`, `size` |
| `choice_made` | written by World itself; the API refuses it | `key`, `value`; `key` is a story choice or `season:<n>:helm`, `season:<n>:branch`, `season:<n>:name` |
| `trial_solved` | written by World itself; the API refuses it | `trial` |
| `side_quest_posted` | written by World itself; the API refuses it; the daily sync writes these too | `giver`, `place`, `kind`, `text`, `tasks`, `deliver`, `coins`, `until`, `reward`, `chain`, `echoOf` |
| `side_quest_dropped` | written by World itself; the API refuses it | `quest` |
| `settler_moved` | written by World itself; the API refuses it | `settler`, `job` |
| `crafted` | written by World itself; the API refuses it | `item`, `paid` |
| `built` | written by World itself; the API refuses it | `item`, `x`, `z`, `turn`, `paid` |
| `sold` | written by World itself; the API refuses it | `where`, `good`, `amount`, `coins` |
| `bought` | written by World itself; the API refuses it | `week`, `index`, `good`, `paid` |
| `festival_held` | written by World itself; the API refuses it | `paid` |
| `beachcombed` | written by World itself; the API refuses it | `after`, `pick`, `name` |
| `furnished` | written by World itself; the API refuses it | `piece`, `x`, `z`, `turn` |
| `world_visited` | written by World itself, once per day when the world opens; the API refuses it | `gap` (real days since the last visit, null on the first) |
| `puzzles_done` | medium; written by World itself when the day's puzzle time reaches 15 minutes; the API refuses it | `day` (YYYY-MM-DD) |
| `step_taken` | written by World itself when the owner takes a story step and pays its stars; the API refuses it | `key` ("d12.3": Day 12, beat 3; "s2.1.4": season 2, stage 1, beat 4) |

The owner can change the size of each fixed type in setup (step 4, "How much each kind counts", listed once a kind has arrived). That is stored in the
database; the code's defaults are never edited for one person.

A task counts once: only the first `task_done` for a `source` + `taskId` counts, even if the task is reopened and
finished again.

## Task sizes

A task gets its size the moment it first arrives (`task_opened` or `task_done`), and shows with it at once
(`tasks.size`, `sizedBy: "rules"`, `shownAt`). The rules, in order:

1. `meta.size` from the source, as given.
2. `meta.minutes`: under 20 is small, up to 90 is medium, longer is big.
3. The first sizing word in the title: "email", "reply", "send" are small; "draft", "call", "plan", "fix" are medium;
   "ship", "launch", "publish" are big (the full lists are in `engine/sizing.ts`).
4. Otherwise the owner's size for `task_done` (medium unless changed).

A heavy project moves a word or fallback size up one step, a light one down. A later event never changes the size,
except one `task_sized` from the daily sync while the task is still open. A task done before any sync keeps its
rules size.

## Tasks

`task_opened` and `task_done` keep the tasks list in step with your to-do tool. One row per `source` + `taskId`. The
newest event wins (title, project, open or done); an event older than the last one applied changes nothing, so events
can arrive in any order. A `task_opened` after a `task_done` reopens the task. A `task_dropped` (the task was parked or deleted in its own tool) takes an open task off the list; it never
undoes a done task, and a newer `task_opened` brings it back.

Tasks made inside World write the same events with source `builtin`, so there is one pipeline for everything.
Habits logged on the Tasks tab are written with source `manual` and an id starting `manual-habit-`.

## API

Both endpoints need the header `Authorization: Bearer <key>`. Two keys work: `WORLD_API_KEY` from the environment,
and the key made in setup step 4 or 6 (copy it there; "New key" replaces it).

`POST /api/events` with one event:

- `201 {"status":"stored","id":"..."}`
- `200 {"status":"duplicate","id":"..."}` when that id is already stored
- `400 {"error":"invalid","issues":[{"path":"occurredAt","message":"..."}]}` or `400 {"error":"bad_json"}`
- `401 {"error":"unauthorized"}`

`POST /api/events?dryRun=1` checks one event and stores nothing:
`200 {"status":"dry_run","id":"...","duplicate":false,"size":"big"}`. `size` is `null` for types that count as
nothing and for duplicates.

`POST /api/events/batch` with a JSON array of 1 to 500 events. All or nothing: if any event is invalid, nothing is
stored and the issue paths start with the event's index (`1.occurredAt`).
`200 {"stored":2,"duplicates":1}`.

## Adding a type

1. Add it to `WORK_TYPES` (or `PROJECTLESS_TYPES`) in `engine/event-types.ts`, and a label in `EVENT_LABELS`. If it
   needs fields in `meta`, give it its own entry in `eventSchema` in `engine/events.ts`.
2. If it is work of a fixed size, add it to `TYPE_SIZES` in `engine/sizing.ts`.
3. Add a row to the table above.

## Recap

`GET /api/recap?period=week` or `?period=month` (key needed) returns what a period added, as JSON with a plain-text
`text` field. Add `&format=text` for the text alone.

- `week`: the 7 days ending yesterday, in the owner's time zone.
- `month`: the last finished calendar month; `&month=YYYY-MM` picks another one (the current month is allowed and
  marked `"partial": true`; a future month is a 400).

Fields: `period`, `label`, `startDay`, `endDay` (the day after the last), `partial`, `story` (`dayFrom`, `dayTo`,
`beats`), `clues` (clue numbers found), `goods` (units made per good), `settlers` (names who joined), `projects` (`project`,
`label`, `tasks`: work done per project in the period, most first), `beacons` (`id`, `title`, `at`, `place`: milestone beacons lit in the
period), `puzzles` (`done`, `right`, `minutes`), `text`.
