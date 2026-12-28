# Aircraft that fall from the sky

Markus, 28 Dec 2026: "aircraft crash falling from the sky and do damage to whatever they land on.  This requires a number of different versions of each crash to ensure that they don't all look the same."

Until now a downed aircraft blows up in the air, and a wreck lies under it at once. Nothing below is hurt.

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
