# Dangerous animals

> "please add dangerous animals as well, whatever is appropriate for each region... wolves, aligators, crocodiles, panthas, bears, polar bears, and anything else you can think of" (Markus, 27 Dec 2026)

Rows: `M35` how they behave, `M36` which ones live where, `M37` a new wetland and jungle region, `GV25` and `GV26` pictures, `AU16` sounds. Farm animals and wild herds are in [farms-and-herds.md](farms-and-herds.md), the far north and the peaceful animals of the jungle in [arctic-and-jungle.md](arctic-and-jungle.md).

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
| | **Polar bear** | Ambusher and guard | Only on frozen coasts and pack ice (the arctic of `M62`, once it is there) |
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
| **Sea** | Shark | Ambusher | Only swimmers in middle and deep water after a ship sinks (`M47`) |
| **Australia** (bonus mission) | Saltwater crocodile | Ambusher | River mouths and beaches |
| | Dingo | Pack of 2 to 5 | Night, near camps and farms |
| | Brown snake | Small biter | Dry grass and sheds |
| | Cassowary | Charger | Rainforest; faster than you think |
| | Big red kangaroo | Guard | Kicks when cornered |

Animals from different continents share a region here, because the regions of the game are not real countries. A map picks three to five that belong together: hippos with crocodiles, or alligators with panthers, never all at once.

## Very rare events

Markus, 28 Dec 2026: "Extreemly rare events: Orca taking the sailors, dolfins helping the sailors (fight off sharks and tow sailors to land), Orca eats any human or animal standing almost in the water", and "other very rare events: "Drop bears", boxing kangaroos and Kookaburas if in Australia."

| Event | Where | How often | What happens | Row |
|---|---|---|---|---|
| Orcas after a sinking | Open sea | 1 in 60 sinkings | Sharks flee, orcas take several swimmers | `M48` |
| Dolphins after a sinking | Open sea | 1 in 40 sinkings | They drive sharks off and tow sailors to land | `M48` |
| Orca at the beach | Any coast | 1 in 25 matches with a sea | It rides in on a wave and takes whoever stands at the water's edge | `M48` |
| Drop bear | Gum trees, Australia | 1 in 15 matches there | Falls onto the last soldier of a group; he lives | `M49` |
| Boxing kangaroos | Australia | 1 in 10 | Two box, soldiers watch and cheer up | `M49` |
| Kookaburras | Australia | 1 in 10 | They laugh at a failed attack, or steal a sausage | `M49` |

They are tall tales, not zoology. None of them decides a match, the setup choice "off" turns them off too, and each comes with its own noise (`AU23`, `AU24`).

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
