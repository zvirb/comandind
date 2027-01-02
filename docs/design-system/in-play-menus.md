# DS28 Menus during a match

**Status: asked for by Markus on 27 December 2026.** It adds to the approved [HUD layout](hud-layout.md) (`DS09`). Where the two differ, this page wins. Rows: `UI01`, `UI02`, `UI10`, `UI12`, `UI23` to `UI27`, `GU-RES`. Keys: `docs/gameplay/keyboard-shortcuts.md`.

> "inspect the menus and how they display for better layouts. make it possible to close them and move them around the screen to snap in a way that the user wants. Allow the user to open multiple browser windows so that they can see multiple locations at the same time in the same game. allow auto hide menus if they want. Review the design system for in play menus. The top hud needs to be different in a number of ways, including using icons to show resource amounts and make it use up less screen real estate."

Mock-up to try: https://claude.ai/artifact/1bWnnD6Lrh1HiMJH4rGnzt (private to Markus).

## 1. What a match shows today (27 December 2026)

| Part | At 1280 × 720 | At 1920 × 1080 | Fault |
|---|---|---|---|
| Top bar | 640 × 154 px, six rows | 960 × 105 px, four rows | Names in words, locked resources, trade boxes and unit orders all in one block |
| Build list | 240 × 477 px, shows 224 of 1,255 px | 240 × 837 px, shows 584 of 1,255 px | Text only, on the left, everything in one list |
| Both together | 23% of the window | 15% of the window | Without a map or a selection panel, which come on top |

The top bar has its own font and blue colours in `GameScene.createResourceHud`. It uses neither the kit nor the faction's skin.

## 2. What the design system lacked

| Point | Before | Now |
|---|---|---|
| Top bar | 40 px over the full width, with credits | 32 px, as wide as its contents, resource icons. Credits are gone: things cost materials. Power stays as two bars, Local above Global |
| Sidebar | One fixed column to the bottom of the window | Separate panels, as tall as their contents |
| Moving, closing, hiding | Not described | Sections 3 and 4 |
| More windows | Not described | Section 5 |
| Thumbnails | Described in `DS10`, not in the match | Required for everything that can be built |

## 3. Panels

Since 28 December 2026 the build panel and the selection panel are one, the card of what is selected, and the tabs are a thin strip that opens the right card from anywhere: see [Click a thing to get its own options](click-for-options.md). Below, "build" means the strip and "selection" the card.

- Five: resource bar, map, build, selection, alerts. One frame: 24 px title with name, pin and close.
- The strip holds the five tabs (a sixth, Ships, on maps with a sea), each with an icon and its key ([tab-icons.js](tab-icons.js)). The name of the open one stands in words on the card. Power lines, cables, pipes and railways are tiles on the Base page of the headquarters.
- The selection panel holds the orders, with their keys. No order stands in the resource bar.
- They snap within 26 px to edges, corners, the middle and each other. An outline shows where.
- A corner resizes them. The map stays square, from 140 px to 60% of the window height. The card gets more columns, not larger tiles. Double click for the normal size.
- No overlaps, and never off the screen. Place and size are kept per player, not per match.
- Only the resource bar can't be closed.
- A resource stands in the bar only when the player's tier can use it and it comes in or is in stock. The power bars always show (`UI01`).

Since 2 January 2027 (`UI92`, `UI94`, `UI95`, `UI96`, `UI91`):

