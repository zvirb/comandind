# DS19 Gameplay feel targets

**Status: approved by Markus.** Signed off on 26 December 2026. Engine, map, unit behaviour and performance jobs (E01, E08, M08, U01–U05, P01) test against these numbers.

**Decisions this page follows**

| Question / Row | Decision | What it means for feel |
|---|---|---|
| Q09 Camera view | Three-quarter oblique (classic RTS) | Camera pans across a flat-projected grid with consistent screen-space speed regardless of zoom. |
| Q11 Command interface | Classic right-hand sidebar with build tabs | Camera clamping and edge-scroll bounds reserve space for the right-hand sidebar. |
| Q26 Game speed | Adjustable in setup, medium default | Deterministic simulation runs at preset tick rates; Medium (`1.0×`) is the default balance reference. |
| Q32 Netcode | Deterministic lockstep | Local input feedback plays immediately while commands execute on the scheduled lockstep tick. |
| Q36 Platforms | Desktop browsers, tablets and phones (Markus, 28 Dec 2026); touch in [DS30](phone-controls.md) | Tuned for mouse + keyboard (wheel zoom, edge scroll, box select, hotkeys). |
| Q43 Movement extras | Both (waypoints and formations) | Shift-queued paths and group formations feel responsive with clear visual feedback and loose arrival radii. |
| Q52 Facings | 16 facing directions | Sprites snap cleanly into `22.5°` sectors with hysteresis so moving/turning units never flicker. |

Vision targets referenced here: V1 (responsive classic RTS loop), V2 (units handle routes/targets smoothly after one order) and V6 (sharp zoom, smooth big battles).

---

## 1. Input-to-acknowledgement responsiveness (< 100 ms budget)

Every player click, drag or hotkey must feel immediate.

| Stage | Target | Hard ceiling | Notes |
|---|---|---|---|
| **Selection highlight & sound** | ≤ 32 ms | **100 ms** | Played locally on mouse-down/up before waiting for any network tick |
| **Order marker & voice/audio ack** | ≤ 50 ms | **100 ms** | Move/attack ring animates on the very next rendered frame (DS12) |
| **Unit begins turning / moving (single-player)** | ≤ 60 ms | **100 ms** | Within 1–2 simulation ticks at `20 Hz` |
| **Unit begins moving (lockstep multiplayer, Q32)** | Local ack ≤ 50 ms | Network RTT + 1 tick | Visual order ring confirms input immediately even under latency |
| **Camera pan/zoom response** | ≤ 16 ms | **50 ms** | Runs directly in the client render loop, never waiting on simulation |
| **Build queue click feedback** | ≤ 32 ms | **100 ms** | Cameo press animation + queue count bump + click sound |

### Mouse & hotkey interaction thresholds

- **Click vs box-select drag deadzone:** `5 px` screen movement before a press becomes a selection rectangle.
- **Double-click select-all-of-type window:** `300 ms` between clicks within `6 px`.
- **Right-click / order cancel:** Pressing `Esc` cancels placement ghosts, attack-move targeting or waypoint chaining immediately.
- **Shift-queue waypoints (Q43):** Adding a waypoint echoes a faint numbered/linked marker on the next frame; clearing with a normal click drops old markers immediately.
- **Control groups:** Single-tap selects the group (`≤ 32 ms`); double-tap within `300 ms` smoothly snaps camera to the group's centroid.

---

## 2. Simulation tick rate and game speeds (Q26)

Simulation logic is deterministic and decoupled from display refresh rate (`60+ Hz` interpolation between ticks in `E01` / `E08`).

| Preset | Label | Multiplier | Simulation rate | Tick duration | Use |
|---|---|---|---|---|---|
| `slow` | Slow | `0.75×` | `15 tps` | `66.67 ms` | Relaxed play, tutorial (UI14), learning |
| `medium` | **Medium (default)** | **`1.00×`** | **`20 tps`** | **`50.00 ms`** | Standard skirmish and multiplayer default |
| `fast` | Fast | `1.25×` | `25 tps` | `40.00 ms` | Faster economy and tempo |
| `very-fast` | Very Fast | `1.50×` | `30 tps` | `33.33 ms` | Experienced players and quick skirmishes |
| `paused` | Pause | `0.00×` | `0 tps` | — | Single-player only (camera & UI stay responsive) |

- All unit speed, cooldown and production-time stats in `public/assets/data/` are authored in **Medium (`1.00×`) seconds**, so changing game speed scales everything uniformly without altering determinism.
- Frame-rate cap/catch-up: clamp accumulator delta to `250 ms` max so tab-switching never causes a runaway "spiral of death".

---

## 3. Unit movement, acceleration, turn feel and 16-facing display (Q52)

Units must feel weighty according to their class and faction — never weightless sliding blocks, yet never sluggish enough to frustrate micro.

### Base targets by unit class (at Medium `1.00×`)

| Unit class | Accel to full speed | Decel / brake time | Hull turn rate | Turret traverse | Arrival radius | Notes |
|---|---|---|---|---|---|---|
| **Infantry** | `0.10 s` | `0.08 s` | `720°/s` (near instant) | — | `4 px` | Crisp stop-and-fire responsiveness |
| **Scout / Light vehicle** | `0.25 s` | `0.20 s` | `240°/s` | `360°/s` | `8 px` | Snappy raiders, tight turning circles |
| **Medium tank / Transport** | `0.45 s` | `0.30 s` | `140°/s` | `200°/s` | `10 px` | Clear tracked inertia; turret tracks ahead of hull |
| **Heavy armour / Artillery** | `0.70 s` | `0.45 s` | `90°/s` | `130°/s` | `12 px` | Deliberate, unstoppable mass |
| **Raised-track chassis (`factionC`)** | `0.30 s` | `0.22 s` | `180°/s` (hull) | `260°/s` (turret) | `10 px` | Steady track roll; upper turret rotates smoothly independent of hull |
| **Aircraft (Q12)** | `0.60 s` | `0.80 s` | `160°/s` (banking) | — | `20 px` | Wide sweeping attack runs; no instant reverse in mid-air |

