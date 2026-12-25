# DS10 Build cameo and production tile

**Status: draft for Markus's approval.** Merging the DS10 PR approves this page. The sidebar row, every unit and building row (`G*`), and building art (`DS14`) use this tile.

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
| Background | Plain faction panel colour, lighter at the top. No scenery. |
| Text in the picture | None. The tile adds it. |
| Clear corners | Top left 24 × 20, top right 30 × 20 and bottom right 44 × 20 px, where labels go |

## 2. What sits where

| Place | Shows |
|---|---|
| Top left | Hotkey letter |
| Top right | How many are queued, from 2 up: `×3` |
| Bottom right | Cost |
| Middle | Status word, or the percentage while building |

## 3. The looks

If several apply, the first one in this table wins.

| Look | When | How it shows |
|---|---|---|
| **Locked** | Something is still needed | Grey and dark, dashed edge, "Needs radar" |
| **Ready** | Built, waiting to be placed or to leave | Green edge and a green band with "Ready". The edge pulses slowly. |
| **On hold** | The player paused it | Progress stops, amber "On hold" |
| **In production** | Being built | Colour rises from the bottom like a gauge, with a line at the level and the percentage |
| **Slow production** | Being built on low power | Red edge, red band with "Slow 45%" |
| **Low power** | Could be built, but slowly | Red edge, red band with "Low power" |
| **Too expensive** | Not enough credits | Picture dimmed, cost on amber. It can still be ordered: building takes credits as it goes. |
| **Available** | Can be built now | Full colour |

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
grid.append(cameo({ name: "Main battle tank", cost: 900, hotkey: "D", progress: 0.62, queue: 3, credits, drawArt }));
```

`cameoState()` picks the look, so the sidebar never decides that itself. The tile's spoken label gives the name, cost and state.

## 6. Do and don't

- **Do** check each new picture at 69 × 52 px next to its neighbours.
- **Do** use the same order of tiles for all three factions, so a hotkey means the same job.
- **Don't** put a border, name or number in the picture file.
