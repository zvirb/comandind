# DS09 HUD layout

> Changed on 27 December 2026 at Markus's request: a smaller top bar, and panels that move, close and hide. [Menus during a match](in-play-menus.md) wins where the two differ.
>
> Since 2 January 2027 (`UI93`) the ground on the radar is dark and muted, so that units, towns and mines stand out. Seas stay blue, own things and enemies differ by shape as well as colour, and the map has no words over it.

**Status: approved by Markus.** Signed off on 26 December 2026. Build tiles (`DS10`), screens (`DS21`) and the HUD rows (`UI*`) use these sizes.

**Decisions this page follows**

| Question / Row | Decision | What it means for the layout |
|---|---|---|
| Q11 Command interface | Sidebar on the right with build tabs | The minimap, tools and building all sit in one column. |
| Q36 Platforms | Desktop browsers, tablets and phones (Markus, 28 Dec 2026); phones in [DS30](phone-controls.md) | The smallest window is 1280 × 720. |
| DS05 Spacing | 4 px steps | All gaps come from the spacing tokens. |
| DS19 Feel | The view matters most | The HUD covers as little ground as possible. |
| DS22 Accessibility | Interface size 100% to 125% | Nothing is cut off at 1280 × 720 and 125%. |

<!-- preview: hud -->

## 1. The blocks

```text
+--------------------------------------------------+-----------+
| Credits   Power   Army     Time                        Menu  |
+--------------+-----------------------+-----------+-----------+
| Alerts       |  Critical banner      |           |  Minimap  |
|              +-----------------------+           +-----------+
|                                                  |  Tools    |
|                 The battlefield                  +-----------+
|                                                  |  Tabs     |
|                                                  +-----------+
|          +---------------------------+           |  Build    |
|          | Selection        Orders   |           |  tiles    |
+----------+---------------------------+-----------+-----------+
```

| Block | Size at 100% | Holds |
|---|---|---|
| **Top bar** | Full width × 40 px | Credits, power made and needed, army size, match time, Menu |
| **Sidebar** | 240 px wide, or 268 px from 1600 px window width | Everything below |
| **Minimap** | Square, up to 30% of the window height | Not on the screen until the player has a working radar building: finished, with power, and not being sold (Markus, 27 Dec 2026: "radar is only visible when the building exists"). Each team has its own pip shape for units; buildings are squares and each headquarters is a house with a white edge. Enemies show only while the player sees them. A newly spotted enemy gets a red ring for 4 seconds, with "Enemy spotted" along the bottom edge. |
| **Tools** | 32 px high, four buttons | Repair, sell, power on or off, rally point |
| **Tabs** | 28 px high, five tabs | Base, Def, Inf, Veh, Air. `Q`, `W`, `E`, `R` and `T`, since `F5` reloads the page. |
| **Build tiles** | Three columns, 4:3 tiles | See `DS10`. Scrolls by whole rows. |
| **Selection and orders** | 600 × 116 px, bottom centre | Picture, name, health, rank, what the unit has learned, up to eight orders. Hidden when nothing is selected. |
| **Alerts** | 320 px wide, top left, up to four | Newest first. A click goes there. |
| **Critical banner** | Up to 480 × 56 px, top centre | Superweapons and lost connection only |

The banner moves right when the alert list is in its way, so the two never overlap.

## 2. At each window size

| Window | Interface size | Sidebar | Minimap | Tile | Rows without scrolling |
|---|---|---|---|---|---|
| 1280 × 720 | 100% | 240 px | 216 px | 69 × 52 px | 6 |
| 1280 × 720 | 125% | 300 px | 216 px | 86 × 65 px | 4 |
| 1920 × 1080 | 100% | 268 px | 244 px | 78 × 59 px | 10 |
| 2560 × 1080 | 100% | 268 px | 244 px | 78 × 59 px | 10 |

On an ultrawide window the extra width goes to the battlefield. Blocks don't stretch, and the selection panel stays in the middle of the battlefield, not of the window.

## 3. How it behaves

- **Clicks.** A block takes the clicks on it. A click between floating blocks goes to the battlefield.
- **Camera.** The camera can move far enough that every map edge clears the top bar and sidebar.
- **Order buttons** keep their place. An order the selection can't follow leaves its place empty, so the buttons don't move under the pointer.
- **Numbers** use figures of equal width, so they don't jitter.
- **Low power.** The power figure turns red, a LOW badge appears and tiles say they are slow.

## 4. Use in code

```js
import { hudLayout } from "../theme/index.js";
const { sidebar, minimap, cameo } = hudLayout(window.innerWidth, window.innerHeight, uiScale);
```

`hudLayout` returns whole pixels for every block. Nothing else should work out positions.

## 5. Checks

1. No block overlaps another at 1280 × 720, 1920 × 1080 and 2560 × 1080, at 100%, 112.5% and 125% (tested in `src/theme/__tests__/theme.test.js`).
2. At 1280 × 720 and 100%, at least 70% of the space below the top bar shows the battlefield while no alert is showing.
