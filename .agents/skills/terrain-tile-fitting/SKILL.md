---
name: terrain-tile-fitting
description: >-
  Rules, math recipes, and seam-audit CLI for drawing, rendering, or wiring
  seamless terrain tiles, 3D cliffs, strip-mine quarries, ramps, wheel tracks,
  craters, and embedded wall/floor overlays so neighboring tiles fit together
  with zero grid lines, chopped corners, diagonal gaps, or background boxes.
---

# Terrain Tile Fitting

## Overview
Use this skill whenever creating or modifying terrain tiles (`terrain-*`), 3D cliffs (`n-cliffs-*`), excavations/quarries (`n-quarry-*`), shorelines, roads, craters, or ground overlays (`changed-ground-*`, `ground-tracks`). It codifies the exact tiling, geometry, normal, alpha, and chunk-boundary rules proven on `GT13` and `RA04 v2` (#461), plus the `check-tile-seams.mjs` CLI to audit them before opening a PR.

## Dependencies
- **game-check** (`.agents/skills/game-check/SKILL.md`): live match screenshots, `ui?section=...` gallery captures, `roster?view=shared` checks, and `publish-shots.mjs`.

## Quick Start
Audit all terrain, cliff, quarry, and changed-ground sprites and render a `1× + 4×` diagnostic contact sheet:

```bash
node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --all-terrain --out /tmp/tile-seam-report.json
node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --contact-sheet /tmp/seam-contact-desert.png --climate desert
```

Stitch labeled before/after comparison PNGs without writing throwaway scripts:

```bash
node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs \
  --stitch /tmp/compare.png \
  --pair "BEFORE (master)::/tmp/before.png::AFTER::/tmp/after.png"
```

## Core Rules (Lessons from GT13 & RA04)

### 1. Dual-Grid 16-Corner Masks (`DS15 §2`), Not 4-Neighbor Edge Checks
4-neighbor checks (`nOpen`, `sOpen`, `wOpen`, `eOpen`) break concave staircase bends on organic shapes (`stripMines.js`), rendering flat tiles beside dead-ending `┏` wall brackets. Always derive corners on a `(w + 1) × (h + 1)` grid:
- `corner(cx, cy) = (rawDepth(cx-1, cy-1) >= d && rawDepth(cx, cy-1) >= d && rawDepth(cx-1, cy) >= d && rawDepth(cx, cy) >= d) ? 1 : 0`
- `mask = TL*1 + TR*2 + BR*4 + BL*8` (`m1..m14`; `m0` leaves outside ground untouched, `m15` draws flat floor).
- Handles outer corners (`1, 2, 4, 8`), straight runs (`3, 6, 9, 12`), saddles (`5, 10`), and **concave inner bends (`7, 11, 13, 14`)** with zero chopped ends.

### 2. Unified 8-Neighbor `64×64` Skirted Sprites for 1-Tile Diagonal Chains
On `48×48` grids, 1-tile-thick diagonal ridges (`SkirmishTerrain.js`) have zero cardinal neighbors and touch only at a single corner point.
- Use `64×64` frames anchored `[0.5, 0.5]` (`8 px` skirt around the `48×48` tile core `[8..55]`).
- Encode 8 neighbors into the 81 valid codes (`0..254`, excluding enclosed `255`):
  - `cNW = (Boolean(n) === Boolean(w)) && Boolean(nw)` (same for `cNE`, `cSE`, `cSW`).
  - `both 1` = `2×2` plateau interior corner; `both 0` = 45° diagonal bridge.
- Clip skirts with an exact integer non-overlapping partition so adjacent tiles have zero gap and zero double-alpha overlap (`maxAccumulatedAlpha <= 255`):
  - Cardinal clips: `clipW: x < 8`, `clipE: x >= 56`, `clipN: y < 8`, `clipS: y >= 56`.
  - Diagonal miter clips: `seDiag: x >= 48 && y >= 48 && x + y > 111`, `nwDiag: x < 16 && y < 16 && x + y < 16`, `swDiag: x < 16 && y >= 48 && y - x > 48`, `neDiag: x >= 48 && y < 16 && y - x < -47`.
  - Zero the outermost 1 px ring (`x === 0, 63`, `y === 0, 63`) so `?debug=roster` never clips.
- Feather BOTH the lower rock foot and the interior plateau top (`alpha -> 0` behind the bright lip). Never bake opaque `rimTop` squares on top of patched map ground.

### 3. 3D Relief Seamlessness ($C^1$ Normals, Periodic Noise & Frustum Skirts)
$C^0$ value pinning (`sin(π*u)`) still creates visible `48×48` shading seams in Three.js because `MeshStandardMaterial` lights the **derivative** (`∇h`), and `d/du sin(π*u) = ±π ≠ 0`. Apply all four together:
1. **Strictly periodic noise** (`periodicFbm` wrapping integer grid coords modulo integer `period`).
2. **$C^1$ border pinning**: `pinEdge(t) = Math.sin(Math.PI * clamp(t, 0, 1)) ** 2`, `pinC1(u, v) = pinEdge(u) * pinEdge(v)` on every per-variant colour, height, wobble, and scuff offset.
3. **$C^1$ Hermite corner-mask interpolation**: `eu = clamp(u, 0, 1); su = eu * eu * (3 - 2 * eu);` (same for `sv`) inside bilinear mask evaluation so normals match across every matching Wang pair (`borderDiff < 5.0` across slopes!).
4. **Skirted `PlaneGeometry` (`pad >= 1.44`)** wider than the `[-0.5, 0.5]` orthographic frustum so tile border vertices are interior mesh vertices with exact two-sided `computeVertexNormals()` and continuous upper-left sun `(-10, 14, -8)` shadows.

### 4. 45° Oblique Screen-Lock Jacobian (`z' = z + h`)
Displacing `y = h` alone under a 45° camera shears tile edges apart. Compensate with `pos.setZ(i, pos.getZ(i) + s.h)` (`lockScreenY: true`). Because the resulting surface normal is `N = (-√2 ∂h/∂u, √2 + ∂h/∂v, -∂h/∂v)`:
- Keep `∂h/∂v > -0.95 > -√2` everywhere (`bevelCurve` blending smoothstep and linear, e.g. `Δh <= 0.25` over `Δv >= 0.34`).
- Otherwise `N_y < 0` flips south cliffs and north quarry walls upside-down into `#080808` pitch-black overhangs.

### 5. Nested Terraces, Multi-Stage Ramps & Aligned Wheel Tracks
- Every nested terrace (`bench-m*` **and** `deep-m*`) must stay alpha-transparent outside its jagged rock lip.
- Split multi-tile ramps into 3 stages along inward axis `s ∈ [0, 1]`:
  - `stage 0` (`mouth`): fades in from climate `ground` (`alpha = 0` at outer edge — no rectangular diving board or dark berm smudge).
  - `stage 1` (`grade`): pinned to canonical `midGrade = 0.50` at `s = 0` and `s = 1` so `0, 1, 2, ...` stacked rows always join with zero seam.
  - `stage 2` (`toe`): gravel fades into `deep-floor` while wheel ruts hand off seamlessly into a 1-tile directional tapered `haul-track` (`frame 0=N, 1=S, 2=W, 3=E`) at identical local rut coordinates.
- Center multi-lane wheel ruts cleanly **inside** each tile (`|across - 0.5| === 0.23`, width `0.104` in local lane UV) so inter-lane borders (`xAcross = 0.25, 0.50, 0.75`) sit on flat zero-slope gravel.

### 6. Wall-Embedded Details & 1-Tile Chunk Margins
- Never paint opaque or pale `hostRock` ovals behind wall seams (`r <= 0.27`, bedrock-blended outer collar, zero outer border alpha).
- On outer rim tiles (`0 < benchMask < 15`), shift the seam toward the centroid of set `benchMask` corners: `offset = (centroid - 0.5) * 0.54 * tileSize`.
- In `ChunkedTerrainRenderer`, gather both skirted `n-cliffs` and shifted wall seams across a `1`-tile margin around each chunk rect so chunk boundaries are invisible.

### 7. Automatic Neighbor-Socket Tile Selection (`src/mapgen/tileSockets.js`)
Every tile piece has an explicit directional socket on all 4 sides and 4 corners so callers never hard-code neighbor lookup tables or guess which cliff/ramp/mask connects next to which:
- **Cliffs (`CLIFF_TILE_SOCKETS`, 87 entries)**: 81 valid 8-neighbor cliff codes (`0..254`), 4 ramps (`ramp-{north,south,east,west}` using canonical flank codes `206, 59, 157, 103`), `"plateau"` (`code === 255`), and `"ground"`. Cardinal sockets are `"open"`, `"ridge-{ns,ew}"`, `"rim-{north,south,east,west}"`, or `"plateau-{ns,ew}"`; corner sockets are `"open"`, `"diag-bridge"`, or `"plateau-2x2"`.
- **Dual-grid 16-corner Wang masks (`WANG_MASK_SOCKETS`, `0..15`)**: `north="${tl}-${tr}"`, `east="${tr}-${br}"`, `south="${bl}-${br}"`, `west="${tl}-${bl}"` (used by `terrain-*` transitions and `n-quarry-*` `bench-m*` / `deep-m*`).
- **Quarry ramps & tracks (`QUARRY_RAMP_SOCKETS`)**: `ramp-{dir}:s{0..2}:l{0..3}` + `haul-track:{0..3}` + `"ground"` + `"deep-floor"`, guaranteeing `ground -> mouth(0) -> grade(1)* -> toe(2) -> haul-track -> deep-floor` with exact lane-0..3 transverse joins.
- Worked neighbor queries:
  - `{ north: "c5", east: "c10" }` → **`"c3"`** (`north="ridge-ns"` matches `c5.south`; `east="ridge-ew"` matches `c10.west`).
  - `{ north: "west", east: "south" }` → **`"corner-sw"`** (`north="rim-west"`, `east="rim-south"`, also compatible with `ramp-south`).
  - `{ west: "south", south: "west", north: "plateau", east: "plateau" }` → **`"c127"`** (concave inner bend).
  - `{ nw: "c64", se: "c16" }` → **`"c80"`** (`diag-bridge` on both `nw` and `se`).
- Reuse `resolveCliffTileAt`, `selectConnectingCliffTile`, `findConnectingCliffTiles`, `areCliffTilesCompatible`, `buildWfcRulesFromCliffSockets`, `buildWfcRulesFromWangSockets`, and `validateAutotileGridSockets` from `src/mapgen/tileSockets.js` (also re-exported from `src/mapgen/AutoTiler.js` and `src/mapgen/index.js`).
- Verify or query sockets directly from the CLI:
  ```bash
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --check-sockets
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --match-cliff "north=c5,east=c10"
  node .agents/skills/terrain-tile-fitting/scripts/check-tile-seams.mjs --match-wang "north=12,east=9"
  ```

### 8. Workflow & Browser Verification
1. Run `check-tile-seams.mjs --all-terrain` (includes `--check-sockets`) and `--contact-sheet /tmp/seam-contact-<climate>.png` after regenerating sheets.
2. Run `npx jest --ci tests/terrainSeamlessnessRegression.test.js` (covers all 128 Wang pairs per layer, organic strip mines across all 4 ramp directions, zero outside-ground seam spill, diagonal cliff miters, zero double-alpha overlap, chunk-boundary invariance, and full-map neighbor-socket validation).
3. Capture live match views with `game-check.mjs` — pass `--size WxH`, `--full-page`, `--overwrite`, `--name <file>` (never `--viewport`). Check BOTH an organic strip mine (`--seed 1 --climate desert --look 217,140`) and a diagonal cliff ridge (`--seed 1 --climate temperate --look 103,43`).
4. Visually inspect every PNG (`1×` and `4×`) with `view_file` before running `publish-shots.mjs`.

### Checking generated coastlines

Run `node .agents/skills/terrain-tile-fitting/scripts/check-open-shores.mjs` from the repo root. It checks each home on five seeds per kind for open banks, raised headlands, space for coastal buildings and reachable offshore deposits. Arguments are the checkout to generate from, map size, seed count, player count and optional comma-separated kinds. For example, `node .agents/skills/terrain-tile-fitting/scripts/check-open-shores.mjs . 512 5 4 islands,two-shores,great-river`. Set `SHORE_DETAIL=1` to see individual starts and seeps. A pre-M92 checkout should fail.

## Common Mistakes
- **`node-canvas` native binary missing after `npm ci`**: npm 12 blocks install scripts; restore with `npm install-scripts approve canvas && npm rebuild canvas && git checkout -- package.json`.
- **Testing mismatched Wang masks side-by-side**: always assert `TR(L) === TL(R) && BR(L) === BL(R)` (horizontal) and `BL(T) === TL(B) && BR(T) === TR(B)` (vertical) before interpreting a border-diff failure.
- **Passing `--viewport` to `game-check.mjs`**: unknown option; use `--size 1280x720` and `--full-page`.
- **Modifying `art/shared/terrain-*` or `strip-mine-pit` destructively**: keep existing art directories intact (`art-redraws.md`).
