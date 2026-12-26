# DS03 Colour tokens

**Status: approved by Markus.** Signed off on 26 December 2026. Rows that start after DS03 (DS05 spacing/borders, DS06 icon set, DS11 selection & health visuals, DS13 unit art spec, DS22 accessibility rules) build directly on these tokens.

**Decisions this page follows**

| Question / Row | Decision | What it means for colour |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | Grounded enamel, rolled steel, brass, chrome, copper and laboratory ivory tones — no neon sci-fi or muddy brown-grey wash. |
| Q07 Resource | Glowing crystal fields | Crystals are the brightest natural elements on the battlefield so fields read instantly against muted terrain. |
| Q08 Regrowth | Both: some fields regrow, rich ones don't | Standard regrowing crystals and finite rich crystals carry distinct hue + brightness tokens so players tell them apart immediately. |
| Q21 Biomes | Temperate, desert and winter | Strict saturation and value ceilings keep all three biomes calm beneath units, crystals and effects. |
| Q22 Players | Up to 8 players per match | Eight distinct, high-separation enamel team colours checked for deuteranopia, protanopia and tritanopia. |
| Q41 Fog of war | Black shroud + grey fog | Separate tokens for unexplored shroud and explored-but-unseen fog overlay. |
| Q51 HUD theme | Faction-coloured: each faction skins the HUD | Shared semantic contrast floor with three faction skin token sets (`factionA`, `factionB`, `factionC`). |
| DS01 Pillar 3 | Clear battlefield, bright signals | Low-saturation ground; high-clarity signals for team colour, crystals, fire, status and player orders. |
| DS02 Identities | Three distinct faction palettes | Olive/gunmetal + brass (`A`), anodised slate + chrome/vermilion (`B`), lab slate + copper/ozone-cyan (`C`). |

---

## 1. Shared neutral console foundation & contrast floor

All UI surfaces sit on deep matte-enamel dark tones so bright signals and faction trim stay legible without glare.

- **Body & label text contrast (WCAG AA):** `≥ 4.5:1` against its panel surface.
- **Large display headers, counters & interactive borders:** `≥ 3.0:1` against adjacent surfaces.
- **Disabled state:** `0.45` opacity on controls with a clearly muted border — never indistinguishable from active controls.

| Token | Hex | Use |
|---|---|---|
| `color-void` | `#0B0D10` | Deepest canvas backing, shroud base |
| `color-scrim` | `rgba(11, 13, 16, 0.72)` | Modal backdrop behind Pause, Settings, Results |
| `color-ink-inverse` | `#101318` | Dark text placed on bright amber/gold/cyan badges |
| `color-shadow-drop` | `rgba(8, 10, 14, 0.55)` | Unit/building grounded contact shadow tint (refined in DS13) |

---

## 2. Faction HUD skin tokens (`Q51`)

Each faction skins the right-hand sidebar (`Q11`), top resource bar and menu bezels using the exact same semantic token slots. Fonts never change per faction (`DS04`).

| Semantic token | Faction A — *UN Containment Command* | Faction B — *Non-Aligned Liberation Front* | Faction C — *Geneva Energetics Commission* |
|---|---|---|---|
| **Theme feel** | Riveted olive-steel & brass dials | Anodised slate & brushed chrome | Lab slate, copper busbars & ozone tubes |
| `hud-surface` | `#1F2420` | `#1A1F26` | `#1B2229` |
| `hud-surface-elevated` | `#2C332D` | `#262E38` | `#27313B` |
| `hud-surface-sunken` | `#151916` | `#12161B` | `#13181E` |
| `hud-border` | `#525C50` | `#4A5666` | `#4C5A68` |
| `hud-bezel-trim` | `#C59B38` *(brass)* | `#A9B8C8` *(brushed chrome)* | `#C87643` *(burnished copper)* |
| `hud-accent` | `#E89D24` *(amber lamp)* | `#D94B3D` *(aviation vermilion)* | `#38BDF8` *(ozone cyan)* |
| `hud-accent-hover` | `#F5B447` | `#E8685B` | `#67D0FA` |
| `hud-tab-active-bg` | `#394238` | `#313B49` | `#2E3D4B` |
| `hud-ink-primary` | `#F2EFE6` *(warm enamel cream)* | `#EFF3F8` *(silver-white)* | `#F5F2E8` *(warm lab ivory)* |
| `hud-ink-secondary` | `#B7B8AA` | `#A7B4C4` | `#B1BAC4` |
| `hud-ink-muted` | `#84897B` | `#778596` | `#7D8996` |

