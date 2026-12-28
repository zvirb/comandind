# DS22 Accessibility rules

**Status: approved by Markus.** Signed off on 26 December 2026. Settings (`UI09`), hotkeys (`UI12`), theme tokens (`DS24`), and QA compatibility checks (`QA04`) enforce these guarantees.

**Decisions this page follows**

| Question / Row | Decision | Accessibility implication |
|---|---|---|
| Q22 Players | Up to 8 team colours | Every team colour carries a redundant numeric badge/shape option so matches remain readable in all colour-vision deficiencies. |
| Q36 Platforms | Desktop browsers, tablets and phones (Markus, 28 Dec 2026); touch in [DS30](phone-controls.md) | Full keyboard-friendly controls, crisp mouse ergonomics and `100%–125%` UI scale at desktop resolutions (`1280×720`+). |
| Q44 Languages | English only | Clear plain-English microcopy and unambiguous icons (`DS06`). |
| DS03 Colours | Verified contrast & palettes | WCAG AA minimum contrast across every UI surface and text pairing. |
| DS04 Typography | Legibility floors (`11px` / `12px` / `14px`) | Root-`rem` uniform scaling; tabular numerals never jitter. |

---

## 1. Contrast & visual legibility

- **Body & label text:** `≥ 4.5:1` contrast ratio against its background panel (`DS03` primary inks hit `11:1+`, secondary inks `≥ 5.0:1`).
- **Large headers, icons & active borders:** `≥ 3.0:1` contrast ratio.
- **World-space text/rings:** Dark enamel backing or `1px–2px` dark halo ensures legibility on bright winter snowfields (`DS03` keeps snow ≤ `68%` lightness).
- **Focus visibility:** Every DOM button, tab, slider and modal control displays a crisp `2px` `hud-accent` focus ring (`outline-offset: 2px`) when navigated via `Tab` / keyboard.

---

## 2. Colour-blind modes & non-colour cues

Setting in `UI09`: **`Off` / `Deuteranopia` / `Protanopia` / `Tritanopia` / `High-Contrast Symbols`**.

Hard rule: **colour is never the sole carrier of gameplay meaning.**

| Signal | Colour cue (`DS03`) | Mandatory redundant non-colour cue |
|---|---|---|
| **Player team** | 8 enamel team hues | Player number badge (`1–8`) + distinct minimap pip shape (circle, diamond, triangle, square, hexagon, chevron, cross, ring) |
| **Health state** | Green / Yellow / Red | Bar fill length + damage smoke/fire states on sprites (`DS14`, `GV04`) |
| **Low power (`Q16`)** | Red meter | Explicit `LOW` badge + warning buzzer + darkened offline turret icon |
| **Resource type (`Q07`/`Q08`)** | Light blue (standard) vs violet-blue (rich) | Distinct crystal geometry (clustered medium shards vs tall rich spires) |
| **Valid / invalid placement** | Green vs Red ghost tint | Checkmark / diagonal-slash hatch pattern on blocked tiles |
| **Friendly / enemy hover** | Teal vs Vermilion ring | Solid vs dashed ring + cursor icon shape (`DS07`) |

---

## 3. UI scale (`100%`, `112.5%`, `125%`)

- Controlled via one root CSS `font-size` multiplier on `:root` (`16px`, `18px`, `20px`), scaling every `rem` type token (`DS04`) and control height proportionally.
- **Zero clipping guarantee:** At `1280×720` with **`125%` UI scale**, the top resource bar, right-hand sidebar (`Q11`), build tabs, Pause menu and Skirmish setup screen must remain completely usable with zero off-screen buttons.

---

## 4. Remappable hotkeys & keyboard ergonomics (`UI09`, `UI12`)

- **100% remappable:** Camera pan, build tabs, unit commands (`Move`, `Attack-Move`, `Stop`, `Guard`, `Deploy`, `Sell`, `Repair`), control groups (`1–9`), alert jump (`Space`), mute (`M`), and pause (`P`).
- **The keys themselves** are in `docs/gameplay/keyboard-shortcuts.md`, which wins over the examples above (27 December 2026): mute is `Shift` + `M`, because `M` opens the big map.
- **Conflict guard:** Rebinding onto an already-used key clearly flags the conflict and offers one-click **Swap** or **Cancel** (never silently drops a binding).
- **Presets:** *Standard*, *Grid (QWER/ASDF)*, and *Left-handed* presets, plus one-click **Reset defaults**.
- **Edge-scroll toggle:** Players on trackpads or dual monitors can disable edge scroll cleanly and rely on WASD/Arrow keys or middle-drag.

---

## 5. Reduced motion toggle

Honours OS `prefers-reduced-motion: reduce` by default, with an explicit override in Settings (`UI09`):

- Disables camera screen shake on explosions and superweapons.
- Freezes animated title-screen diorama particles, exhaust plumes and searchlight sweeps (`DS23`).
- Snaps camera zoom steps instantly instead of `120 ms` damping (`DS19`).
- Replaces flashing low-HP bars and low-power indicators with steady high-contrast borders/badges.
- Replaces pulsing ML-learned glow (`Q29`) with a clean static soft cyan ring.

---

## 6. Audio accessibility (`DS18`)

- **Visual alert ticker:** Every P0/P1 announcer message (*Base under attack*, *Low power*, *Superweapon detected*, *Harvester under attack*) appears simultaneously as a brief high-contrast clickable toast so deaf/muted players lose zero situational awareness.
- **Independent sliders:** Master, World SFX, UI SFX, Voices/Announcer, and Music (`0%–100%`) plus instant mute hotkey (`M`).
- **No sudden loud spikes:** Master safety limiter at `-1.0 dBFS` (`DS18`).

---

## 7. QA checklist (before `DS-OK` & `QA04`)

1. Verify every primary HUD control meets contrast floors across all 3 faction skins.
2. Run a simulated Deuteranopia, Protanopia, Tritanopia and Greyscale screenshot check on an 8-player skirmish mockup.
3. Verify `125%` UI scale at `1280×720` has zero clipped buttons or overlapping counters.
4. Confirm toggling Reduced Motion stops all non-essential flashes, shakes and ambient title motion.
