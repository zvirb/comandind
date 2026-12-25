# DS11 Selection and health visuals

**Status: draft for Markus's approval.** Merging the DS11 PR approves this page. World feedback (`DS12`), selection rendering (`U01`), veterancy visuals (`U15`), and learned unit indicators (`ML07`) follow these rules.

**Decisions this page follows**

| Question / Row | Decision | What it means for world overlays |
|---|---|---|
| Q09 Camera | Three-quarter oblique | Ground selection rings are flattened ellipses (`y = 0.62 × x`) lying naturally on the ground plane beneath units. |
| Q27 Veterancy | Five ranks | Clean progressive rank pip badge from Rank 1 to Rank 5 (`#FFD166`). |
| Q29 Learned units | Badge + small 'learned' glow + tooltip | Subtle `#67E8F9` soft glow distinguishes ML-adapted units without cluttering fights. |
| DS03 Colours | `signal-select`, `status-hp-*`, `fog-*` | High-contrast white ring with dark halo reads cleanly across temperate, desert and winter snow. |
| DS04 Typography | `font-micro` (`11px` `IBM Plex Mono`) | Crisp tabular control-group numbers (`1–9`) pinned on dark enamel corner plates. |

---

## 1. Selection rings & brackets by size class

All rings sit beneath the unit sprite (above ground/shadows) using `signal-select` (`#F8FAFC`) with a `1px` dark outer backing (`rgba(11, 13, 16, 0.72)`) so rings remain razor sharp even on bright winter snowfields.

| Size class | Shape | Footprint / radii (`rx × ry` px at `1.0×`) | Stroke |
|---|---|---|---|
| **Infantry** | Flattened ellipse | `10 × 6 px` | `1.5 px` solid |
| **Light vehicle** | Flattened ellipse | `22 × 14 px` | `2.0 px` solid |
| **Medium vehicle** | Flattened ellipse | `28 × 17 px` | `2.0 px` solid |
| **Heavy / Walker / Builder** | Flattened ellipse + corner ticks | `36 × 22 px` | `2.5 px` solid |
| **Aircraft (`air` / `bomber`)** | Ground projection ring + dashed altitude link | Ground `24 × 15 px` (`air`) / `34 × 21 px` (`bomber`) | `1.5 px` dashed + subtle vertical bracket beside aircraft |
| **Buildings (`1×1`–`3×3`)** | Four crisp L-shaped corner brackets | Matches exact tile footprint (`48 px × tiles`) | `2.5 px` solid, `10 px` arm length |

### Hover vs selected vs attitude cues
- **Hovered friendly:** `55%` alpha ring (slightly thinner) + subtle tooltip trigger (`UI04`).
- **Hovered enemy:** Red/vermilion dashed ring (`#F87171`) signalling attackable target.
- **Hovered ally:** Teal dashed ring (`#2AD1C9`).
- **Selected:** Full `100%` `#F8FAFC` solid ring + visible health bar + group/rank badges.

---

## 2. Health bars

| Class | Width | Height | Vertical offset above anchor |
|---|---|---|---|
| **Infantry** | `18 px` | `3 px` | Above helmet (`-26 px`) |
| **Light vehicle** | `30 px` | `3 px` | Above turret/hull (`-28 px`) |
| **Medium vehicle** | `38 px` | `4 px` | Above turret/hull (`-34 px`) |
| **Heavy / Walker / Builder** | `48 px` | `4 px` | Above crown (`-44 px`) |
| **Aircraft** | `36 px` / `48 px` | `3 px` | Directly above airframe |
| **Buildings** | `tileWidth × 0.72` | `5 px` | Top-centre of building footprint |

- **Frame:** `1px` dark border (`#121519`) and dark trough (`status-hp-track`) with zero padding gap.
- **Colour stops (`DS03`):**
  - `> 60%` HP → `status-hp-high` (`#2ECC71`)
  - `26%–60%` HP → `status-hp-mid` (`#F1C40F`)
  - `≤ 25%` HP → `status-hp-low` (`#E74C3C`; gentle pulse below `15%`, disabled under Reduced Motion `DS22`).
- **Visibility rule:** Default = show when **selected**, **hovered**, or **damaged (`< 100%` HP)**. Settings (`UI09`) offers *Always show* / *Selected & damaged* / *Selected only*.

---

## 3. Control-group badges, 5-rank pips (`Q27`) & learned glow (`Q29`)

Pinned predictably around the unit's selection frame so information never overlaps:

```text
  [1]   [========----]    <- Top-left: control group `1` (font-micro on dark plate)
        /   UNIT     \    <- Centre: health bar (above), sprite, selection ellipse (below)
        \____________/
                ^^^       <- Bottom-right: rank pips 1–5 (#FFD166)
```

1. **Control-group badge (`1–9`):** `13 × 13 px` dark enamel square (`#151916`, `1px` `#525C50` border), crisp `font-micro` (`11px` `IBM Plex Mono`) digit in `#F2EFE6`. Drawn at bottom-left or top-left of the health bar.
2. **Veterancy rank pips (`Q27`):** Warm gold (`#FFD166`) with `1px` dark outline, anchored at the bottom-right corner of the selection ring:
   - **Rank 1:** 1 chevron (`›`)
   - **Rank 2:** 2 chevrons
   - **Rank 3:** 3 chevrons
   - **Rank 4:** 1 compact star + chevron
   - **Rank 5 (Elite):** bold 5-point star with soft gold halo
3. **ML learned glow (`Q29`):** Units carrying live adapted behaviours show a subtle soft cyan rim (`signal-learned-glow` `#67E8F9`, `25%–40%` alpha gentle breath pulse; static ring when Reduced Motion is on). Hovering or selecting the unit reveals exact learned adjustments in the tooltip (`UI04`).