### Quick contrast check (`hud-ink-primary` on `hud-surface-elevated`)
- Faction A (`#F2EFE6` on `#2C332D`): **~11.2:1** (passes AAA).
- Faction B (`#EFF3F8` on `#262E38`): **~12.1:1** (passes AAA).
- Faction C (`#F5F2E8` on `#27313B`): **~11.8:1** (passes AAA).
- Secondary inks stay **≥ 5.0:1** on their primary and elevated surfaces.

---

## 3. Eight team colours (`Q22`, colour-blind safe)

Inspired by high-separation enamel paints and Okabe-Ito / Paul Tol qualitative palettes. Every player gets a **base**, **lit** (3/4 oblique key-light face), **shadow** (recessed panel / underside), and **minimap** swatch. Per DS13, the team-colour mask multiplies white/grey regions by `team-base` (preserving pre-rendered shading).

| Slot | Enamel name | `base` | `lit` | `shadow` | `minimap` | Redundant cue (DS22) |
|---|---|---|---|---|---|---|
| **P1** | Signal Blue | `#2E86DE` | `#5DA6F0` | `#1B5291` | `#4DA3FF` | Badge `1` / Circle |
| **P2** | Vermilion Red | `#D6453A` | `#EA6D63` | `#8F2720` | `#F05A4F` | Badge `2` / Diamond |
| **P3** | Safety Amber | `#E6A817` | `#F5C64D` | `#9E6E08` | `#FFC42E` | Badge `3` / Triangle |
| **P4** | Teal Cyan | `#14A6A0` | `#46CCC6` | `#0B6B67` | `#2AD1C9` | Badge `4` / Square |
| **P5** | Royal Plum | `#9B59B6` | `#BD82D4` | `#633178` | `#B777D1` | Badge `5` / Hexagon |
| **P6** | Burnt Orange | `#E67322` | `#F59852` | `#9E480D` | `#FF8C3B` | Badge `6` / Chevron |
| **P7** | Rose Magenta | `#D45087` | `#E87CA8` | `#8C2C55` | `#F06CA3` | Badge `7` / Cross |
| **P8** | Pale Sage | `#A9B89E` | `#CBD6C2` | `#6D7A63` | `#C7D6BC` | Badge `8` / Ring |
| **N** | Neutral Concrete | `#8A929A` | `#AEB6BE` | `#565D64` | `#9AA2AA` | Neutral icon |

> **Note:** Classic pure green (`#00FF00`) and dark charcoal are deliberately excluded from team slots so units never vanish into temperate grass, shadow or healthy HP bars.

---

## 4. Status and battlefield signal tokens

Status colours always pair with a shape, icon or text label (`+`, `-`, `LOW`, bar length) so colour is never the sole carrier of meaning (DS22).

