# DS23 Logo and title screen art direction

**Status: draft for Markus's approval.** Merging the DS23 PR approves this page. `GU-LOGO` and `UI06` (Main menu) follow this direction.

**Decisions this page follows**

| Question / Row | Decision | What it means for logo & title screen |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | Mid-century industrial nameplate, stamped brass/enamel lettering, bold poster composition. |
| Q03 Factions | Three | Background diorama hints gently at all three faction silhouettes without favouring one. |
| Q36 Platforms | Desktop browsers only | Framed cleanly for `1280×720`, `1920×1080` and ultrawide (`21:9`) desktop viewports. |
| DS01 Pillars | Heavy machines, 1950s optimism, clear battlefield | Strong silhouette, riveted steel/brass craft, calm muted backdrop with glowing crystal focal point. |
| DS02 Identities | Three distinct faction sheets | Subtle visual nods to heavy armour, swept fins and copper-coil towers across the horizon. |
| DS04 Typography | `Barlow Condensed`, `IBM Plex Sans`, `IBM Plex Mono` | Wordmark builds on `Barlow Condensed` 700 uppercase so title and HUD feel like one product. |

---

## 1. Wordmark direction

**Title:** `COMMAND & INDEPENDENT THOUGHT`

A 1950s cast-steel and riveted-enamel nameplate lockup — confident, industrial, readable at a glance, and completely distinct from any existing RTS logo.

### Primary stacked lockup
```text
+--------------------------------------------+
|  [o]  ===  COMMAND  ===               [o]  |  <- Barlow Condensed 700, large cream enamel, subtle bevel
|     &  INDEPENDENT  THOUGHT                |  <- Barlow Condensed 600, tracked brass-ruled bar
+--------------------------------------------+
```
- **Line 1 (`COMMAND`):** Largest focal line (`font-display-xl` scaled up for splash use), warm enamel cream (`#F2EFE6`) with a crisp thin dark drop shadow and slight brushed-steel bevel — never heavy chrome gradients or distressed rust.
- **Line 2 (`& INDEPENDENT THOUGHT`):** Roughly `42%` of Line 1 cap height, wide letter-spacing (`0.14em`), seated on a thin horizontal brass rule (`#C59B38`) with corner rivet dots (`[o]`).
- **Colourways:**
  1. *Enamel Full* (title screen & landing page): cream + brass on dark slate plate.
  2. *Monochrome Light* (dark loading/credits footers).
  3. *Stencil Dark* (light docs/print exports).
- **Clear space:** Maintain padding around the lockup equal to at least `0.5×` the cap height of `COMMAND`.
- **Minimum width:** `240 px` for the full stacked lockup; below that switch to the compact emblem monogram.

---

## 2. Original mechanical emblem / monogram

An original geometric mark representing **strategy and independent machine intelligence** — zero borrowed eagles, skulls, stars or lightning-bolt logos:

- **Form:** A crisp **octagonal cast-steel plate** containing a **6-tooth industrial cog** crossed subtly by a **balanced compass diamond** (signalling navigation, autonomous thought and tactical direction).
- **Construction:** Built from simple bold flat shapes so it reads cleanly at every size:
  - `16×16` / `32×32` favicon (simplified octagon + diamond core, zero tiny rivets).
  - `64×64` compact HUD/loading corner mark.
  - `256×256` splash / GitHub README / itch-ready emblem.
- **Colours:** Enamel charcoal (`#1F2420`), brushed brass rim (`#C59B38`), warm cream compass core (`#F2EFE6`), optional faint crystal-cyan inner pinpoint (`#2EE6B8`).

---

## 3. Title screen composition (`UI06`, `GU-LOGO`)

The title screen stays calm, atmospheric and instantly usable — buttons always stay centred and legible across screen sizes (preserving the menu centring behaviour from PR #26).

### Layer stack (back to front)
1. **Live / layered 3/4 oblique backdrop diorama (`DS01` Pillar 3):**
   - Low-saturation overcast industrial horizon (temperate/dusk twilight — calm mid-dark slate sky transitioning down to muted ground).
   - **Focal glow:** A ridge of glowing standard crystals (`#2EE6B8`) off-centre in the lower-left midground casting soft light onto nearby ground.
   - **Subtle three-faction silhouettes** spaced cleanly in the background distance: a chunky heavy bunker/tank silhouette (`A`), a swept low airfield hanger/fin (`B`), and a tall ringed coil spire (`C`).
   - **Gentle motion:** Slow drifting exhaust plume, rotating searchlight cone, soft crystal shimmer. No noisy combat chaos behind menu buttons.
2. **Soft radial vignette:** Darkens screen edges and behind the centre menu card so text achieves `≥ 7:1` contrast effortlessly.
3. **Centred console card (`max-width: 440px`):**
   - Stacked **Wordmark lockup** seated cleanly at the top of the frame above the card.
   - Compact riveted dark-enamel menu panel containing primary CTA hierarchy:
     1. **Skirmish** *(Primary accented button — highest contrast)*
     2. **Multiplayer** *(Lobby code match)*
     3. **Map Editor**
     4. **Tutorial**
     5. **Settings**
     6. **Credits & Licences**
4. **Corner metadata (`font-micro`, muted):**
   - Bottom-left: subtle originality / open-source licence note (`Free & Open Source · Desktop Browser`).
   - Bottom-right: version string (e.g. `v0.1.0`, `IBM Plex Mono`).

### Viewport rules
- **`1280×720`:** Entire lockup + all 6 menu buttons visible above the fold with comfortable margins (no vertical scroll).
- **`1920×1080` & ultrawide (`21:9`):** Backdrop extends edge-to-edge smoothly (`cover` / dynamic canvas fill); wordmark and menu panel stay cleanly centred vertically and horizontally.
- **Reduced motion (`DS22`):** Freezes searchlight sweep, exhaust particles and crystal pulse to a crisp static composed frame.

---

## 4. Originality and Do / Don't checklist (`GU-LOGO`, `UI06`)

- **Do** build the emblem and lockup from clean SVG/vector or procedural code so it scales razor-sharp at `1×` and `2×` DPR.
- **Do** keep the backdrop calmer and darker than the menu panel so the `Skirmish` button leads the eye immediately.
- **Do** test at `1280×720`, `1920×1080` and after resizing / returning from a finished match.
- **Don't** include any emblem, font treatment, colour pairing or framing that recalls another RTS franchise.
- **Don't** overload the title screen with flashing banners, heavy lens flares, modern sci-fi holograms or wall-of-text news boxes.
- **Don't** rely on external image CDNs — all logo/title art lives inside the repo and ships in the Vite bundle.
