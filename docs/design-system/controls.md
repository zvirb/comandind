# DS08 Buttons and controls

**Status: draft for Markus's approval.** Merging the DS08 PR approves this page. The HUD (`DS09`), build tiles (`DS10`), screens (`DS21`) and all `UI*` rows use these controls.

**Decisions this page follows**

| Question / Row | Decision | What it means for controls |
|---|---|---|
| Q01 Setting | 1950s dieselpunk | Controls look like machined switches and gauges, drawn flat enough to stay quick to read. |
| Q51 Skins | One look per faction | Same layout and size for all three. Only colours and panel edges change. |
| DS03, DS04, DS05 | Colour, type and spacing tokens | No control holds a value of its own. |
| DS22 Accessibility | Focus ring, contrast, keyboard | Everything works without a mouse. |

<!-- preview: controls -->

## 1. Shared rules

| Rule | Value |
|---|---|
| Height | At least 2 rem (32 px at 100%), 2.5 rem in menus |
| Edge | 1 px outline in `hud-ink-muted`. `hud-border` is only about 2.2:1 against a panel, too faint to mark a control. |
| Corner | `radius-sm` (2 px) |
| Label | `font-body` at weight 500, first letter capital, a verb where it does something: "Start match" |
| Focus | 2 px `hud-accent` ring, 2 px away from the control, for keyboard use |
| Disabled | 45% opacity, no pointer. A tooltip says why. |

| State | What changes |
|---|---|
| Hover | Lighter face, trim-coloured edge, 120 ms |
| Pressed | Moves down 1 px, dark well shadow, 60 ms |
| On (a mode button) | Accent edge and a 3 px accent bar along the bottom |

## 2. The controls

| Control | Use | Keyboard |
|---|---|---|
| **Primary button** | The one main action on a screen. Never two. | Enter or Space |
| **Secondary button** | Everything else | Enter or Space |
| **Danger button** | Ends or destroys something: surrender, delete. Striped edge as well as red. | Enter or Space |
| **Icon button** | Orders and base tools. Always has a tooltip and a spoken label. | Enter or Space |
| **Tabs** | Build tabs and settings pages. The chosen tab has an accent bar; a green dot means something is ready. | Arrows, Home, End |
| **Toggle** | On or off, takes effect at once. The lever moves and the word ON or OFF shows. | Enter or Space |
| **Slider** | Amounts: volume, scroll speed. The number is always shown. | Arrows, Home, End |
| **Dropdown** | One of three or more choices. Esc closes it and keeps the old choice. | Enter, arrows, Esc |

Two choices use a toggle. Three or more use a dropdown.

## 3. Text on accent colours

Text on an accent button is `color-void`, not `color-ink-inverse`:

| Faction | `color-ink-inverse` | `color-void` |
|---|---|---|
| Slipstream (red) | 4.45:1, just under the 4.5:1 limit | 4.66:1 |
| Ironwork and Voltaic | Pass | 8.6:1 and 9.1:1 |

`hud-ink-muted` text is 3.6:1 to 4.5:1 on panels, so it is for outlines and marks, not for sentences. Use `hud-ink-secondary` for quieter text.

## 4. Panels

| Faction | Panel edge |
|---|---|
| Ironwork | Rivets in the corners |
| Slipstream | Two corners cut off |
| Voltaic | Thin copper line inside the edge |

## 5. Use in code

```js
import { button, toggle } from "../ui/kit/controls.js";
import "../ui/kit/kit.css";

panel.append(
  button({ label: "Start match", kind: "primary", onClick: startMatch }),
  toggle({ label: "Superweapons", on: true, onChange: setSuperweapons })
);
```

## 6. Do and don't

- **Do** put the primary button at the bottom right of a dialog, and the way back at the bottom left.
- **Do** say what happens: "Leave match", not "OK".
- **Don't** make a new control style for one screen. Add it here first.
- **Don't** signal a state by colour alone.
