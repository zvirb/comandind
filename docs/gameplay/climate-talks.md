# Climate talks: deals with conditions, and war over the warming

> "allow players to go to war with each other over disagreements over global warming as well in skirmishes, this needs adding of a fair few rows including how to negotiate this using in game menus... like becoming an ally and x, y or z being a condition" (Markus, 28 Dec 2026)

In one sentence: **a side can offer something on a condition, everybody can see how far promises are kept, and a broken one, or a flat no, can become the reason for a war that has an aim and an end.**

Nothing on this page is built yet. Mock-up to try: https://claude.ai/artifact/FLrsRQmpg55pMXNdMdtmbR (private to Markus). The warming itself is in [warming-and-disasters.md](warming-and-disasters.md); alliances without conditions are `GM16`.

```mermaid
flowchart LR
  A[Offer<br>ask, give, until when,<br>what if broken] -->|yes| B[Deal in force]
  A -->|other offer| A
  A -->|no| C[Demand or ultimatum]
  B -->|kept to the end| D[Trust, renewal, alliance]
  B -->|smoke seen| E[Suspicion]
  E -->|inspector, photo,<br>measuring post| F[Proof]
  F -->|pays and mends it| B
  F -->|refuses| C
  E -->|no proof| C
  C -->|gives in| B
  C -->|time is up| G[War with an aim]
  G -->|aim reached, or tired| H[Peace with terms]
  H --> B
```

## How two sides stand to each other

| State | Fire at sight | Cross each other's land | Sight shared | How it ends |
|---|---|---|---|---|
| **War** | Yes | No | No | Peace, or one side beaten |
| **Cease-fire** | No | No | No | By its clock, or by a deal |
| **Neutral** | No, but guards stand ready | With a warning at a base | No | Any time, 60 seconds' notice before the first shot |
| **Deal** | No | As agreed | As agreed | By its clock, broken, or ended with 60 seconds' notice |
| **Alliance** | No | Yes | Yes | Ended with 60 seconds' notice, or through a broken condition |

## What can be put on the table

| | Terms | How the game checks it |
|---|---|---|
| **Climate** | Close so many dirty plants; filters on chimneys; stay under a limit of smoke; no raw crystal in fuel; put out burning wells | What the plants really burn, counted by the match |
| | Plant so many trees or a wetland, there or here; don't burn woods | Tiles planted and alive |
| | Let inspectors in; put up a measuring post; show your readings | Whether they get in |
| **Goods** | Steel, food, diesel and others, once or every few minutes; clean power by line; pay for replanting or a dike | What arrives |
| **War and peace** | Alliance; cease-fire; join a war; leave a town, bridge or oil field; no troops near a border; swap prisoners | Shots, ownership, places |
| **Sight** | Shared map; warnings of disasters; a stolen secret | Switched on, handed over |

Each deal also says **until when** (15, 30 or 60 minutes, a step of warmth, the end of the match) and **what if it is broken** (a warning, a payment, the end of the deal, a reason for war).

## Proof makes the difference

| | With proof | Without proof |
|---|---|---|
| **Towns** | Stand by the one who was cheated | Blame the one who attacks |
| **Own soldiers** | Proud and sure | Doubts, less so in the Front |
| **Allies of both** | Yours may join, theirs may stay out | Yours may stay out, theirs join |

Proof comes from an inspector, a photograph, a measuring post in a town (`PL11`) or a stolen reading.

## How each side talks

| | UN | Front | Geneva |
|---|---|---|---|
| Wants most | Limits for all, inspectors | Food, power, seedlings, its land | To be left alone; steel, crystal |
| Hates | Being told of its own old plants | Being lectured, inspectors | Inspectors at the laboratory |
| Keeps its word | Nearly always; slow to act | Always, until betrayed; then never again | While it pays, and may hide a second plant |
| Goes to war over it | After a vote and an ultimatum | When its fields dry out | To protect its plants, or when war pays |

## Rules

- A player always sees what is promised, until when, and how it stands. No hidden small print.
- Nobody is forced: a promise can be broken, and then has its price.
- Computer players say why they refuse, in words, and what would change their mind.
- They don't read what they can't know. A hidden plant is hidden from them too.
- Nobody is pestered: one open offer for each pair of sides, and at least 3 minutes after a no.
- With locked teams there are no alliances, but the climate terms between enemies still work.
- It never replaces fighting: whoever wants none of it switches talks off at setup.

## From real life

- **The Trail Smelter case, 1941:** farmers in Washington State suffered from the smoke of a smelter in Trail, Canada. A tribunal of both countries granted damages and made the works control its smoke ([Wikipedia](https://en.wikipedia.org/wiki/Trail_Smelter_dispute)). So a quarrel between states over dirty air, with payments and duties, fits the 1950s.
