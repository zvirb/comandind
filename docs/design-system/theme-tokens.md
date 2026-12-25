# DS24 Theme tokens in code

**Status: draft for Markus's approval.** Merging the DS24 PR approves this page. All interface and rendering code takes its colours, sizes and times from here.

**Decisions this page follows**

| Row | What it gives |
|---|---|
| DS03, DS04, DS05 | Colours, type, spacing, borders, shadows and layers |
| DS06, DS07 | Icons and cursors |
| DS09, DS17 | HUD sizes and motion times |
| DS11, DS13 to DS16 | Art numbers: tile size, rings, frames, explosions |

<!-- preview: colours -->

<!-- preview: type -->

<!-- preview: spacing -->

## 1. One source, two outputs

```text
Token files --+--> css.js   CSS variables          --> Menus and HUD
in src/theme  +--> pixi.js  PixiJS colours and text --> Battlefield
```

| File | Holds |
|---|---|
| `colors.js` | All colours, and a contrast function |
| `typography.js` | Fonts, the type scale, number formats |
| `layout.js` | Spacing, corners, shadows, layers, `hudLayout()` |
| `motion.js` | Times, easing, `buildingMotion()` |
| `art.js` | Tile size, rings, frames, damage limits, explosions, weapon effects |
| `icons.js`, `cursors.js` | The drawings |
| `css.js`, `pixi.js` | The two outputs |

## 2. Use

```js
import { applyTheme, installTheme } from "./theme/index.js";
installTheme();                                       // once, at the start
applyTheme({ faction: "factionB", scale: 1.25 });     // at any time
```

```css
.panel { background: var(--hud-surface); padding: var(--space-3); }
```

```js
import { PIXI_COLORS, pixiTextStyle } from "./theme/index.js";
graphics.beginFill(PIXI_COLORS["signal-move"].color);
new PIXI.Text("3", pixiTextStyle("font-micro"));
```

- The faction skin switches with `data-faction` on the page's root element.
- Interface size changes the root font size. Sizes in `rem` follow.
- Reduced motion sets every `--duration-*` to 0.

## 3. Rules

- No colour, font, shadow or time is written anywhere outside `src/theme`. Exceptions: drawings in `art/` and the gallery's block-outs.
- Name a token for its job, never its look: `hud-accent`, not `orange`.
- To change a value, change the token file and its design page in the same pull request.

## 4. Added or changed while writing the code

| What | Why |
|---|---|
| `signal-ally` (`#2AD1C9`) is new | `DS11` uses this colour for allies but it had no name |
| Text on accent buttons is `color-void` | `color-ink-inverse` on Slipstream red is 4.45:1, under the limit (`DS08`) |
| Fonts are 140 KB, not the 120 KB `DS04` aimed for | Seven font files. IBM Plex's licence reserves its name, so a trimmed copy would have to be renamed. |

The fonts are served from the game itself, with their licences beside them in `public/assets/fonts/`.
