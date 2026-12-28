# DS13 Unit art spec

**Status: approved by Markus.** Signed off on 26 December 2026. Building art spec (`DS14`), terrain art spec (`DS15`), effects language (`DS16`), and **all 48 unit models (`GA-U01`–`GC-U16`)** follow this specification verbatim.

> **Geneva in the story has no coils, domes, arcs or beams** (Markus, 27 December 2026: the story is the source of truth). The Faction C examples on this page, in sections 5, 6 and 7, describe the first drawings, which are kept as they are. New 1950s Geneva units follow [units-1950.md](../gameplay/units-1950.md), and the Syndicate's follow rows `SY01` to `SY17`. The Front's 1950s vehicles hide under nets, not under a shroud. Sizes, frames, masks and facings below hold for every unit.

**Decisions this page follows**

| Question / Row | Decision | What it means for unit art |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | Chunky riveted plate, cast steel, brass, copper coils, glass tubes, enamel paint — no modern stealth or neon sci-fi. |
| Q02 Asymmetry | Fully asymmetric rosters | Three unmistakable silhouette families (`DS02`): boxy blocks (`A`), sleek wedges (`B`), tall ringed domes on narrow raised track pods (`C`). |
| Q54 No walking machines | Tracks replace all legs | **No machine has legs.** The first `factionC` drawings (`c-<role>`) run on narrow raised track units with copper road wheels. The Syndicate's 2050 redraws (`c-2050-<role>`, rows `SY01`–`SY17`) use ordinary low tracks, wheels or wings: no pods (Markus, 27 Dec 2026). Infantry and creatures still walk. |
| Q09 Camera | Three-quarter oblique (classic RTS) | Orthographic `45°` elevation; every unit shows top and one side simultaneously with zero perspective warp. |
| Q10 Art style | Pre-rendered low-poly 3D to sprites | Flat-shaded / bevelled low-poly 3D models rendered deterministically into packed 2D sprite atlases (`F09`). |
| Q49 Roster | 16 units per faction (48 total) | Consistent scale, animation counts and `sprite.json` schema across all 48 unit ids. |
| Q52 Facings | 16 directions | `0` points North (`-Y`/up screen), clockwise in `22.5°` steps (`0`–`15`). Never rotated at runtime. |
| DS01 Pillars | Heavy machines, 1950s craft, clear battlefield | Big shapes first; one global light; bold team-colour panels; calm ground. |
| DS03 Colours | Enamel team colours & biome ceilings | Greyscale team masks multiply cleanly with all 8 team slots on temperate, desert and winter maps. |
| DS19 Feel | `1.0×` default zoom, `±3°` hysteresis | Sprite sizes are authored 1:1 for `1.0×` default camera zoom so pixels stay crisp. |

---

## 1. Pixels per tile & frame canvas budgets

Logical/render tile size is **`48 × 48 px`** at `1.0×` default zoom. *(Note: the early placeholder `rules.json` value `tileSize: 24` upgrades to `48` alongside `DS15` and `M02` so 1950s mechanical detail and silhouettes stay razor sharp.)*

