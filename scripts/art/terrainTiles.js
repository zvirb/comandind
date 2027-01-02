/**
 * Reusable deterministic Canvas2D terrain tile generator following DS15 & DS03.
 *
 * Shared by GT01 (temperate), and structured so GT02 (desert) and GT03 (winter)
 * can plug in their palettes from `src/theme/colors.js` with identical shapes.
 *
 * Pure deterministic: zero Math.random(), zero DOM dependencies.
 * All ground detail sits on a 24x24 grid of 2x2 px macro cells (DS15 §1:
 * no detail smaller than 2 px, <= 8% intra-material light/dark variation).
 */

import { BIOME_COLORS } from "../../src/theme/colors.js";

export const TILE_SIZE = 48;
export const MACRO_PX = 2;
export const MACRO_GRID = TILE_SIZE / MACRO_PX; // 24x24 macro cells

export const MATERIAL_ORDER = Object.freeze([
    "water",
    "shore",
    "ground",
    "earth",
    "road"
]);

export const TRANSITION_PAIRS = Object.freeze([
    Object.freeze(["water", "shore"]),
    Object.freeze(["shore", "ground"]),
    Object.freeze(["ground", "earth"]),
    Object.freeze(["earth", "road"])
]);

export const CLIFF_VARIANTS = Object.freeze([
    "south",
    "north",
    "east",
    "west",
    "corner-nw",
    "corner-ne",
    "corner-sw",
    "corner-se",
    "ramp-south",
    "ramp-north",
    "ramp-east",
    "ramp-west"
]);

/**
 * Biome palettes derived directly from DS03 `BIOME_COLORS` so terrain stays
 * strictly within the saturation/lightness ceilings of each biome.
 */
export const BIOME_PALETTES = Object.freeze({
    temperate: Object.freeze({
        water: BIOME_COLORS.temperate.water,     // #33505A (L 28%, S 28%)
        waterDeep: "#2A434C",
        waterWave: "#4E707C",
        shore: "#786F5B",                        // Light muted sand (DS15 §3, L 41%, S 14%)
        ground: BIOME_COLORS.temperate.ground,   // #5A6648 (L 34%, S 17%)
        earth: BIOME_COLORS.temperate.earth,     // #6A5E4B (L 35%, S 17%)
        road: BIOME_COLORS.temperate.road,       // #5C6268 (L 38%, S 6%)
        roadMarking: "#656B71",
        cliff: BIOME_COLORS.temperate.cliff,     // #55524A
        cliffLip: "#847F73",
        cliffTop: "#626C50",
        cliffDark: "#24221F",
        cliffStripe: "#383530",
        rampSurface: "#6F6452",
        rampEdge: "#4A463E"
    }),
    desert: Object.freeze({
        water: BIOME_COLORS.desert.water,        // #3E6468
        waterDeep: "#325256",
        waterWave: "#5C8589",
        shore: "#7E7259",                        // Muted damp oasis sand
        ground: BIOME_COLORS.desert.ground,      // #9A8562
        earth: BIOME_COLORS.desert.earth,        // #866E51
        road: BIOME_COLORS.desert.road,          // #A6967A
        roadMarking: "#B0A186",
        cliff: BIOME_COLORS.desert.cliff,        // #74604A
        cliffLip: "#B4A080",
        cliffTop: "#927E5D",
        cliffDark: "#332920",
        cliffStripe: "#4D3F31",
        rampSurface: "#8C7557",
        rampEdge: "#5C4D3B"
    }),
    winter: Object.freeze({
        water: BIOME_COLORS.winter.water,        // #3F5A6B
        waterDeep: "#324958",
        waterWave: "#607E91",
        shore: "#6D7882",                        // Wet frosty pebble shore
        ground: BIOME_COLORS.winter.ground,      // #9FA8B0
        earth: BIOME_COLORS.winter.earth,        // #86919B
        road: BIOME_COLORS.winter.road,          // #7C858D
        roadMarking: "#889199",
        cliff: BIOME_COLORS.winter.cliff,        // #5E6770
        cliffLip: "#A4AEB8",
        cliffTop: "#96A0A9",
        cliffDark: "#272C32",
        cliffStripe: "#3E454D",
        rampSurface: "#828D97",
        rampEdge: "#4E565E"
    }),
    wetland: Object.freeze({
        water: "#4B4A38",                        // Calm brown still water
        waterDeep: "#3B3A2B",
        waterWave: "#626049",
        shore: "#6A5E46",                        // Mudbank & shallow ford
        ground: "#4C593C",                       // Mossy firm island ground
        earth: "#594B38",                        // Wet mud & tangled roots
        road: "#6E5A42",                         // Weathered wooden walkway planks
        roadMarking: "#5B4A35",
        cliff: "#4F4B3E",
        cliffLip: "#7A7460",
        cliffTop: "#556144",
        cliffDark: "#23211B",
        cliffStripe: "#38342A",
        rampSurface: "#635542",
        rampEdge: "#443B2E"
    })
});

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbCss(r, g, b, a = 1) {
    const rr = clamp(Math.round(r), 0, 255);
    const gg = clamp(Math.round(g), 0, 255);
    const bb = clamp(Math.round(b), 0, 255);
    if (a >= 1) return `rgb(${rr},${gg},${bb})`;
    return `rgba(${rr},${gg},${bb},${a})`;
}

