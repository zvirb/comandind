# DS06 Icon style and base icon set

**Status: approved by Markus.** Signed off on 26 December 2026. Cursor rules (`DS07`) and the full HUD icon pack (`GU-UI-ICONS`) build directly on it.

**Decisions this page follows**

| Row / Decision | Guideline |
|---|---|
| DS01 Pillar 2 (1950s dieselpunk) | Bold mid-century industrial stencil / instrument-dial pictograms — chunky geometric shapes, never delicate wispy hairlines. |
| DS03 Colours | Monochrome `currentColor` icons inherit faction HUD ink, active accents or status tones cleanly (always paired with text/tooltip). |
| DS04 Typography | Matches `Barlow Condensed` sharp angularity and `IBM Plex Mono` clarity. |
| DS22 Accessibility | Simple unmistakable silhouettes readable at `16px`, `20px` and `24px` without colour cues. |

---

## 1. Grid, stroke & fill rules

| Rule | Spec |
|---|---|
| **Canvas / ViewBox** | `24 × 24` integer grid (`viewBox="0 0 24 24"`) |
| **Live safe area** | `20 × 20` centred (`2px` outer padding on every side) |
| **Compact display sizes** | `16px` (resource/status inline), `20px` (sidebar command buttons), `24px` (default), `32px` (empty states) |
| **Stroke weight** | `2px` uniform (`stroke-linecap="square"`, `stroke-linejoin="miter"` or `bevel`) |
| **Fill rule** | Solid geometric core fills allowed for dominant shapes (bolts, coins, shields) paired with crisp `2px` strokes — **no gradients or drop shadows inside the SVG** |
| **Colour inheritance** | Always `fill="currentColor"` / `stroke="currentColor"` with `fill="none"` on open paths |
| **Minimum gap** | `≥ 2px` negative-space channel between neighbouring solid strokes so icons stay sharp at `16px` |

---

## 2. Base command & status icon set (10 required icons, and two orders of `U50`)

All SVGs below are original, self-contained, and ready for direct extraction into `src/ui/icons/` during `GU-UI-ICONS`:

| Icon ID | Meaning | Inline SVG (`24×24`, `currentColor`) |
|---|---|---|
| **`move`** | Order unit to destination | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>` |
| **`attack`** | Target enemy / attack-move | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/></svg>` |
| **`stop`** | Halt movement & clear queue | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8"/><rect x="9" y="9" width="6" height="6" fill="currentColor" stroke="none"/></svg>` |
| **`guard`** | Hold & defend nearby area | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><path d="M12 3l8 3v6c0 5-3.5 8.5-8 9.5-4.5-1-8-4.5-8-9.5V6l8-3z"/><path d="M12 8v8M9 12h6"/></svg>` |
| **`convoy`** | Drive in a column along places | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><rect x="2" y="15" width="5" height="5"/><rect x="10" y="10" width="5" height="5"/><path d="M17 7l5-5M17.5 2H22v4.5"/></svg>` |
| **`scout`** | Look at all the ground of an area | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="round"><path d="M2 12c4-7 16-7 20 0-4 7-16 7-20 0z"/><circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none"/></svg>` |
| **`sell`** | Dismantle building for refund | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/><path d="M12 12v6M9.5 14.5L12 12l2.5 2.5"/></svg>` |
| **`repair`** | Repair structure / vehicle | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-2-2z"/><path d="M17 4l3 3"/></svg>` |
| **`power`** | Electrical output / demand | `<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="13.5,2 4.5,13 11,13 10.5,22 19.5,11 13,11"/></svg>` |
| **`credits`** | Resource / crystal credits | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><polygon points="12,2.5 19,8 16.5,21 7.5,21 5,8"/><path d="M5 8h14M12 2.5l-3 5.5 3 13 3-13-3-5.5z"/></svg>` |
| **`deploy`** | Unpack builder into HQ | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><rect x="8" y="8" width="8" height="8" fill="currentColor" stroke="none"/><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/></svg>` |
| **`capture`** | Engineer captures structure | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M5 21V4"/><path d="M5 4h11l-2.5 4.5L16 13H5"/></svg>` |

---

## 3. Do / Don't checklist (`DS07`, `GU-UI-ICONS`)

- **Do** align horizontal and vertical strokes to whole pixels on the `24×24` grid so lines stay crisp at `1×` DPR.
- **Do** include an `aria-label` or visible tooltip naming the command on every icon-only button (`DS22`).
- **Do** keep `credits` unmistakably shaped like a faceted crystal (`Q07`), matching the battlefield resource rather than a generic dollar sign.
- **Don't** mix rounded bubbly strokes with sharp chamfered icons inside the same toolbar.
- **Don't** bake faction hex colours directly into `.svg` files — drive all tints through `currentColor` and `DS03` tokens.
