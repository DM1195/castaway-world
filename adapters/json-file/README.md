# JSON files

Watches a folder. Each `.json` file in it holds one event or a list of events (see `docs/event-contract.md`).
A new or changed file is sent once; files are never moved or changed.

```
node adapters/json-file/watch.mts <folder>          # keeps watching
node adapters/json-file/watch.mts <folder> --once   # sends what is there, then stops
```

It finds your world through `WORLD_URL` and `WORLD_API_KEY`, or the config `npm run sync:install` saved in
`~/.castaway-world/config.json`. What it sent is remembered in `~/.castaway-world/json-file-state.json`; delete
that file to send everything again (event ids keep a resend from counting twice).

Try it with the example: `node adapters/json-file/watch.mts adapters/json-file/example --once`.
