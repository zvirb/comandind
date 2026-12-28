# DS05 Spacing, borders, radius and elevation tokens

**Status: approved by Markus.** Signed off on 26 December 2026. Control specs (`DS08`), HUD layout (`DS09`), build cameos (`DS10`), and code tokens (`DS24`) build on it.

**Decisions this page follows**

| Question / Row | Decision | What it means for layout tokens |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | Crisp bolted plates, recessed instrument wells and sharp mechanical bevels — never soft puffy cards. |
| Q11 Interface | Classic right-hand sidebar with build tabs | Tight, predictable `4px`-grid spacing keeps 1280×720 sidebars dense yet legible. |
| Q36 Platforms | Desktop browsers, tablets and phones (Markus, 28 Dec 2026); touch targets in [DS30](phone-controls.md) | Compact desktop hit targets (`≥ 32px` standard buttons, `≥ 28px` dense tabs). |
| Q51 HUD theme | Faction-coloured HUD | Geometry and spacing stay constant; border/bezel styling expresses faction craft (`A` riveted, `B` chrome angled, `C` copper double-rule). |

---

## 1. Spacing scale (`4 px` base grid)

All margins, paddings, gaps and sidebar offsets snap to this scale:

| Token | Value | Typical use |
|---|---|---|
| `space-1` | `4px` | Icon-to-label gap, cameo grid gap, hairline offsets |
| `space-2` | `8px` | Standard inline control gap, compact button vertical pad |
| `space-3` | `12px` | Panel inner padding, card section separation, tooltip pad |
| `space-4` | `16px` | Modal content padding, menu button vertical rhythm, sidebar outer margin |
| `space-5` | `20px` | Header-to-body separation inside dialogs |
| `space-6` | `24px` | Large screen card padding (Skirmish setup, Settings, Results) |
| `space-8` | `32px` | Section gaps on full-screen overlays |
| `space-12` | `48px` | Top/bottom safe breathing space around main menu wordmark |

### Fixed HUD dimensions (handoff to `DS09`)
- **Top resource bar height:** `40px` (`1280×720` baseline).
- **Right-hand sidebar width:** `240px` (`1280×720`), scales cleanly up to `268px` on `1920×1080`+.
- **Minimap frame:** Square inside sidebar (`216 × 216 px` outer with `space-3` padding).

---

## 2. Border widths, bevels & faction frame treatments

| Token | Width / Style | Use |
|---|---|---|
| `border-hairline` | `1px solid` | Subtle internal dividers, table rules, recessed input frames |
| `border-panel` | `2px solid` | Primary panel outlines, active buttons, sidebar outer frame |
| `border-focus` | `2px solid` + `2px` offset | Keyboard focus ring (`hud-accent`, WCAG visible on all surfaces) |
| `border-bevel-top` | `1px` bright edge highlight | Top/left inset highlight evoking enamel stamped metal |
| `border-bevel-bottom` | `1px` dark edge shade | Bottom/right inset shadow completing the mechanical bevel |

### Faction bezel expression (`Q51`, `DS02`)
- **Faction A (*UN Containment Command*):** `2px` solid steel plate border, corner rivet accents (`4px` dots in `hud-bezel-trim`), firm inset top/bottom bevel.
- **Faction B (*Non-Aligned Liberation Front*):** `1px` crisp brushed-chrome hairline (`hud-bezel-trim`) with a subtle `6px` chamfered corner cut (`clip-path`) on primary panels.
- **Faction C (*Geneva Energetics Commission*):** Double-rule copper busbar frame (`2px` outer slate + `1px` inner offset copper rule) on main consoles and lab cards.

---

## 3. Border radius scale

Dieselpunk hardware favours tight, machined corners over bubbly pill cards:

| Token | Value | Use |
|---|---|---|
| `radius-none` | `0px` | Full-edge docked bars (top bar, sidebar), chamfered plates |
| `radius-sm` | `2px` | Buttons, build cameos, inputs, hotkey badges, tooltips |
| `radius-md` | `4px` | Floating dialogs, menu cards, dropdown menus |
| `radius-pill` | `9999px` | Circular pressure dials, indicator lamps, power/status dots |

---

## 4. Elevation, shadows & z-index ladder

| Layer / Token | `z-index` | Shadow token | Elements |
|---|---|---|---|
| **World canvas** | `0` | none | Terrain, sprites, effects, fog of war |
| **World overlays** | `10` | none | Selection rings, health bars, move markers, group badges |
| **Persistent HUD** | `20` | `shadow-hud` (`-2px 0 8px rgba(8,10,14,0.45)`) | Top resource bar, right sidebar, minimap, selection panel |
| **Floating controls** | `30` | `shadow-float` (`0 4px 12px rgba(8,10,14,0.55)`) | Tooltips, dropdown lists, context popovers |
| **Modals & menus** | `40` | `shadow-modal` (`0 12px 32px rgba(8,10,14,0.70)`) | Pause menu, Settings, Skirmish setup, Results |
| **Critical alerts** | `50` | `shadow-alert` (`0 6px 20px rgba(8,10,14,0.65)`) | P0 critical banner, disconnect / error toast |

- **Recessed wells** (progress tracks, minimap inset, input troughs): `inset 0 1px 3px rgba(0, 0, 0, 0.55)`.

---

## 5. Concrete panel recipe

```text
+----------------------------------+  <- border-panel (2px), radius-md (4px), shadow-modal
|  [space-3 padding: 12px]         |
|  HEADER BAR (height: 32px)       |  <- border-hairline bottom divider
|  ------------------------------  |
|  [Control A]  [space-2] [Ctrl B] |  <- buttons height >= 32px, radius-sm (2px)
|                                  |
|  [Recessed Input / Stat Trough]  |  <- inset shadow, border-hairline
+----------------------------------+
```
