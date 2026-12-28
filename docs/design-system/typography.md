# DS04 Typography

**Status: approved by Markus.** Signed off on 26 December 2026. Rows that build on typography tokens (DS05–DS12, DS21, DS22, DS24, DS25) follow it.

**Decisions this page follows**

| Question / Row | Decision | What it means for typography |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | Industrial stencil/enamel-plate energy for display lettering; crisp instrument-panel legibility for controls and counters. |
| Q36 Platforms | Desktop browsers, tablets and phones (Markus, 28 Dec 2026); phones in [DS30](phone-controls.md) | Tuned for 1280×720, 1920×1080 and ultrawide desktop displays. |
| Q44 Languages | English only | Latin subset only keeps self-hosted webfont weight minimal (target ≤ 120 KB total). |
| Q51 HUD theme | Faction-coloured: each faction skins the HUD | Type tokens stay identical across factions; DS03 colour tokens supply faction ink, accent and plate contrast. |
| DS01 Pillar 2 | 1950s optimism, overbuilt | Stencilled numbers, enamel plates, dial labels and toggle captions, kept clean and flat enough to read instantly at gameplay zoom. |

Exact colours, contrast ratios and colour-blind rules belong to DS03 and DS22. Spacing, borders and elevation belong to DS05. Code exports belong to DS24.

---

## Font families (all SIL OFL 1.1, self-hosted)

All fonts are open-licence (**SIL Open Font License 1.1**) and self-hosted as Latin-subset `.woff2` files under `public/assets/fonts/` (no external CDN dependency, works offline and on GitHub Pages). System fallbacks ensure crisp rendering if a font is still loading.

