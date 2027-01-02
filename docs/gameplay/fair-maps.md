# Fair maps without mirrors

Random land maps are drawn as one whole country from one seed (row M41). The skirmish setup has a choice for it:

| Layout | What it does |
|---|---|
| Natural | The usual one. No part of the map is a copy of another |
| Mirrored (tournament) | The old one: one wedge, mirrored round the middle, the same ground for everyone |

Coast and island maps, maps across the water, hand-made maps, missions and the tutorial keep the land they had. A saved match keeps its own map.

## How a map is planned

`src/mapgen/NaturalTerrain.js`, in this order:

1. **Starts.** The seed decides on which sides they lie and how far out. They keep a least distance from each other. There are as many as players, so also 3, 5 or 7.
2. **Hills and lakes.** Hills run in ranges, lakes gather in the low half of the country. Both stay away from the starts.
3. **Seams and crystal.** At the door of every base lie the usual steel, concrete, crystal and oil, in directions the seed turns. Further out every start gets one near copper pit, one large copper pit, two common crystal fields and one rich one, equally far for all. A rich field lies about equally far from everyone in the middle, and some seams lie where nobody is near.
4. **Rivers.** From a spring in the hills by the lowest land over the edge of the map, wider on the way, with two shallows to drive through.
5. **Roads.** The cheapest way over the land from start to start, then to each copper pit and out of the map on two sides. Hills, water and banks are dear, a road that is there already is cheap. Bridges run straight from bank to bank.
6. **Woods.** At the foot of the hills and along the water. Round a start with more trees and water than the others the thinnest woods make way.

Towns choose their places when the match starts, and look for a road (TW50).

## How fairness is measured

`src/mapgen/mapFairness.js` looks at the finished map, for every start:

| Figure | What is counted |
|---|---|
| First seams | The way a vehicle three tiles wide drives to the first steel, concrete, crystal and oil |
| Metal and crystal within 40 tiles | Output of the pits and worth of the fields |
| Metal and crystal within 80 tiles | The same, further out |
| Ground | Open, level tiles within 30 tiles |
| Ways in | The share of a ring 33 tiles out from which one can drive to the base |

Each figure may differ by 10% of the average at most, and every start must reach every other. If not, the next map from the same seed is drawn, up to 24 times. On maps under 256 tiles the distances shrink with the map; under 192 tiles there is no room, and the mirrored land is used.

To measure and draw maps: `node .agents/skills/terrain-tile-fitting/scripts/check-fair-maps.mjs --players 4 --size 384 --seeds 1-6 --out maps.png`.