- **Top bar.** Figures are 18 px. The bar takes the first of four fits that stays on one row: 18 px, then 15, then 13 with less space, and only then two rows, as on a phone held upright. Words come before abbreviations: `No power plant yet` instead of two empty meters marked `none`, with a press that opens the right page. The bar stays in the middle when it grows.
- **Kinds that can't be built yet** are quiet tiles with a lock and `Needs tank works`, in the words of the player's own side. Before the headquarters stands there is one button, `Unpack your builder to start`.
- **Title bars** have drawn icons for pin, close and large map, never a lone letter, each with a name for screen readers.
- **Alerts** are as wide as their text, at most 320 px. One fight is one alert; the number counts units hit, not hits. After 4 seconds an alert is down to its icon (losses and the base take longer), and it goes when the fight is over. A press goes to the place, the next one to the next place. Close works for the whole kind until that fight is over.
- **Shortages** come up in a box once. Then the mark on the good in the top bar is enough; a press on it brings the box back. What is short again within three minutes only gets the mark.
- **The hint card** (`HintCard.js`) is a card like the alerts. It looks for a place where it covers no panel, no alert and not the thing it speaks of, goes after 20 seconds, with Esc or when the step is done, and the `Hints` button below the alerts opens it again. Hints can be switched off on the card.

- **Warnings say the reason and the place** (`UI98`). `Out of reach of the power`, `Not linked to the power`, `The network is full`, `Needs clean power` and `Too little power` are five different things with five different ways out (`POWER_REASONS` in `shortageWarnings.js`). One dark building is named. A farm without animals gets the distance and direction of the nearest herd. A notice about a place says what stands near it (`placeWords.js`) and a press goes there.
- **Hints for water maps** (`UI100`) differ for two shores, islands and the great river, and speak only of what lies on the map of this match. `Show` uncovers the ground round the place, so that the view never ends on black.
- **The small map before a match** (`UI99`) is painted from the map of the match, with starts and towns. `MapPreviewMaker.js` makes it on a worker in one to two seconds; `mapRequestOf` is the one place that turns settings into a request, and the match takes the map that is already made.
- **On a phone** the build panel has no frame, so whatever must keep clear of panels asks `PanelManager.coveredRects()`. The power has no mark in a phone's bar, so its warning stays as an icon until it is over.

## 4. Layouts and auto-hide

| Layout | Map | Build | Selection |
|---|---|---|---|
| **Classic right** (default, Q11) | Top right | Below the map | Below the strip |
| **Bottom deck** | Bottom left | Beside the map | Bottom middle, five columns |
| **Open field** | Hidden, right edge | Hidden, right edge | Hidden, bottom edge |

Auto-hide is off until the player turns it on. A hidden panel leaves a tab of at least 24 px, which blinks once when something in it needs attention.

## 5. More browser windows

Choose **Open battlefield window** in the match menu or Ctrl-click the radar or big map to watch that spot. Open up to three extra views. If the browser blocks a popup, the view opens in a movable, resizable panel.

Drag with the middle button or use the arrow keys to pan. Roll the wheel to zoom. Press **M** for radar when available. Use **Panels** to move live controls into a battlefield window. Choose **Panels** again or close the window to return them. Each camera moves independently. Selection, orders and pause belong to one match. Closing a view leaves the match running. Leaving the match closes all views. See `UI26`.

## 6. Big map

An **Expand** button on the radar panel's header, or `M`, opens it over most of the window (clicking or dragging on the radar map itself always moves the camera at once so quick navigation is never interrupted; Markus, 29 December 2026, `UI68`); the match goes on. Left click on the big map goes to a place and closes it, right click sends units. It shows what the radar may show, and resource sites, lines and names besides. See `UI27`, `UI68`.

## 7. Menu

`Esc` or Menu pauses the match: resume, save, load, settings, restart, surrender, save and exit, exit without saving. See `UI10`.

## 8. Resource icons

Small solid pictures of the thing itself, one outline each, at 16, 20, 24 and 48 px (`GU-RES`). The drawings of the mock-up are in `resource-icons.js` beside this page: `icon(id, "B", size)` gives the SVG.

## 9. Checks

1. The resource bar is one row at 1280 × 720 and 125% with all ten resources and both power bars.
2. Classic right covers at most 25% of a 1280 × 720 window with all panels open; Open field at most 5%.
3. Every action works with the keyboard, and colour is never the only sign ([accessibility](accessibility.md)).