### Faction feel bias (aligns with DS02 / Q04 / Q05 / Q53)

- **`factionA` (Heavy armour):** `+15%` longer acceleration/brake times, `-10%` hull turn rate — every vehicle feels bolted to the earth.
- **`factionB` (Speed & stealth):** `-25%` acceleration/brake times, `+20%` hull turn rate — rapid hit-and-run snaps and evasions.
- **`factionC` (Experimental tech):** Raised-track chassis pivot upper turrets quickly while narrow copper-wheeled track pods maintain steady pace; fragile hovering/ducted craft accelerate smoothly and bank cleanly.

### 16-facing sprite snapping (Q52)

- Each full rotation (`360°`) divides into **16 discrete facings** of **`22.5°`** (`facing 0` points up the screen, clockwise per `art/README.md`).
- **Hysteresis:** Apply a **`±3°` deadband** around sector boundaries before switching the displayed sprite facing so units moving near a boundary (e.g. `11.25°`) never strobe between two adjacent frames.
- **Simulation angle stays continuous:** Internal heading uses continuous angle (fixed-point/seeded determinism for lockstep); only the rendered sprite index snaps to 0–15.

### Group movement & formations (Q43)

- Groups arriving at a destination expand their arrival check by `0.75 × unitRadius × sqrt(groupSize)` so units settle promptly instead of endlessly orbiting one occupied tile.
- Formations keep their relative layout on approach and break smoothly into combat range without deadlocking narrow chokepoints.
- Issuing `Stop` (`S`) cancels velocity cleanly within the class's brake time and halts pending waypoints.

---

## 4. Camera panning, edge scroll and zoom steps (Q09, Q11, Q36)

The camera runs smoothly at display refresh rate and feels predictable across resolutions (`1280×720`, `1920×1080`, ultrawide).

### Pan controls and speed targets

| Input | Default speed (screen px/s) | Ramp-in | Ease-out | Configurable in UI09? |
|---|---|---|---|---|
| **Keyboard (WASD / Arrows)** | `900 px/s` | `80 ms` | `100 ms` | Yes (`50%–200%` multiplier) |
| **Screen-edge scroll** | `850 px/s` | `120 ms` | `100 ms` | Yes (on/off + speed slider) |
| **Middle-mouse drag** | `1:1` world grab | Instant | Instant | Yes (invert option) |
| **Minimap click / drag** | Instant jump | — | — | — |
| **Control-group double-tap / Alert (`Space`)** | `180 ms` eased glide | — | Ease-out cubic | Yes (instant vs glide) |

- **Inverse-zoom scaling:** World pan speed = `screenPanSpeed / zoom`, so moving the camera feels equally fast whether zoomed out (`0.5×`) or zoomed in (`2.0×`).
- **Edge-scroll margin:** Active within **`16 px`** of the **playable viewport** edges (the right edge sits flush against the right-hand sidebar from Q11, not behind it). Edge scroll pauses automatically when the browser tab loses focus or a modal/menu is open.
- **Map bounds clamp:** Camera centre stops with a small `1–2 tile` soft margin outside the map perimeter, and accounts for the right-hand sidebar width so the rightmost tile can always be scrolled clear of the HUD.

### Zoom steps

- **Allowed range:** **`0.5×`** (tactical overview) to **`2.0×`** (close inspection).
- **Default zoom:** **`1.0×`** (1:1 crisp pre-rendered sprite pixels — matches DS13 scale).
- **Discrete wheel steps:** `[0.5, 0.65, 0.8, 1.0, 1.25, 1.5, 2.0]` (approx. `15%–25%` per notch).
- **Zoom smoothing:** `120 ms` exponential ease-out damping between steps; honours the reduced-motion setting (DS22) by snapping instantly.
- **Cursor anchoring:** Zooming with the mouse wheel keeps the world point directly under the cursor pinned in place.
- **Overscroll protection:** Clamped hard at `0.5×` and `2.0×` — never bounces or flips.

---

## 5. Verification targets for downstream jobs

| Job | Measurable pass check from DS19 |
|---|---|
| `E01` Fixed-tick loop | Runs stably at `20 Hz` Medium (`50 ms`), accumulator clamped at `250 ms`, deterministic checksum unchanged across 30 fps vs 144 fps render rates. |
| `E08` Game speed & pause | Exposes `slow (0.75×)`, `medium (1.0×)`, `fast (1.25×)`, `very-fast (1.5×)` and single-player `pause (0×)`. |
| `M08` Camera bounds & zoom | Discrete steps `[0.5..2.0]`, cursor-anchored wheel zoom, `16 px` edge margin, sidebar-aware right bound clamp, `900 px/s` base pan. |
| `U01` Selection | `5 px` click/drag deadzone, `300 ms` double-click window, selection highlight + audio ack ≤ `100 ms`. |
| `U04` Group movement & formations | Groups settle inside the expanded arrival radius with zero perpetual orbiting; 16-facing display uses `±3°` hysteresis. |
| `P01` Performance budget | Maintains ≤ `100 ms` p99 input-to-acknowledgement with 200 active units in headless/browser benchmark. |