| Size class | Role IDs | Size factor (`SZ01`) | Density | Game frame (`[w, h]`) | Atlas frame (`[w, h]`) | Anchor (`[x, y]`) |
|---|---|---|---|---|---|---|
| **Infantry** | `rifle`, `rocket`, `engineer` | `1.0×` | `2` | `[48, 48]` | `[96, 96]` | `[0.50, 0.72]` |
| **Light vehicle** | `scout`, `apc`, `light-tank`, `aa` | `1.0×` | `2` | `[72, 72]` | `[144, 144]` | `[0.50, 0.58]` |
| **Medium vehicle** | `main-tank`, `artillery`, `special-2` | `1.0×` | `2` | `[84, 84]` | `[168, 168]` | `[0.50, 0.58]` |
| **Food harvester** | `food-harvester` | `1.0×` (vs harvester) | `2` | `[84, 84]` | `[168, 168]` | `[0.50, 0.58]` |
| **Crystal harvester** | `harvester` | `1.5×` | `1` | `[126, 126]` | `[126, 126]` | `[0.50, 0.58]` |
| **Metal truck / Mobile mine** | `metal-truck`, `mobile-mine` | `2.0×` (vs harvester) | `1` | `[168, 168]` | `[168, 168]` | `[0.50, 0.60]` |
| **Heavy / Special 1** | `heavy-tank`, `special-1` | `1.0×` | `2` | `[100, 100]` | `[200, 200]` | `[0.50, 0.60]` |
| **Builder vehicle** | `builder` | `3.0×` | `1` | `[300, 300]` | `[300, 300]` | `[0.50, 0.60]` |
| **Attack aircraft** | `air` | `1.0×` | `2` | `[88, 88]` | `[176, 176]` | `[0.50, 0.50]` |
| **Bomber** | `bomber` | `1.0×` | `1` | `[108, 108]` | `[108, 108]` | `[0.50, 0.50]` |

> **Pixel density & memory budget (`SZ01`):** Combat units render at **`density: 2`** (2 image pixels per game pixel, displayed at `displayScale: 0.5`) so silhouettes stay razor-sharp at `200%` zoom and on HiDPI displays. Oversized utility/bomber roles (`builder` `300×300`, `harvester` `126×126`, `metal-truck` `168×168`, `mobile-mine` `168×168`, `bomber` `108×108`) use **`density: 1`** so each faction remains strictly under the **`256 MB`** unit-texture ceiling (color + team masks included, after empty-edge trimming). Outlines remain **`1 game pixel`** (`#141418`).

> **Scale invariant:** Place a `rifle` trooper (`~20 px`) beside a `main-tank` (`~48 px`), a `harvester` (`1.5×`), and a `builder` (`3×`) in `?debug=roster` — threat and utility role read instantly from footprint and outline alone.

---

## 2. Camera angle (`Q09`) & 16 facings (`Q52`)

- **Projection:** **Orthographic** (zero FOV perspective distortion) tilted at **`45°` elevation** above the ground plane.
- **No runtime rotation:** Sprites are never rotated in PixiJS. Each unit renders its nearest facing `0–15` using `DS19`'s `±3°` hysteresis deadband.
- **Facing convention** (matches `art/README.md`):
  - `0` = North (`-Y` / straight up the screen)
  - `4` = East (`+X` / right)
  - `8` = South (`+Y` / down)
  - `12` = West (`-X` / left)
  - Step = **`22.5°`** clockwise (`angle = (facing / 16) * 2π`).
- **Independent turret layer:** Vehicles with rotating turrets (`main-tank`, `light-tank`, `aa`, `special-1`, `special-2`, `heavy-tank`) are drawn as base hull (`<id>`) + turret (`<id>-turret`), both 16-facing, sharing the same frame canvas and aligned pivot anchor. C15 uses it in matches; vehicles without a turret picture turn as a whole until they have one.

---

## 3. Pre-rendered low-poly 3D-to-sprite pipeline (`Q10`, `F09`)

1. **Geometry rules:**
   - Chunky flat-shaded planes with purposeful chamfers/bevels (`1–2` bevel segments on major edges so highlights catch the key light cleanly).
   - **No sub-pixel greebles:** Any antenna, bar or rivet thinner than `~1.5 px` at final sprite size is omitted or thickened.
   - **Solid black test:** Every model must remain unmistakably legible when filled solid `#000000` at both `100%` and `50%` zoom.
2. **Deterministic rendering:**
   - Render at **`2×` supersampling** (e.g. `128×128` for a `64×64` frame) with alpha-premultiplied clean edges and downsample (Lanczos/box) to the exact target PNG size.
   - Output directly into `art/<a|b|c>/units/<role-id>/<animation>/<facing>-<frame>.png` and matching `.team.png` mask (or a deterministic `draw.js` fallback for rapid block-outs during prototyping).
   - Pack with `npm run atlas` (`F09`) — no un-packed raw frames ship in `dist/`.

