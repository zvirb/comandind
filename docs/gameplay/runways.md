# Runways

Queue rows U37 and B21. How long a runway has to be, who may use it when, where the planes stand, and what happens when it is all hit. The parts of an airfield are in [buildings-from-parts.md](buildings-from-parts.md), fuel in [fuel-and-supply.md](fuel-and-supply.md).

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

## Where the planes stand

| Place | Planes | |
| --- | --- | --- |
| Hangar | 2 | Out of sight and out of reach of every shot. Mends one plane at a time |
| The airfield's own apron | 2 | In the open |
| Open stand | 1 | In the open, cheap. The Front hangs nets over it: nobody sees the stand or its plane until a soldier is beside it, a lookout is near, or it is hit or on fire |
| Helipad | 1 | Helicopters only |

- Planes fill the hangar first, then the apron, then the stands. They roll there over the ground. Each keeps its place while it flies.
- When a hangar has room again, a plane from outside moves in. A damaged one changes places with a sound one.
- The hangar needs power, and mending costs the same share of materials as a repair depot takes. Without materials the plane waits. Nobody mends planes in the open.
- When a hangar falls, the planes in it are lost. When it is sold, or only the airfield falls, they stay.

## Helipads

A helipad that touches an airfield is one of its places. It also joins the headquarters, barracks, field hospital, repair building, fuel depot, pier and radar. Anywhere else in the base it is just a place to land. Geneva builds it from tier 2, the UN from tier 3. The Front can't build one, but it can use one that it captured.

| Beside | Fuel from the base's stock | |
| --- | --- | --- |
| Airfield, fuel depot | At full speed | |
| Repair building | At half speed | Mends the helicopter that stands there |
| Any other building, or none | At half speed | |

- A helicopter comes in over one side of the pad and leaves over the same side. That side needs two tiles without anything taller than a wall, without trees or cliffs, and not higher than the pad. Of several free sides it takes the south, then the east, the west and the north.
- The ghost shows that side with arrows. It is red when no side is free, or when no open ground lies beside the pad for people and crates.
- A pad that is built in later takes no more helicopters until a side is free again. They go to the next pad.
- Send a helicopter onto a free pad and it comes down there. That pad is its home from then on.
- When an airfield goes up beside a pad, or falls, the helicopter on the pad stays where it is.

## Fire among the planes

- A plane on the ground is a target on the ground: tanks and artillery hit it, and weapons against aircraft don't.
- A hit with fire, or any hit that leaves it below half its health, sets it alight. It can't take off, burns for 10 seconds and explodes. The fire goes over to what stands beside it, so a row of planes in the open burns from one end to the other.
- The bomb store halves the time for new ammunition and fuel. When it burns it can blow up with everything round it, so keep it away from the hangars.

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
