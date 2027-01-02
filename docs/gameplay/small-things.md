# Small things that give way

Markus, 28 Dec 2026: "do we have queued rows for adding small detail like fences being crushed by tanks driving over them", and "same thing for shrubs, and flowers and orther things we interact with".

Everything small on the map answers when something touches it. None of it stops an army, and all of it shows where one has been.

```mermaid
flowchart LR
  A[Something touches it] --> B{What?}
  B -->|soldier| C[Sways, rustles, opens]
  B -->|car or truck| D[Leans or falls over]
  B -->|tank or builder| E[Pressed flat or broken]
  B -->|shot, blast or fire| F[Holed, thrown or burnt]
  D --> G[Put back by people]
  E --> G
  F --> G
  C --> H[Stands still again]
```

## Things people made (`M44`, pictures `GV56`)

| Thing | Soldier | Car or truck | Tank, harvester or builder |
|---|---|---|---|
| Garden or farm fence, gate | Climbs over, or opens the gate | Breaks through, boards fly | Flat |
| Low garden or field wall | Climbs over, takes cover | Stops it: goes round | Gap with rubble |
| Lamp post, signpost, telegraph pole | Goes round | Bends it, the car is damaged | Falls the way the tank drives; its light or wire goes out |
| Market stall, cart, café table | Goes round | Knocked over, goods roll away | Broken to bits |
| Bench, dustbin, letter box, crate, barrel | Goes round | Pushed aside | Flat; a fuel barrel burns (C20) |
| Hydrant, water trough | Goes round | Broken, a fountain of water for a minute | The same |
| Washing line, tent, shed | Ducks under, goes in | Torn down | Flat |
| Parked bicycle, cart, car | Goes round | Pushed aside | Flat (cars: TW05) |

Walls of a base, wire and dragon's teeth keep their own rules (B06). Gravestones, monuments and places of worship are never crushed: vehicles drive round them.

## Things that grow (`M25`, `M45`, pictures `GV57`)

| Thing | Soldier | Vehicle | Shot, blast or fire |
|---|---|---|---|
| Flowers, tall grass | Part and close again | Flat, petals scattered (M25) | Petals and stalks fly; a blast lays them flat in a ring |
| Shrubs | Shake, leaves fall, birds or a hare come out | Broken by tanks, bent by trucks | Leaves torn off, bare twigs, burnt stump |
| Reeds, bamboo | Rustle and sway | Flat lane | Cut off |
| Ripe wheat, vegetables, vines | A narrow path | A flat lane; that food is lost | Burns (M32) |
| Fallen leaves, snow on branches | Kicked up, falls off | Swirl behind the wheels | Blown away |
| Puddles, shallow water | Small splash, rings | Spray to both sides | Spout |

Trees have their own rows: shots (M24), clearing (M18), hedges that a player plants (WL05).

## In a match (`M102`)

Every town gets them from the seed of the map: a fenced garden in front of most homes, lamps and signposts along the streets, and stalls, benches, bins and a hydrant around the square (`src/mapgen/smallThingPlaces.js`). Cars and trucks weigh 5, tanks 10 and heavy ones 20 against the numbers in `public/assets/data/small-things.json`. Shells and bombs break what is in their blast; bullets and soldiers break nothing. Goods trucks that feed a town are forgiven.

A garden is closed from one corner of the house round to the other, with a gate in the middle of its front and pieces of their own at the corners (`layGardens`). Homes side by side have one kind of fence on one line and share the piece between them. Where one piece has no room, the whole garden is left out, so no fence ends in the open. A corner and a gate show the sheet named after their fence (`n-small-fence-wood-rail-corner`, `-gate`, row `GV162`), or a similar one until it is drawn.

Townspeople mend things within half a day to two days of 14 minutes, unless a vehicle stands there or somebody has built on it. What broke out of sight looks whole until you come back. Low walls, telegraph poles and tents have rules and drawings, but no town has them yet.

## Rules

- The look comes from one list in the data. A new thing needs a line there and no code.
- It slows a tank by a tenth at most and never changes where units can go. Things that would shut a street, such as a car or a wall, are the only ones that ways are planned around.
- In a town, broken belongings cost the driver's side a little trust, with a limit per minute, so one wrong turn is no disaster. Units keep to the road by themselves when they can.
- People put things right: townspeople in a day or two, base staff (B26) within minutes. Plants grow back as in M24 and M25.
