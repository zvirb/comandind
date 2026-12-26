# Power by distance

Markus, 27 Dec 2026: "power can only reach a certain distance from power plants", and "power can reach to other locations using substations and high power lines."

## Rules

- A power plant, advanced power plant or substation is a **source** with a `powerRange` in `buildings.json`. It feeds every building of its side that the range touches.
- Sources that stand in each other's range form one **network**. So do sources joined by a standing power line. A network lives on its own power plants only.
- A building that needs power and gets none **stands dark**: no production, no radar, no powered guns. It starts by itself when power reaches it.
- A substation makes no power. It hands on what its network has.

## Power lines

- A line runs from one substation to another. Its numbers are in `rules.json` under `lines`.
- The game suggests a path and bends it round water that is too wide. The player can drag it anywhere, or set every pylon by hand.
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

In code: `PowerNetwork.js` works out the networks, `NetworkLines.js` the lines, `PowerSystem.js` keeps them up to date, `BaseBuildingSystem.js` carries out the orders and `BaseControls.js` draws it all.