| Role | Family | Weights bundled | Fallback stack | Character and use |
|---|---|---|---|---|
| **Display / Headers** | **Barlow Condensed** | 600 SemiBold, 700 Bold | `'Bahnschrift', 'DIN Alternate', 'Arial Narrow', sans-serif` | Condensed industrial grotesque recalling 1950s enamel signage, hangar stencils and bulkhead plates. Used for screen titles, panel headings, build tab headers and victory banners. |
| **UI Body / Controls** | **IBM Plex Sans** | 400 Regular, 500 Medium, 600 SemiBold | `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | Clean, high x-height geometric-humanist sans built for instrument panels and dense tooltips. Used for buttons, menus, tooltips, chat, alerts and body copy. |
| **Numerals / Telemetry** | **IBM Plex Mono** | 500 Medium, 600 SemiBold | `ui-monospace, 'Cascadia Mono', 'SFMono-Regular', Consolas, monospace` | Crisp tabular monospace with slashed zero (`zero`) and unmistakable `1`/`l`/`I` separation. Used for resource counters, power balances, timers, queue counts, HP readouts, hotkeys and debug stats. |

> **Bundle budget:** Latin-subset WOFF2 for those 7 weights targets **≤ 120 KB total** gzipped. Licences sit alongside the font files and are listed in the Credits and licences screen (row UI17 / R03).

---

## Type scale tokens

Hard desktop legibility floors on 1280×720 (`1×` UI scale):
- **Minimum badge / hotkey text:** `11px` (`font-micro`) — never body copy or sentences.
- **Minimum caption / tooltip / label text:** `12px` (`font-caption`).
- **Standard UI body copy:** `14px` (`font-body`).

| Token | Family | Size (px / rem) | Line-height | Weight | Letter-spacing | Casing | Typical use |
|---|---|---|---|---|---|---|---|
| `font-display-xl` | Barlow Condensed | `48px / 3.00rem` | `1.05` | 700 | `0.06em` | Uppercase | Main menu wordmark lockup, Victory / Defeat banner |
| `font-display-lg` | Barlow Condensed | `32px / 2.00rem` | `1.10` | 700 | `0.05em` | Uppercase | Screen headers (Skirmish Setup, Settings, Lobby, Results) |
| `font-heading` | Barlow Condensed | `20px / 1.25rem` | `1.15` | 600 | `0.04em` | Uppercase | Sidebar section titles, modal headers, selected-unit title |
| `font-tab` | Barlow Condensed | `14px / 0.875rem` | `1.10` | 600 | `0.06em` | Uppercase | Right-hand sidebar build tabs (`BASE`, `DEF`, `INF`, `VEH`, `AIR`) |
| `font-body` | IBM Plex Sans | `14px / 0.875rem` | `1.45` | 400 / 500 | `0.00em` | Sentence | Buttons, dropdowns, settings descriptions, chat, advisor text |
| `font-caption` | IBM Plex Sans | `12px / 0.75rem` | `1.35` | 500 | `0.01em` | Sentence | Tooltips, unit role summaries, status lines, form hints |
| `font-micro` | IBM Plex Mono | `11px / 0.6875rem` | `1.00` | 600 | `0.04em` | Uppercase | Build cameo hotkey tags, control-group badges, rank pips |
| `font-counter-lg` | IBM Plex Mono | `18px / 1.125rem` | `1.00` | 600 | `0.02em` | Lining | Top resource bar credits, power balance, match timer |
| `font-counter-sm` | IBM Plex Mono | `12px / 0.75rem` | `1.00` | 600 | `0.01em` | Lining | Cameo queue count (`×5`), build %, HP (`450/450`), cameo cost |

When the player raises UI scale in Settings (DS22 / UI09), scale all `rem` sizes uniformly via the root font size (`100%`, `112.5%`, `125%`).

---

## Numerals and counter rules

Dynamic numbers must **never** jitter horizontally as digits change frame-to-frame.

1. **Mandatory CSS numeric features** on all counters, timers, costs and tables:
   ```css
   font-variant-numeric: tabular-nums lining-nums;
   font-feature-settings: "tnum" 1, "lnum" 1, "zero" 1;
   ```
2. **Formatting conventions:**
   - **Credits:** comma-separated integers (`4,250`, `12,800`). Abbreviate only in narrow badges below `64px` wide (`12.8k`, `1.2M`).
   - **Power balance:** signed net or paired output/load (`+140 / -90` or `140 / 90` with colour + icon cue from DS03/DS22 — never colour alone).
   - **Match clock:** zero-padded `MM:SS` (`08:42`); switch to `H:MM:SS` at 60 minutes.
   - **Production queue badge:** multiplication sign + integer (`×3`, `×12`), capped visually at `×99+`.
   - **Progress / percentages:** rounded whole integers (`68%`, `100%`).
   - **Health / ammo readouts:** current slash max (`450/450`) in tooltips and selection panel.
   - **Hotkeys:** single uppercase key (`Q`, `E`, `F1`) or concise chord (`S+A` for Shift+A); never long key names inside small cameo corners.
   - **No negative zero or NaN:** clamp display values cleanly (`0` instead of `-0`).

---

## DOM and PixiJS rendering parity

The game renders HUD panels in DOM/CSS and world-space labels (control-group numbers, debug sprite IDs, floating alerts, placeholder labels) on the PixiJS WebGL canvas.

- **Shared font tokens:** `src/theme` (DS24) exports each family, size and weight once so CSS custom properties (`--font-display`, `--font-ui`, `--font-mono`) and PixiJS `TextStyle` objects stay in lockstep.
- **Pixel-snapping:** Round PixiJS text `x` / `y` to whole pixels (`Math.round`) and render at `resolution: window.devicePixelRatio` (capped at `2`) so labels stay razor sharp across camera zoom levels.
- **World-space legibility across all biomes (Q21):** Any text drawn over temperate, desert or winter terrain must carry either:
  - a dark enamel plate backing (e.g. control-group badge corner box), or
  - a thin `2px` dark stroke/halo so white/cream ink reads clearly even on bright winter snowfields.
- **Faction-coloured HUD hook (Q51):** Factions may tint borders, enamel plates, ink highlights and subtle letter-spacing accents via DS03 tokens, **never** by swapping font families per faction (keeps reading speed and visual unity across all three factions).

---

## Concrete examples

### 1. Top resource bar (`1280px` wide)

```text
[CREDITS] 4,250    [POWER] +140 / -90    [ARMY] 132    [TIME] 08:42
```

- Labels (`CREDITS`, `POWER`, `ARMY`, `TIME`): `font-micro`, muted secondary ink.
- Values (`4,250`, `+140 / -90`, `92%`, `08:42`): `font-counter-lg`, tabular lining monospace.

### 2. Build cameo tile (`DS10` handoff)

```text
+---------------+
| Q          x3 |   <- hotkey `Q` (font-micro, top-left), queue `x3` (font-counter-sm, top-right)
|               |
|  [cameo art]  |
|               |
|          900  |   <- cost `900` (font-counter-sm, bottom-right) on dark pill backing
+---------------+
```

- Maximum 3 corner overlays per cameo; role title appears on hover in the tooltip so the grid stays uncluttered.

### 3. Unit stats tooltip

```text
MAIN BATTLE TANK                              [T2]   <- font-heading + font-micro tier tag
Heavy armoured vehicle — strong vs light armour      <- font-caption (IBM Plex Sans)
HP 450/450   COST 900   POWER -                      <- font-counter-sm (tabular)
Strong vs: Light tanks, defences                     <- font-caption
Weak vs:   Anti-armour infantry, aircraft            <- font-caption
```

---

## Do / Don't checklist

- **Do** use `tabular-nums lining-nums` on every number that can change during a match.
- **Do** reserve `Barlow Condensed` uppercase for short headers, enamel plates and tab names (≤ 3–4 words).
- **Do** pair text icons or signs (`+`, `-`, `LOW`) with colour states so colour-blind players read status instantly (DS22).
- **Do** bundle all `.woff2` font files locally in `public/assets/fonts/` with licence texts.
- **Don't** load fonts from Google Fonts or external CDNs at runtime.
- **Don't** set sentences or tooltips in all-caps condensed display type.
- **Don't** shrink readable tooltips below `12px` or badges below `11px`.
- **Don't** use proportional fonts for resource counters, timers, costs or HP bars (causes layout jitter).
- **Don't** swap font families per faction — differentiate faction HUDs through DS03 colour, bezel shape and chrome/enamel/brass materials.
