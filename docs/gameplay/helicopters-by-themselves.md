# Helicopters bring people and goods by themselves

Row U38. Code: `src/ecs/air/PadWorkSystem.js`, the choices in `src/ecs/air/padWorks.js`, numbers under `padWork` in `rules.json`.

A transport helicopter that stands on its helipad with nothing to do takes up the work of that pad. It starts with a tank at least 60% full and at least half of its health.

| Building beside the pad | What the helicopter does |
|---|---|
| Headquarters | Takes crates to the base that lacks them most, by the rule for trains, and brings back what its own base lacks |
| Barracks | Flies new soldiers to a rally point more than 15 tiles away. They wait for it up to 30 seconds longer than they gather, then walk |
| Field hospital | Fetches soldiers with less than 35% of their health. A side without a hospital has medics at the pad |
| Repair building | Takes a mechanic to a vehicle under half of its health. The materials come from the pad's base |
| Supply depot | Takes a crate of fuel to vehicles that ran dry |

Click the pad to choose another of these works, to send its crates always to the same base, or to stop it. Any order of yours comes first and ends what it was doing.

## Danger

- It flies round flak that your side knows of, and stays at home when there is no way round, or one more than twice as long.
- While a known gun reaches the landing place it waits outside. After 30 seconds it goes home.
- Hit on the way out, it turns back.
- Whoever and whatever is aboard is lost with it.
- A powered listening post hears flying helicopters 28 tiles away. Planes and helicopters on the ground make no such noise.

## How much it brings

A base 60 tiles from the first one, which lacked everything, got this much in ten minutes:

| By | Units of goods |
|---|---|
| Train of three wagons | 168 |
| Tandem-Rotor, crates of 4 | 28 |
| Light Mountain Helicopter, crates of 2 | 16 |

So one helicopter doesn't replace the railway. It goes on over water and mountains, and when the line is cut.
