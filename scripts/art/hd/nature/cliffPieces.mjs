/**
 * Deterministic Three.js WebGL 3D geometry builder for GV68 + GV115 + M52:
 *  - `n-cliff-pieces-<climate>`: multi-tile natural rock-face escarpments
 *  - `n-pit-pieces-<climate>`: two-depth excavated quarry/pit walls (`d1`, `d2`)
 *
 * M52 upgrades:
 *  - Exact screen-tile coordinate space `(u, v)` (`px = 108 + u*48, py = 108 + v*48`)
 *    via `CAM_LOOK_Y = 0` and full 45° oblique screen-lock (`z' = v/COS45 + elev`).
 *  - Canonical cross-sections with C1 socket pinning (`pinFromSocket -> 0` at
 *    every connecting grid line) + pixel-exact socket clip bounds so straight
 *    spans, corners, ends, ramps, gaps, and terraces join end-to-end with zero
 *    gap, zero bleed, and zero pinched waist.
 *  - Sculpted ridged-multifractal Command & Conquer rock escarpments (broad
 *    angular buttresses, jagged horizontal strata shelves, deep natural gullies,
 *    chipped stone crest, ragged scree toe) under the fixed upper-left sun.
 */

import {
    CLIFF_ANIM_SPECS,
    PIECE_PX,
    PIT_ANIM_SPECS,
    TILE_PX,
    buildCanonicalPieceTileTable,
    sideCrossSection,
    straightAlongSpan
} from "../../../../src/map/cliffPieceCatalog.js";

export {
    CLIFF_ANIM_SPECS,
    PIECE_PX,
    PIT_ANIM_SPECS,
    TILE_PX,
    sideCrossSection,
    straightAlongSpan
};

export const PIECE_WORLD_SPAN = PIECE_PX / TILE_PX; // 4.5 tile units on screen
export const CAM_LOOK_Y = 0;
export const COS45 = Math.SQRT1_2;

// Pure geological rock/earth palettes (zero baked green turf slabs, snow <= 68% L).
const PALETTES = {
    temperate: {
        lipEdge: [0.66, 0.61, 0.50],
        northRim: [0.54, 0.50, 0.42],
        rockLit: [0.58, 0.53, 0.44],
        rockMid: [0.40, 0.37, 0.31],
        rockDark: [0.16, 0.14, 0.12],
        strataAlt: [0.49, 0.44, 0.35],
        talus: [0.42, 0.39, 0.33],
        rampDirt: [0.49, 0.43, 0.34],
        rampRut: [0.30, 0.26, 0.20],
        pitRim: [0.57, 0.51, 0.41],
        pitFace: [0.45, 0.39, 0.31],
        pitGroove: [0.19, 0.16, 0.13],
        pitDeepRim: [0.34, 0.30, 0.25],
        pitDeepFace: [0.24, 0.21, 0.18],
        pitDeepGroove: [0.10, 0.09, 0.07]
    },
    desert: {
        lipEdge: [0.74, 0.61, 0.44],
        northRim: [0.62, 0.50, 0.37],
        rockLit: [0.67, 0.51, 0.36],
        rockMid: [0.49, 0.35, 0.23],
        rockDark: [0.21, 0.14, 0.09],
        strataAlt: [0.59, 0.40, 0.26],
        talus: [0.53, 0.40, 0.28],
        rampDirt: [0.61, 0.49, 0.35],
        rampRut: [0.36, 0.26, 0.17],
        pitRim: [0.65, 0.52, 0.38],
        pitFace: [0.52, 0.38, 0.26],
        pitGroove: [0.22, 0.15, 0.10],
        pitDeepRim: [0.38, 0.29, 0.21],
        pitDeepFace: [0.28, 0.20, 0.14],
        pitDeepGroove: [0.11, 0.08, 0.05]
    },
    winter: {
        lipEdge: [0.62, 0.66, 0.70],
        northRim: [0.50, 0.54, 0.59],
        rockLit: [0.53, 0.58, 0.63],
        rockMid: [0.35, 0.39, 0.45],
        rockDark: [0.14, 0.17, 0.22],
        strataAlt: [0.44, 0.49, 0.55],
        talus: [0.41, 0.45, 0.50],
        rampDirt: [0.46, 0.50, 0.55],
        rampRut: [0.24, 0.28, 0.33],
        pitRim: [0.55, 0.59, 0.63],
        pitFace: [0.41, 0.45, 0.50],
        pitGroove: [0.17, 0.21, 0.26],
        pitDeepRim: [0.31, 0.35, 0.40],
        pitDeepFace: [0.22, 0.26, 0.31],
        pitDeepGroove: [0.09, 0.12, 0.16]
    }
};

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
}

