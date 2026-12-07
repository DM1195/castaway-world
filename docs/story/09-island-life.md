# Island life

The daily layer under the story. The same tasks that move the story produce goods. Goods fill the stores that keep
the colony working, pay for the story's gates, and pay for building, crafting and trade. All numbers here are
starting values the owner can tune.

## Goods

| Group | Goods | Starts on |
|---|---|---|
| Stores (used up daily) | Food, Water, Firewood | Day 3 (food), Day 5 (water), Day 28 (firewood daily use) |
| Materials | Timber, Stone, Fibre, Iron | Day 1 (timber), Day 11 (fibre), Day 12 (stone, from the ruins), Day 41 (iron, by salvage) |
| Money | Coins | Day 52 (first Saltcomb trade) |
| Rare finds | Pearls, Sea glass, Tidewright tokens, Star charts | Variable rewards and chests |

These replace every older resource in the build (timber, gold, ink, stars, vitality). See the build prompt.

## How tasks become goods

- A task produces shares by size: small 1, medium 2, big 4 (`00-game-rules.md`). One share is 5 units of one good.
- Days 1 to 40 (no settlers with jobs yet): the player makes every share. Shares go, in order, to:
  1. the good the current gated beat needs,
  2. the good the next gated beat in the script needs,
  3. the lowest store,
  4. timber.
- From Day 41: every working settler adds shares. Each completed task gives the player's shares (as above) plus one
  share from each settler on a job, in that job's good.
- Better tools: the workshop (Day 67) adds 50% to timber, stone and fibre shares. The net (Day 52) doubles fishers'
  food.
- Project tasks are the same: a task from any project gives the same shares. A small boat animation carries them
  from that project's island to the home island.

## Stores and daily use

Every real day at the owner's local midnight:

- Each person in the colony (the player included) eats 1 food and drinks 1 water.
- The lighthouse burns 2 firewood (from Day 28). From Day 65, the colony burns 1 firewood per 4 people.
- Stores have a cap that grows with buildings (the hut, then storehouse upgrades in the workshop).

### When a store is empty

- Settlers stop working. Not grumbling: they stop. Jobs produce nothing until the store is above zero again.
- Their chatter says so ("No food, no fishing. Sorry, Captain.").
- The player's own shares go to the empty store first, so one good day restarts everything.
- Story beats still move; only gates and goods slow down.
- Nothing is lost or destroyed. The healer (Nahla, from Day 114) restarts stopped settlers one day sooner.

## Settlers and jobs

Allies and plain settlers all take jobs. Jobs auto-pick each morning at the sync: each settler moves toward the
lowest store, or the good the next gate needs. When a settler changes job, they say so in a dialogue bubble, in
their voice, like a mobile game: "I'm good with nets. I'll take the boats today." The player can tap a settler and
move them; that holds for the day.

| Job | Good | Who is good at it (double shares) |
|---|---|---|
| Fisher | Food | Mira, Teo |
| Farmer | Food | Hana |
| Water carrier | Water | anyone |
| Woodcutter | Timber and firewood (half each) | Jory |
| Quarrier | Stone | Pell |
| Weaver | Fibre | Ama when visiting, anyone |
| Salvager / Smith | Iron | Bram |
| Trader | Coins | Oona |
| Scholar | No goods. Doubles the chance of a star chart in chests | Elias |
| Healer | No goods. Stopped settlers restart a day sooner; companion treats | Nahla |
| Shipwright | No goods. Gates that need boats need 20% less timber | Bram |

Silas takes Woodcutter, then Scholar's helper (Day 75 onward). He is very good at it. That is the point.

Each ally has 4 or 5 job lines in their voice. The sync writes the daily chatter inside these voices
(`01-story-bible.md`).

## Crafting (workshop, from Day 67)

