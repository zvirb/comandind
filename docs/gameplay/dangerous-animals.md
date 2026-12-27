# Dangerous animals

> "please add dangerous animals as well, whatever is appropriate for each region... wolves, aligators, crocodiles, panthas, bears, polar bears, and anything else you can think of" (Markus, 27 Dec 2026)

Rows: `M35` how they behave, `M36` which ones live where, `M37` a new wetland and jungle region, `GV25` and `GV26` pictures, `AU16` sounds. Farm animals and wild herds are in [farms-and-herds.md](farms-and-herds.md).

## Five ways of living

| Way | What it does | What drives it off |
|---|---|---|
| **Pack** | Follows from a distance, circles, goes for whoever is alone | Four soldiers together, fire, a flare, shots |
| **Ambusher** | Lies still in water, reeds, rocks or a tree, then one quick rush | Being seen first; engines |
| **Guard of its ground** | Warns with noise and a short false charge, attacks only if you stay | Walking away |
| **Charger** | Runs straight at what frightens it, also at cars and trucks | Shots, a tank |
| **Small biter** | Bites if stepped on; the soldier is slow and weak until healed | Nothing, but a doctor helps |

## Who lives where

The list comes from general knowledge. `M36` checks real ranges before it is built. Bold ones are those Markus named.

| Region | Animal | Way | Where and when |
|---|---|---|---|
| **Temperate** | **Wolf** | Pack of 3 to 6 | Woods, at night, raids farms |
| | **Brown bear** | Guard | Woods and rivers, with cubs in spring |
| | Wild boar | Charger | Thick woods, dusk |
| | Lynx | Ambusher | Woods; takes hens, avoids people |
| | Adder | Small biter | Warm stones, by day |
| **Desert** | **Nile crocodile** | Ambusher | Fords, oases and river banks |
| | Striped hyena | Pack of 2 to 4 | Night, around battlefields and rubbish |
| | Leopard | Ambusher | Rocky gorges, night |
| | Horned viper, cobra | Small biter | Sand, ruins |
| | Scorpion | Small biter | Tents and trenches at night |
| **Winter** | **Wolf**, white coat | Pack of 4 to 8 | Open snow, bolder when hungry |
| | **Polar bear** | Ambusher and guard | Only on frozen coasts and pack ice |
| | **Brown bear** | Guard | Asleep in a den; an explosion nearby wakes it |
| | Wolverine | Guard | Takes meat from anybody |
| | Walrus | Charger | Beaches; only if you land among them |
| **Wetland and jungle** (new) | **Alligator** | Ambusher | Slow water and reeds |
| | **Black panther** | Ambusher | Trees over paths, night |
| | Hippo | Charger | Rivers; the worst of all for small boats |
| | Tiger | Ambusher | High grass, dusk |
| | Elephant | Charger | Herds; leave them alone and they leave you alone |
| | Giant snake | Ambusher | Rare, near water |
| | Mosquitoes | Small biter | Still water; camps there tire sooner |
| **Mountains**, on any map | Cougar or snow leopard | Ambusher | Cliffs and passes |
| | Eagle | None | Takes hens and lambs |
| **Sea** | Shark | Ambusher | Only soldiers in deep water after a boat sinks |
| **Australia** (bonus mission) | Saltwater crocodile | Ambusher | River mouths and beaches |
| | Dingo | Pack of 2 to 5 | Night, near camps and farms |
| | Brown snake | Small biter | Dry grass and sheds |
| | Cassowary | Charger | Rainforest; faster than you think |
| | Big red kangaroo | Guard | Kicks when cornered |

Animals from different continents share a region here, because the regions of the game are not real countries. A map picks three to five that belong together: hippos with crocodiles, or alligators with panthers, never all at once.

## Rules

- Dangerous for one or two soldiers, not for an army. Tanks are always safe.
- They belong to nobody and attack every side alike.
- None near a base in the first five minutes. Setup has normal, few and off.
- Signs come first: tracks, bones, ripples, a howl.
- No blood, and no mutants. The wild creatures of the crystal are something else (`U18`).

```mermaid
flowchart LR
  A[Roams near its den] -->|hungry, prey near| B[Hunts herds and farms]
  A -->|one or two soldiers close| C[Warns or follows]
  C -->|they walk away| A
  C -->|they stay, or one is alone| D[Attacks]
  D -->|friends, fire, engine, shots| E[Flees and stays away a while]
  E --> A
```