/** Gentler bevel curve so full 45° oblique screen-lock never flips normals dark. */
function bevelCurve(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return lerp(t * t * (3 - 2 * t), t, 0.50);
}

/** C1 pin factor: strictly 0 at dist=0 (connecting socket plane), 1 inside piece body. */
function pinFromSocket(dist, rampLen = 0.42) {
    const u = clamp(dist / rampLen, 0, 1);
    const s = Math.sin(u * Math.PI * 0.5);
    return s * s;
}

function mixRgb(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function scaleRgb(rgb, factor) {
    return [clamp(rgb[0] * factor, 0, 1), clamp(rgb[1] * factor, 0, 1), clamp(rgb[2] * factor, 0, 1)];
}

function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function noise2(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    return lerp(
        lerp(hash2(ix, iy, seed), hash2(ix + 1, iy, seed), ux),
        lerp(hash2(ix, iy + 1, seed), hash2(ix + 1, iy + 1, seed), ux),
        uy
    );
}

function fbm(x, y, seed, octaves = 3) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
        sum += amp * noise2(x * freq, y * freq, seed + o * 131);
        norm += amp;
        amp *= 0.5;
        freq *= 2.09;
    }
    return sum / norm;
}

/** Ridged multifractal rock sculpture: broad protruding ribs and deep natural gullies. */
function ridgedFbm(x, y, seed, octaves = 3) {
    let sum = 0;
    let amp = 0.56;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
        const n = 1 - Math.abs(noise2(x * freq, y * freq, seed + o * 173) * 2 - 1);
        sum += amp * n * n;
        norm += amp;
        amp *= 0.48;
        freq *= 2.13;
    }
    return sum / norm;
}

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Pixel-exact tile-grid clip bounds in `216x216` frame coordinates for `spec`.
 * Returns `{ x0, y0, x1, y1 }` (inclusive-exclusive) strictly matching the
 * piece's canonical `tiles.json` bounding box, eliminating both inter-piece
 * gaps and uncovered-tile bleed!
 */
export function clipBoxForSpec(spec) {
    const t = buildCanonicalPieceTileTable(spec);
    const { minTx, maxTx, minTy, maxTy } = t.bounds;
    return {
        x0: Math.max(2, 108 + minTx * TILE_PX),
        y0: Math.max(2, 108 + minTy * TILE_PX),
        x1: Math.min(PIECE_PX - 2, 108 + (maxTx + 1) * TILE_PX),
        y1: Math.min(PIECE_PX - 2, 108 + (maxTy + 1) * TILE_PX)
    };
}

/** Slightly tighter south cross-section so rendered face + subtle toe stays inside 48-60 px. */
function tunedCrossSection(side, isPit, depth) {
    const cs = sideCrossSection(side, isPit, depth);
    if (side === "south" && !isPit) return { lo: -0.52, hi: 0.48 };
    if (side === "north" && !isPit) return { lo: -0.25, hi: 0.25 };
    return cs;
}

/**
 * Evaluate sculpted rock height, alpha, shadow alpha, rim/face/ramp weights,
 * and crevice grooves at exact screen-tile coordinates `(u, v)`.
 */
