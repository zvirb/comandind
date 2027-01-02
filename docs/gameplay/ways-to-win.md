# Ways to win, for 2 to 8 players

> "there are more players in skirmishes, and check there are diplomacy and other versions of winning in the queued rows for winning methods" (Markus, 28 Dec 2026)

In one sentence: **every way to win works with 2 to 8 sides, some of them without a last battle, and everybody can always see who is close to winning and how to stop it.**

Today a match can end by destruction (`GM02`), on points at a set end (`GM35`), by the towns (`GM06`) and by the cure (`GM34`). Everything else on this page is planned. All minutes, shares and numbers are first guesses for `rules.json`, to be tuned in play. Page to try: https://claude.ai/artifact/6zrdi3GjvYfWDWN7P3BiYK (private to Markus).

## What was missing

- **No win by diplomacy in a normal match.** Only the match type about the climate (`GM26`) had one.
- **Junctions and towns were counted for two sides.** "More than half of the towns" is nearly out of reach with eight, and "the others' score runs down" has no clear winner.
- **A beaten player with two rivals still alive got no end.** The match just went on around them.
- **No rule for who shares a win** when alliances change in the last minute.
- **No match with a fixed end**, and nothing to win together against the computer.

## All ways to win

```mermaid
flowchart TD
  M[Match] --> F[By force]
  M --> L[By land and lines]
  M --> T[By talks]
  M --> W[By work]
  M --> C[By the clock]
  F --> F1[Destroy all buildings, everything,<br>or the headquarters GM02<br>Hero falls GM17]
  L --> L1[Junctions GM07 - Towns GM06<br>The side's own win GM08 to GM10]
  T --> T1[Council vote GM30<br>Lasting peace GM31<br>Protector GM32]
  W --> W1[Trade league GM33<br>The cure GM34]
  C --> C1[Set end time GM35<br>Secret aims GM36<br>Hold out together GM37]
```

| Way to win | In one sentence | How rivals stop it | Who can win |
|---|---|---|---|
| **Destruction** (`GM02`, `GM17`) | Be the last side or alliance standing | Survive | Side or alliance |
| **Junctions** (`GM07`) | Hold the most linked prizes until your points are full | Cut one line | Side or alliance |
| **Towns** (`GM06`) | Keep enough towns fed and lit for 20 minutes | Stop its food and power on the way, do better for the towns | Side or alliance |
| **Own win of a side** (`GM08` to `GM10`) | UN ring, Front rising, Geneva's ninety seconds | A breach, a search, a cut line | That side and its allies |
| **Council vote** (`GM30`) | Two thirds of the votes, twice in a row | Win votes away, or strike in the 20 minutes between | Side or alliance |
| **Lasting peace** (`GM31`) | All living sides keep peace and a deal for 20 minutes | Any single side breaks it | Everybody, ranked |
| **Protector** (`GM32`) | Every rival is beaten or has put itself under your protection | Free a protected side | Protector and allies |
| **Trade league** (`GM33`) | Keep enough supply contracts running for 20 minutes | Sink, rob or undersell | Side or alliance |
| **The cure** (`GM34`) | Find a remedy for crystal sickness and bring it to two thirds of the towns | Be faster, steal it, block the trucks | One side, or partners |
| **Set end time** (`GM35`) | Most points when the clock stops ([rules](set-end.md)) | Take points back | Side or alliance |
| **The far shore** (`GM42`) | Hold a supplied base on a rival's home land for 15 minutes, on maps parted by water ([page](across-the-water.md)) | Sink the supply ships, or throw it back into the sea | Side or alliance |
| **Secret aims** (`GM36`) | Be first to reach the aim on your card | Guess it | One side |
| **Hold out** (`GM37`) | Survive together until help comes | Only the computer plays against you | All players |

## What changes with the number of sides

