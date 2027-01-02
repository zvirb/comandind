# DS07 Cursor style

**Status: approved by Markus.** Signed off on 26 December 2026. The cursor row (`GU-CURSORS`), orders and cursors in the game (`UI13`) use this list.

**Decisions this page follows**

| Question / Row | Decision | What it means for cursors |
|---|---|---|
| Q01 Setting | 1950s dieselpunk | Shapes come from gun sights, stencils and signal flags. |
| DS03 Colours | `signal-*` tokens | Green moves, red attacks, amber changes ownership or sells, white does nothing yet. |
| DS06 Icons | 2 px strokes, simple shapes | A cursor and its command icon share a shape, so players learn one picture. |
| DS22 Accessibility | Colour is never the only cue | Every cursor has its own shape. |

<!-- preview: cursors -->

## 1. Rules

| Rule | Value |
|---|---|
| Size | 32 × 32 px, SVG, so browsers draw it sharp on any screen |
| Line | 2 px light line over a 5 px `color-void` halo, so it shows on snow, sand and black shroud |
| Clicking point | Arrow: its tip at 4, 3. Order cursors: the centre at 16, 16. Flags: the foot of the pole. |
| Motion | None. The world marker after the click gives the feedback (`DS12`). |
| Interface size setting | Does not change cursors. The operating system has its own cursor size setting. |
| Fallback | Every cursor names the nearest browser cursor, used if the image fails. |

There are two families. **Arrow**: a click gives no order. **Centred shape**: a click gives an order. A player can tell from the outline alone whether a click will do something.

## 2. The full list

| Cursor | Shows when | Shape | Colour |
|---|---|---|---|
| `default` | Over the interface, or nothing selected over open ground | Arrow | White |
| `select` | Over something you can select | Corner brackets with a small plus | White |
| `move` | Units selected, over ground they can reach | Four arrows | Green |
| `attack` | Units selected, over an enemy | Gun sight | Red |
| `attack-move` | After pressing the attack-move key | Gun sight with an arrow in it | Red |
| `guard` | After pressing the guard key | Shield | White |
| `waypoint` | Shift held while giving a move order | Diamond with a plus | Green |
| `convoy` | After pressing the convoy key | Two squares in a row behind an arrow | Green |
| `scout` | After pressing the scout key | Eye | Green |
| `rally` | Setting a building's rally point | Pointed flag | Green |
| `harvest` | Harvester selected, over crystals | Crystal | Crystal blue |
| `enter` | Infantry over a transport or a building they can enter | Brackets with a down arrow | Green |
| `capture` | Engineer over a building they can take | Notched flag | Amber |
| `repair` | Repair mode, over something damaged | Plus in a circle | Health green |
| `sell` | Sell mode, over your own building | House with an up arrow | Amber |
| `deploy` | Builder vehicle over ground where the headquarters fits | Brackets with a solid square | Green |
| `target` | Choosing where a superweapon lands | Double ring with ticks | Red |
| `blocked` | The order in hand is not possible here | Circle with a slash | Red |
| `pan` | Dragging the map | Cross with a solid centre | White |
| `scroll-n` to `scroll-nw` | Pointer at a screen edge, eight directions | Broad arrow | White |

**Still to come.** `UI13` connects the list above to the match. Nine more are drawn in `GU-CURSORS` and connected in `UI40`: `pack-up`, `hunt`, `patrol`, `unload`, `roof`, `refuel`, `salvage`, `heal` and `air-drop` (Markus, 28 December 2026).

## 3. Which one wins

When several could apply, the first match in this list is used:

1. Pointer over the interface: `default`.
2. Dragging the map: `pan`. Pointer in the edge-scroll strip: `scroll-*`.
3. A mode the player turned on (sell, repair, superweapon, attack-move, guard, convoy, scout, rally): that cursor, or `blocked`.
4. Units selected: the order a right click would give, by the target under the pointer.
5. Otherwise `select` over something selectable, or `default`.

`blocked` only appears for an order that is refused. Ground nobody has explored shows `move`, because the player may send units there and the cursor must not give the terrain away.

## 4. Use in code

```js
import { cursorCss } from "../theme/index.js";
canvas.style.cursor = cursorCss("attack");
```

## 5. Do and don't

- **Do** keep the clicking point where the eye expects it: tip, centre or foot of the pole.
- **Do** change the cursor in the same frame as the target under it (`DS19`).
- **Don't** hide the pointer, animate it or trail it.
- **Don't** show faction colours in a cursor. Meaning comes first.
