# Power and transport by distance

Markus, 27 Dec 2026: "power can only reach a certain distance from power plants", and "power can reach to other locations using substations and high power lines."

## Rules

- A power plant, advanced power plant or substation is a **source** with a `powerRange` in `buildings.json`. It feeds every building of its side that the range touches.
- Sources that stand in each other's range form one **network**. So do sources joined by a standing power line. A network lives on its own power plants only.
- A building that needs power and gets none **stands dark**: no production, no radar, no powered guns. It starts by itself when power reaches it.
- A substation makes no power. It hands on what its network has.
- Which plants give clean power, for each side and time, and where they can stand: [clean power](clean-power.md).

## Power lines

- A line runs from one substation to another. Its numbers are in `rules.json` under `lines`.
- The game suggests the shortest path that can stand. The player can drag it anywhere, or set every pylon by hand.
- It crosses water, cliffs and woods, as long as no gap between two pylons is too wide.
- Every pylon can be shot. The line carries nothing until all of its pylons stand. Laying it again costs only the missing ones.
- When a substation is gone for good, its lines come down.

## What the player sees

| Part | How |
|---|---|
| Yellow area | Where power reaches. Key **O** or the button. It shows by itself while a power plant, a substation or a line is placed. Grey means a substation without supply. |
| Power bar, **local** | Used and made by the network in the middle of the screen. "none" where no power reaches. |
| Power bar, **global** | All power plants and all buildings of the player added up. |
| Bolt with a line through it | This building has no power. |

## Every base has its own stock

- A headquarters or refinery and everything within 20 tiles is one **base**. What trucks and harvesters bring goes into the stock of that base, and only that base can spend it.
- A headquarters builds one thing at a time and pays from its own base. A second one has its own line, as long as you like, and builds at the same time.
- **Lines and base-joining endpoints (`B38`):** laying a power line, pipeline or railway, and building a `substation` or `rail-station` (which already ignore single-base placement limits), draw from the starting base first and then waterfall across your other bases so an empty expansion base or split ore stocks never prevent connecting bases. Regular buildings still pay only from their own base.
- **Direct endpoint controls (`B38`):** selecting a `substation`, `rail-station`, `refinery` or unpacked `oil-rig` shows its line buttons directly on its card with that building or rig pre-selected as the first end.
- **Corridors (`B38`):** friendly pipelines and railways may span across friendly perimeter walls, and track/pipe posts may stand on ramps and bridges. A `rail-station` may be placed up to 12 tiles from friendly base buildings (and connectors up to 8 tiles from unpacked friendly mines or rigs).
- **Global** is all bases added up. Goods on a train count in no stock.
- Energy is one pool for all bases, since no line carries it.
- When a base is destroyed, its goods are gone. The goods of the last base wait for the next one.

## Lines for goods

| Line | From and to | Carries | Lies on |
|---|---|---|---|
| Oil pipeline | headquarters, refinery, or from an unpacked oil rig to one of them | diesel | land, gaps up to 8 tiles |
| Undersea oil pipe | the same | diesel | water |
| Undersea power cable | substation | power | water |
| Railway | railway station | steel, copper, concrete, food, crystal; diesel in tank wagons once `EC56` is built | land, gaps up to 4 tiles |

- Planned: goods trucks by road (`EC57`), trains that load at a mine or oil field (`EC58`) and container ships between quays (`NV16`, `NV17`). Which vehicle carries what is in [where resources come from](where-resources-come-from.md).
- Planned (`EC68`, Markus, 28 Dec 2026): the player sets what a line brings, from which base to which, and how much to keep ready there. Goods then travel before a build runs short. Lines that nobody has set keep a small stock ready at each base.
- Trains drive into the station along the platform and go back without turning round (`EC70`). Engines and carriages move independently along the rails on two-bogie chords so each car turns corners realistically in turn with couplers joined (`EC77`).
- They are laid like power lines: the game suggests a path, the player drags it or sets every part by hand. They go round buildings, and vehicles drive over them (planned: raised and buried stretches, see Over and under).
- A line works **by itself**. It first brings a base what it is building with, then evens out the stocks. A base never gives away what it still needs itself.
- **A pipe from an oil rig** (`EC67`) brings what the rig pumps to the base at its other end, up to 90 a minute, and that base pays for it. No tanker comes to that rig while the pipe works. When it is stopped or torn, tankers come again. The pipe is lost with the rig.
- **Click a line** to send goods one way only, stop it, or keep a material off the train.
- **Trains also carry fuel** for vehicles beside the track, see [fuel-and-supply.md](fuel-and-supply.md).
- Every part can be shot. The train can be shot too: its cargo is lost, and a new train comes after half a minute.

## Over and under (planned: `EC71`, `EC72`)

Markus, 29 Dec 2026: "change sections of the rail and pipeline and transmission lines go above ground higher (I.e. a bridge) or below ground to allow vehicles and infantry to pass."

| Line | On the ground | Raised | Underground |
|---|---|---|---|
| **Railway** | People and vehicles cross slowly, wheels slowest; full speed at a level crossing, but they wait for the train | Low bridge with a ramp of 4 tiles at each end. All pass below | Underpass with a ramp of 4 tiles at each end. All pass above |
| **Oil pipeline** | People step over it, vehicles can't pass | Arch over the road, no ramp. All pass below | Up to 8 tiles, no ramp. All pass above |
| **Power line** | Doesn't exist: wires always hang | As today, with only the pylons in the way. Tall pylons stand twice as far apart | Cable, up to 12 tiles. Nothing in the way |
| Price, against the ground | 1 | 3 times | 4 times |
| Can be hit | Yes | Yes, easily seen; it falls on what is below | Only at its ends, or by heavy bombs. Takes twice as long to mend |

The numbers are first guesses for `rules.json`. The game puts a crossing in by itself wherever a line would cut off a base, so nobody is ever shut in.

## Upgrades, built by the headquarters

| Upgrade | Who | Tier | Effect |
|---|---|---|---|
| Stronger pumps and engines | everyone | 2 | pipes and trains 1.5 times as fast |
| Longer lines | everyone | 2 | lines 1.5 times as long |
| Armoured trains | UN Command | 3 | trains take 3 times the damage, lines a third longer |
| Buried cables and pipes | Liberation Front | 3 | enemies can't see or hit power lines and pipelines |
| Power through the air | Geneva | 3 | substations within 40 tiles join without pylons |

All numbers are in `rules.json` under `lines` and `upgrades`.

In code: `PowerNetwork.js` works out the networks, `NetworkLines.js` the lines, `PowerSystem.js` keeps them up to date, `BaseBuildingSystem.js` carries out the orders `baseStocks.js` keeps the stocks, `TransportSystem.js` moves the goods, and `BaseControls.js` draws it all.

## Geneva's street lights

Markus, 28 Dec 2026: "are street lights something that the geneva faction can offer towns". Yes: the lamps themselves are `TW25`, the offer is `EC45`, the pictures are `GV58`.

```mermaid
flowchart LR
  A[Offer in the town panel] --> B{Does the town<br>trust Geneva a little?}
  B -->|no| C[It says why not]
  B -->|yes| D[Fitters put up lamps]
  D --> E[Free light,<br>trust grows each night]
  E --> F[The bill comes]
  F -->|paid| E
  F -->|not paid, or Geneva wants to| G[Lights go out,<br>trust falls fast]
  G --> H[The UN or the Front<br>lights the town instead]
```

- One contract covers power and lamps (`EC24`). Geneva can switch off the lamps alone, or everything.
- Lit streets show enemies who pass at night. They also show the town to bombers (`C12`), so its lamps go out in a blackout (`B12`).
