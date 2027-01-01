# DS12 World feedback visuals

**Status: approved by Markus.** Signed off on 26 December 2026. Orders, building placement and range display use these drawings.

**Decisions this page follows**

| Question / Row | Decision | What it means here |
|---|---|---|
| Q09 Camera | Three-quarter view | Small markers are flattened to 62% of their width, so they lie on the ground like selection rings. |
| DS03 Colours | `signal-*` tokens | Green moves, red attacks, white-blue is a planned route. |
| DS11 Selection | Rings and brackets | Markers never look like a selection ring. |
| DS19 Feel | An order is answered at once | The marker appears in the same frame as the click. |
| DS22 Accessibility | Colour is never the only cue | Every marker also has its own shape. |

<!-- preview: feedback -->

## 1. Order markers

| Marker | Shape | Time | Notes |
|---|---|---|---|
| **Move** | One ring that closes in, with a small arrow each side | 450 ms | At the clicked point |
| **Attack** | Ring broken in four, with four ticks pointing in | 600 ms | Follows the target |
| **Rally** | Same as move, then the flag stays | 450 ms | |
| **Not possible** | The `blocked` cursor and a short sound | 300 ms | Nothing is drawn on the ground |

One order gives one marker, however many units are selected.

## 2. Lines

| Line | Look | Shows |
|---|---|---|
| **Route** | 8 px dashes, 6 px gaps, a diamond at each stop | While the units are selected and Shift is held, or they have more than one stop |
| **Attack route** | Same in red | Same |
| **Rally** | Short dots, 3 px on and 5 px off, in green | While the building is selected |

Every line is 2 px on a 4 px dark halo. Dashes move towards the goal at 25 px a second.

## 3. Placing a building

- The building shows at 72% strength on the tile grid.
- Each tile of its footprint is checked on its own. Free tiles are green. Blocked tiles are red **and** hatched.
- One blocked tile stops the placement. A click then does nothing except play the refusal sound.
- The area where building is allowed shows as a thin green outline.

## 4. Range circles

| Circle | Look | Shows |
|---|---|---|
| **Weapon** | Solid red line, faint red fill | One armed unit or turret selected, or a turret being placed |
| **Too close** | Dashed red, inside the weapon circle | Weapons with a minimum range, such as artillery |
| **Sight** | Dashed white-blue | Only while the player holds Alt |
| **Build area** | Solid green line, faint fill | While placing |
| **Fuel, there and back** | Solid green, then dashed yellow without the reserve | Aircraft selected |
| **Fuel, one way** | Dotted red | Aircraft selected |

Range circles are **round, not flattened**. Tiles are square on screen (48 × 48 px) and ranges are counted in tiles, so a round circle is exactly where the weapon reaches. A flattened one would be wrong by more than a third going up or down the screen.

The fuel lines are drawn above the fog. They are circles over the airfield and egg-shaped away from it, exactly where an order stops being taken.

With several turrets, draw at most the nearest three weapon circles.

## 5. Layers

From the bottom: ground, range circles and lines, selection rings, units and buildings, placement grid, order markers, health bars and badges, fog. A marker in the fog still shows, because the player put it there.

## 6. Reduced motion

Markers appear at half size, stay for the same time and vanish. Dashes stand still.

## 7. Use in code

`src/ui/kit/worldOverlays.js` draws all of this into a `PIXI.Graphics`:

```js
import { drawMoveMarker, markerProgress } from "../ui/kit/worldOverlays.js";
const { t, done, size } = markerProgress("move", now - clickedAt, reducedMotion);
if (!done) drawMoveMarker(graphics, x, y, size, 1 - t * 0.6);
```
