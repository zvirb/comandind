# Farms and herds

Animals are creatures that walk, graze, breed and can be hunted. They are never part of the ground.

**Markus, 27 Dec 2026:** "need to make sure that herds of animals are not tiles but are rather moving creatures that can be penned in near farms. They self replicate based on what the farms upgrades are and tend to stay nearby because of the farms feeding them."

```mermaid
flowchart LR
  A[Wild herd] -->|within 12 tiles of a working farm with room| B[Fed by the farm:<br>stays and breeds]
  B -->|farm has no more room| C[The oldest animal<br>is food for the base]
  B -->|farm destroyed or sold| A
  A -->|hunted| D[Food for the hunter's<br>nearest base]
```

## What a farm does

| Tier | Fields | Room | One is born every | Comes with it | Harvest |
|---|---|---|---|---|---|
| 1 Grain Fields | Wheat all round, no fence | 5 | 90 s | nothing, wild animals wander in | 4 food a minute |
| 2 Green Pastures | Fenced pasture on the south and east sides | 10 | 45 s | 2 sheep, 2 pigs, 2 hens | 7 food a minute |
| 3 Cattle Ranch | A bigger pasture | 18 | 30 s | 3 cattle, 2 horses | 11 food a minute |

- The numbers are `FARM_TIERS` in `src/game/resources.js`; what each animal is worth is `SPECIES` in `src/game/livestock.js`.
- Select a farm to see its herd and to upgrade it. The base it stands in pays.
- A farm can stand up to 40 tiles from the base (`buildDistance` in `buildings.json`; other buildings 6), so it can go where the open ground is. A harvester must be able to drive there. Nothing else can be built next to it in turn, not even another farm.
- It needs no power. The way is its price: the food harvester brings every load to the nearest refinery or headquarters, and somebody has to guard the farm.
- A farm doesn't keep a beaten side alive: when the last other building falls, nobody has to search the fields.
- A computer player puts its farms 8 to 24 tiles out, where most tiles are free for wheat, on the side away from the middle of the map.
- Smog cuts the harvest and slows breeding by the same share.
- Breeding needs two grown animals of one kind. The young are small and grow up in a minute.
- Wheat and pasture leave out water, slopes, roads, buildings, tracks, pipes, unpacked mines and crystals. When one of those goes, the field comes back. Farms that stand close don't share fields.
- Crystals follow the same rule: what is built on them takes them away for good, and none spread under it.

## In the wild

- A herd grazes together, grows by one every 150 seconds up to 6, and runs from units that come within 2.5 tiles, so it can be driven towards a farm.
- A herd with fewer than two grown animals never recovers by itself today. Planned (`M50`, Markus, 28 Dec 2026): about two minutes after a herd is gone, a new pair walks out of the nearest forest and starts again.
- **Hunt (J)** sends the selected units with guns after the nearest wild herd, one animal after the other. A right click on an animal shoots only that one, also on a rival's farm.
- Explosions hurt animals too.

## Birds in the trees

About one tree in eight has birds in it: 3 to 12 pigeons and small birds, crows in winter, or one big bird. The match seed decides which trees.

- A soldier or vehicle that moves within 2 tiles wakes them, and so does a shot or blast within 8. They fly up, circle for 5 seconds and settle in trees further away. Trees within 6 tiles of the one they left stay empty for 90 seconds.
- Whoever sees ground at most 6 tiles away sees them above it, computer players too. They show that something moves, not what or whose.
- Guards on foot who stand still turn to look. A computer player sends one free armed unit when birds rise within 16 tiles of a building of its own, at most every 30 seconds.
- Units that stand still, creep or are in the air wake none. At night only shots and blasts do. Burnt trees have none until they are green again.

## Food harvester

A `food-harvester` (HM03) reaps ripe wheat fields (which grow back every 60 seconds) and collects farm livestock and wild herds while leaving two breeding animals in each herd, then unloads food at the nearest refinery or headquarters.

Planned (`EC54`, Markus, 28 Dec 2026): a food depot with silo, oven, butcher and cold store takes the food instead of the refinery. See [refinery-and-food.md](refinery-and-food.md).

## Planned: fields that rest

Farms rest one field in turn, and their animals feed the soil (`EC49`). Where every resource comes from, and whether it can run out, is in [where-resources-come-from.md](where-resources-come-from.md).
