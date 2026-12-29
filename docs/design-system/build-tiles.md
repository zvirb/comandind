# DS10 Build cameo and production tile

**Status: approved by Markus.** Signed off on 26 December 2026. The sidebar row, every unit and building row (`G*`), and building art (`DS14`) use this tile.

**Decisions this page follows**

| Question / Row | Decision | What it means for the tile |
|---|---|---|
| Q11 Command interface | Sidebar with build tabs | Tiles sit in three columns. |
| Q16 Low power | Low power slows things down | The tile says so while it lasts. |
| Q51 Skins | One look per faction | The picture's background and the accent follow the faction. |
| DS09 HUD | 69 × 52 px at the smallest window | Everything must read at that size. |

<!-- preview: cameos -->

## 1. The picture

| Rule | Value |
|---|---|
| Size of the file | 144 × 108 px (4:3), twice the largest common tile |
| View | The unit's own sprite view, facing right, about 75% of the width |
| Team colour | Always the player's own |
| Background | Plain faction panel colour, lighter at the top, lifted uniformly with a thin inner edge light so dark pictures separate cleanly from dark panels (`UI54`). No scenery. |
| Text in the picture | None. The tile adds it. |
| Clear corners | Top left 24 × 20 and top right 30 × 20 px, where hotkey and queue labels go |

## 2. What sits where

| Place | Shows |
|---|---|
| Top left of picture | Hotkey letter |
| Top right of picture | How many are queued, from 2 up: `×3` |
| Middle of picture | Status word, or the percentage while building |
| Below the picture | Name (optional via `showName`) and price — never over the picture (`UI54`) |
| Price rows | At most four materials per row; icons at `14 px` and figures at `12 px` or larger (`DS22`). Larger recipes grow vertically by rows with nothing cut off. |
| Tooltip | Pointing at a tile gives have and need per material, plus stock in other bases when present: `Steel 0 of 3, 238 in other bases`. |

## 3. The looks

If several apply, the first one in this table wins.

| Look | When | How it shows |
|---|---|---|
| **Locked** | Something is still needed | Grey and dark, dashed edge, "Needs radar" |
| **Ready** | Built, waiting to be placed or to leave | Green edge and a green band with "Ready". The edge pulses slowly. |
| **On hold** | The player paused it | Progress stops, amber "On hold" |
| **In production** | Being built | Colour rises from the bottom like a gauge, with a line at the level and the percentage |
| **Stopped (shortage)** | Begun, stopped for lack of material (`UI56`) | Thick slanted warning-stripe edge (pulses 3×, stays lit; no pulse under reduced motion), bright picture, centered missing material icons (≥ 28 px, max 3 then `+N`) and `have / need` (`1 / 4`). |
| **Stopped (no power)** | Begun, stopped for lack of power (`UI56`) | Same slanted warning-stripe edge with a ≥ 28 px bolt icon and `Stopped: no power`. |
| **Slow production** | Being built on low power | Red edge, red band with "Slow 45%" |
| **Low power** | Could be built, but slowly | Red edge, red band with "Low power" |
| **Too expensive** | Missing one or more materials | Picture stays bright enough to read (`brightness(0.96)`). Below the picture, each missing figure alone uses the warning colour with a `2 px` underline bar (no `!` prefix, no orange pill fill). Materials the base has stay quiet white. Ordering is still allowed. |
| **Available** | Can be built now | Full colour, quiet white figures below the picture |

The cost is hidden once production starts, because it no longer helps.

## 4. Clicks

| Action | Result |
|---|---|
| Left click, or the hotkey | Add one. On a held tile, carry on. On a ready building, start placing it. |
| Shift and left click | Add five |
| Right click | Hold. Right click again to cancel one and get its credits back. |

## 5. Use in code

```js
import { cameo } from "../ui/kit/cameo.js";
grid.append(cameo({ name: "Main battle tank", cost: { steel: 26, concrete: 8 }, stock, otherStock, showName: true, hotkey: "D", progress: 0.62, queue: 3, drawArt }));
```

`cameoState()` picks the look, so the sidebar never decides that itself. The tile's spoken label gives the name, cost and state.

## 6. Do and don't

- **Do** check each new picture at 69 × 52 px next to its neighbours.
- **Do** use the same order of tiles for all three factions, so a hotkey means the same job.
- **Don't** put a border, name or number in the picture file.
