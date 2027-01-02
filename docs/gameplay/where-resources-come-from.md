# Where resources come from

Mines and oil last the whole match. You don't move on from a mine, you make it bigger.

**Markus, 28 Dec 2026:** "mines shouldn't run out of material almost at all, they should just need upgrades to let them dig deeper (which expands them into a larger operation)", "expand that to other resources, the realism considerations" and "every time a herd is removed, one of the forrests or similar map feature should spawn a pair of herd animals".

This page is the plan. Until `EC23` is built, seams in the game still run out. Until `EC51` is built, nothing pumps oil, and trading is the only way to get diesel.

Which materials lie near one another, and how you find ore that lies deep: [where ore lies](where-ore-lies.md). What carries each material: [from the ground to the stock](#from-the-ground-to-the-stock).

## Does it run out?

| Resource | Runs out? | What limits it | How you get more | Row |
|---|---|---|---|---|
| Steel, copper, stone | No | Digging speed, trucks, water in the pit | Dig deeper, more trucks, a second mine | `EC23`, `EC46`, `EC47` |
| Oil (diesel) | No | Flow falls to a steady level | An oil rig and an oil tanker (`EC51`), then more wells, water pressed in, a deep well | `EC51`, `EC48` |
| Helium | No | Comes with the oil | Separator, deep well, wells at sea | `EC17`, `EC48` |
| Plastics | No | Made from diesel | More diesel, more works | `EC17` |
| Common crystal | Grows back | Needs its root or a Blossom Tree | Leave the root, clear the smog | `EC49` |
| Rich crystal | **Yes** | One deposit, decided earlier (`Q08`) | Get there first | `EC49` |
| Wheat | Grows back | Tired or damaged soil | Rest fields, keep animals | `EC49` |
| Animals | Come back | Breeding, room, hunting | Leave a pair, build farms | `M50`, `EC14` |
| Electricity | No | Diesel for the extra, wind and hour | Two kinds of power, a fuel heap | `EC50`, `B25` |

When something does run short, one warning names it (`EC52`), with a voice (`AU27`).

## How a mine grows

```mermaid
flowchart LR
  A["1 Cut<br>one shovel"] -->|tier 2| B["2 Benches<br>wider pit, second shovel"]
  B -->|tier 3| C["3 Deep pit<br>drill, pump, crusher at the rim"]
  C -->|tier 4| D["4 Shaft mine<br>winding tower"]
  C -->|water, slides| B
```

Output is about 1, 2, 3.5 and 5 times the first level. Stone gets a second quarry face instead of a shaft. The mine never moves, and the pit keeps its depth for whoever holds it next.

Select an unpacked mine and press "Dig deeper" (`EC46`, in the game since 2 January 2027). The prices, times and stores are in `rules.json` under `mining.levels`.

| | What happens |
|---|---|
| Price | The base beside the mine pays: steel and concrete, from level 3 also diesel and copper, more for each level. It needs the tier of the same number |
| While they dig | The crew clears the edge for 90 to 240 seconds, and the shovel works on at half speed |
| The pit | A ring of two tiles is dug round that patch, and what was the top step goes down to the floor. Whoever stands there is moved to the ground beside it |
| What stops a ring | Water, roads, cliffs, buildings, posts, oil seeps, other pits and the ways in: three tiles stay free beside each, so that the widest vehicle still gets by. The pit grows to the other sides |
| No room at all | The panel says so, and the level gives three quarters of its gain |
| Trucks | From level 3 a belt carries the ore up, and trucks load at the rim. Several load at once, as before: a deep mine needs more trucks, and a second refinery once they queue there |
| A mine is lost | The patch keeps its level. Whoever unpacks there next starts at level 1 and pays half the price and time for each level that was dug before |
| Computer players | On maps from 96 tiles they dig deeper where their stock is shortest, one mine at a time, once they have the mines they want |

### Closing a mine

Select an unpacked mine and press "Close the mine" twice (`EC91`). It closes only on that order.

1. **The crew takes it down** in a minute. Half of the machine's price, a quarter of the price of its deeper levels and what is in its store go to the nearest base.
2. **The pit goes back to nature** once no other mine digs in it: the edge is made gentle, soil is spread, grass comes in from the edge, then bushes, then small trees that grow. That takes seven minutes. In a wet climate a lake stays at the bottom.
3. **Young ground is easily hurt.** Vehicles that drive over it and fresh craters stop it from growing for ten seconds.
4. **What it is good for:** towns within 30 tiles trust the side a little more, smog falls a little faster, and a herd comes to live there.
5. **The ore stays below.** Anybody may unpack a mine there again. The pit is then dug out as it was on the first day, and the mine starts at its first level. Until then vehicles drive over the ground, but nobody can build on it.

The numbers are in `rules.json` under `mining.closing` and `mining.recovery`.

## What the real world does, and what the game takes from it

| Real | In the game |
|---|---|
| Bingham Canyon in Utah has been worked since 1906 and is over 1.2 km deep and 4 km wide [1] | A seam outlasts any match |
| Pits are dug in rings, called pushbacks. Each needs room for machines and its own ramp [2] | A new level widens the pit before it deepens it |
| Benches are 12 to 15 m high and 20 to 40 m wide, with a haul road up the side [3] | Steps and a ramp that gets longer |
| A mine stops when too much waste rock must be moved for the ore, not when the ore is gone [3] | Each level costs more, and leaves heaps |
| Kiruna in Sweden began on the surface in 1898, went underground in the 1960s and was 1,365 m deep in 2020. The town above is being moved [4] | Level 4 is a shaft mine; ground above old tunnels cracks |
| Pits fill with groundwater when pumping stops [3] | Pumps are worth protecting |
| Bingham's great slide of 2013 was seen coming by radar, and work stopped the day before [1] | A slide always gives a warning |
| Bingham hauled by rail in the 1950s; trucks took over from 1963 [5] | Trains can load at a mine (`EC42`) |
| El Dorado in Kansas gave 116,000 barrels a day in 1918 and 2,200 in 1990; some wells still ran after 73 years, levelled out [6] | A rush, then a steady flow without end |
| Water pressed into old oil fields brings the flow back; it was common by the 1950s [6][7] | Level 3 of an oil field |
| In North Dakota trials of 1959 to 1965, wheat every year gave 9.4 bushels an acre, 15.0 after a year of rest and 18.1 with fertiliser as well [8] | Resting fields and manure |
| 37 roe deer set free in Italy became about 176 in 16 to 19 years. They like open ground with forest round it [9] | A pair comes out of the forest and grazes beside it |
| American power stations kept coal for 98 days in the early 1950s, but oil for 14 [10] | Coal never ends, the oil tank does |

Times are squeezed: a match of two hours stands for years, so a herd grows in minutes. Cherenkovite is invented; its rules follow the story.

## From the ground to the stock

**Markus, 28 Dec 2026:** "we need oil tankers and we also need trains to use oil tanker carriages. This sort of thing needs to be done for all material types hauled. We should also add giant shipping container ships to the roster so that we can ship materials that way", and "remember how I asked you to investigate similar materials in mines... and updating mines so that they are not the weird resource tiles? please consider this as part of that investigation".

So this is one plan: what a deposit yields, how it is got out, and what carries it. Drawn for each material: https://claude.ai/artifact/3MUF4UXpcBQrBWSZbUkoN8 (private).

```mermaid
flowchart LR
  subgraph I[Ironstone country]
    P1[Deep pit:<br>iron ore, some limestone]
  end
  subgraph K[Copper mountain]
    P2[Deep pit:<br>copper ore, some iron ore]
  end
  subgraph O[Oil basin]
    P3[Oil rig:<br>oil, helium]
  end
  P1 -->|ore truck or hopper wagons| R[Refinery]
  P2 -->|ore truck or hopper wagons| R
  P3 -->|pipeline, oil tanker or tank wagons| R
  R --> S[(Stock of this base)]
  S -->|goods truck, train, pipeline| T[(Another base)]
  S -->|container ship| U[(A base across the sea)]
```

### What comes up together

| You dig or pump | Main material | Comes with it | Why |
|---|---|---|---|
| Iron ore in ironstone country | steel | about a tenth limestone for concrete | Iron ore and limestone lie together, as at Birmingham in Alabama |
| Copper ore at a copper mountain | copper | about a tenth iron ore | Iron minerals lie in and around the copper at Bingham |
| Limestone | concrete | nothing | A quarry works one kind of rock |
| Oil | diesel | helium, with a separator (`EC17`) | In the game gas comes with the oil |
| Any pit while it is widened | | a little stone | The rock on top has to go first |

The shares are chosen for the game (`M53`). None of it shows as coloured ground: ore lies under plain rock, and only signs, cores and the load in the truck tell what is there (`M54`).

### What carries it

| Material | From the ground to the refinery or depot | By road between bases | Train wagon | Box at sea |
|---|---|---|---|---|
| Iron ore, copper ore, stone | Ore truck, tips | not hauled further | Open hopper wagon | Open box |
| Steel, copper plate | made at the refinery | Goods truck, flat bed | Flat wagon | Open box |
| Cement (concrete) | made at the refinery | Goods truck, closed hopper | Closed hopper wagon | Closed box |
| Oil, diesel | **Pipeline** from the rig (`EC67`), or **oil tanker**, hose; at sea the amphibious tanker | Oil tanker | **Tank wagon** | Tank in a frame |
| Helium | Oil tanker with steel bottles | Oil tanker with steel bottles | Tube wagon | Bottles in a frame |
| Crystal | Crystal harvester | Goods truck, shielded box | Shielded wagon | Shielded box |
| Grain | Food harvester, tips | Goods truck, closed hopper | Closed hopper wagon | Closed box |
| Animals | Food harvester, ramp | Goods truck, slatted box | Stock wagon | Slatted box |
| Bread, meat, milk | made at the food depot | Goods truck, cooled box | Cooled wagon | Cooled box |
| Plastics, crates | made at the works | Goods truck, closed box | Closed wagon | Closed box |
| Power | | | power lines, not hauled | undersea cable |

- **One goods truck, many bodies.** It changes its body by itself for what it has to bring. The player buys one kind of truck and not nine.
- **Trains put themselves together** from the wagons that are needed. The player can fix them.
- **Trains go to the mine.** A loading siding at a mine, rig or farm fills the wagons there (`EC58`).
- **A hit shows what was inside:** oil burns, crystal leaks, animals run, steel lies about as crates.

### The container ship

The first voyage with containers was on 26 April 1956 from Newark to Houston: 58 boxes on a converted wartime tanker, 160 m long [11]. That is the last year of the first war, so the ship comes in tier 3, as a converted tanker. The first crane on a quay that was made for containers came in 1959 [12], so harbour cranes on rails do the work until then. In 2050 the ship is 16 x 4 tiles, the biggest thing in the game.

It carries about ten wagons at once, has no guns, turns slowly and needs a quay of its own (`NV16`, `NV17`). Sunk in a strait, it closes it.

Helium really travelled by rail in long steel tubes: American helium wagons had 30 of them, and the first were built in 1930 [13].

| Row | What |
|---|---|
| `EC51` | Oil tanker from the rig to the refinery |
| `EC56` | The table above as data, kinds of wagon, diesel by train |
| `EC57` | Goods trucks between bases |
| `EC58` | Trains that load at the mine, rig and farm |
| `NV16`, `NV17` | Container ship and its quay |
| `UI51`, `AI40`, `AU30` | Overview, computer players, sounds |
| `GV52`, `GV87`, unit rows | Drawings of wagons, boxes, trucks and ships |

Sources: [1] [Bingham Canyon Mine](https://en.wikipedia.org/wiki/Bingham_mine), [2] [University of Alberta, pushback design](https://sites.ualberta.ca/MOL/DataFiles/2024_Papers/104_Moradi.pdf), [3] [Open-pit mining](https://en.wikipedia.org/wiki/Opencast), [4] [Kiruna mine](https://en.wikipedia.org/wiki/Kiruna_Mine), [5] [Trucks at Bingham](https://utahrails.net/bingham/trucks.php), [6] [El Dorado field](https://www.ogj.com/drilling-production/production-operations/ior-eor/article/17214532/el-dorado-an-old-field-with-potential), [7] [Secondary oil production](https://legacy.igws.indiana.edu/pdms/Help/Secondary_Oil_Production.htm), [8] [Dickinson wheat trials](https://www.ag.ndsu.edu/dickinsonrec/archive/annual-reports-1/1965-annual-report/a-comparison-wheat-yields-cont-crop-cornland-fallo.pdf), [9] [Deer in Cilento](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9756874/), [10] [Fuel stocks](https://www.power-eng.com/nuclear/falling-fuel-inventory-levels-represent-growing-operational-risk/), [11] [SS Ideal X](https://en.wikipedia.org/wiki/SS_Ideal_X), [12] [PACECO](https://en.wikipedia.org/wiki/PACECO_Corp.), [13] [US government helium car](https://trains.com/?p=124422).
