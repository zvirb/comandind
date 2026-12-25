# DS25 Component gallery

**Status: draft for Markus's approval.** Merging the DS25 PR approves this page. Every interface row adds its component here and takes its screenshots from here.

**Open it:** add `?debug=ui` to the game's address.

The gallery shows every part of the design system in every state, drawn by the same code the game uses. If the gallery is right, the game is right.

<!-- preview: cameos -->

## 1. Sections

| Section id | Shows | Row |
|---|---|---|
| `colours`, `type`, `spacing` | Tokens | DS03, DS04, DS05 |
| `icons`, `cursors` | Drawings at real size | DS06, DS07 |
| `controls` | Every control in every state | DS08 |
| `cameos` | Every look of a build tile | DS10 |
| `motion` | Times and easing, moving | DS17 |
| `hud` | The whole HUD at three window sizes | DS09 |
| `selection`, `feedback` | Rings, bars, markers, lines, ranges | DS11, DS12 |
| `buildings`, `terrain`, `effects` | Block-outs of the art rules | DS14, DS15, DS16 |
| `screens` | The flow and seven screens | DS21 |

## 2. Switches

| Switch | Address option | Values |
|---|---|---|
| Faction | `faction` | `factionA`, `factionB`, `factionC` |
| Interface size | `scale` | `1`, `1.125`, `1.25` |
| Colour vision | `vision` | `deuteranopia`, `protanopia`, `tritanopia`, `grey` |
| Reduced motion | `still` | Present or not |
| One section | `section` | An id from the table above |
| No header, for screenshots | `bare=1` | |

Example: `?debug=ui&section=hud&faction=factionB&scale=1.25`

## 3. Adding a component

1. Build it in `src/ui/kit/`, using tokens only.
2. Add it to a section in `src/dev/gallery/`, with every state side by side.
3. Check it in all three factions, at 125%, in greyscale and with reduced motion.
4. Take the pull request's screenshots here. The page sets `data-gallery-ready` on its root element when it is safe to take one.

The gallery is only downloaded when it is opened, so it doesn't slow the game.
