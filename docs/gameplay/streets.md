# Streets between buildings

Row B19. The rules are in `src/ecs/building/streets.js`.

## Computer players

| Rule | Tiles |
| --- | --- |
| Free ground between two buildings | 2 |
| Free ground in front (south) of a building that vehicles come out of | 3 |
| Walls, fences, guns, lights, poles and parts of a building | may touch |

- A place that is a tile short of this counts as 12 tiles further away, twice that in front of a factory. So a base
  spreads before it closes up, and still builds on where there is no other room.
- A place that closes the last way out of a factory for the widest vehicles (3 tiles) is never taken.
- Power plants prefer the side away from the middle of the map, factories the side towards it, and stores a place near a
  railway station. Guns stand outside already (AI41).
- The first power plant goes where it reaches the refinery and the first factory that are still to come (AI61,
  `src/ai/economy/firstPlant.js`): in the dark neither works, and without a factory nobody pays for a second plant. Later
  plants go beside a building in the dark, factories first, then the refinery. No second refinery while one is dark.
- Walls of computer players: [base defences](base-defences.md#walls-of-computer-players).
- Rows AI46 and later can give each style of computer player its own numbers.

## Players

- Where the new building would touch another one, the ghost moves to the nearest good place, at most two tiles away, with
  a lane of one tile between them. Holding Shift puts it wall to wall. Walls, guns, lights, parts and buildings on the
  shore don't move.
- Green arrows show the way out of each factory near the ghost, and of the ghost itself when it is one. Arrows turn red,
  and a line of text says which building it is, where the new one would close the last way out. It can still be built.

## Worn ground

Streets need nothing of their own for this: vehicles wear the ground that they drive on (M19), and now they drive in the
streets.
