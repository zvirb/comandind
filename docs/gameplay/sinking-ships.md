# Sinking ships, wrecks and sailors

Markus, 28 Dec 2026: "ships when they sink can generate an obstacle for other ships if they sind in shallow water.  Ship wreckage can be cleared with specialized equipment.  Other ships can sink if they run into the wreckage, which is most likely at night if they don't see the ship going down.  Sailors can abandon ship and try to swim to shore, depending on distance from the shore identifies how many survive.  Sailors have pistols and can double up as engineers."

```mermaid
flowchart TD
  A[Ship is lost] --> B{How deep is the water?}
  B -->|deep| C[Gone, only oil and driftwood]
  B -->|shallow| D[Wreck stands on the bottom]
  D --> E{Does the next ship know of it?}
  E -->|yes| F[Sails round it]
  E -->|no, or it is night| G[Runs into it, may sink too]
  G --> A
  D --> H[Salvage ship clears it]
  A --> I[Sailors jump]
  I --> J{How far is the shore?}
  J -->|near| K[Most get ashore]
  J -->|far| L[Few do, unless a ship picks them up]
  K --> M[Pistols, and an engineer's skills]
```

## Depth of water (`M46`)

| Depth | Where | A wreck there |
|---|---|---|
| Shallow | Up to about 4 tiles from the shore, channels, harbours, sandbanks | Blocks: masts, funnel or upper deck stand out of the water |
| Middle | Next 4 tiles | Blocks big ships only (cruiser, carrier); boats pass over it |
| Deep | The rest | Sinks out of the way |

## Running into a wreck (`NV14`)

| | Day | Night, mist or storm |
|---|---|---|
| Who sees an unknown wreck | From 6 tiles | From 1 to 2 tiles |
| Fast gunboat | Usually turns in time | Often hits |
| Big ship | Hits if it goes fast | Hits |

A player knows a wreck when one of their units saw the ship go down or came close to it since. Known wrecks stand on that player's map, and routes lead round them. Harm grows with speed and size: at slow speed a scrape, at full speed a hole that can sink the ship.

## Who gets ashore (`U42`)

| Distance to the nearest shore | Of ten sailors about | 
|---|---|
| Up to 5 tiles | 9 |
| 10 tiles | 7 |
| 20 tiles | 4 |
| 30 tiles | 2 |
| Over 40 tiles | 0, unless they have a rubber boat or are picked up |

Winter water halves the distance, a storm takes a third off. Sailors in the water: gunboat 2, landing craft 2, frigate 4, cruiser 8, aircraft carrier 12. A quick death by an explosion halves them.

## Sailors on land (`U43`)

One pistol, short range, little health. They do whatever their side's engineer does, at half the speed: repair, take buildings, mend a ship at the yard.

## In the water with them

Sharks (`M47`) and, extremely rarely, orcas and dolphins (`M48`) are in [dangerous-animals.md](dangerous-animals.md).

Clearing wrecks is `NV15`, the wreck itself `NV13`, pictures `GV61` to `GV63`, sounds `AU23`.
