# Where ore lies

Ores lie together as they do in real mining areas, and they lie deep. On the ground you only see signs of them.

**Markus, 28 Dec 2026:** "please do research on what materials appear near one another for mining operations and set it up like that instead. Mines shouldn't have tiles that just show copper on the surface like the crystals, they should be deep".

The signs and the digging are in the game since 2 January 2027 (`M54`, `GV69`).

**Built (M53, 2 January 2027).** The kinds of country, their shares and the by-products are in [`mining-districts.json`](../../public/assets/data/mining-districts.json) (mirrored in `src/map/miningDistrictData.js`), and [`miningDistricts.js`](../../src/map/miningDistricts.js) lays them out. Every start lies in ironstone country; each start gets an oil basin of three seeps further out, with a limestone pit at its edge on maps of 128 tiles and more; copper mountains between the players stand one step up with a ramp of their own (the copper near a start shares its level ground, and the wide outer canyons lie low). A pit's patches take its country's materials, one main material each; the two pits at a start keep one material each, as the economy balance (EC59) rests on them. Every pit also gives up some stone as it is dug; crushed stone is what most of concrete is made of, so it is hauled as concrete. A mine keeps what comes up with its ore on a heap of its own, and trucks fetch it as a load of its own when no main material waits or the heap is full. The minimap, the ground and the skirmish preview show the three as light tints; the editor places a whole district; the computer player looks at copper mountains and oil basins for its next base. A 3-wide vehicle, room for a road beside a railway, gets from every district to a start, and on maps with a sea there is deep shore for a container quay near every start and near the districts.

## Three kinds of country

```mermaid
flowchart LR
  S["Your start"] --- I["Ironstone country<br>iron ore for steel, limestone for concrete"]
  I --- C["Copper mountain<br>copper, iron ore round it, limestone at the edge"]
  I --- O["Oil basin<br>several oil seeps, limestone at its border"]
```

| Country | Materials | Real example | What the land looks like |
|---|---|---|---|
| Ironstone | About 70 percent iron ore, 30 limestone | Birmingham in Alabama grew because iron ore, coal and limestone are found together there [1][2] | Rust-red soil, long low ridges |
| Copper mountain | About 60 percent copper, 25 iron ore, 15 limestone | At Bingham in Utah rich copper ore lies in limestone beds beside the main body, with iron minerals in and around it [3] | Bare broken hills with cliffs |
| Oil basin | Oil and helium, limestone at the border | Oil lies in layered rock: sand, limestone and shale, caught under a dense layer [4][5] | Flat land, pale rock, salt patches |

Some of a second material comes up with the main one: limestone with iron ore, iron ore with copper, helium with oil. How much, and what takes it away: [from the ground to the stock](where-resources-come-from.md#from-the-ground-to-the-stock).

The shares are chosen for the game. Every start lies in ironstone country, so steel and concrete are close, as today. The nearest copper lies about 40 tiles from every start (`NEAR_COPPER_TILES`), so that nobody has to trade for the first of it: until 28 Dec 2026 it was 114 tiles away on maps for two, and Markus took it that skirmishes had none. The first time a build waits for steel, concrete or copper that the player doesn't dig, the game says how far off and which way the nearest free pit lies. Coal isn't a material in the game, so it shows only as dark bands in the ironstone pits. Row: `M53`.

## How you find ore that lies deep

| Real sign | In the game |
|---|---|
| Ore near the surface weathers into a red, orange or yellow iron cap, called gossan [6] | Stained ground over iron and copper |
| Below it lies a leached layer, and the richest copper comes at the water table [7] | Plain rock first, ore after about 20 seconds of digging |
| Drills bring up round stone cores, half is tested and half kept in boxes [8] | A drill rig, core boxes and survey stakes |

Select a mobile mine, or have one built, and every free patch that you have seen shows an outline and the icon of its material. Point at one to see how rich it is. You see the ore's colour in the shovel, on the trucks, in the store, and later as thin broken bands in the lowest wall of a deep pit. Row: `M54`, pictures `GV69`.

What happens as you dig on is in [where resources come from](where-resources-come-from.md).

Sources: [1] [Birmingham District](https://en.wikipedia.org/wiki/Birmingham_District), [2] [Red Mountain](https://en.wikipedia.org/wiki/Red_Mountain_(Birmingham)), [3] [Ores beside the Bingham copper body](https://faculty.kutztown.edu/friehauf/cv/abstracts/bingham/maintext.htm), [4] [Physical Geology, chapter 20](https://opentextbc.ca/physicalgeology2ed/chapter/summary-20/), [5] [Kansas Geological Survey, Bulletin 3](https://www.kgs.ku.edu/Publications/Bulletins/3/05_geol.html), [6] [Gossan](https://en.wikipedia.org/wiki/Gossan), [7] [Supergene ore](https://en.wikipedia.org/wiki/Supergene_(geology)), [8] [Diamond drilling](https://en.wikipedia.org/wiki/Exploration_diamond_drilling).
