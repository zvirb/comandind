# Unloading, heaps and food

Where every load goes, what happens to it there, and why food gets a building of its own.

**Markus, 28 Dec 2026:** "the trucks that hold things should have a few versions that show them different levels of full and empty. Any that have a tip function should do that animation when unloading to the refinery and the refinery should have different spots to unload each resource and show piles which the staff are able to process in different ways (and maybe they need equipment like mini diggers to process each depending on what they are). This also makes me think that we need to rethink the farm stuff going to the refinery because you are unlikely to process food and mining raw materials at a refinery."

```mermaid
flowchart LR
  M[Mine] -->|metal truck, tips| R
  O[Oil rig] -->|pipeline, or oil tanker with a hose| R
  C[Crystal field] -->|crystal harvester| R
  R[Refinery:<br>one spot for each material] --> S[(Stock of the base)]
  F[Farm: grain] -->|food harvester, tips| D
  H[Herds and pens] -->|food harvester, ramp| D
  T[Food from trade<br>and towns] --> D
  D[Food depot:<br>silo, oven, butcher, cold store] --> S
  H2[Headquarters:<br>field kitchen] -.takes food too,<br>half as fast.-> S
  F -.no depot yet.-> H2
```

## How full a vehicle is

Five looks for every vehicle that carries something: empty, a quarter, half, three quarters, full. The load is a layer above the vehicle, coloured by what it is (EC36).

| Vehicle | Load you see | How it empties |
|---|---|---|
| Metal truck with steel ore, copper ore or stone | A heap over the edge of the bed, springs sink | **Tips:** backs up, tailgate swings, the bed rises, the heap slides, the bed comes down with a bang |
| Oil tanker | Hose at the rig, the tank sinks on its springs | Hose at the refinery |
| Food harvester with grain | Grain in the trailer or tank | **Tips** into the grain pit; the UN's combine swings out its pipe instead |
| Food harvester with animals | Heads behind the slats | Ramp down, they walk into the pen |
| Crystal harvester | Blue glow behind the rim | UN and Front **tip** into the shielded hopper; Geneva's crane lifts out sealed drums |
| Tanker barge | How deep it lies, gauge on the side | Hose |
| Supply truck, train wagon, landing craft | Crates, drums, sacks | Hands and crane |
| Scrap truck | Bent plate and pipes | **Tips** |

A vehicle that is half full tips a half load: shorter and lighter. One that is stopped halfway keeps what is left.

## The refinery yard

Each material has its own spot on the refinery's 4 x 4 tiles. A metal truck and a crystal harvester unload at the same time, since they use different spots. Two of the same kind still wait for each other, until an extra dock is built (EC41).

| Material | Where it is unloaded | The heap | How it is worked | Who and with what, in the 1950s |
|---|---|---|---|---|
| Steel ore | Tipping dock, left bay | Red-brown lumps | Crushed, then into the furnace with coke and limestone; glowing iron runs out | Furnace man, coke shoveller; a small tracked loader feeds the crusher |
| Copper ore | Tipping dock, right bay | Green and orange lumps | Ground wet, floated in troughs of froth, melted to flat plates | Trough man who skims the froth, plate stacker; the same loader |
| Stone | Tipping dock, end bay | Pale blocks, white dust | Crushed, sorted by size on a shaking screen, burnt and ground to cement, put in sacks | Crusher man with a scarf, sack fillers |
| Cherenkovite | Shielded hopper, behind a wall | Never an open heap: a glow behind thick glass that rises and falls | Broken, sorted and sealed by long arms and tongs | Chemist in protective clothing, one gauge reader, nobody else within two tiles |
| Diesel | Hose point, away from the furnace | A tank whose gauge rises | Settled and pumped on | Hose man, fire watch |
| Scrap | Beside the furnace | Tangled plate | Cut with a torch, then into the furnace | Cutter with a mask |

- The heap grows with every load that is tipped and shrinks as the staff work it, about 40 seconds for a full truck. With no truck for a while the yard is swept clean.
- **The stock rises when a load is tipped, as today.** The heap shows the work and never holds anything back.
- Without power the machines stand still and the heaps stay. The staff shovel by hand.

### Small machines and their time

| | UN Command | Liberation Front | Geneva |
|---|---|---|---|
| 1950s | Tracked loader with a two cubic yard bucket | Shovels and barrows, a rope scraper on an old lorry engine | Covered belts and a travelling crane |
| 2050 | Mini digger | Repaired mini digger | Driverless mini loader |