---

## 4. Global light direction, outline & contact shadow

Every sprite in the game shares **one fixed light rig** (`DS01` Pillar 3) so shadows and specular faces agree across the entire battlefield:

| Rig element | Setting | Purpose |
|---|---|---|
| **Key Sun** | Azimuth **`315°`** (upper-left), Elevation **`52°`**, colour `#FFF4E0`, intensity `1.00` | Carves crisp bright top/left facets vs darker lower-right facets |
| **Sky Fill** | Cool hemisphere light `#9AB4D6`, intensity `0.32` | Keeps shadow sides legible without crushing to pure black |
| **Ground Bounce** | Subtle warm bottom bounce `#C8BFA8`, intensity `0.12` | Seats heavy underbellies and raised track pods naturally |
| **Silhouette Outline** | **`1 px`** dark tinted outline (`#14181D` @ `85%` alpha) | Guarantees sharp separation against temperate grass, desert sand and winter snow (`DS03`) |
| **Contact Shadow** | Projected softly toward bottom-right (**`135°`**), `rgba(8, 10, 14, 0.45)` | Grounds vehicles/infantry; aircraft have none in their sheet: the game draws it on the ground below them |

### How high aircraft are shown

Markus, 28 December 2026: "the blimp bombers need to be much larger, and all aircraft need to be more obviously higher in the air". The game moves the picture of an aircraft up and lays a dark copy of it on the ground as its shadow (`src/rendering/AircraftLookSystem.js`; the numbers are in `src/ecs/air/flightHeight.js`). The match itself stays flat: an aircraft is where its shadow is.

| Aircraft | Height in the air | On its airfield |
|---|---|---|
| Planes and helicopters | `110 px` (2.3 tiles) | `0 px` |
| Bombers | `140 px` (2.9 tiles) | `0 px` |
| Airships | `170 px` (3.5 tiles) | `48 px`, moored |

Airships are drawn four times as large as other bombers, about 5 tiles long (`UNIT_SIZE_FACTORS` in `scripts/art/unitCatalog.js`).

---

## 5. Team-colour mask (`F09`, `DS03`)

- **Format:** Separate `.team.png` matching the exact pixel dimensions of its base frame.
- **Channel rule:** White (`#FFFFFF`) = lit team panel, mid-grey (`#909090`–`#D0D0D0`) = shaded team panel, transparent (`alpha = 0`) = unpainted steel/treads/glass/glow.
- **Coverage target:** **`20%–35%`** of the visible top/oblique silhouette — big flat readable plates matching `DS02`:
  - `factionA`: upper glacis, turret roof cheeks, wide side armour skirts.
  - `factionB`: swept dorsal hood cowling, racing-stripe fairings, twin tailfins.
  - `factionC`: domed carapace hood, turret shoulder plates, curved arch fins (kept cleanly separate from glowing cyan crystals/coils).
- **Never mask:** tracks, tyres, gun barrels, glass canopies, exhaust soot, glowing crystals, or dark outline pixels.

---

## 6. Silhouette differentiation matrix across classes

| Role | Faction A (*UNCC*) | Faction B (*NALF*) | Faction C (*GEC*) |
|---|---|---|---|
| **Infantry** | Steel pot helmet, broad trench coat | Visor aero-helmet, lean sprint pose | Domed insulated helmet, copper backpack coil |
| **Scout / Light** | Boxy sloped armoured car / stub tank | Low wedge record-car / chevron hull | Agile raised-track chassis with glass dome |
| **Main Tank** | Broad dual-track slab, twin rear stacks | Low swept wedge, rear bustle fin | Narrow raised-track hull with domed turret and twin-ring emitter cannon |
| **Artillery** | Heavy braced siege howitzer + spades | Fast sloped rocket-pod half-track | Elevated raised-track crystal-focusing projector |
| **Heavy / Special 1** | Quad-track bunker prow, giant barrel | Low faceted stealth-shroud raider | Towering quad-coil tracked arc tank |
| **Aircraft / Bomber** | Thick twin-boom armoured gunship | Sleek swept-wing dart / stealth delta | Ducted-rotor lift-pod with slung coils |

