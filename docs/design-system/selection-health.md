# DS11 Selection and health visuals

**Status: approved by Markus.** Signed off on 26 December 2026. World feedback (`DS12`), selection rendering (`U01`), veterancy visuals (`U15`), and learned unit indicators (`ML07`) follow these rules.

**Changed on 27 December 2026.** Markus: "need to make selected units circle and health bar be less obstructive". Rings now lie under the units instead of across them, lines are thinner and partly see-through, and bars are about a quarter to a half narrower. The numbers below are the new ones.

**Changed on 2 January 2027 (`UI90`).** No bar or ring got bigger. Bars, rings and side marks have a dark edge of `1 px` at about `75%` on both sides and a brighter filling, the ring of a selected unit shows at `90%`, and full bars at `85%`. The measure of 3:1 is between the filling and that edge, so it holds on grass, sand, snow, smoke and at night.

- Below 100% zoom a bar is never lower than `3 px` or shorter than `16 px` on the screen.
- Of soldiers of one side that stand within `40 px` of each other only the weakest shows its bar. Whom the pointer is on shows its own, and with *Always show* all do.
- Bars that would lie on each other move apart.
- The bar of a long vehicle or a ship lies just above its picture as it is drawn now, and follows as it turns.

**Decisions this page follows**

| Question / Row | Decision | What it means for world overlays |
|---|---|---|
| Q09 Camera | Three-quarter oblique | Ground selection rings are flattened ellipses (`y = 0.62 × x`) lying naturally on the ground plane beneath units. |
| Q27 Veterancy | Five ranks | Clean progressive rank pip badge from Rank 1 to Rank 5 (`#FFD166`). |
| Q29 Learned units | Badge + small 'learned' glow + tooltip | Subtle `#67E8F9` soft glow distinguishes ML-adapted units without cluttering fights. |
| DS03 Colours | `signal-select`, `status-hp-*`, `fog-*` | White ring with a soft dark edge reads across temperate, desert and winter snow. |
| DS04 Typography | `font-micro` (`11px` `IBM Plex Mono`) | Crisp tabular control-group numbers (`1–9`) pinned on dark enamel corner plates. |

---

## 1. Selection rings & brackets by size class

All rings sit beneath every unit sprite and above the ground and the buildings, so a ring never crosses out a unit. They use `signal-select` (`#F8FAFC`) at `90%` with a dark edge of `1 px` on each side (`rgba(11, 13, 16, 0.75)`), which keeps them readable on snow. They reach a little past the unit, so enough of the ring shows. Building brackets stay on top of the building.

| Size class | Shape | Footprint / radii (`rx × ry` px at `1.0×`) | Stroke |
|---|---|---|---|
| **Infantry** | Flattened ellipse | `12 × 7 px` | `1.25 px` solid |
| **Light vehicle** | Flattened ellipse | `27 × 17 px` | `1.25 px` solid |
| **Medium vehicle** | Flattened ellipse | `34 × 21 px` | `1.25 px` solid |
| **Heavy / Raised-Track / Builder** | Flattened ellipse | `44 × 27 px`; vehicles with a real length and width: half of each `+ 6 px` | `1.25 px` solid |
| **Aircraft (`air` / `bomber`)** | Ground projection ring + dashed altitude link | Ground `24 × 15 px` (`air`) / `34 × 21 px` (`bomber`); airships half their length and width `+ 6 px` | `1.25 px` dashed + subtle vertical bracket beside aircraft |
| **Buildings (`1×1`–`3×3`)** | Four crisp L-shaped corner brackets | Matches exact tile footprint (`48 px × tiles`) | `2 px` solid at `85%`, `10 px` arm length |

### Hover vs selected vs attitude cues
- **Hovered friendly:** `55%` alpha ring (slightly thinner) + subtle tooltip trigger (`UI04`).
- **Hovered enemy:** Red/vermilion dashed ring (`#F87171`) signalling attackable target.
- **Hovered ally:** Teal dashed ring (`#2AD1C9`).
- **Selected:** `90%` `#F8FAFC` solid ring + visible health bar + group/rank badges.

---

## 2. Health bars

| Class | Width | Height | Vertical offset above anchor |
|---|---|---|---|
| **Infantry** | `14 px` | `2 px` | Above helmet (`-26 px`) |
| **Light vehicle** | `22 px` | `3 px` | Above turret/hull (`-28 px`) |
| **Medium vehicle** | `28 px` | `3 px` | Above turret/hull (`-34 px`) |
| **Heavy / Raised-Track / Builder** | `36 px`; half the length, at most `56 px`, for vehicles with a real length | `3 px` | Above crown (`-44 px`) |
| **Aircraft** | `26 px` / `36 px` | `3 px` | Directly above airframe |
| **Buildings** | `tileWidth × 0.5` | `4 px` | Top-centre of building footprint |

- **Frame:** `1px` dark border (`#121519`) and dark trough (`status-hp-track`) with zero padding gap.
- **Full bars step back:** a bar at `95%` or more shows at `85%` strength, anything less at full strength. This goes for fuel and supply bars too.
- **Fuel and supply bars** (selected vehicles) are `2 px` high and share the edge of the bar above them, so the group reads as one.
- **Colour stops (`DS03`):**
  - `> 60%` HP → `status-hp-high` (`#2ECC71`)
  - `26%–60%` HP → `status-hp-mid` (`#F1C40F`)
  - `≤ 25%` HP → `status-hp-low` (`#E74C3C`; gentle pulse below `15%`, disabled under Reduced Motion `DS22`).
- **Crystal sickness (`UI97`):** a small teal drop (`#2DD4BF` on a dark ground, `9 px` high) stands right of the bar and fills in four steps as the sickness grows; the soldier gets a faint green tint. At `50%` zoom and less, the sickest of each squad carries the sign for all. No ring: rings mean picked.
- **Only what the player may see:** the dead have no bar, what the fog hides has neither bar nor sign, and wild animals carry no side's mark (`FW06`).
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
