# CSV import

Imports events from a CSV file, for example history exported from a spreadsheet.

```
node adapters/csv/import.mts <file.csv> --dry-run   # reads and shows the first rows, sends nothing
node adapters/csv/import.mts <file.csv>
```

Columns: `id`, `type`, `project`, `occurredAt` (ISO time with a zone, for example `2026-11-29T07:30:00Z`),
`source`, `value` (optional), and any `meta.<name>` columns (numbers stay numbers). A row with an empty `id` gets
one made from its contents, so importing the same file twice stores nothing new. Metric events need
`meta.name`, `meta.value` and `meta.unit`. Task events need `meta.taskId` and `meta.title`.

It finds your world through `WORLD_URL` and `WORLD_API_KEY`, or `~/.castaway-world/config.json`. Rows go in
batches of 500; a batch with any bad row is refused whole, with the reason, and nothing in it is stored.

See `example.csv`.
