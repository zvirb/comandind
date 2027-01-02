# DS30 Playing on a phone

**Status: asked for by Markus on 28 December 2026.** It adds to [Click a thing to get its own options](click-for-options.md) (`DS29`) and [menus during a match](in-play-menus.md) (`DS28`). Rows: `UI60`, `UI16`, `UI61`, `UI62`, `UI63`, `P11`, `QA28`.

> "We need to detect mobile phone players and give them different ways to navigate and move vehicles and place buildings"

Mock-up to try, best on a phone: https://claude.ai/artifact/ARq8itV2GJaSyPAb6dKcXp (private to Markus).

## 1. What a phone player gets today

Measured on 28 December 2026 in a real build (`ab50d16`), in Chromium set up as a Pixel 7 held sideways (863 x 360), with real touch events.

| Try | What happens |
|---|---|
| Start a match | The view slides away from the base to a corner of the map until the battlefield is touched. Likely cause: `src/scenes/cameraScroll.js` takes the browser's pretended mouse position after a tap for a mouse at the edge |
| Drag with one or two fingers | The view doesn't move. `InputHandler` reports `touchpan`, and nothing listens to it |
| Pinch | Zooms, in whole steps |
| Tap a unit | Picks it |
| Tap the ground with a unit picked | Lets go of the unit. It is never sent anywhere |
| Hold a finger on the ground | Nothing. Orders exist only on the right mouse button, so **no unit can be given an order** |
| Buttons | All 7 in the menu, all 44 in the setup and all 16 in the match are smaller than 44 x 44 px |
| Skirmish setup | One player row is in sight, the rest scrolls in a slit |

## 2. Telling a phone from a computer

| Read as | When | What changes |
|---|---|---|
| Computer | The main pointer is fine (`pointer: fine`) | Nothing |
| Tablet | The main pointer is coarse (`pointer: coarse`), short side of the screen 600 px or more | Touch controls, panels as on a computer |
| Phone | Coarse, short side under 600 px | Touch controls and the phone layout of section 5 |

1. The browser's name is never asked: it lies on tablets and changes every year.
2. The last thing used wins. A mouse on a tablet brings the mouse controls at the next move, a finger on a laptop with a touch screen brings the touch controls. Layout changes only with the size of the screen, so panels don't jump about.
3. Settings has **Controls: Automatic, Touch, Mouse**. Automatic is the default. It is kept per device.
4. It changes only how orders are given. The orders are the same commands, so saves, replays and matches between a phone and a computer stay the same.

## 3. Moving about and giving orders

| Touch | Does |
|---|---|
| Drag with one finger | Moves the view, exactly with the finger. A flick slides on |
| Two fingers | Zooms smoothly round the point between them, and moves the view with them |
| Tap your unit | Picks it. The target is at least 44 px wide, whatever the zoom; of several, the nearest |
| Tap twice | Picks all of that kind on the screen |
| Tap anything else with units picked | The order that a right click gives there: move, attack, harvest, capture, go inside. One function decides for both |
| Hold for a third of a second, then drag | A box that picks several. The phone buzzes when it is ready |
| `Box` button, then drag | The same, for those who don't like holding |
| `Army` button | Everything that fights and is on the screen; again for the whole map |
| ✕ on the card | Lets go. A tap on the ground never does while units are picked |
| Order on the card, then tap | Attack-move, guard, patrol and all others with a place. The card says `Now tap the place` |
| Tap or drag on the small map | Goes there |

Three choices behind it:

- **One finger moves the view, not the box.** Reviewers of Red Alert on the iPad liked dragging the map one to one and pinching, and disliked that picking several needed an extra button first ([Gizmodo](https://gizmodo.com/5508870/review-command--conquer-red-alert-for-ipad)). On the iPhone they disliked a view that crawls behind a flick ([Pocket Gamer](https://www.pocketgamer.com/command-conquer-red-alert/review/)). So the box needs no button, but has one.
- **Big targets.** The makers of a phone strategy game found units too small to tap, and that most players only ever picked one at a time ([Hypemasters](https://medium.com/hypemasters/mobile-rts-interface-the-story-of-how-hypemasters-rediscovered-the-genre-dc7fbaa5b05c)). So near misses count, and `Army` is one tap.
- **No edge scroll, no hover.** A finger has neither. What a hint says on hover shows on the card, or after holding a button.

## 4. Placing buildings

1. `Base` or `Defence` opens the headquarters' card. A tap on a tile that can be paid starts it; when it is finished, the icon blinks, as on a computer.
2. The building appears at the nearest free place to the middle of the screen, not under the finger.
3. Drag it to move it. It keeps its distance to the finger, and one a tile wide floats above the finger so that it can be seen. Close to the edge of the screen the view moves along. A tap elsewhere puts it there, and dragging the ground still moves the view.
4. Green or red with a cross, and the reason in words on the card: `Too far from your base`.
5. **Build here** sets it, **Turn** turns it, where a building can be turned, **Cancel** keeps it ready. Nothing is ever placed by letting go of the finger.
6. Walls, power lines, pipes and railways: for walls, tap a corner, gate or gun placement (or place one within maximum span of a single closest segment to join automatically), tap or drag the next segment up to the maximum span, see the directional wall sections and total price, then **Build here**; for lines, tap the start, tap the end, drag either end, then **Build here** with the price beside it.

## 5. Layout on a phone

- Sideways is best, upright works too. Android goes to full screen and turns sideways when a match starts, where the browser allows it; an iPhone's browser can't be turned by a page, so nothing depends on it.
- Top left the resources that count now, top right the small map, bottom left the strip, bottom right the card. The middle stays free. Upright, the card takes the full width at the bottom, in place of the strip.
- With nothing picked, all of it covers at most 20% of the screen; with a card open at most 45%.
- Every button is at least 48 x 48 px with 8 px between those that undo each other, text at least 13 px, and nothing lies under a camera notch or the bar at the bottom.
- Panels are not moved, snapped or resized on a phone, and there are no extra windows.
- Leaving the browser pauses a match against the computer (`E13`) and saves it, because phones close pages that are out of sight.

## 6. Not solved by controls

A match between two sides needed 782 MB of graphics memory on 28 December 2026. That is too much for many phones, whose browsers then reload the page. `P06` makes the smaller pictures, and `P11` picks them for phones and measures it. When a phone stays under 28 pictures a second, the match changes to the next smaller set while it runs: the old pictures stay until every new one is loaded, and textures that are still held then show the new picture (`TextureAtlasManager.setPictureSet`).
