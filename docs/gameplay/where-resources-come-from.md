# Where resources come from

Mines and oil last the whole match. You don't move on from a mine, you make it bigger.

**Markus, 28 Dec 2026:** "mines shouldn't run out of material almost at all, they should just need upgrades to let them dig deeper (which expands them into a larger operation)", "expand that to other resources, the realism considerations" and "every time a herd is removed, one of the forrests or similar map feature should spawn a pair of herd animals".

This page is the plan. Until `EC23` is built, seams in the game still run out. Until `EC51` is built, nothing pumps oil, and trading is the only way to get diesel.

Which materials lie near one another, and how you find ore that lies deep: [where ore lies](where-ore-lies.md).

## Does it run out?

| Resource | Runs out? | What limits it | How you get more | Row |
|---|---|---|---|---|
| Steel, copper, stone | No | Digging speed, trucks, water in the pit | Dig deeper, more trucks, a second mine | `EC23`, `EC46`, `EC47` |
| Oil (diesel) | No | Flow falls to a steady level | An oil rig (planned, `EC51`), then more wells, water pressed in, a deep well | `EC51`, `EC48` |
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
  A["1 Cut<br>one shovel, 1 truck"] -->|tier 2| B["2 Benches<br>wider pit, 2 trucks"]
  B -->|tier 3| C["3 Deep pit<br>pumps, crusher, 3 trucks"]
  C -->|tier 4| D["4 Shaft mine<br>winding tower, 4 trucks"]
  C -->|water, slides| B
```

Output is about 1, 2, 3.5 and 5 times the first level. Stone gets a second quarry face instead of a shaft. The mine never moves, and the pit keeps its depth for whoever holds it next.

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

Sources: [1] [Bingham Canyon Mine](https://en.wikipedia.org/wiki/Bingham_mine), [2] [University of Alberta, pushback design](https://sites.ualberta.ca/MOL/DataFiles/2024_Papers/104_Moradi.pdf), [3] [Open-pit mining](https://en.wikipedia.org/wiki/Opencast), [4] [Kiruna mine](https://en.wikipedia.org/wiki/Kiruna_Mine), [5] [Trucks at Bingham](https://utahrails.net/bingham/trucks.php), [6] [El Dorado field](https://www.ogj.com/drilling-production/production-operations/ior-eor/article/17214532/el-dorado-an-old-field-with-potential), [7] [Secondary oil production](https://legacy.igws.indiana.edu/pdms/Help/Secondary_Oil_Production.htm), [8] [Dickinson wheat trials](https://www.ag.ndsu.edu/dickinsonrec/archive/annual-reports-1/1965-annual-report/a-comparison-wheat-yields-cont-crop-cornland-fallo.pdf), [9] [Deer in Cilento](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9756874/), [10] [Fuel stocks](https://www.power-eng.com/nuclear/falling-fuel-inventory-levels-represent-growing-operational-risk/).
