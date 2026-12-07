# Markdown tasks

Reads checkboxes in markdown files, for example an Obsidian vault, and sends them as tasks, so they move your story
and side quests can ask for them. It only reads; it never changes a file.

```
node adapters/markdown-tasks/sync.mts <folder> --dry-run   # counts boxes, sends nothing
node adapters/markdown-tasks/sync.mts <folder>
```

- `- [ ] Call the bakery` sends `task_opened`; `- [x] Call the bakery` sends `task_done`. `*` and `+` bullets work.
- The project is the `project:` line in the file's front matter, or else the name of the folder the file is in.
- A task is its file plus its text: editing a box's text makes it a new task.
- Only changes since the last run are sent. Unchecking a done box reopens the task.
- Folders starting with `.` and `node_modules` are skipped.

The simplest way to keep it current on a Mac: give the folder to the daily sync's installer (`npm run sync:install`,
"Notes folder"). Its 15-minute check then reads the folder. Or run it on your own schedule, for example every hour with cron:

```
0 * * * * cd /path/to/castaway-world && /usr/bin/node adapters/markdown-tasks/sync.mts /path/to/notes
```

It finds your world through `WORLD_URL` and `WORLD_API_KEY`, or `~/.castaway-world/config.json`. What it sent is
remembered in `~/.castaway-world/markdown-tasks-state.json`.

Try it with the example folder: `node adapters/markdown-tasks/sync.mts adapters/markdown-tasks/example --dry-run`.