function evaluateScreenProfile(spec, u, v, seed, isPit) {
    const depth = spec.depth || 1;

    // Periodic-feel canonical cross-section ridge signal so socket seams match cleanly
    const canonButtress = (along) => 0.5 + 0.5 * Math.sin(along * 6.283185 + 0.65);

    // Multi-scale interior rock modulation (zeroed cleanly at connecting socket planes!)
    const cragCoarse = (fbm(u * 2.1 + 3.4, v * 2.1 - 1.7, seed, 3) - 0.5);
    const cragFine = (fbm(u * 5.2 - 1.1, v * 5.2 + 2.6, seed + 67, 2) - 0.5);
    const rimChip = cragCoarse * 0.16 + cragFine * 0.06;
    const toeChip = (fbm(u * 3.0 + 1.8, v * 3.0 - 2.3, seed + 149, 3) - 0.5) * 0.16;

    const wallProfile = (across, lo, hi, pin, { away = false, shadowReach = isPit ? 0.34 : 0.36, fadeTop = 0.08, fadeBot = 0.09 } = {}) => {
        const dRim = across + rimChip * pin;
        const dToe = across + toeChip * pin;
        const t = bevelCurve(lo + toeChip * pin * 0.45, hi + rimChip * pin * 0.45, across + (cragCoarse * 0.09 + cragFine * 0.03) * pin);
        // Sculpted stepped bedding planes typical of classic RTS cliff rock
        const shelves = isPit
            ? t + 0.03 * Math.sin(t * Math.PI * 3.2) * smoothstep(0.08, 0.92, t)
            : lerp(t, Math.floor(t * 3.0 + 0.5) / 3.0, 0.24 * smoothstep(0.10, 0.90, t));
        const h = clamp(shelves, 0, 1);

        const lipFade = 1 - smoothstep(hi - fadeTop, hi + 0.025, dRim);
        const toeFade = smoothstep(lo - 0.025, lo + fadeBot, dToe);
        const rockAlpha = lipFade * toeFade;

        const shAlpha = smoothstep(lo - shadowReach, lo + 0.04, dToe)
            * (1 - smoothstep(lo + 0.02, lo + 0.20, dToe));

        const face = smoothstep(0.04, 0.20, t) * (1 - smoothstep(0.80, 0.96, t));
        const lip = away
            ? smoothstep(0.56, 0.80, t) * (1 - smoothstep(0.86, 1.0, t)) * 0.52
            : smoothstep(0.74, 0.92, t) * lipFade;

        return { h, t, rockAlpha, shAlpha, face, lip };
    };

    const sideAxis = (side) => {
        if (side === "south") return { along: u, across: -v, cs: tunedCrossSection("south", isPit, depth), horiz: true, away: false };
        if (side === "north") return { along: u, across: v, cs: tunedCrossSection("north", isPit, depth), horiz: true, away: true };
        if (side === "west") return { along: v, across: u, cs: tunedCrossSection("west", isPit, depth), horiz: false, away: false };
        return { along: v, across: -u, cs: tunedCrossSection("east", isPit, depth), horiz: false, away: false };
    };

    let h = 0;
    let tNorm = 0;
    let alpha = 0;
    let shAlpha = 0;
    let face = 0;
    let lip = 0;
    let rampMix = 0;
    let rut = 0;
    let alongCoord = u;
    let acrossCoord = v;
    let rockPin = 1;
    let eastShade = 0;
    let isAway = spec.side === "north" || (spec.kind === "terrace" && spec.side === "north");

    if (spec.kind === "straight") {
        const ax = sideAxis(spec.side);
        const { min, max } = straightAlongSpan(spec.len);
        const dSocket = Math.min(Math.max(0, ax.along - min), Math.max(0, max - ax.along));
        const pin = pinFromSocket(dSocket, 0.36);
        // No premature fade inside [min, max] — pixel-exact clipBox handles the socket plane cleanly!
        const inside = ax.along >= min - 0.08 && ax.along <= max + 0.08 ? 1 : 0;
        const w = wallProfile(ax.across, ax.cs.lo, ax.cs.hi, pin, { away: ax.away });
        h = w.h;
        tNorm = w.t;
        alpha = w.rockAlpha * inside;
        shAlpha = w.shAlpha * inside;
        face = w.face;
        lip = w.lip;
        alongCoord = ax.along;
        acrossCoord = ax.across;
        rockPin = pin;
        if (spec.side === "east") eastShade = 0.24;
    } else if (spec.kind === "terrace") {
        const ax = sideAxis(spec.side);
        const dSocket = Math.min(Math.max(0, ax.along + 2), Math.max(0, 2 - ax.along));
        const pin = pinFromSocket(dSocket, 0.36);
        const inside = ax.along >= -2.08 && ax.along <= 2.08 ? 1 : 0;
        const negOffset = spec.side === "south" || spec.side === "east";
        const upperC = negOffset ? 0 : 1;
        const lowerC = negOffset ? -1 : 0;
        const loSpan = ax.away ? -0.26 : -0.50;
        const hiSpan = ax.away ? 0.24 : 0.48;
        const lower = wallProfile(ax.across - lowerC, loSpan, hiSpan, pin, { away: ax.away, shadowReach: 0.34 });
        const upper = wallProfile(ax.across - upperC, loSpan, hiSpan, pin, { away: ax.away, shadowReach: 0.16 });
        const bridge = smoothstep(lowerC + loSpan + 0.04, lowerC + hiSpan * 0.4, ax.across)
            * (1 - smoothstep(upperC - 0.16, upperC + hiSpan - 0.04, ax.across));
        h = 0.48 * lower.h + 0.56 * upper.h;
        tNorm = clamp(0.5 * lower.t + 0.5 * upper.t, 0, 1);
        face = Math.max(lower.face, upper.face, bridge * 0.55);
        lip = Math.max(lower.lip * 0.55, upper.lip);
        alpha = Math.max(lower.rockAlpha, upper.rockAlpha, bridge * 0.98) * inside;
        shAlpha = Math.max(lower.shAlpha, upper.shAlpha * 0.42) * inside;
        alongCoord = ax.along;
        acrossCoord = ax.across;
        rockPin = pin;
        if (spec.side === "east") eastShade = 0.24;
    } else if (spec.kind === "outer") {
        const cx = spec.corner.includes("e") ? 1 : -1;
        const cz = spec.corner.includes("s") ? 1 : -1;
        const hSide = cz > 0 ? "south" : "north";
        const vSide = cx > 0 ? "east" : "west";
        const csH = tunedCrossSection(hSide, isPit, depth);
        const csV = tunedCrossSection(vSide, isPit, depth);
        const inside = Math.abs(u) <= 1.08 && Math.abs(v) <= 1.08 ? 1 : 0;
        const dH = Math.max(0, 1 - (-cx * u));
        const dV = Math.max(0, 1 - (-cz * v));
        const pin = pinFromSocket(Math.min(dH, dV), 0.36);

        const qx = u * cx;
        const qz = v * cz;
        const r = 0.28;
        const dx = qx + r;
        const dz = qz + r;
        const outside = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - r;
        const across = -outside;
        const bendW = clamp(Math.atan2(Math.max(qx + 0.55, 0.001), Math.max(qz + 0.55, 0.001)) / (Math.PI * 0.5), 0, 1);
        const lo = lerp(csH.lo, csV.lo, bendW);
        const hi = lerp(csH.hi, csV.hi, bendW);
        isAway = cz < 0 && bendW < 0.52;
        const w = wallProfile(across, lo, hi, pin, { away: isAway });
        h = w.h;
        tNorm = w.t;
        alpha = w.rockAlpha * inside;
        shAlpha = w.shAlpha * inside;
        face = w.face;
        lip = w.lip;
        alongCoord = u + v;
        acrossCoord = across;
        rockPin = pin;
        if (cx > 0 && bendW > 0.45) eastShade = 0.24 * (bendW - 0.45) / 0.55;
    } else if (spec.kind === "inner") {
        const cx = spec.corner.includes("e") ? 1 : -1;
        const cz = spec.corner.includes("s") ? 1 : -1;
        const hSide = cz > 0 ? "north" : "south";
        const vSide = cx > 0 ? "west" : "east";
        const csH = tunedCrossSection(hSide, isPit, depth);
        const csV = tunedCrossSection(vSide, isPit, depth);
        const inside = Math.abs(u) <= 1.08 && Math.abs(v) <= 1.08 ? 1 : 0;
        const dH = Math.max(0, 1 - (cx * u));
        const dV = Math.max(0, 1 - (cz * v));
        const pin = pinFromSocket(Math.min(dH, dV), 0.36);

        const qx = u * cx;
        const qz = v * cz;
        const r = 0.28;
        const dx = -qx + r;
        const dz = -qz + r;
        const across = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - r;
        const bendW = clamp(Math.atan2(Math.max(-qx + 0.55, 0.001), Math.max(-qz + 0.55, 0.001)) / (Math.PI * 0.5), 0, 1);
        const lo = lerp(csH.lo, csV.lo, bendW);
        const hi = lerp(csH.hi, csV.hi, bendW);
        isAway = cz > 0 && bendW < 0.52;
        const w = wallProfile(across, lo, hi, pin, { away: isAway });
        h = w.h;
        tNorm = w.t;
        alpha = w.rockAlpha * inside;
        shAlpha = w.shAlpha * inside;
        face = w.face;
        lip = w.lip;
        alongCoord = u - v;
        acrossCoord = across;
        rockPin = pin;
        if (cx < 0 && bendW > 0.45) eastShade = 0.24 * (bendW - 0.45) / 0.55;
    } else if (spec.kind === "slant") {
        const s = Math.SQRT1_2;
        const isPos = spec.side === "se" || spec.side === "nw";
        const southFacing = spec.side === "se" || spec.side === "sw";
        const along = isPos ? (u - v) * s : (u + v) * s;
        const across = (spec.side === "se" ? (-u - v)
            : spec.side === "sw" ? (u - v)
                : spec.side === "ne" ? (-u + v)
                    : (u + v)) * s;
        const halfLen = 1.44;
        const dSocket = Math.min(Math.max(0, along + halfLen), Math.max(0, halfLen - along));
        const pin = pinFromSocket(dSocket, 0.36);
        const inside = Math.abs(along) <= halfLen + 0.08 ? 1 : 0;
        const lo = southFacing ? (isPit ? -0.46 : -0.52) : (isPit ? -0.26 : -0.30);
        const hi = southFacing ? (isPit ? 0.44 : 0.48) : (isPit ? 0.26 : 0.28);
        isAway = !southFacing;
        const w = wallProfile(across, lo, hi, pin, { away: isAway });
        h = w.h;
        tNorm = w.t;
        alpha = w.rockAlpha * inside;
        shAlpha = w.shAlpha * inside;
        face = w.face;
        lip = w.lip;
        alongCoord = along;
        acrossCoord = across;
        rockPin = pin;
        if (spec.side === "se" || spec.side === "ne") eastShade = 0.14;
    } else if (spec.kind === "end") {
        const cfg = spec.dir === "east" ? { along: u, across: -v, side: "south" }
            : spec.dir === "west" ? { along: -u, across: -v, side: "south" }
                : spec.dir === "south" ? { along: v, across: u, side: "west" }
                    : { along: -v, across: u, side: "west" };
        const cs = tunedCrossSection(cfg.side, isPit, depth);
        const dSocket = Math.max(0, cfg.along + 1);
        const pin = pinFromSocket(dSocket, 0.36);
        const noseDrop = smoothstep(0.76, -0.10, cfg.along + rimChip * pin * 0.35);
        const w = wallProfile(cfg.across, cs.lo, cs.hi, pin, { away: false });
        h = w.h * (0.12 + 0.88 * noseDrop);
        tNorm = w.t * noseDrop;
        face = Math.max(w.face * noseDrop, smoothstep(0.05, 0.30, noseDrop) * (1 - smoothstep(0.74, 0.96, noseDrop)) * smoothstep(0.15, 0.50, w.h));
        lip = w.lip * smoothstep(0.45, 0.92, noseDrop);
        const endFade = 1 - smoothstep(0.62, 0.86, cfg.along + rimChip * pin * 0.35);
        alpha = w.rockAlpha * endFade;
        shAlpha = w.shAlpha * endFade;
        alongCoord = cfg.along;
        acrossCoord = cfg.across;
        rockPin = pin;
    } else if (spec.kind === "gap") {
        const isEW = spec.axis === "ew";
        const along = isEW ? u : v;
        const across = isEW ? -v : u;
        const cs = tunedCrossSection(isEW ? "south" : "west", isPit, depth);
        const dSocket = Math.min(Math.max(0, along + 2), Math.max(0, 2 - along));
        const pin = pinFromSocket(dSocket, 0.32);
        const passDist = Math.abs(along) + cragCoarse * pin * 0.16;
        const shoulder = smoothstep(0.96, 1.42, passDist);
        const w = wallProfile(across, cs.lo, cs.hi, pin, { away: false });
        h = w.h * shoulder;
        tNorm = w.t * shoulder;
        face = Math.max(w.face * shoulder, smoothstep(0.08, 0.36, shoulder) * (1 - smoothstep(0.74, 0.95, shoulder)) * w.h * 0.8);
        lip = w.lip * shoulder;
        alpha = w.rockAlpha * smoothstep(0.98, 1.22, passDist);
        shAlpha = w.shAlpha * smoothstep(0.86, 1.16, passDist);
        alongCoord = along;
        acrossCoord = across;
        rockPin = pin;
    } else if (spec.kind === "ramp") {
        const ax = sideAxis(spec.side);
        const dSocket = Math.min(Math.max(0, ax.along + 2), Math.max(0, 2 - ax.along));
        const pin = pinFromSocket(dSocket, 0.32);
        const flank = wallProfile(ax.across, ax.cs.lo, ax.cs.hi, pin, { away: ax.away });
        // Crisp rocky wing-walls flanking a 2-tile graded gravel road cut through the cliff
        const edgeJitter = (cragCoarse * 0.08 + cragFine * 0.03);
        const alongAbs = Math.abs(ax.along) + edgeJitter;
        const inRamp = 1 - smoothstep(0.86, 1.04, alongAbs);
        // Sculpted stone curb / retaining cheek right at |along| ~ 0.96..1.18
        const cheek = Math.exp(-(((alongAbs - 1.02) / 0.14) ** 2))
            * smoothstep(-0.78, -0.20, ax.across)
            * (1 - smoothstep(0.28, 0.80, ax.across));
        const gradeT = smoothstep(-0.82, 0.82, ax.across);
        // Crisp gravel taper at top and bottom entry (no blurry fog pill)
        const endMask = smoothstep(-0.86, -0.62, ax.across + edgeJitter * 0.5)
            * (1 - smoothstep(0.62, 0.86, ax.across - edgeJitter * 0.5));

        h = lerp(flank.h, gradeT * 0.92, inRamp) + cheek * 0.18;
        tNorm = lerp(flank.t, gradeT, inRamp);
        face = Math.max(flank.face * (1 - inRamp * 0.96), cheek * 0.85);
        lip = Math.max(flank.lip * (1 - inRamp), cheek * 0.45);
        rampMix = clamp(inRamp * (1 - cheek * 0.65), 0, 1);

        // Two distinct pairs of vehicle wheel tracks inside lanes (-0.5 and +0.5)
        let ruts = 0;
        for (const rc of [-0.68, -0.32, 0.32, 0.68]) {
            ruts += Math.exp(-(((ax.along - rc) / 0.068) ** 2));
        }
        rut = clamp(ruts * rampMix * smoothstep(0.06, 0.22, gradeT) * (1 - smoothstep(0.78, 0.94, gradeT)), 0, 1);

        const shoulderAlpha = Math.max(flank.rockAlpha * (1 - inRamp), cheek * 0.96);
        const rampAlpha = endMask * 0.94 * inRamp;
        alpha = clamp(Math.max(shoulderAlpha, rampAlpha), 0, 1);
        shAlpha = flank.shAlpha * (1 - inRamp * 0.88);
        alongCoord = ax.along;
        acrossCoord = ax.across;
        rockPin = pin;
        if (spec.side === "east") eastShade = 0.20 * (1 - inRamp);
    }

    const faceStrength = clamp(face * (1 - rampMix * 0.95), 0, 1);
    let gully = 0;
    let buttress = 0;
    if (isPit) {
        // Excavated quarry benches & irregular subtle bucket marks (no periodic barcode)
        const qCanon = ridgedFbm(canonButtress(alongCoord) * 1.3, acrossCoord * 1.1, 1234, 2);
        const qInt = ridgedFbm(alongCoord * 2.1 + cragCoarse * 0.7, tNorm * 1.9 + 0.8, seed + 317, 3);
        const qRib = lerp(qCanon, qInt, rockPin);
        const benchStep = Math.sin(tNorm * Math.PI * 2.4 + (qInt - 0.5) * 0.9);
        const benchShade = smoothstep(0.20, -0.45, benchStep) * 0.44;
        const subtleScoop = (1 - Math.abs(Math.sin(alongCoord * 4.2 + qInt * 2.6))) * 0.14 * rockPin;
        gully = clamp(smoothstep(0.56, 0.16, qRib) * 0.76 + benchShade + subtleScoop, 0, 1) * faceStrength;
        buttress = (qRib - 0.48) * 1.05 * faceStrength;
        h = Math.max(0, h + buttress * 0.14 - gully * 0.08);
    } else {
        // Broad sculptural C&C rock buttresses and natural gullies (canonical seed at sockets!)
        const ridgeCanon = ridgedFbm(canonButtress(alongCoord) * 1.4, acrossCoord * 1.15, 1234, 2);
        const ridgeInt = ridgedFbm(alongCoord * 2.5 + cragCoarse * 0.9, tNorm * 2.1 + 1.3, seed + 223, 3);
        const strataWave = Math.sin(tNorm * Math.PI * 3.2 + (ridgeInt - 0.5) * 1.3);
        const ledgeShade = smoothstep(0.15, -0.55, strataWave) * 0.36;
        const rib = lerp(ridgeCanon, ridgeInt, rockPin);
        // Gullies sit between broad rock ribs; ribs protrude toward the viewer
        gully = clamp(smoothstep(0.54, 0.14, rib) * 0.85 + ledgeShade, 0, 1) * faceStrength;
        buttress = (rib - 0.48) * 1.25 * faceStrength;
        h = Math.max(0, h + buttress * 0.18 - gully * 0.07);
    }

    const microBump = (fbm(u * 5.0, v * 5.0, seed + 401, 2) - 0.5) * (isPit ? 0.03 : 0.06) * rockPin * (1 - rampMix);
    h = clamp(h + microBump * (0.25 + 0.75 * faceStrength), 0, 1.15);

    return {
        h,
        t: tNorm,
        alpha: clamp(alpha, 0, 1),
        shAlpha: clamp(shAlpha, 0, 1),
        face: faceStrength,
        lip: clamp(lip, 0, 1),
        rampMix,
        rut,
        gully,
        buttress,
        eastShade,
        isAway
    };
}

