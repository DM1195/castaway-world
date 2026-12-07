# Contributing

Thanks for helping. Castaway World stays small on purpose, so a few rules:

- Simplest code that fully solves the problem: fewest files, fewest moving parts, fewest dependencies. A new
  dependency needs a one-line reason in the pull request, and `npm run licenses` afterwards.
- The planned places to extend are puzzle types (`/puzzles`, see `docs/puzzles.md`) and adapters (`/adapters`, one
  folder each with an `adapter.json`, a README and an example). Most contributions fit in one new folder there.
- The story is data: edit `docs/story/` and run `npm run story:build` (see `docs/story-data.md`). Never edit
  `engine/story/script.json` by hand.
- Events are the only source of truth and are never changed or deleted. Everything the world shows must trace back
  to an event.
- The app never calls an AI model and never needs an AI key. AI work belongs in the daily sync
  (`skills/daily-sync/SKILL.md`, `docs/sync.md`).
- Puzzle items with factual answers need a real answer and an https source. Never make one up.
- No notifications, emails or streak penalties. Random rewards are seeded from events.
- Anything per day uses the owner's time zone.
- In text people read: no em dashes, no emoji.

Before a pull request:

```
npm run lint
npm test
npm run build
```

Keep demo data fake. Never commit keys, passcodes or `.env.local`.

Every pull request runs the same checks on GitHub (.github/workflows/check.yml), plus a secret scan and the browser test.