---

## 7. Animations and exact frame counts

Frame counts are shared across all three factions so timing and atlas budgets stay predictable:

| Unit class | Animation | Frames | FPS | Loop | Notes |
|---|---|---|---|---|---|
| **Vehicles** | `idle` | `1` *(C coils: `2`)* | `4` | Yes | Gentle engine/coil shimmer only where appropriate |
| | `move` | `4` | `12` | Yes | Stepping track links / spinning wheels / copper road wheels on raised pods |
| | `fire` | `3` | `12` | No | Muzzle recoil kick → recovery → rest |
| | `death` | `4` | `10` | No | Split hull flash → slump/charred wreck transition (`GV05`) |
| **Builder** *(extra)* | `deploy` | `6` | `8` | No | Hydraulic braces fold out → HQ unpack transition |
| **Harvester** *(extra)* | `harvest` | `4` | `8` | Yes | Scoop/drill/magnetic crystal extraction cycle |
| **Infantry** | `idle` | `4` | `2` | Yes | Breathing; the feet stay still |
| | `move` | `12` | `19` | Yes | One full run: left and right step, evenly spaced |
| | `aim` | `2` | `14` | No | Weapon on its way up; played backwards to lower it |
| | `fire` | `3` | `12` | No | Kick → coming back → aim held. No muzzle flash: the game draws it |
| | `prone` | `2` | `6` | Yes | Lying low. No match shows it yet |
| | `death` | `6` | `10` | No | Falls slowly, then with full weight (non-graphic, no blast, not burnt) |
| **Aircraft** | `idle` / `move` | `2` | `16` | Yes | Prop/rotor blur or jet-vent shimmer |
| | `fire` | `2` | `12` | No | Wing recoil / bomb-bay open |
| | `death` | `4` | `12` | No | Trailing smoke roll → breakup |

**People in a match** (`src/rendering/infantryMotion.js`) don't use these speeds. Steps are timed by the distance covered, `STRIDE_PX` per cycle, so that feet don't slide; a new figure with longer legs needs a new `STRIDE` in `infantry-rig.mjs` and the same in the game. They turn through the facings in between, look at what they shoot, stand still when they stop and lie where they fell for a while. Older sheets with fewer pictures keep working.

*Total static-base frames per standard 16-facing vehicle (excluding the turret layer): `1 + 4 + 3 + 4 = 12 frames × 16 facings = 192 frames` (+ `.team.png` masks).*

---

## 8. Concrete `sprite.json` example (`a-main-tank`)

```json
{
  "size": [64, 64],
  "anchor": [0.5, 0.58],
  "facings": 16,
  "team": true,
  "animations": {
    "idle": { "frames": 1, "fps": 1, "loop": true },
    "move": { "frames": 4, "fps": 12, "loop": true },
    "fire": { "frames": 3, "fps": 12, "loop": false },
    "death": { "frames": 4, "fps": 10, "loop": false }
  }
}
```

## 9. QA acceptance gate (every `GA-U*` / `GB-U*` / `GC-U*` PR)

1. Renders cleanly via `npm run atlas` with zero missing/oversized frame errors and valid `.team.png` mask.
2. `?debug=roster` displays all 16 facings beside sibling units of the same faction at matching scale.
3. Passes the **100% and 50% zoom solid-black silhouette check** (distinct from neighbouring roles and rival factions).
4. Matches the fixed `315° / 52°` upper-left key sun, `1 px` dark outline, and `DS03` team-colour panel coverage (`20%–35%`).
5. Production cameo icon (`DS10`) accompanies the unit sprite PR.