function addTalusBoulders(THREE, parent, spec, pal, seed, isPit, depth, heightScale) {
    const rng = mulberry32(seed + 887);
    const count = isPit ? 6 : 8;
    const baseColor = isPit ? (depth === 2 ? pal.pitDeepFace : pal.pitFace) : pal.talus;
    const box = clipBoxForSpec(spec);

    for (let i = 0; i < count; i++) {
        let bx = 0;
        let bv = 0;
        let bh = 0;
        let ok = false;
        for (let attempt = 0; attempt < 24; attempt++) {
            const tu = (rng() - 0.5) * 3.4;
            const tv = (rng() - 0.5) * 3.4;
            // Keep boulders well inside socket clip bounds and tucked tight against the toe
            const px = 108 + tu * TILE_PX;
            const py = 108 + tv * TILE_PX;
            if (px < box.x0 + 8 || px > box.x1 - 8 || py < box.y0 + 8 || py > box.y1 - 8) continue;
            const s = evaluateScreenProfile(spec, tu, tv, seed, isPit);
            if (spec.side === "south" && !isPit && tv > 0.54) continue; // keep south face height <= 58 px
            if (((s.shAlpha > 0.34 && s.shAlpha < 0.72) || (s.alpha > 0.25 && s.t < 0.14)) && s.rampMix < 0.08) {
                bx = tu;
                bv = tv;
                bh = s.h * heightScale;
                ok = true;
                break;
            }
        }
        if (!ok) continue;
        const r = (isPit ? 0.036 : 0.044) + rng() * 0.044;
        const geo = new THREE.DodecahedronGeometry(r, 0);
        const pos = geo.attributes.position;
        for (let k = 0; k < pos.count; k++) {
            const vx = pos.getX(k);
            const vy = pos.getY(k);
            const vz = pos.getZ(k);
            const n = 0.74 + 0.44 * hash2(k + i * 7, Math.round(vx * 100), seed + 99);
            pos.setXYZ(k, vx * n * 1.18, vy * n * 0.54, vz * n);
        }
        geo.computeVertexNormals();
        const shade = 0.68 + rng() * 0.34;
        const c = scaleRgb(baseColor, shade);
        const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color().setRGB(srgbToLinear(c[0]), srgbToLinear(c[1]), srgbToLinear(c[2]), THREE.LinearSRGBColorSpace),
            roughness: 0.92,
            metalness: 0.03,
            flatShading: true
        });
        const mesh = new THREE.Mesh(geo, mat);
        const elev = bh + r * 0.18;
        const bz = bv / COS45;
        mesh.position.set(bx, elev, bz + elev);
        mesh.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
    }
}

