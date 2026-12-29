# DS15 Terrain art spec

**Status: approved by Markus.** Signed off on 26 December 2026. Terrain graphics (`GT*`), the map rows (`M*`) and fog use it.

**Decisions this page follows**

| Question / Row | Decision | What it means for terrain |
|---|---|---|
| Q07 Resource | Glowing crystal fields | Crystals are the brightest thing on the ground. |
| Q21 Biomes | Temperate, desert, winter | Three colour sets, one set of shapes. |
| Q41 Fog | Black shroud, then grey fog | Two covers with soft edges. |
| DS03 Colours | Biome tokens | Snow stays below 68% lightness, so white rings still show on it. |
| DS13 Units | 48 px tiles, light from the upper left | Ground, cliffs and trees use the same light. |

<!-- preview: terrain -->

These are block-outs that show the rules, not final art.

## 1. Tiles

- A tile is **48 × 48 px**, square on screen, though height is drawn in the three-quarter view.
- Ground is quiet: at most 8% light and dark change inside one material, and no detail smaller than 2 px. Units must stand out.
- Nothing may look repeated. Plain ground and earth have 16 versions, shore, road and still water 8 or more, and every blended edge 3. Of every four versions, the first two are nearly bare and are drawn on three of four tiles; the last two carry a feature.
- What makes one place differ from another is laid over the tiles, by `src/rendering/terrainVariety.js`: soft light and dark patches 5 to 20 tiles wide, trees in woods of one main kind, and small ground details, which leave most tiles empty. All of it follows from the map position, so every player sees the same.
- Trees, bushes and ground details grow from random seeds (`scripts/art/hd/nature/plants.mjs`). Never mirror or turn one: its shadow would fall the wrong way.

`tileSize` in `public/assets/data/rules.json` is 48, the same as `DEFAULT_TILE_SIZE` in `src/map/TileMap.js`. Building footprints and weapon ranges are measured in these tiles.

## 2. Blending two materials

Materials belong to the **corners** of tiles, not to the tiles. Each drawn tile looks at its four corners and picks one of 16 pictures:

> number = top left 1 + top right 2 + bottom right 4 + bottom left 8

- 0 is all lower material and 15 is all upper.
- `cornerTile(topLeft, topRight, bottomRight, bottomLeft)` gives the number.
- The edge crosses each tile side at its middle, so any two neighbours fit.
- The edge wobbles by up to 6 px, to look natural.
- Order from low to high: water, shore, ground, earth, road. Only neighbours in this order meet. Put one tile of the material between when they don't.

This needs 16 pictures per pair. Blending by whole tiles would need 47.

## 3. Biomes

| | Temperate | Desert | Winter |
|---|---|---|---|
| Ground | Olive grass | Pale sand | Grey-blue snow |
| Earth | Brown soil | Red-brown soil | Frozen ground |
| Trees | Round, green | Low, dry scrub | Dark with snow on top |
| Water edge | Light sand | Dark wet sand | Dark ice |

The biome changes looks only. It never changes speed or cover, so a map plays the same in all three.

## 4. Cliffs and water

- **Cliffs** form automatically at height steps (`Δh !== 0`) across the signed `terrainHeight` scale (up to 10 land levels `-3..+6`, maximum span determined by map size per `Q89` and `Q90`), with vertical screen lift (`M69`) and a light top edge, a dark striped face and a shadow at the foot. They always block ground units. A gap or ramp in the line shows the way through. Pit walls are cliffs too (`M51`), and negative pit levels stay reserved for mobile mines and haul trucks. Planned: stepped terrain generation (`M70`), height sculpting brushes (`M71`), and cliffs from large stackable matching pieces ([cliffs and slopes](../gameplay/cliffs-and-slopes.md), `M52`, `GV68`).
- **Water** is darker than any ground, with short light waves that move slowly. It always blocks ground units.
- Blocking ground must be clear in greyscale, from its edge and its darkness.

## 5. Crystal fields

| | Regrowing | Rich |
|---|---|---|
| Colour | Cyan | Amber |
| Shape | Low clusters of 5 to 8 | A few tall spires |
| When harvested | Fewer and fewer crystals; grows back | Fewer spires; does not come back |

- A tile has four looks: full, 60%, 30% and nearly empty. The glow shrinks with them.
- Glow stays within 30 px and never covers a unit.
- Shape alone tells the two apart (`DS22`).

## 6. Shroud and fog

| Cover | Where | Look |
|---|---|---|
| **Shroud** | Never seen | `color-void`, fully solid |
| **Fog** | Seen before, nobody looking now | `color-void` at 52%. Ground and buildings as last seen, no units. |
| **In sight** | Seen now | Clear |

Edges are soft over one tile and use the same corner rule as the ground. Fog fades in 260 ms when sight changes.

## 7. Checks for each terrain PR

1. Put all 16 corner tiles together at random: no seams.
2. A blue, red and yellow tank can be found at once on every material.
3. The set still reads in greyscale.