A mini digger as we know it doesn't fit the 1950s: Yanmar brought its small hydraulic machine in 1968 [1]. Caterpillar's No. 6 loader, on tracks and with a two cubic yard bucket, was sold from about 1952 or 1953 and loaded lorries in a gravel pit [2][3]. Its first loader on wheels came in December 1959 [4].

The machines belong to the building like its staff: not units, not to be ordered, and they drive out of the way of trucks.

## Food goes to a food depot

Ore, furnace smoke and glowing crystal are no place for bread. In December 1957 one US Army battalion at Pusan stored and gave out all the fresh food that came in, with its own ice and an attached bakery that made about 45,000 loaves a month [5]. That is the model.

**Food depot** (`food-depot`), 3 x 3 tiles, tier 1, for all three sides, after the first farm. It costs little (about 3 concrete, 3 steel, 1 food) and stands in the base like other buildings.

| Load | Where it is unloaded | How it is worked | Who |
|---|---|---|---|
| Grain | Grain pit under a grating. A belt with buckets lifts it into the silo [6] | Milled to flour, baked to bread | Weigher, miller, bakers |
| Cattle, sheep, pigs, hens | Pen with a ramp | Butcher's shed, then the cold store. The door is shut: nothing cruel is shown | Drover, butcher |
| Milk and eggs | Churns and boxes put out at the farm | Cooled, straight to the kitchens | Dairy hand |
| Wild animals that were hunted | Pen or cold store | As above | Butcher |
| Food from trade, towns and trains | Loading platform | Sacks and crates into the store | Storeman, loaders |

The silo shows in four steps how much food the base has. Bread leaves the oven at five in the morning, and a cook fetches it for the mess of the barracks.

| Side | Look |
|---|---|
| UN Command | Quartermaster depot: a corrugated steel silo, a brick field bakery with two chimneys, a cold store with double doors |
| Liberation Front | Shared bakery: clay domed ovens, grain jars and pits under a roof of canvas and poles, a shaded pen |
| Geneva | Central kitchen: slim steel silos, tiled and glazed hall, a cooling plant on the roof |

### Rules

1. **Food goes to the nearest food depot.** The headquarters takes it too, at its field kitchen, at half the speed. So nobody starves who has no depot yet or has lost it. The refinery takes no food.
2. A food depot comes with **one free food harvester**, as the refinery comes with a crystal harvester (EC31).
3. What is unloaded counts for the base in which the depot stands. A depot starts no base of its own, so it can't be put beside a far farm. The way home is the price of a far farm.
4. A lost depot spills nothing: the stock stays with the base. Grain dust burns fiercely, though (EC37).
5. No power: the oven burns wood and coal and goes on, the pit works at half speed.
6. **Computer players** build it right after their first farm, before the second, and place farms with a way to it.
7. **Until it is built into the game** food goes to refinery and headquarters as now.
8. **Older saves:** in a match saved before, refineries go on taking food until that side has its first food depot. A harvester on its way finishes its trip, no load is lost.

Later parts (EC41): a mill, a bigger cold store, a second grain pit. In 2050 the same building has new pictures.

## Queue rows

`EC36` loads and tipping (with `GV32` to `GV34`), `EC53` the refinery yard, `EC54` the food depot, `GV71` pictures of the yard and its machines, `GV72` pictures of the food depot, `AU18` the sounds.

## Sources

1. [Construction Equipment Guide: How Yanmar put the swing into the 60s](https://www.constructionequipmentguide.com/how-yanmar-compact-equipment-put-the-swing-into-the-60s/62622)
2. [Construction Equipment Guide: history of crawler loaders](https://www.constructionequipmentguide.com/tracking-the-history-of-crawler-loaders-dozer/31126) (gives 1953)
3. [Caterpillar: The Traxcavator turns 70](https://www.caterpillar.com/en/news/caterpillarNews/2022/traxcavator-turns-70.html) (gives 1952)
4. [Caterpillar: the 944 wheel loader](https://www.caterpillar.com/en/news/caterpillarNews/h/looking-back-introduction-of-the-944-wheel-loader.html)
5. [Stars and Stripes archive: 142nd Quartermaster Battalion, 1957](https://www.stripes.com/blogs/from-the-archives/142nd-quartermaster-battalion-1957-1.435980)
6. [Grit: How grain elevators work](https://www.grit.com/farm-and-garden/how-grain-elevators-work-ze0z1204zwar/)

How ores and stone are worked is general knowledge, not taken from a source read for this page.