export function buildCliffPieceFrame(THREE, { climate = "temperate", spec, version = 0, seed = 1000 }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    const isPit = Boolean(spec.isPit);
    const depth = spec.depth || 1;
    const vSeed = seed + version * 733;

    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const shadowGroup = new THREE.Group();

    const segs = 84;
    const screenSpan = PIECE_WORLD_SPAN * 0.98;
    const heightScale = spec.kind === "terrace" ? 0.56 : (isPit ? (depth === 2 ? 0.44 : 0.38) : (spec.side === "north" ? 0.25 : 0.50));

    const geo = new THREE.PlaneGeometry(screenSpan, screenSpan, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const maskColors = new Float32Array(pos.count * 3);
    const alphas = new Float32Array(pos.count);

    const shadowGeo = new THREE.PlaneGeometry(screenSpan, screenSpan, segs, segs);
    shadowGeo.rotateX(-Math.PI / 2);
    const shPos = shadowGeo.attributes.position;
    const shColors = new Float32Array(shPos.count * 3);
    const shVals = new Float32Array(shPos.count);

    for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i);
        const v = pos.getZ(i);
        const s = evaluateScreenProfile(spec, u, v, vSeed, isPit);
        const elev = s.h * heightScale;
        const zBase = v / COS45;
        pos.setXYZ(i, u, elev, zBase + elev);
        shPos.setXYZ(i, u, 0, zBase);
        alphas[i] = s.alpha;

        const micro = fbm(u * 9.0, v * 9.0, vSeed + 613, 2);
        // Pin micro grain & lighting variations gently near socket planes so seams blend invisibly
        const grain = 0.88 + 0.24 * lerp(0.5, micro, clamp(Math.abs(s.rampMix) > 0.2 ? 1 : 0.72, 0, 1));
        let rgb;
        if (isPit) {
            const rimCol = depth === 2 ? pal.pitDeepRim : pal.pitRim;
            const faceCol = depth === 2 ? pal.pitDeepFace : pal.pitFace;
            const grooveCol = depth === 2 ? pal.pitDeepGroove : pal.pitGroove;
            const dirtCol = depth === 2 ? scaleRgb(pal.rampDirt, 0.54) : scaleRgb(pal.rampDirt, 0.84);
            const rutCol = depth === 2 ? scaleRgb(pal.rampRut, 0.50) : scaleRgb(pal.rampRut, 0.80);

            const isFoot = 1 - smoothstep(0.04, 0.24, s.t);
            rgb = mixRgb(faceCol, rimCol, clamp(s.lip * 0.88, 0, 1));
            rgb = mixRgb(rgb, grooveCol, clamp(s.gully * 0.90 + isFoot * 0.38, 0, 1));
            const strataBand = lerp(0.90 + 0.16 * Math.sin(s.t * 14.0 + micro * 1.1), 1.0, s.rampMix);
            rgb = scaleRgb(rgb, strataBand * grain * (1 - s.eastShade * 0.55));
            const gravel = (fbm(u * 10.5, v * 10.5, vSeed + 911, 3) - 0.5) * 0.24;
            const pebbles = (noise2(u * 22.0, v * 22.0, vSeed + 977) - 0.5) * 0.10;
            rgb = mixRgb(rgb, scaleRgb(dirtCol, 1 + gravel + pebbles), s.rampMix * 0.92);
            rgb = mixRgb(rgb, rutCol, s.rut * 0.48);
        } else {
            const isFoot = 1 - smoothstep(0.04, 0.26, s.t);
            const strata = smoothstep(-0.35, 0.35, Math.sin(s.t * 11.5 + s.buttress * 1.6));

            let rock = mixRgb(pal.rockMid, pal.strataAlt, strata * 0.52);
            rock = mixRgb(rock, pal.rockLit, clamp((smoothstep(0.35, 0.85, s.t) * 0.42 + Math.max(0, s.buttress) * 0.65) * (1 - s.eastShade), 0, 1));
            rock = mixRgb(rock, pal.rockDark, clamp(s.gully * 0.84 + isFoot * 0.52 + s.eastShade * 0.46, 0, 1));
            const rimColor = s.isAway ? pal.northRim : pal.lipEdge;
            rgb = mixRgb(rock, rimColor, clamp(s.lip * (s.isAway ? 0.48 : 0.86), 0, 1));
            rgb = scaleRgb(rgb, grain);
            const gravel = (fbm(u * 10.5, v * 10.5, vSeed + 911, 3) - 0.5) * 0.24;
            const pebbles = (noise2(u * 22.0, v * 22.0, vSeed + 977) - 0.5) * 0.10;
            rgb = mixRgb(rgb, scaleRgb(pal.rampDirt, 1 + gravel + pebbles), s.rampMix * 0.92);
            rgb = mixRgb(rgb, pal.rampRut, s.rut * 0.48);
        }

        colors[i * 3] = srgbToLinear(rgb[0]);
        colors[i * 3 + 1] = srgbToLinear(rgb[1]);
        colors[i * 3 + 2] = srgbToLinear(rgb[2]);

        const m = smoothstep(0.06, 0.44, s.alpha);
        maskColors[i * 3] = m;
        maskColors[i * 3 + 1] = m;
        maskColors[i * 3 + 2] = m;

        const sh = clamp(s.shAlpha * (depth === 2 && isPit ? 1.0 : 0.84), 0, 1);
        shVals[i] = sh;
        shColors[i * 3] = sh;
        shColors[i * 3 + 1] = sh;
        shColors[i * 3 + 2] = sh;
    }

    const idx = geo.index;
    const kept = [];
    for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t);
        const b = idx.getX(t + 1);
        const c = idx.getX(t + 2);
        if (alphas[a] > 0.04 || alphas[b] > 0.04 || alphas[c] > 0.04) kept.push(a, b, c);
    }
    geo.setIndex(kept);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: isPit ? 0.88 : 0.86,
        metalness: 0.03,
        flatShading: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    colorGroup.add(mesh);

    const mGeo = geo.clone();
    mGeo.setAttribute("color", new THREE.BufferAttribute(maskColors, 3));
    maskGroup.add(new THREE.Mesh(mGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));

    const shIdx = shadowGeo.index;
    const shKept = [];
    for (let t = 0; t < shIdx.count; t += 3) {
        const a = shIdx.getX(t);
        const b = shIdx.getX(t + 1);
        const c = shIdx.getX(t + 2);
        if (shVals[a] > 0.02 || shVals[b] > 0.02 || shVals[c] > 0.02) shKept.push(a, b, c);
    }
    shadowGeo.setIndex(shKept);
    shadowGeo.setAttribute("color", new THREE.BufferAttribute(shColors, 3));
    shadowGroup.add(new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));

    const talusColorGroup = new THREE.Group();
    addTalusBoulders(THREE, talusColorGroup, spec, pal, vSeed, isPit, depth, heightScale);
    colorGroup.add(talusColorGroup);

    talusColorGroup.traverse((o) => {
        if (o.isMesh) {
            const tm = new THREE.Mesh(o.geometry.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
            tm.position.copy(o.position);
            tm.rotation.copy(o.rotation);
            tm.scale.copy(o.scale);
            maskGroup.add(tm);
        }
    });

    return { colorGroup, maskGroup, shadowGroup };
}

/** Canonical tile table (re-exported from `src/map/cliffPieceCatalog.js`). */
export function buildPieceTileTable(spec) {
    return buildCanonicalPieceTileTable(spec);
}