| | 2 sides | 3 or 4 | 5 or 6 | 7 or 8 |
|---|---|---|---|---|
| Towns on the map | 5 | 7 | 9 | 11 |
| Towns needed, and always two more than the next side | 3 | 4 | 4 | 5 |
| Prizes for the junctions | 5 | 5 | 7 | 9 |
| Prizes needed to earn points, and more than anyone else | 3 | 2 | 2 | 2 |
| Votes in the council (one per side, one per town) | 7 | 10 or 11 | 14 or 15 | 18 or 19 |
| Votes needed if all vote | 5 | 7 or 8 | 10 | 12 or 13 |
| Contracts for the trade league, in at least 4 kinds of goods | 6 | 8 | 10 | 12 |

An alliance counts as one side. The numbers follow the number of sides at the start, and don't drop when somebody is beaten.

Where the land has no room for all the towns, the same share of them is needed: three of five instead of four of seven. With fewer than three towns neither the towns nor the cure can be ticked.

## The towns, step by step

- A town joins the side it trusts most, from 60 trust on, and leaves it again below 40. It counts while it has food and light.
- **Food:** select a goods truck and right-click the town. It loads 60 food at the nearest own base, unloads at the town's station, and goes again until it gets another order.
- **Light:** a power line or a power plant near the town.
- With enough towns, and two more than the next side, a clock of 20 minutes runs. Without them it runs back as fast.

## The cure, step by step

1. **Samples:** an engineer stands beside crystals for 10 seconds, in three places at least 16 tiles apart. An engineer or a doctor does the same beside a soldier with crystal sickness.
2. **Laboratory:** any research building with power works for 15 minutes, for 120 crystal and 80 copper in ten parts.
3. **Trials:** in three towns with 50 trust or more, a doctor and an armed guard stay for 5 minutes each. Only the UN has doctors; the other two sides send an engineer. An attack starts the trial again, and costs the attacker 25 trust in every town.
4. **Medicine:** goods trucks bring it to two thirds of the towns. From here on the side's own sick soldiers heal twice as fast.

A saboteur who stands at the laboratory of a side that is further for 10 seconds copies its notes, once in a match, and saves one step. In a campaign nobody finds the cure, as the story has it. The numbers are `winWays` and `winScaling` in `rules.json`.

## Who shares a win

- **Teams set before the match** win and lose together, as always.
- **Alliances made in the match** share a win if they are at least 10 minutes old. So nobody jumps on the winning side in the last minute.
- **Setup decides how big a winning alliance may be:** half of the sides (the default), one single winner, or any size. An alliance that is too big can't win until somebody leaves. It is told so when it forms.
- **Neutral** sides and sides with an ordinary deal are not allies, and share nothing except a lasting peace.
- **A beaten member** of an alliance still wins if the others do.

## Being beaten isn't the end of the evening

A side that is out chooses: watch the match, help its allies with sight and supplies, or leave. Before that it has one last choice: ask a stronger side for protection (`GM32`). Everybody gets a place from first to eighth and the way it ended.

## Mixes at setup

| Mix | What counts | For |
|---|---|---|
| **War** (default) | Destruction | A first match |
| **War and talks** | Destruction, council, lasting peace, protector | 3 to 8 sides |
| **Lines and towns** | Destruction, junctions, towns, each side's own win | Builders |
| **Everything** | All but the hero, the set end, secret aims and hold out | Long matches |
| **One evening** | Destruction, and most points after 60 minutes | Little time |
| **Together** | Hold out | Friends against the computer |

Every way can also be ticked by itself (`GM04`).

## Rules for all

- No surprise ends: every running clock is told to all sides at the start, at half, and in the last 5 minutes and the last minute. Only secret aims stay secret, until one is nearly reached.
- Each way needs at least 10 minutes in plain sight, so that others can act.
- With many sides, the computer players turn on whoever is about to win, not on the weakest or on the person.
- What doesn't work in a setup can't be ticked, and says why: a council needs a map with towns, lasting peace needs talks switched on.

## From real life

- **Two thirds:** in the General Assembly of the United Nations, important questions such as peace and security need two thirds of the members present and voting ([Charter, chapter IV](https://www.un.org/en/node/125385)). The council of the game counts the same way: who doesn't vote isn't counted.
- **The cure:** more than 1,800,000 children took part in the field trials of the polio vaccine, and the result was announced on 12 April 1955 ([University of Michigan](https://sph.umich.edu/polio)). A race for a remedy, with trials in many towns, fits the time.