| Category | Token | Hex / Value | Where used |
|---|---|---|---|
| **Health** | `status-hp-high` | `#2ECC71` | `> 60%` HP bar fill |
| | `status-hp-mid` | `#F1C40F` | `26%–60%` HP bar fill |
| | `status-hp-low` | `#E74C3C` | `≤ 25%` HP bar fill (subtle pulse below 15%) |
| | `status-hp-track` | `#121519` | Bar trough background |
| **Power (`Q16`)** | `status-power-ok` | `#22C55E` | Surplus (`supply > demand`) |
| | `status-power-warn` | `#F59E0B` | Tight margin (`≤ 10%` headroom) |
| | `status-power-low` | `#EF4444` | Low power (paired with `LOW` badge + buzzer) |
| **Economy** | `status-credits` | `#F2C94C` | Credit readout & crystal load indicator |
| | `status-upkeep-warn` | `#F59E0B` | Soft-cap bracket `26–80` supply (`Q18`) |
| | `status-upkeep-heavy` | `#EF4444` | Heavy upkeep bracket `81+` supply |
| **Learning (`Q29`)** | `signal-vet-pip` | `#FFD166` | Rank pips 1–5 (`Q27`) |
| | `signal-learned-glow` | `#67E8F9` | Subtle soft halo on ML-adapted units |
| **Orders (`DS12`)** | `signal-select` | `#F8FAFC` | Crisp high-contrast selection ring / box |
| | `signal-move` | `#34D399` | Move & rally marker ring |
| | `signal-attack` | `#F87171` | Attack / attack-move target ring |
| | `signal-waypoint` | `#CBD5E1` | Dashed shift-queue path line |
| | `signal-place-ok` | `rgba(46, 204, 113, 0.38)` | Valid building placement ghost tint |
| | `signal-place-bad` | `rgba(231, 76, 60, 0.44)` | Blocked building placement ghost tint |
| **Crystals (`Q07`/`Q08`)** | `resource-standard` | `#2EE6B8` | Regrowing standard crystal core & ground glow |
| | `resource-standard-edge` | `#9CFCE6` | Specular crystal facet highlight |
| | `resource-rich` | `#FFAE2B` | Finite rich crystal core & ground glow |
| | `resource-rich-edge` | `#FFE08A` | Specular rich crystal facet highlight |
| **Fog of war (`Q41`)** | `fog-shroud` | `#0B0D10` | Unexplored map shroud (100% opaque) |
| | `fog-dim` | `rgba(14, 18, 24, 0.52)` | Explored, currently out of sight |

---

## 5. Biome terrain ceilings (`Q21`, `DS01` Pillar 3)

Terrain tiles in `DS15` / `GT01`–`GT03` must stay inside these HSL ceilings so units, team colours and crystals always pop off the ground.

| Biome | Base value (L%) | Max saturation (S%) | Representative mid-ground anchors |
|---|---|---|---|
| **Temperate** | `30%–42%` | `28%` | Muted olive meadow `#5A6648`, damp earth `#6A5E4B`, slate road `#5C6268` |
| **Desert** | `42%–55%` | `32%` | Dusty ochre `#9A8562`, sun-baked clay `#866E51`, sandstone `#A6967A` |
| **Winter** | `52%–68%` | `16%` | Overcast snow `#9FA8B0`, packed frost `#86919B`, frozen rock `#5E6770` |

> **Winter legibility rule:** Snow tiles stay below `68%` lightness — never pure `#FFFFFF` — so white selection rings, team-colour masks and Faction C ivory enamel stay razor sharp.

---

## 6. Colour-blind safety verification matrix

Checked across the three major colour-vision deficiencies (`DS22` will also provide an optional high-contrast / symbol-boosted toggle in Settings):

| Deficiency | Potential risk pair | Mitigation baked into DS03 |
|---|---|---|
| **Deuteranopia** (green-weak) | P2 Red (`#D6453A`) vs P8 Sage (`#A9B89E`); HP High vs Low | Big luminance gap (P2 dark vs P8 bright) + HP bar fill length & damage smoke; team badges/shapes always available |
| **Protanopia** (red-weak) | P2 Red (`#D6453A`) vs P3 Amber (`#E6A817`) vs P6 Orange (`#E67322`) | Distinct lightness steps (`L=53%` Red, `L=50%` Orange, `L=60%` Amber + yellow bias) and distinct hue angle with player number badges |
| **Tritanopia** (blue-weak) | P1 Blue (`#2E86DE`) vs P4 Teal (`#14A6A0`) | Shift P1 slightly brighter/royal and P4 darker/greener; pair minimap pips with shape overlays for allies/enemies |
| **Achromatopsia** (monochrome) | Any two same-value colours | Selection rings, HP bars, `LOW` power label, crystal shapes (tall vs clustered) and faction silhouettes (`DS02`) carry full meaning in greyscale |

---

## 7. Implementation handoff (`DS24` / `src/theme`)

Expose every token above once in `src/theme/colors.js` (and matching CSS custom properties on `:root` / `[data-faction="factionA|factionB|factionC"]`), keeping a single source of truth shared between DOM HUD panels and PixiJS tint numbers (`0xRRGGBB`). Do not hard-code hex values inside components or sprite scripts outside `src/theme` and `art/`.
