# Aircraft that fall from the sky

Markus, 28 Dec 2026: "aircraft crash falling from the sky and do damage to whatever they land on.  This requires a number of different versions of each crash to ensure that they don't all look the same."

What is built so far (`C27`, `FU03`) is under [In the game now](#in-the-game-now). The many versions of each crash are still to come (`C28`).

```mermaid
flowchart LR
  A[Health is gone] --> B[Where was it hit?]
  B --> C[One of the falls]
  C --> D[One of the landings]
  D --> E[What does it land on?]
  E --> F[Damage, fire, crater]
  F --> G[Wreck in pieces]
  C -.-> H[Crew jumps out]
```

A crash is put together from four choices: the hit, the fall, the landing and the wreck. A few pictures for each give a great many different crashes.

## The hit

| Hit | Seen in the air |
|---|---|
| Engine | Black smoke, the propeller stands still, or a jet's flame goes out |
| Wing | The wing folds or a piece comes off, and it rolls to that side |
| Tail | It loses its tail and swings |
| Fuel tank | A long trail of fire |
| Bombs or fuel, one big hit | It breaks up in the air: several burning pieces |
| Crew | No smoke at all, it slowly noses over |

## The falls

| Aircraft | Falls to choose from |
|---|---|
| Propeller planes | Long smoking glide, spin, steep dive, rolling over a lost wing, tumbling without a tail, nose up and drop, breaking up |
| Jets | Fast flat dive with a trail of fire, corkscrew, tumbling end over end, one engine out and curving away, breaking up |
| Four-engine bomber, airliner, cargo plane | Slow turn with two engines burning, wing off and a wide spiral, breaking in two, shallow glide that never quite makes it, tail first, breaking up |
| Helicopters | Spinning round itself without a tail rotor, dropping like a stone, hard landing with the last lift, rotors that meet and fly apart, tipping over, burning drift sideways |
| Airship | Sinking slowly by the nose, by the tail, folding in the middle, drifting with the wind while it leaks, one end on a roof first, cabin breaking loose |

## The landings

| Ground | What it looks like |
|---|---|
| Open field | Belly slide with a furrow, cartwheel, nose in the ground with the tail up, or a crater |
| Wood | A lane of broken trees (`M24`), wreck hanging in branches |
| Town or base | Into a roof, along a street, against a wall, tail out of a house |
| Water | Splash, floats for a while, sinks, leaves oil (`PL07`) |
| Snow, sand, mud | Spray, a long slide, half buried |
| Road, runway | Sparks, slide; the runway is shut until it is cleared |

## Damage

It grows with weight, fuel and bombs still on board, and is greatest where it hits, less along the slide.

| Aircraft | Width of the hit | About as bad as |
|---|---|---|
| Spotter or light plane, light helicopter | 1 tile | A grenade |
| Jet, attack plane | 1 to 2 tiles | A tank shell or two |
| Large helicopter, cargo plane | 2 to 3 tiles | An artillery shell |
| Four-engine bomber, airliner | 3 to 5 tiles, long slide | A few bombs; more with bombs on board |
| Airship | 5 to 8 tiles, but slow and light | Heavy cloth and beams: fire is rare (helium) |

## Rules

- It hurts everybody: friend, enemy and town. It always does less than the aircraft's own bombs would, so nobody throws planes at a base on purpose.
- The place is decided at the moment of the hit, from speed, height and direction, and a shadow with smoke above it shows where it goes. Soldiers below run aside by themselves.
- A crash into a town is a disaster, not an attack: shooting at a warplane above it costs the shooter little trust, shooting at a civil one costs much (`TW16`).
- The atom bomb never goes off in a crash (`C10`).
- Reduced motion: a plain short glide, no shaking and no tumbling pieces.

The queue rows are `C27` (fall and damage), `C28` (versions), `U41` (crews who get out), `GV59` and `GV60` (pictures) and `AU22` (sounds).

## In the game now

Code: `src/ecs/air/FallingAircraft.js` (the fall and the landing) and `src/rendering/FallingAircraftLookSystem.js` (what you see). Numbers: `aircraftCrashes` in `rules.json`; each aircraft names its family in `units.json` under `aircraft.crash`.

| Family | Falls for | Damage in the middle: aircraft, full tank | Reach in tiles | Slides |
|---|---|---|---|---|
| `light`: spotter, armed trainer | 1.6 to 3 s | 24 + 8 | 0.7 | 1.5 tiles |
| `jet`: fighters, attack planes | 1.2 to 2.4 s | 48 + 20 | 1 | 3 tiles |
| `helicopter` | 1 to 2.2 s | 50 + 20 | 1.4 | stays where it hits |
| `cargo` | 2.4 to 4.5 s | 70 + 30 | 1.5 | 3 tiles |
| `heavy`: bombers | 3 to 6 s | 110 + 50 | 2.4 | 5 tiles |
| `airship` | 5 to 6 s | 45, no fuel | 3.5 | stays where it hits |

- **Bombs on board** add 35% of what the full load would do, and everything together stays below 90% of that load, the fire included.
- **The place** is chosen at the moment of the hit: on in the same direction, up to 12 degrees to either side, always on the map. A cliff on the way ends the fall early.
- **On a building** it stops there, and the wreck lies beside it. In **water** it is gone, without a wreck. On a **runway** the wreck shuts that piece until it is gone or cleared away.
- **Out of fuel** is the same fall, but without fire. The smoke is thin, and the owner is told once.
- **On the ground** (on its airfield, a pad or a deck) an aircraft burns where it stands.
- **Towns:** a warplane on a house of a town costs the one who shot it down as much trust as one shell. For a civil plane the code is ready (`isCivil`), but civil flights are not things on the map yet; shooting one down costs the trust that `TW16` takes.
- **Trees** are not broken yet: that comes with `M24`.
