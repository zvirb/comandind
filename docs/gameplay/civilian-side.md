# The civilian side

A side of its own, run by the computer, that builds the towns and leads the people in them. It wants to live, not to win.

**Markus, 28 Dec 2026:** "Add a civilian "player" that can build new buildings and direct the civilians in general"

Until now towns are placed at the start and only ever lose houses, and each townsperson follows a daily routine. The civilian side adds somebody who decides.

## How it thinks

```mermaid
flowchart TD
  A[Looks at each town<br>every 10 seconds] --> B{Danger?}
  B -->|yes| C[Shelter, evacuate,<br>call for help]
  B -->|no| D{Short of food,<br>water or light?}
  D -->|yes| E[Ration, plant fields,<br>buy, ask a side]
  D -->|no| F{Hurt, sick,<br>homeless or in ruins?}
  F -->|yes| G[Heal, repair, rebuild]
  F -->|no| H{Materials left?}
  H -->|enough above<br>the reserve| I[Build what the<br>town lacks most,<br>then wait 8 minutes]
  H -->|no| J[Work, trade, celebrate]
```

One civilian side for the whole map. Each town has a mayor with a purse, a stock and a temper of its own, so towns differ: careful, busy, proud, stubborn.

## What it builds

| Need | Builds |
|---|---|
| Homeless people, refugees | Tents first, then homes |
| Hunger | Fields, farm, mill, bakery, cold store |
| Thirst, dark streets | Well, water tower, small power plant, lamps |
| Sickness, wounded | Clinic, then a hospital |
| Fires, thieves | Fire station, police station |
| Shelling, air raids | Cellars, shelters, sandbags, warning siren |
| Trade | Market, warehouse, petrol station, station platform, jetty |
| Growth | School, workshop, shops, street, bridge |
| Joy, when all else is there | Park, cinema, sports ground, church or mosque |

- Kinds, numbers, places and street widths follow the town rules (`TW01`), in the look of the region.
- Real people build: a cart brings materials, scaffolding goes up, a home takes about 90 seconds, a hospital about 5 minutes.
- A village can become a small town, and a small town a big one, in a long match. A new village can be founded by refugees, at most two in a match.
- **It keeps out of the way.** Never within 12 tiles of a base, on seams (except a mine of its own, `TW44`), seeps, crystal or a main road, and never where it would close a passage.

## It keeps rebuilding, and grows slowly

Markus, 28 Dec 2026: "make sure that the queued rows regarding the ai players that play as the towns also keeps trying to rebuild their town and make it expand when they have the funds, and without expanding too quickly." Row `TW31`.

| | Rebuilding | Growing |
|---|---|---|
| When | 2 quiet minutes after a loss, then 4, 8, at most 10 if it is hit again | Nothing left to rebuild, nobody homeless, food for 5 minutes, 3 minutes without danger |
| Ends | Never. What is lost stays on the list | At the size limits of the town rules |
| Money | May use the last of the purse; without any it clears, puts up tents and saves | Only what is above the reserve: two homes and five minutes of food |
| Pace | One site at a time | One building, then a pause of 6 to 12 minutes by the mayor's temper; at most a quarter larger in half an hour |
| Order | Homes, water, food, clinic, power, work, joy | What the town lacks most; services follow every three homes |

A town that is wiped out can start again with tents and a well, at most twice.

## What it tells people to do

| Order | When |
|---|---|
| To the cellars, all clear | Shots, bombers, gas |
| Leave the town, by which road, to which town | It can't be held or fed |
| Come back | Quiet for 5 minutes |
| Curfew, lamps out | Bombers at night |
| All hands to: harvest, fire, flood, rubble, snow | As the name says |
| Ration bread | Food for less than 3 minutes |
| Repair the road, line, pipe or bridge | Something is broken nearby |
| Strike, protest, close the gates | A side treats the town badly |
| Feast, market, mourning | Its calendar and what happened |

Townspeople still have their own day (`TW02`). An order changes it for a while. Player soldiers are never given orders.

## What it lives on

Fields, workshops, visitors, trade with all sides and gifts. It spends only what it has: no free buildings. Towns send each other carts, which can be seen and robbed.

## Players and the civilian side

- **It asks.** "Six families have no roof: 20 concrete?" Accept, refuse or ignore. Kept promises raise trust, broken ones lower it.
- **You can ask too,** once a town trusts you enough: room for a base nearby, a clinic for your wounded, a road, a warehouse, no trade with a rival. The mayor may say no and says why.
- **You may offer materials** for a certain building. It then belongs to the town and serves you.
- **It has no army and never attacks.** Guards at the gate, shelters and volunteers (`GM11`) are all.
- It can't win or lose a match. If all towns are gone, the match goes on without it.
- Every side is treated by the same rules, computer players too.

## A person in the mayor's chair

The civilian side gives its orders through the same commands as any player. So a person can take that seat later (`GM18`), with a goal of their own: bring as many people as possible through the war. How a person plays a town, with people, work, gathering and a technology tree, also in peace: [playing as the civilians](play-as-civilians.md).

## Limits

- At most one new building at a time per town, three on the map.
- Off-screen towns are decided in numbers, not drawn.
- The match seed and step decide everything, so all players and replays see the same.
- A setup choice: civilians rebuild and grow (the default), only rebuild, or stay as they are.