| Item | Cost | Effect |
|---|---|---|
| Better axe | 10 iron, 5 timber | +25% timber |
| Better saw | 10 iron, 5 timber | +25% stone |
| Storehouse | 60 timber, 40 stone | Store caps x2 |
| Second storehouse | 120 timber, 80 stone, 10 iron | Store caps x3 |
| Rain barrels | 20 timber, 5 iron | +1 water share per day without tasks |
| Smokehouse | 40 timber, 20 stone | Food spoils never (food cap +50%) |
| Fish traps | 15 fibre, 10 timber | +1 food share per day without tasks |
| Furniture set | 30 timber, 10 fibre | Decoration for any hut |
| Lanterns | 5 iron, 5 fibre | Decoration; night scenes glow |
| Boat paint | 2 pearls or 30 coins | Cosmetic for the sloops |

## Building and decorating

Story buildings come from the script. Extra buildings and decoration are bought any time once unlocked:

- Paths, fences, benches, flower beds, a well, a bathhouse, a bell tower, a statue (after Day 73), banners.
- Sea glass decorations: windows, mosaics, a sea glass path (5 to 20 sea glass each).
- Everything placed stays forever.

## Trade islands

| Island | Opens | Buys | Sells |
|---|---|---|---|
| Saltcomb | Day 52 | Food, timber | Salt (food lasts), rope (fibre), nets |
| Ember Isle | Day 85 | Fish, rope, coins | Spices, dyes, ember root |
| Stillwater Monastery | Day 85 | Salt, food | Books (lore entries for the journal), paper |
| The Floating Market | Day 85, Sundays only | Pearls, sea glass, coins | Rare finds, outfits, companion accessories |

Trade contracts appear as tavern side quests ("Ember Isle wants 30 rope in 2 days").

## Market day

Every Sunday in the owner's time zone:

- The market square fills (from Day 86; before that, the beach).
- Sell surplus goods for coins at the week's prices.
- The Floating Market docks with 5 rare items.
- A "this week's haul" card shows everything the colony made that week, by settler and by project.

## Collections

Shown in the journal. Each finished set gives a cosmetic reward.

| Collection | How it fills | Reward |
|---|---|---|
| Shells (12) | Beachcombing and chests | Shell path |
| Fish (16) | Fishing jobs log new species | A mounted fish in the tavern |
| Sea glass colors (8) | Variable rewards | Stained window in the lighthouse |
| Constellations (12) | Named in the story by Elias and Nahla | Star map on the tavern ceiling |
| Ally keepsakes (7) | One per ally reaching level 5 | A keepsake shelf in your hut |

## Rare finds

| Find | Uses |
|---|---|
| Pearl | Trade (worth 30 coins), boat paint, some gates (Day 100) |
| Sea glass | Decorations |
| Tidewright token | Needed for the Tide Key (5 on Day 134); otherwise a collector's item |
| Star chart | Marks a dig site |

Tidewright tokens are guaranteed in the chests marked by clues 9, 15, 21, 24 and 27, so the Day 134 gate can
always be met. Any extra tokens are a bonus.

## Beachcombing (the 2-minute moment)

- Open the island, do one tiny task (or one puzzle), and pick up something from the tide line: a shell, a bottle,
  sea glass.
- It's the quick, satisfying hit, and it is always a real tiny win.

## Milestone beacons

- Real-world wins (first client, 100 outreach messages, and so on) are milestone beacons: lit beacons on the home
  island's east cliffs, one per win, whatever project it came from.
- They are trophies only. They are not the story's lighthouse. Use "milestone beacon" everywhere so the two never
  get confused.

## Festivals

- The first festival is in the story (Day 73). After that, a festival can be thrown once every 28 real days for
  50 food and 20 coins.
- A festival gives every settler a level-progress bonus for their next side quest, a chest, and a scene.
- The festival of lights becomes yearly from Keeper season 6.

## Numbers the game reads

The game reads these numbers, not the sentences above. Change both together.

```json
{
  "shareUnits": 5,
  "festival": { "everyDays": 28, "cost": "50 food and 20 coins" },
  "life": {
    "eat": { "food": 1, "water": 1 },
    "lighthouse": { "from": 28, "firewood": 2 },
    "colonyFirewood": { "from": 65, "firewood": 1, "perPeople": 4 },
    "settlers": { "from": 41, "shares": 1, "bestFactor": 2 },
    "workshop": { "from": 67, "bonus": 0.5, "goods": ["timber", "stone", "fibre"] },
    "net": { "from": 52, "fisherFactor": 2 },
    "healerFrom": 114
  }
}
```
