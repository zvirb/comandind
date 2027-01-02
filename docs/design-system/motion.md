# DS17 Motion and animation timing

**Status: approved by Markus.** Signed off on 26 December 2026. Every interface row and building animation uses these times.

**Decisions this page follows**

| Question / Row | Decision | What it means for motion |
|---|---|---|
| Q26 Game speed | Set at the start of a match | World animation follows game speed. The interface never does. |
| DS19 Feel | An answer within 100 ms | Motion starts at once and never delays an action. |
| DS22 Accessibility | Reduced motion setting | Every moving thing has a still version. |

<!-- preview: motion -->

## 1. Interface times

| Token | Time | Use |
|---|---|---|
| `duration-press` | 60 ms | Button going down |
| `duration-fast` | 120 ms | Hover, colour changes |
| `duration-base` | 180 ms | Toggle, dropdown, tooltip, tab change |
| `duration-slow` | 260 ms | Selection panel, alerts, fog fading |
| `duration-screen` | 320 ms | One full screen to another |

Leaving is quicker than arriving: use the next shorter time to close something.

## 2. Easing

| Token | Feels like | Use |
|---|---|---|
| `ease-out` | Quick start, soft stop | Nearly everything that appears |
| `ease-in` | Slow start | Things that leave |
| `ease-in-out` | Smooth both ends | Loops and screen changes |
| `ease-lever` | Goes slightly too far and settles | Toggles only |

## 3. Loops

| Signal | One cycle | With reduced motion |
|---|---|---|
| Ready tile | 1200 ms | Steady green edge |
| Warning | 800 ms, stops after 3 cycles | Steady red edge |
| Learned unit glow | 2400 ms | Steady ring |

Nothing flashes more than three times a second.

## 4. Building up and selling

| Longest side | Rise | Sell |
|---|---|---|
| 1 tile | 1.2 s | 0.72 s |
| 2 tiles | 1.8 s | 1.08 s |
| 3 tiles | 2.4 s | 1.44 s |

These are at Medium speed. At Very fast (1.5×), a 3-tile building rises in 1.6 s. The game rules decide when the building works; the animation only shows it.

## 5. World markers

Move and rally take 450 ms, attack 600 ms and a refusal 300 ms. See `DS12`.

## 6. Rules

- **Never wait for motion.** A click works from the first frame of an animation. The moment of video before a menu comes in (section 9) ends at once with a click or a key.
- **Move one thing at a time** in the interface.
- **Animate position and opacity.** Animating size or layout makes the page slow.
- **Building progress glides.** The bar on a build button moves in every picture, and a rising building fades from each of its stages to the next. Both read the match between two steps, so nothing waits for the next refresh.
- **Numbers jump.** Credits don't roll up, because players read them while spending.

## 7. Reduced motion

It follows the operating system until the player sets it in Settings. All interface times become 0, loops stand still, and the screen never shakes. Build-up still plays, because it shows how the work is going.

## 8. Use in code

```css
.thing { transition: opacity var(--duration-base) var(--ease-out); }
```

```js
import { buildingMotion, duration } from "../theme/index.js";
const { raise, sell } = buildingMotion(3, 3, gameSpeed);
```

## 9. Menus that lock into place

Asked for by Markus on 2 January 2027: the video shows first, then the menu comes onto the screen with the sounds of metal. The code is `src/ui/kit/menuArrival.js`.

| Part | Time | Moves | Sound |
|---|---|---|---|
| Plate (the name of the game, the loading panel) | 460 ms | Drops from above and bounces once | `ui-menu-slam` when it lands |
| Panel | 380 ms | Runs up on rails to its stop | `ui-menu-rail`, then `ui-menu-clamp` |
| Bolt (buttons, columns, bars) | 150 ms, 65 ms apart | Slides in from the left | `ui-menu-bolt` when it locks |

| Screen | Video | Alone on the screen first |
|---|---|---|
| Main menu | Crater at Marsa Zarqa | 0.9 s. While the browser keeps the page silent, until a click or a key, at most 6 s |
| Campaign | Crater | 0.25 s |
| Skirmish setup | Convoy above the harbour | 0.25 s |
| Loading | Crater | Not at all |

- The painted picture takes the place of a video that fails, or that hasn't started after 3 seconds. It also shows with reduced motion and when the browser saves data.
- With reduced motion the menu is simply there, without these sounds.
