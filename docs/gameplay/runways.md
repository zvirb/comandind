# Runways

Queue row U37. How long a runway has to be, who may use it when, and what happens when it is hit. The parts of an airfield are in [buildings-from-parts.md](buildings-from-parts.md), fuel in [fuel-and-supply.md](fuel-and-supply.md).

## Length

The longest whole stretch counts. The airfield's card shows it, with what it takes and how many pieces have a hole.

| Tiles | Takes |
| --- | --- |
| 0 | Helicopters and airships |
| 6 | Light planes |
| 12 | Ground attack, turboprops, cargo |
| 18 | Jet fighters |
| 24 | The big bombers |

Each unit's own number is `runwayLength` in `units.json`, or the list in `src/ecs/building/BuildingParts.js`.

## One at a time

- One plane starts or lands on a runway at a time. That takes 2.3 seconds for a light plane, 3.8 for a jet and 4.5 for a big bomber. A second tower with its runway takes another plane beside it.
- The rest wait on the ground, where they burn nothing, or circle five tiles out.
- Landings go before starts, and then whoever waited longest.
- A plane whose fuel only just lasts doesn't wait. Nobody falls out of the sky because of the queue.
- Helicopters and airships never wait.

## Holes

- A piece at a quarter of its health or less has a hole and is closed. Engineers mend it like any building, and the runway is whole again.
- A plane on the ground that no longer fits stays there, and its owner is told once. It goes as soon as the runway is long enough.
- A plane in the air goes to its own airfield if that still takes it, else to another one of its side, else to a carrier, else to a town's airport. It picks the nearest one in reach of its fuel.
- If nothing is in reach, it comes down on the longest stretch left at home. It runs off the far end and loses 15% of its health, and up to 45% more the shorter the strip is.

## Each side's runway

| Side | Made of | |
| --- | --- | --- |
| UN | Concrete | Dear, works in all weather |
| The Front | Rolled earth | Cheap. Mud while the ground is wet after rain: then only light planes use it. Running off it costs half as much |
| Geneva | Alloy mats | Quick to lay. Have a hole at half their health already. Whole ones are picked up for all that they cost, torn ones for half |

Frozen ground never turns to mud.

## Towns' airports and carriers

- Gravel is 16 tiles and has 2 places, concrete is 24 tiles and has 6. They use the same table of lengths.
- A town lets a side land unless it trusts that side less than 20, or trusts another side with 60 or more.
- Its pumps are half as fast as those of an airfield, and take the diesel from the nearest base.
- A plane on a carrier stands on deck, goes where the ship goes, and starts from there.

## By night

An airfield whose lamps are off keeps the runway 2.5 times as long for each landing in the dark. Lamps can be seen from far away, as all the lights of a base (B12).