/** Deterministic integer hash in [0, 1). */
function hash2D(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

/** Periodic toroidal value noise wrapping cleanly at `period`. */
function periodicNoise(x, y, period, seed) {
    const px = ((x % period) + period) % period;
    const py = ((y % period) + period) % period;
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const fx = px - ix;
    const fy = py - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const ix1 = (ix + 1) % period;
    const iy1 = (iy + 1) % period;
    const a = hash2D(ix, iy, seed);
    const b = hash2D(ix1, iy, seed);
    const c = hash2D(ix, iy1, seed);
    const d = hash2D(ix1, iy1, seed);
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}

function materialSeed(material) {
    const idx = MATERIAL_ORDER.indexOf(material);
    return (idx + 1) * 1013 + 7919;
}

/** Grain that differs between the versions of a tile but not between two draws of one. */
let grainSeed = 0;

/**
 * RGB of a material at macro cell `(cx, cy)`: its colour with a fine grain of
 * +-2.4% (strictly below DS15 §1's 8% cap). The grain has no shape of its own,
 * so any two tiles fit and no pattern shows up tile after tile. Broad light and
 * dark patches are laid over the whole map by `src/rendering/terrainVariety.js`.
 */
function sampleMaterialRgb(palette, material, cx, cy) {
    const seed = materialSeed(material) + grainSeed;
    const fine = hash2D(cx, cy, seed);
    const soft = (hash2D(cx >> 1, cy >> 1, seed + 37) + hash2D((cx + 1) >> 1, (cy + 1) >> 1, seed + 71)) / 2;
    const tone = 1 + (fine * 0.55 + soft * 0.45 - 0.5) * 0.048;
    return hexToRgb(palette[material]).map((v) => v * tone);
}

function fillCell(ctx, cx, cy, r, g, b) {
    ctx.fillStyle = rgbCss(r, g, b);
    ctx.fillRect(cx * MACRO_PX, cy * MACRO_PX, MACRO_PX, MACRO_PX);
}

/** Paint shared periodic base across all 24x24 macro cells. */
function drawBaseMaterial(ctx, palette, material) {
    for (let cy = 0; cy < MACRO_GRID; cy++) {
        for (let cx = 0; cx < MACRO_GRID; cx++) {
            const [r, g, b] = sampleMaterialRgb(palette, material, cx, cy);
            fillCell(ctx, cx, cy, r, g, b);
        }
    }
}

/**
 * Add subtle interior-only detail (distFromEdge >= 3 macro cells) so all 4
 * plain variants remain 100% seamless with each other and transition tiles.
 */
function drawPlainVariantDetails(ctx, palette, material, variant, biomeName = "temperate") {
    const base = hexToRgb(palette[material]);
    const darker = [base[0] * 0.96, base[1] * 0.96, base[2] * 0.96];
    const lighter = [base[0] * 1.04, base[1] * 1.04, base[2] * 1.04];
    const seed = materialSeed(material) + variant * 311 + 17;
    // Of every four versions two are nearly bare and two have more on them
    const amount = [0.35, 0.6, 1, 1.5][variant % 4];

    if (biomeName === "wetland") {
        if (material === "ground") {
            // Subtle velvety moss cushions on firm island ground
            const patches = Math.round(6 * amount);
            for (let i = 0; i < patches; i++) {
                const cx = 3 + Math.floor(hash2D(i, variant, seed + 101) * (MACRO_GRID - 8));
                const cy = 3 + Math.floor(hash2D(variant, i, seed + 107) * (MACRO_GRID - 8));
                fillCell(ctx, cx, cy, lighter[0], lighter[1] * 1.02, lighter[2]);
                fillCell(ctx, cx + 1, cy, lighter[0] * 0.99, lighter[1] * 1.01, lighter[2] * 0.98);
                if (i % 2 === 0 && cy + 1 < MACRO_GRID - 3) {
                    fillCell(ctx, cx, cy + 1, darker[0], darker[1], darker[2]);
                }
            }
            return;
        }
        if (material === "earth") {
            // Damp mud mottling and short dark root streaks
            const streaks = Math.round(7 * amount);
            for (let i = 0; i < streaks; i++) {
                const cx = 3 + Math.floor(hash2D(i, variant, seed + 113) * (MACRO_GRID - 9));
                const cy = 3 + Math.floor(hash2D(variant, i, seed + 127) * (MACRO_GRID - 7));
                const len = 2 + (i % 2);
                const c = i % 3 === 0 ? darker : lighter;
                for (let k = 0; k < len; k++) {
                    fillCell(ctx, cx + k, cy, c[0], c[1], c[2]);
                }
            }
            return;
        }
        if (material === "road") {
            // Subtle weathered wooden walkway plank joints (interior-only so borders stay seamless)
            const plank = hexToRgb(palette.roadMarking);
            for (let cy = 4; cy < MACRO_GRID - 4; cy += 4) {
                for (let cx = 3; cx < MACRO_GRID - 3; cx++) {
                    const seam = (hash2D(cx, cy, seed + 131) > 0.2);
                    if (seam) fillCell(ctx, cx, cy, plank[0], plank[1], plank[2]);
                }
            }
            return;
        }
    }

    if (material === "ground") {
        // Subtle 2x2 / 4x2 olive grass blade tufts
        const tufts = Math.round(7 * amount);
        for (let i = 0; i < tufts; i++) {
            const cx = 3 + Math.floor(hash2D(i, variant, seed) * (MACRO_GRID - 7));
            const cy = 3 + Math.floor(hash2D(variant, i, seed + 19) * (MACRO_GRID - 7));
            fillCell(ctx, cx, cy, lighter[0], lighter[1], lighter[2]);
            fillCell(ctx, cx + 1, cy, darker[0], darker[1], darker[2]);
            if (i % 2 === 0 && cy + 1 < MACRO_GRID - 3) {
                fillCell(ctx, cx, cy + 1, darker[0], darker[1], darker[2]);
            }
        }
    } else if (material === "earth") {
        // Small muted soil pebbles & furrow flecks
        const flecks = Math.round(8 * amount);
        for (let i = 0; i < flecks; i++) {
            const cx = 3 + Math.floor(hash2D(i, variant, seed + 5) * (MACRO_GRID - 7));
            const cy = 3 + Math.floor(hash2D(variant, i, seed + 23) * (MACRO_GRID - 7));
            const useLight = i % 2 === 0;
            const c = useLight ? lighter : darker;
            fillCell(ctx, cx, cy, c[0], c[1], c[2]);
            if (useLight && cx + 1 < MACRO_GRID - 3) {
                fillCell(ctx, cx + 1, cy, darker[0], darker[1], darker[2]);
            }
        }
    } else if (material === "shore") {
        // Damp sand ripple bands running horizontally
        for (let i = 0; i < Math.round(5 * amount); i++) {
            const cx = 3 + Math.floor(hash2D(i, variant, seed + 9) * (MACRO_GRID - 10));
            const cy = 3 + Math.floor(hash2D(variant, i, seed + 41) * (MACRO_GRID - 6));
            const len = 2 + (i % 2);
            for (let k = 0; k < len; k++) {
                fillCell(ctx, cx + k, cy, lighter[0], lighter[1], lighter[2]);
                if (cy + 1 < MACRO_GRID - 3) {
                    fillCell(ctx, cx + k, cy + 1, darker[0], darker[1], darker[2]);
                }
            }
        }
    } else if (material === "road") {
        // Subtle weathered tarmac aggregate & seam flecks (low contrast)
        for (let i = 0; i < 5; i++) {
            const cx = 3 + Math.floor(hash2D(i, variant, seed + 13) * (MACRO_GRID - 7));
            const cy = 3 + Math.floor(hash2D(variant, i, seed + 53) * (MACRO_GRID - 7));
            const c = i % 2 === 0 ? lighter : darker;
            fillCell(ctx, cx, cy, c[0], c[1], c[2]);
        }
        // A crack, or a patch of newer tarmac, on the versions with more on them
        if (variant % 4 === 2) {
            let cy = 6 + Math.floor(hash2D(variant, 1, seed) * 12);
            for (let cx = 4; cx < 20; cx++) {
                fillCell(ctx, cx, cy, base[0] * 0.93, base[1] * 0.93, base[2] * 0.93);
                cy = clamp(cy + Math.floor(hash2D(cx, variant, seed + 3) * 3) - 1, 3, MACRO_GRID - 4);
            }
        } else if (variant % 4 === 3) {
            const [x0, y0] = [4 + Math.floor(hash2D(variant, 2, seed) * 6), 4 + Math.floor(hash2D(variant, 3, seed) * 6)];
            for (let cy = y0; cy < y0 + 8; cy++) {
                for (let cx = x0; cx < x0 + 9; cx++) {
                    const k = 0.965 + hash2D(cx, cy, seed) * 0.02;
                    fillCell(ctx, cx, cy, base[0] * k, base[1] * k, base[2] * k);
                }
            }
        }
    }
}

/**
 * Animated 4-frame water loop (DS15 §4): strictly darker than all ground tiles,
 * with short horizontal light wave crests drifting cleanly across the tile torus.
 */
function drawWaterTile(ctx, palette, frame, frames) {
    const [wr, wg, wb] = hexToRgb(palette.water);
    const [dr, dg, db] = hexToRgb(palette.waterDeep);
    const [cr, cg, cb] = hexToRgb(palette.waterWave);
    const shiftX = (frame / Math.max(1, frames)) * 6; // drifts right across 4 frames (wraps mod 6)

    for (let cy = 0; cy < MACRO_GRID; cy++) {
        for (let cx = 0; cx < MACRO_GRID; cx++) {
            const n = periodicNoise(((cx / MACRO_GRID) * 6 + shiftX) % 6, (cy / MACRO_GRID) * 4, 6, 4099);
            const t = clamp((n - 0.35) * 1.4, 0, 1);
            const r = dr + (wr - dr) * t;
            const g = dg + (wg - dg) * t;
            const b = db + (wb - db) * t;
            fillCell(ctx, cx, cy, r, g, b);
        }
    }

    // Short horizontal wave crests (6–10 px wide, 2 px tall) wrapping toroidally
    const waveSeeds = [
        [2, 3, 4],
        [14, 6, 3],
        [7, 11, 5],
        [18, 15, 3],
        [3, 19, 4],
        [13, 21, 3]
    ];
    const cellOffset = Math.round((frame / Math.max(1, frames)) * MACRO_GRID) % MACRO_GRID;
    for (let i = 0; i < waveSeeds.length; i++) {
        const [bx, by, len] = waveSeeds[i];
        const bobY = (i + frame) % 2 === 0 ? 0 : 1;
        const wy = (by + bobY) % MACRO_GRID;
        for (let k = 0; k < len; k++) {
            const wx = (bx + cellOffset + k) % MACRO_GRID;
            const highlight = k === 0 || k === len - 1 ? 0.55 : 0.9;
            const r = wr + (cr - wr) * highlight;
            const g = wg + (cg - wg) * highlight;
            const b = wb + (cb - wb) * highlight;
            fillCell(ctx, wx, wy, r, g, b);
        }
    }
}

/** Still water for matches: many versions, each with its own few crests and room around them, so no rows of waves show up. */
function drawStillWater(ctx, palette, variant) {
    drawBaseMaterial(ctx, palette, "water");
    const water = hexToRgb(palette.water);
    const crest = hexToRgb(palette.waterWave);
    for (let i = 0; i < [0, 1, 3, 4][variant % 4]; i++) {
        const length = 3 + Math.floor(hash2D(i, variant, 911) * 5);
        const cx = 2 + Math.floor(hash2D(i, variant, 912) * (MACRO_GRID - 4 - length));
        const cy = 2 + Math.floor(hash2D(i, variant, 913) * (MACRO_GRID - 5));
        for (let k = 0; k < length; k++) {
            const rise = k > length * 0.3 && k < length * 0.75 ? 0 : 1;
            const t = (k === 0 || k === length - 1 ? 0.25 : 0.5) * (0.6 + hash2D(i, variant, 914) * 0.4);
            fillCell(ctx, cx + k, cy + rise, ...water.map((v, c) => v + (crest[c] - v) * t));
        }
    }
}

/**
 * Corner-blended transition tile (DS15 §2):
 * mask = topLeft*1 + topRight*2 + bottomRight*4 + bottomLeft*8.
 * Boundary crosses every tile side at its exact midpoint (24 px), with edge-
 * pinned organic wobble (<= 5.5 px) inside the tile.
 */
function drawTransitionTile(ctx, palette, lowMat, highMat, mask, version = 0) {
    const tl = (mask & 1) ? 1 : 0;
    const tr = (mask & 2) ? 1 : 0;
    const br = (mask & 4) ? 1 : 0;
    const bl = (mask & 8) ? 1 : 0;

    if (mask === 0) {
        drawBaseMaterial(ctx, palette, lowMat);
        return;
    }
    if (mask === 15) {
        drawBaseMaterial(ctx, palette, highMat);
        return;
    }

    const pairSeed = materialSeed(lowMat) * 3 + materialSeed(highMat) * 7 + version * 5557;
    const isShoreEdge = lowMat === "water" && highMat === "shore";

    for (let cy = 0; cy < MACRO_GRID; cy++) {
        const v = (cy + 0.5) / MACRO_GRID;
        for (let cx = 0; cx < MACRO_GRID; cx++) {
            const u = (cx + 0.5) / MACRO_GRID;
            const bilinear = tl * (1 - u) * (1 - v)
                + tr * u * (1 - v)
                + br * u * v
                + bl * (1 - u) * v;

            // Pin boundary to 0.5 along all four tile edges so any matching neighbours join cleanly
            const pin = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
            let mix;
            if (isShoreEdge) {
                const wobble = (periodicNoise(u * 4, v * 4, 4, pairSeed) - 0.5) * 0.24 * pin;
                mix = clamp((bilinear + wobble - 0.5) * 16 + 0.5, 0, 1);
            } else {
                const coarseWobble = (periodicNoise(u * 4, v * 4, 4, pairSeed) - 0.5) * 0.30 * pin;
                const tuftMottle = (periodicNoise(u * 8, v * 8, 8, pairSeed + 31) - 0.5) * 0.34 * pin
                    + (hash2D(cx, cy, pairSeed + 67) - 0.5) * 0.22 * pin;
                const t = clamp((bilinear + coarseWobble + tuftMottle - 0.14) / 0.72, 0, 1);
                mix = t * t * (3 - 2 * t);
            }

            const lowRgb = sampleMaterialRgb(palette, lowMat, cx, cy);
            const highRgb = sampleMaterialRgb(palette, highMat, cx, cy);
            let r = lowRgb[0] + (highRgb[0] - lowRgb[0]) * mix;
            let g = lowRgb[1] + (highRgb[1] - lowRgb[1]) * mix;
            let b = lowRgb[2] + (highRgb[2] - lowRgb[2]) * mix;

            // Keep wet-sand shoreline foam rim on water-shore edges; omit embossed bevel on land transitions
            if (isShoreEdge && mix > 0.22 && mix < 0.78) {
                const band = 1 - Math.abs(mix - 0.5) / 0.28;
                const amt = band * (0.28 + 0.72 * pin);
                const wet = hexToRgb(palette.waterWave);
                r = r + (wet[0] - r) * amt * 0.45;
                g = g + (wet[1] - g) * amt * 0.45;
                b = b + (wet[2] - b) * amt * 0.45;
            }

            fillCell(ctx, cx, cy, r, g, b);
        }
    }
}

/** Draw striated rock wall rectangle inside a cliff tile (2 px columns). */
function drawRockFace(ctx, palette, x, y, w, h, lightBias = 0, seed = 17) {
    const dark = hexToRgb(palette.cliffDark);
    const stripe = hexToRgb(palette.cliffStripe);
    const mid = hexToRgb(palette.cliff);
    const colW = MACRO_PX;
    for (let px = x; px < x + w; px += colW) {
        const idx = Math.floor(px / colW);
        const hVal = hash2D(idx, y, seed);
        const base = hVal < 0.4 ? dark : hVal < 0.8 ? stripe : mid;
        const mult = 1 + lightBias * 0.22 + (hash2D(idx, y + 7, seed + 5) - 0.5) * 0.14;
        ctx.fillStyle = rgbCss(base[0] * mult, base[1] * mult, base[2] * mult);
        ctx.fillRect(px, y, Math.min(colW, x + w - px), h);
    }
    // Horizontal strata cracks (2 px tall)
    ctx.fillStyle = "rgba(11, 13, 16, 0.36)";
    for (let py = y + 8; py < y + h - 4; py += 10) {
        ctx.fillRect(x, py, w, 2);
    }
}

/**
 * Draw DS15 §4 cliffs (1 tile high: bright upper-left rim, dark striped face,
 * drop shadow at foot) and passable graded ramps (frames 0..11).
 */
function drawCliffTile(ctx, palette, variantIdx) {
    const variant = CLIFF_VARIANTS[variantIdx] || "south";
    // Start on seamless ground base so cliff edges blend into the map ground
    drawBaseMaterial(ctx, palette, "ground");

    const lip = palette.cliffLip;
    const top = palette.cliffTop;
    const ramp = palette.rampSurface;
    const rampEdge = palette.rampEdge;
    const shadow = "rgba(8, 10, 14, 0.48)";

    if (variant === "south") {
        // Upper plateau top, crisp bright rim, tall dark striped south face, foot shadow
        ctx.fillStyle = top;
        ctx.fillRect(0, 0, TILE_SIZE, 6);
        ctx.fillStyle = lip;
        ctx.fillRect(0, 6, TILE_SIZE, 6);
        drawRockFace(ctx, palette, 0, 12, TILE_SIZE, 28, -0.25, 101);
        ctx.fillStyle = shadow;
        ctx.fillRect(0, 40, TILE_SIZE, 6);
        return;
    }

    if (variant === "north") {
        // Back edge facing away from upper-left light
        ctx.fillStyle = shadow;
        ctx.fillRect(0, 2, TILE_SIZE, 6);
        drawRockFace(ctx, palette, 0, 8, TILE_SIZE, 16, -0.6, 103);
        ctx.fillStyle = lip;
        ctx.fillRect(0, 24, TILE_SIZE, 4);
        ctx.fillStyle = top;
        ctx.fillRect(0, 28, TILE_SIZE, 20);
        return;
    }

    if (variant === "west") {
        // West-facing cliff catches upper-left grazing light
        ctx.fillStyle = shadow;
        ctx.fillRect(2, 0, 6, TILE_SIZE);
        drawRockFace(ctx, palette, 8, 0, 18, TILE_SIZE, 0.45, 107);
        ctx.fillStyle = lip;
        ctx.fillRect(26, 0, 4, TILE_SIZE);
        ctx.fillStyle = top;
        ctx.fillRect(30, 0, 18, TILE_SIZE);
        return;
    }

    if (variant === "east") {
        // East-facing cliff sits in deeper shadow
        ctx.fillStyle = top;
        ctx.fillRect(0, 0, 16, TILE_SIZE);
        ctx.fillStyle = lip;
        ctx.fillRect(16, 0, 4, TILE_SIZE);
        drawRockFace(ctx, palette, 20, 0, 20, TILE_SIZE, -0.75, 109);
        ctx.fillStyle = shadow;
        ctx.fillRect(40, 0, 8, TILE_SIZE);
        return;
    }

    if (variant === "corner-nw") {
        ctx.fillStyle = shadow;
        ctx.fillRect(2, 2, 46, 46);
        drawRockFace(ctx, palette, 8, 8, 40, 18, 0.25, 113);
        drawRockFace(ctx, palette, 8, 8, 18, 40, 0.35, 115);
        ctx.fillStyle = lip;
        ctx.fillRect(24, 24, 24, 4);
        ctx.fillRect(24, 24, 4, 24);
        ctx.fillStyle = top;
        ctx.fillRect(28, 28, 20, 20);
        return;
    }

    if (variant === "corner-ne") {
        ctx.fillStyle = shadow;
        ctx.fillRect(0, 2, 46, 46);
        drawRockFace(ctx, palette, 0, 8, 40, 18, -0.45, 127);
        drawRockFace(ctx, palette, 22, 8, 18, 40, -0.7, 129);
        ctx.fillStyle = lip;
        ctx.fillRect(0, 24, 24, 4);
        ctx.fillRect(20, 24, 4, 24);
        ctx.fillStyle = top;
        ctx.fillRect(0, 28, 20, 20);
        return;
    }

    if (variant === "corner-sw") {
        ctx.fillStyle = top;
        ctx.fillRect(28, 0, 20, 10);
        ctx.fillStyle = lip;
        ctx.fillRect(26, 0, 4, 12);
        ctx.fillRect(26, 6, 22, 6);
        drawRockFace(ctx, palette, 8, 0, 18, 40, 0.35, 131);
        drawRockFace(ctx, palette, 8, 12, 40, 28, -0.2, 133);
        ctx.fillStyle = shadow;
        ctx.fillRect(4, 0, 4, 44);
        ctx.fillRect(4, 40, 44, 6);
        return;
    }

    if (variant === "corner-se") {
        ctx.fillStyle = top;
        ctx.fillRect(0, 0, 18, 10);
        ctx.fillStyle = lip;
        ctx.fillRect(16, 0, 4, 12);
        ctx.fillRect(0, 6, 20, 6);
        drawRockFace(ctx, palette, 20, 0, 20, 40, -0.65, 137);
        drawRockFace(ctx, palette, 0, 12, 40, 28, -0.35, 139);
        ctx.fillStyle = shadow;
        ctx.fillRect(40, 0, 6, 44);
        ctx.fillRect(0, 40, 46, 6);
        return;
    }

    // Passable ramps: graded earth slope framed by tapered rock cheeks + tread lines
    if (variant === "ramp-south" || variant === "ramp-north") {
        const southDown = variant === "ramp-south";
        ctx.fillStyle = rampEdge;
        ctx.fillRect(0, 0, 8, TILE_SIZE);
        ctx.fillRect(40, 0, 8, TILE_SIZE);
        drawRockFace(ctx, palette, 0, southDown ? 10 : 8, 6, 30, 0.2, 149);
        drawRockFace(ctx, palette, 42, southDown ? 10 : 8, 6, 30, -0.5, 151);

        ctx.fillStyle = ramp;
        ctx.fillRect(8, 0, 32, TILE_SIZE);
        // Graded elevation bands so slope direction reads in greyscale
        for (let i = 0; i < 6; i++) {
            const bandY = i * 8;
            const k = southDown ? 1 - i * 0.045 : 0.78 + i * 0.045;
            const [rr, rg, rb] = hexToRgb(ramp);
            ctx.fillStyle = rgbCss(rr * k, rg * k, rb * k);
            ctx.fillRect(8, bandY, 32, 6);
            ctx.fillStyle = "rgba(11, 13, 16, 0.22)";
            ctx.fillRect(8, bandY + 6, 32, 2);
        }
        ctx.fillStyle = lip;
        ctx.fillRect(6, 0, 2, TILE_SIZE);
        ctx.fillRect(40, 0, 2, TILE_SIZE);
        return;
    }

    // ramp-east / ramp-west
    const eastDown = variant === "ramp-east";
    ctx.fillStyle = rampEdge;
    ctx.fillRect(0, 0, TILE_SIZE, 8);
    ctx.fillRect(0, 40, TILE_SIZE, 8);
    drawRockFace(ctx, palette, 8, 0, 32, 6, 0.2, 157);
    drawRockFace(ctx, palette, 8, 42, 32, 6, -0.5, 163);

    ctx.fillStyle = ramp;
    ctx.fillRect(0, 8, TILE_SIZE, 32);
    for (let i = 0; i < 6; i++) {
        const bandX = i * 8;
        const k = eastDown ? 1 - i * 0.045 : 0.78 + i * 0.045;
        const [rr, rg, rb] = hexToRgb(ramp);
        ctx.fillStyle = rgbCss(rr * k, rg * k, rb * k);
        ctx.fillRect(bandX, 8, 6, 32);
        ctx.fillStyle = "rgba(11, 13, 16, 0.22)";
        ctx.fillRect(bandX + 6, 8, 2, 32);
    }
    ctx.fillStyle = lip;
    ctx.fillRect(0, 6, TILE_SIZE, 2);
    ctx.fillRect(0, 40, TILE_SIZE, 2);
}

/**
 * Main entry point called by `art/shared/terrain-<biome>/draw.js`.
 */
export function drawTerrainTile(ctx, biomeName, { animation, frame = 0, frames = 1 }) {
    const palette = BIOME_PALETTES[biomeName];
    if (!palette) {
        throw new Error(`Unknown terrain biome palette: ${biomeName}`);
    }

    grainSeed = animation === "cliff" ? 0 : frame * 6151;

    if (animation === "water") {
        drawWaterTile(ctx, palette, frame, frames);
        return;
    }

    if (animation === "water-still") {
        drawStillWater(ctx, palette, frame);
        return;
    }

    if (animation === "shore" || animation === "ground" || animation === "earth" || animation === "road") {
        drawBaseMaterial(ctx, palette, animation);
        drawPlainVariantDetails(ctx, palette, animation, frame, biomeName);
        return;
    }

    if (animation === "cliff") {
        drawCliffTile(ctx, palette, frame);
        return;
    }

    const pair = TRANSITION_PAIRS.find(([low, high]) => `${low}-${high}` === animation);
    if (pair) {
        drawTransitionTile(ctx, palette, pair[0], pair[1], frame & 15, frame >> 4); // the 16 masks, then the same again with other edges
        return;
    }

    throw new Error(`Unknown terrain tile animation: ${animation}`);
}
