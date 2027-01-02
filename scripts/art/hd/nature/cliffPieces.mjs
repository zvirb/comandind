/**
 * Deterministic Three.js WebGL 3D geometry builder for GV68 + GV115:
 *  - `n-cliff-pieces-<climate>`: multi-tile natural rock-face cliff pieces
 *    (straight 2-4 tile spans on all 4 sides, diagonals, outer/inner corners,
 *    tapered ends, gaps, boulder-shouldered ramps, and 2-step terraces), each
 *    with 3 seeded geological variations.
 *  - `n-pit-pieces-<climate>`: excavated quarry/pit-wall pieces at 2 depths
 *    (`d1` upper bench, `d2` darker deep cut) with vertical power-shovel tooth
 *    grooves, cut shoulders, loose spoil rubble, and graded haul ramps.
 *
 * GV115 updates (matching Tiberian Dawn S01-S38 design principles):
 *  - Zero baked turf band or opaque flat dirt apron: top fades cleanly to
 *    alpha 0 straight behind the bright stone lip; foot keeps only a soft
 *    translucent shadow and fallen talus stones fading to alpha 0.
 *  - Organic warped rock contours on all sides (no rectangle edges or
 *    rounded corners).
 *  - Full 45° oblique screen-lock compensation (`z' = z + elev`) so north-facing
 *    lips never self-occlude behind their crests and south faces measure a true
 *    1.0-1.25 tiles (48-60 px) tall.
 *  - Deterministic per-piece tile table generator (`buildPieceTileTable`) marking
 *    every covered tile's heightStep, blocked/free flag, ramp flag, and role.
 *
 * Strictly deterministic (zero Math.random). Never 2D-mirrored: every facing
 * and slant is built in 3D world space under the fixed upper-left sun.
 */

export const TILE_PX = 48;
export const PIECE_PX = 216; // 4.5 x 48 px tiles (holds 4-tile spans + fade margin)
export const PIECE_WORLD_SPAN = 4.5; // orthographic frustum width/height in tile units
export const CAM_LOOK_Y = 0.25;
export const COS45 = Math.SQRT1_2;
export const PX_PER_WORLD_X = PIECE_PX / PIECE_WORLD_SPAN; // 48
export const PX_PER_WORLD_Z = PX_PER_WORLD_X * COS45;      // 33.941125...

export const CLIFF_ANIM_SPECS = Object.freeze([
    // Straight spans (2, 3, 4 tiles) on all 4 sides
    { name: "south-2", kind: "straight", side: "south", len: 2 },
    { name: "south-3", kind: "straight", side: "south", len: 3 },
    { name: "south-4", kind: "straight", side: "south", len: 4 },
    { name: "west-2", kind: "straight", side: "west", len: 2 },
    { name: "west-3", kind: "straight", side: "west", len: 3 },
    { name: "west-4", kind: "straight", side: "west", len: 4 },
    { name: "east-2", kind: "straight", side: "east", len: 2 },
    { name: "east-3", kind: "straight", side: "east", len: 3 },
    { name: "east-4", kind: "straight", side: "east", len: 4 },
    { name: "north-2", kind: "straight", side: "north", len: 2 },
    { name: "north-3", kind: "straight", side: "north", len: 3 },
    { name: "north-4", kind: "straight", side: "north", len: 4 },
    // Slanted diagonal spans (both directions, both high/low sides)
    { name: "slant-se", kind: "slant", side: "se", len: 3.0 },
    { name: "slant-sw", kind: "slant", side: "sw", len: 3.0 },
    { name: "slant-ne", kind: "slant", side: "ne", len: 3.0 },
    { name: "slant-nw", kind: "slant", side: "nw", len: 3.0 },
    // Outer corners (convex plateau promontories)
    { name: "outer-nw", kind: "outer", corner: "nw" },
    { name: "outer-ne", kind: "outer", corner: "ne" },
    { name: "outer-sw", kind: "outer", corner: "sw" },
    { name: "outer-se", kind: "outer", corner: "se" },
    // Inner corners (concave plateau bays)
    { name: "inner-nw", kind: "inner", corner: "nw" },
    { name: "inner-ne", kind: "inner", corner: "ne" },
    { name: "inner-sw", kind: "inner", corner: "sw" },
    { name: "inner-se", kind: "inner", corner: "se" },
    // Tapered cliff ends
    { name: "end-west", kind: "end", dir: "west" },
    { name: "end-east", kind: "end", dir: "east" },
    { name: "end-north", kind: "end", dir: "north" },
    { name: "end-south", kind: "end", dir: "south" },
    // Pass gaps and graded ramps with flanking rock shoulders
    { name: "gap-ew", kind: "gap", axis: "ew" },
    { name: "gap-ns", kind: "gap", axis: "ns" },
    { name: "ramp-south", kind: "ramp", side: "south" },
    { name: "ramp-north", kind: "ramp", side: "north" },
    { name: "ramp-east", kind: "ramp", side: "east" },
    { name: "ramp-west", kind: "ramp", side: "west" },
    // Stackable 2-step terrace / multi-level ledge transitions
    { name: "terrace-south", kind: "terrace", side: "south" },
    { name: "terrace-west", kind: "terrace", side: "west" },
    { name: "terrace-east", kind: "terrace", side: "east" },
    { name: "terrace-north", kind: "terrace", side: "north" }
]);

const PIT_BASE_SPECS = [
    { name: "south-2", kind: "straight", side: "south", len: 2 },
    { name: "south-3", kind: "straight", side: "south", len: 3 },
    { name: "south-4", kind: "straight", side: "south", len: 4 },
    { name: "west-2", kind: "straight", side: "west", len: 2 },
    { name: "west-3", kind: "straight", side: "west", len: 3 },
    { name: "east-2", kind: "straight", side: "east", len: 2 },
    { name: "east-3", kind: "straight", side: "east", len: 3 },
    { name: "north-2", kind: "straight", side: "north", len: 2 },
    { name: "north-3", kind: "straight", side: "north", len: 3 },
    { name: "slant-se", kind: "slant", side: "se", len: 2.9 },
    { name: "slant-sw", kind: "slant", side: "sw", len: 2.9 },
    { name: "slant-ne", kind: "slant", side: "ne", len: 2.9 },
    { name: "slant-nw", kind: "slant", side: "nw", len: 2.9 },
    { name: "outer-nw", kind: "outer", corner: "nw" },
    { name: "outer-ne", kind: "outer", corner: "ne" },
    { name: "outer-sw", kind: "outer", corner: "sw" },
    { name: "outer-se", kind: "outer", corner: "se" },
    { name: "inner-nw", kind: "inner", corner: "nw" },
    { name: "inner-ne", kind: "inner", corner: "ne" },
    { name: "inner-sw", kind: "inner", corner: "sw" },
    { name: "inner-se", kind: "inner", corner: "se" },
    { name: "end-west", kind: "end", dir: "west" },
    { name: "end-east", kind: "end", dir: "east" },
    { name: "gap-ew", kind: "gap", axis: "ew" },
    { name: "ramp-south", kind: "ramp", side: "south" },
    { name: "ramp-north", kind: "ramp", side: "north" },
    { name: "ramp-east", kind: "ramp", side: "east" },
    { name: "ramp-west", kind: "ramp", side: "west" },
    { name: "terrace-south", kind: "terrace", side: "south" },
    { name: "terrace-west", kind: "terrace", side: "west" },
    { name: "terrace-east", kind: "terrace", side: "east" }
];

export const PIT_ANIM_SPECS = Object.freeze([
    ...PIT_BASE_SPECS.map((s) => ({ ...s, name: `d1-${s.name}`, depth: 1, isPit: true })),
    ...PIT_BASE_SPECS.map((s) => ({ ...s, name: `d2-${s.name}`, depth: 2, isPit: true }))
]);

// Pure geological rock/earth palettes (NO baked turf green/sand/snow slabs!)
const PALETTES = {
    temperate: {
        lipEdge: [0.66, 0.61, 0.50],
        rockLit: [0.58, 0.54, 0.46],
        rockMid: [0.45, 0.42, 0.36],
        rockDark: [0.24, 0.22, 0.19],
        strataAlt: [0.54, 0.48, 0.39],
        talus: [0.47, 0.44, 0.38],
        rampDirt: [0.50, 0.45, 0.37],
        rampRut: [0.29, 0.26, 0.21],
        pitRim: [0.60, 0.54, 0.44],
        pitFace: [0.49, 0.43, 0.35],
        pitGroove: [0.25, 0.22, 0.18],
        pitDeepRim: [0.37, 0.33, 0.28],
        pitDeepFace: [0.28, 0.25, 0.21],
        pitDeepGroove: [0.13, 0.12, 0.10]
    },
    desert: {
        lipEdge: [0.76, 0.64, 0.48],
        rockLit: [0.69, 0.54, 0.39],
        rockMid: [0.55, 0.40, 0.27],
        rockDark: [0.31, 0.21, 0.14],
        strataAlt: [0.64, 0.44, 0.29],
        talus: [0.58, 0.45, 0.32],
        rampDirt: [0.63, 0.51, 0.38],
        rampRut: [0.36, 0.26, 0.18],
        pitRim: [0.69, 0.55, 0.41],
        pitFace: [0.56, 0.42, 0.29],
        pitGroove: [0.29, 0.20, 0.13],
        pitDeepRim: [0.41, 0.32, 0.23],
        pitDeepFace: [0.32, 0.23, 0.16],
        pitDeepGroove: [0.14, 0.10, 0.07]
    },
    winter: {
        lipEdge: [0.65, 0.69, 0.73],
        rockLit: [0.54, 0.59, 0.64],
        rockMid: [0.40, 0.44, 0.50],
        rockDark: [0.20, 0.24, 0.29],
        strataAlt: [0.48, 0.53, 0.59],
        talus: [0.46, 0.50, 0.55],
        rampDirt: [0.49, 0.53, 0.58],
        rampRut: [0.25, 0.29, 0.34],
        pitRim: [0.58, 0.62, 0.66],
        pitFace: [0.45, 0.49, 0.54],
        pitGroove: [0.22, 0.26, 0.31],
        pitDeepRim: [0.35, 0.39, 0.43],
        pitDeepFace: [0.25, 0.29, 0.34],
        pitDeepGroove: [0.12, 0.15, 0.19]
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

/** Gentler bevel curve (lower peak slope than pure smoothstep so z' = z + elev never flips normals). */
function bevelCurve(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return lerp(t * t * (3 - 2 * t), t, 0.45);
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

function fbm(x, y, seed, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
        sum += amp * noise2(x * freq, y * freq, seed + o * 131);
        norm += amp;
        amp *= 0.5;
        freq *= 2.04;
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
 * Evaluate rock face height, rock alpha, shadow alpha, lip/face/ramp weights,
 * and crevice grooves at world (x, z).
 *
 * Notice:
 *  - Because the camera uses full 45° oblique screen-lock (`z' = z + elev`),
 *    screen Y depends directly on `z` (1 tile = 48 px = sqrt(2) ≈ 1.4142 world Z).
 *  - Natural south faces span ~1.58 world Z -> ~54 px (dead center of 48-60 px).
 *  - Natural north lips span ~0.78 world Z -> ~26 px (clearly >= 16 px = 1/3 tile).
 *  - NO opaque turf band above the lip; NO opaque flat dirt strip below the toe.
 *  - Every end is warped with multi-octave noise so zero rounded rectangle corners remain.
 */
function edgeProfileForSpec(spec, x, z, seed, isPit) {
    // Note: keep outer edge warp gentle on straight faces so south faces stay tightly in 48-60 px
    const warpCoarse = (fbm(x * 1.35 + 3.1, z * 1.35 - 1.7, seed, 3) - 0.5) * (isPit ? 0.11 : 0.18);
    const warpFine = (fbm(x * 3.6 + 0.7, z * 3.6 - 2.3, seed + 59, 2) - 0.5) * (isPit ? 0.05 : 0.08);
    const warp = warpCoarse + warpFine;

    const endNoise = (fbm(x * 2.1 - 1.4, z * 2.1 + 4.2, seed + 307, 3) - 0.5) * (isPit ? 0.24 : 0.38);
    const rimNoise = (fbm(x * 2.9 + 5.2, z * 2.9 - 3.1, seed + 443, 3) - 0.5) * (isPit ? 0.10 : 0.14);
    const toeNoise = (fbm(x * 3.2 - 2.6, z * 3.2 + 1.8, seed + 521, 3) - 0.5) * (isPit ? 0.12 : 0.16);

    // Rock-only wall cross section:
    //  d > 0 is high side (lip crest fades rapidly to alpha 0 into map ground)
    //  d < 0 is low side (rock toe fades rapidly to alpha 0 into translucent shadow)
    const wallMetrics = (signedDist, lowEdge, highEdge, lipFadeOut, toeFadeOut, shadowReach) => {
        const d = signedDist + warp;
        const t = bevelCurve(lowEdge, highEdge, d);
        const strata = isPit
            ? 0.025 * Math.sin(t * Math.PI * 3.0)
            : 0.042 * Math.sin(t * Math.PI * 4.5 + warpCoarse * 4.0);
        const h = clamp(t + strata * smoothstep(0.08, 0.90, t) * (1 - smoothstep(0.84, 0.99, t)), 0, 1);

        // Tight alpha wrapper strictly around the actual rock face + bright stone lip:
        // top fades straight to alpha 0 behind the lip (NO turf band!)
        const lipFade = 1 - smoothstep(highEdge - 0.04, highEdge + lipFadeOut, d + rimNoise * 0.6);
        // foot fades straight to alpha 0 right at the rock toe (NO opaque dirt strip!)
        const toeFade = smoothstep(lowEdge - toeFadeOut, lowEdge + 0.10, d + toeNoise * 0.6);
        const rockAlpha = lipFade * toeFade;

        // Soft translucent contact shadow extending past the rock toe onto the map's own ground
        const shCenter = smoothstep(lowEdge - shadowReach, lowEdge + 0.06, d + toeNoise * 0.55)
            * (1 - smoothstep(lowEdge + 0.04, lowEdge + 0.30, d));
        const face = smoothstep(0.04, 0.22, t) * (1 - smoothstep(0.78, 0.96, t));
        const lip = smoothstep(0.68, 0.88, t) * lipFade;
        return { h, t, rockAlpha, shadowAlpha: shCenter, face, lip, d };
    };

    const spanFade = (along, halfLen, soft = 0.34) => {
        const a = Math.abs(along) + endNoise * 0.55;
        return 1 - smoothstep(halfLen - soft, halfLen + 0.08, a);
    };

    const sideParams = (side) => {
        if (side === "south") {
            // Natural south face: ~1.50 world Z incl. fade => ~51-58 px (dead center of 48-60 px = 1.0-1.25 tiles)
            return {
                along: x,
                across: -z,
                lowEdge: isPit ? (spec.depth === 2 ? -0.58 : -0.50) : -0.65,
                highEdge: isPit ? (spec.depth === 2 ? 0.58 : 0.50) : 0.65,
                lipFadeOut: isPit ? 0.10 : 0.10,
                toeFadeOut: isPit ? 0.10 : 0.10,
                shadowReach: isPit ? 0.44 : 0.50,
                isNorth: false,
                isVertical: true
            };
        }
        if (side === "north") {
            // North-facing lip: ~0.74 world Z incl. fade => ~22-30 px (>= 16 px = 1/3 tile!)
            return {
                along: x,
                across: z,
                lowEdge: isPit ? (spec.depth === 2 ? -0.28 : -0.24) : -0.28,
                highEdge: isPit ? (spec.depth === 2 ? 0.28 : 0.24) : 0.28,
                lipFadeOut: isPit ? 0.09 : 0.09,
                toeFadeOut: isPit ? 0.09 : 0.09,
                shadowReach: isPit ? 0.36 : 0.42,
                isNorth: true,
                isVertical: true
            };
        }
        if (side === "west") {
            return {
                along: z,
                across: x,
                lowEdge: isPit ? -0.40 : -0.46,
                highEdge: isPit ? 0.36 : 0.42,
                lipFadeOut: isPit ? 0.10 : 0.10,
                toeFadeOut: isPit ? 0.10 : 0.10,
                shadowReach: isPit ? 0.36 : 0.42,
                isNorth: false,
                isVertical: false
            };
        }
        // east
        return {
            along: z,
            across: -x,
            lowEdge: isPit ? -0.40 : -0.46,
            highEdge: isPit ? 0.36 : 0.42,
            lipFadeOut: isPit ? 0.10 : 0.10,
            toeFadeOut: isPit ? 0.10 : 0.10,
            shadowReach: isPit ? 0.40 : 0.46,
            isNorth: false,
            isVertical: false
        };
    };

    let h = 0;
    let tNorm = 0;
    let face = 0;
    let lip = 0;
    let alpha = 0;
    let shadowAlpha = 0;
    let rampMix = 0;
    let rut = 0;
    let ridgeMask = 0;
    let isHorizAlong = spec.side === "south" || spec.side === "north" || spec.dir === "east" || spec.dir === "west" || spec.axis === "ew";

    if (spec.kind === "straight") {
        const p = sideParams(spec.side);
        const halfLen = spec.len === 4 ? 1.82 : spec.len === 3 ? 1.46 : 1.06;
        // Warp along coordinates slightly vertically so side edges are organic crags, not flat cuts
        const w = wallMetrics(p.across, p.lowEdge, p.highEdge, p.lipFadeOut, p.toeFadeOut, p.shadowReach);
        const sFade = spanFade(p.along, halfLen, 0.32);
        h = w.h;
        tNorm = w.t;
        face = w.face;
        lip = w.lip;
        alpha = w.rockAlpha * sFade;
        shadowAlpha = w.shadowAlpha * sFade;
        ridgeMask = alpha;
    } else if (spec.kind === "terrace") {
        const p = sideParams(spec.side);
        const halfLen = spec.side === "south" || spec.side === "north" ? 1.56 : 1.46;
        // Two stacked rocky escarpments bridged by a dark shadowed rock bench (no flat turf stripe gap!)
        const isSouthNorth = spec.side === "south" || spec.side === "north";
        const spanHalf = p.isNorth ? 0.30 : (isSouthNorth ? 0.48 : 0.38);
        const shift = p.isNorth ? 0.28 : (isSouthNorth ? 0.50 : 0.38);
        const lower = wallMetrics(p.across + shift, -spanHalf, spanHalf, 0.16, 0.10, 0.42);
        const upper = wallMetrics(p.across - shift, -spanHalf, spanHalf, 0.11, 0.16, 0.26);
        const bridge = smoothstep(-shift - spanHalf + 0.08, -shift + spanHalf * 0.4, p.across)
            * (1 - smoothstep(shift - spanHalf * 0.4, shift + spanHalf - 0.08, p.across));
        const sFade = spanFade(p.along, halfLen, 0.32);

        h = 0.48 * lower.h + 0.54 * upper.h;
        tNorm = Math.max(lower.t * 0.52, upper.t);
        face = Math.max(lower.face, upper.face, bridge * 0.45);
        lip = Math.max(lower.lip * 0.55, upper.lip);
        alpha = Math.max(lower.rockAlpha, upper.rockAlpha, bridge * 0.96) * sFade;
        shadowAlpha = Math.max(lower.shadowAlpha, upper.shadowAlpha * 0.55) * sFade;
        ridgeMask = alpha;
    } else if (spec.kind === "slant") {
        const s = Math.SQRT1_2;
        let along;
        let across;
        const southFacing = spec.side === "se" || spec.side === "sw";
        if (spec.side === "se") {
            along = (x - z * 0.74) * s;
            across = (-x - z * 0.74) * s;
        } else if (spec.side === "sw") {
            along = (x + z * 0.74) * s;
            across = (x - z * 0.74) * s;
        } else if (spec.side === "ne") {
            along = (x + z * 0.74) * s;
            across = (-x + z * 0.74) * s;
        } else {
            along = (x - z * 0.74) * s;
            across = (x + z * 0.74) * s;
        }
        const halfLen = (spec.len || 3.0) * 0.44;
        const lo = southFacing ? (isPit ? -0.58 : -0.66) : (isPit ? -0.34 : -0.40);
        const hi = southFacing ? (isPit ? 0.50 : 0.62) : (isPit ? 0.32 : 0.38);
        const w = wallMetrics(across, lo, hi, 0.15, 0.14, 0.48);
        const sFade = spanFade(along, halfLen, 0.34);
        h = w.h;
        tNorm = w.t;
        face = w.face;
        lip = w.lip;
        alpha = w.rockAlpha * sFade;
        shadowAlpha = w.shadowAlpha * sFade;
        ridgeMask = alpha;
    } else if (spec.kind === "outer") {
        // Convex plateau corner jutting toward `corner` — lip + face ONLY, hollow interior fades to alpha 0!
        const cx = spec.corner.includes("e") ? 1 : -1;
        const cz = spec.corner.includes("s") ? 1 : -1;
        const sx = x * cx;
        const sz = (z * 0.76) * cz;
        const dx = sx - 0.34;
        const dz = sz - 0.34;
        const qx = Math.max(dx + 0.18, 0);
        const qz = Math.max(dz + 0.18, 0);
        const outside = Math.hypot(qx, qz) + Math.min(Math.max(dx + 0.18, dz + 0.18), 0) - 0.18;
        const isSouthCorner = cz > 0;
        const lo = isSouthCorner ? (isPit ? -0.56 : -0.64) : (isPit ? -0.38 : -0.44);
        const hi = isSouthCorner ? (isPit ? 0.46 : 0.54) : (isPit ? 0.36 : 0.42);
        const w = wallMetrics(-outside, lo, hi, 0.16, 0.14, 0.46);
        const envX = spanFade(x + cx * 0.08, 1.56, 0.36);
        const envZ = spanFade(z + cz * 0.10, 1.88, 0.40);
        h = w.h;
        tNorm = w.t;
        face = w.face;
        lip = w.lip;
        alpha = w.rockAlpha * envX * envZ;
        shadowAlpha = w.shadowAlpha * envX * envZ;
        ridgeMask = alpha;
    } else if (spec.kind === "inner") {
        // Concave bay cut into plateau opening toward `corner` — lip + face ONLY!
        const cx = spec.corner.includes("e") ? 1 : -1;
        const cz = spec.corner.includes("s") ? 1 : -1;
        const sx = x * cx;
        const sz = (z * 0.76) * cz;
        const dx = sx - 0.06;
        const dz = sz - 0.06;
        const qx = Math.max(-dx + 0.24, 0);
        const qz = Math.max(-dz + 0.24, 0);
        const lowDist = Math.hypot(qx, qz) + Math.min(Math.max(-dx + 0.24, -dz + 0.24), 0) - 0.24;
        const signed = -lowDist; // > 0 on high plateau, < 0 inside bay
        const w = wallMetrics(-signed + 0.08, isPit ? -0.52 : -0.60, isPit ? 0.42 : 0.50, 0.16, 0.14, 0.44);
        const envX = spanFade(x, 1.58, 0.38);
        const envZ = spanFade(z, 1.88, 0.42);
        h = w.h;
        tNorm = w.t;
        face = w.face;
        lip = w.lip;
        alpha = w.rockAlpha * envX * envZ;
        shadowAlpha = w.shadowAlpha * envX * envZ;
        ridgeMask = alpha;
    } else if (spec.kind === "end") {
        const rot = spec.dir === "east" ? { along: x, across: -z, south: true }
            : spec.dir === "west" ? { along: -x, across: -z, south: true }
                : spec.dir === "south" ? { along: z * 0.76, across: x, south: false }
                    : { along: -z * 0.76, across: x, south: false };
        const lo = rot.south ? (isPit ? -0.66 : -0.74) : (isPit ? -0.44 : -0.50);
        const hi = rot.south ? (isPit ? 0.56 : 0.68) : (isPit ? 0.38 : 0.44);
        const baseWall = wallMetrics(rot.across, lo, hi, 0.15, 0.14, 0.46);
        const noseTaper = smoothstep(0.95, -0.35, rot.along + endNoise * 0.35);
        const noseDrop = smoothstep(1.02, 0.08, rot.along + warp * 0.45);
        const lenFade = smoothstep(-1.58, -1.16, rot.along + endNoise * 0.3) * (1 - smoothstep(0.76, 1.18, rot.along + endNoise * 0.35));

        h = baseWall.h * (0.20 + 0.80 * noseDrop) * (0.14 + 0.86 * noseTaper);
        tNorm = baseWall.t * noseDrop;
        face = Math.max(baseWall.face * noseDrop, smoothstep(0.05, 0.28, noseDrop) * (1 - smoothstep(0.76, 0.96, noseDrop)) * smoothstep(0.15, 0.45, baseWall.h));
        lip = baseWall.lip * noseTaper;
        alpha = baseWall.rockAlpha * lenFade;
        shadowAlpha = baseWall.shadowAlpha * lenFade;
        ridgeMask = alpha;
    } else if (spec.kind === "gap") {
        // Two rock cliff shoulders with a completely open center pass (alpha 0 through the middle!)
        const isEW = spec.axis === "ew";
        const along = isEW ? x : z * 0.76;
        const across = isEW ? -z : x;
        const lo = isEW ? (isPit ? -0.68 : -0.78) : (isPit ? -0.44 : -0.52);
        const hi = isEW ? (isPit ? 0.58 : 0.72) : (isPit ? 0.38 : 0.46);
        const w = wallMetrics(across, lo, hi, 0.15, 0.14, 0.48);
        const passEdge = Math.abs(along) + endNoise * 0.28;
        const shoulder = smoothstep(0.50, 1.02, passEdge);
        const outerFade = spanFade(along, 1.82, 0.30);

        h = w.h * shoulder;
        tNorm = w.t * shoulder;
        face = w.face * shoulder + smoothstep(0.08, 0.34, shoulder) * (1 - smoothstep(0.72, 0.94, shoulder)) * w.h * 0.75;
        lip = w.lip * shoulder;
        // Center gap fades cleanly to alpha 0 so the map's own ground shows straight through!
        const rockShoulderFade = smoothstep(0.46, 0.88, passEdge);
        alpha = w.rockAlpha * rockShoulderFade * outerFade;
        shadowAlpha = w.shadowAlpha * smoothstep(0.32, 0.78, passEdge) * outerFade;
        ridgeMask = alpha;
    } else if (spec.kind === "ramp") {
        const p = sideParams(spec.side);
        const flank = wallMetrics(p.across, p.lowEdge, p.highEdge, p.lipFadeOut, p.toeFadeOut, p.shadowReach);
        const laneHalf = 0.64;
        const inRamp = 1 - smoothstep(laneHalf - 0.12, laneHalf + 0.24, Math.abs(p.along) + endNoise * 0.18);
        const gradeT = smoothstep(p.lowEdge + 0.04, p.highEdge - 0.04, p.across);
        const outerFade = spanFade(p.along, 1.82, 0.30);

        // Ramp track smoothly blends in from map ground at BOTH top and bottom ends
        const rampEndFade = smoothstep(p.lowEdge - 0.10, p.lowEdge + 0.28, p.across + toeNoise * 0.2)
            * (1 - smoothstep(p.highEdge - 0.26, p.highEdge + 0.10, p.across + rimNoise * 0.2));

        h = lerp(flank.h, gradeT * 0.92, inRamp);
        tNorm = lerp(flank.t, gradeT, inRamp);
        face = flank.face * (1 - inRamp * 0.96);
        lip = flank.lip * (1 - inRamp);
        rampMix = inRamp;

        // Clean continuous twin wheel ruts running the full length of the graded ramp lane
        const r1 = Math.exp(-(((p.along + 0.24) / 0.088) ** 2));
        const r2 = Math.exp(-(((p.along - 0.24) / 0.088) ** 2));
        rut = clamp((r1 + r2) * inRamp * smoothstep(0.0, 0.12, gradeT) * (1 - smoothstep(0.88, 1.0, gradeT)), 0, 1);

        // Flanking shoulders keep tight rock-only alpha; ramp lane fades cleanly at both ends
        const shoulderAlpha = flank.rockAlpha * (1 - inRamp);
        const rampAlpha = rampEndFade * 0.86 * inRamp;
        alpha = clamp(shoulderAlpha + rampAlpha, 0, 1) * outerFade;
        shadowAlpha = flank.shadowAlpha * (1 - inRamp * 0.85) * outerFade;
        ridgeMask = alpha * (1 - inRamp);
    }

    // Carved vertical fissures / power-shovel bucket tooth marks (suppressed cleanly inside ramp lanes!)
    const faceStrength = clamp(face * (1 - rampMix * 0.96), 0, 1);
    let groove = 0;
    if (isPit) {
        const coord = isHorizAlong ? x : z;
        const bucketSpan = Math.pow(Math.abs(Math.sin(coord * 5.8 + seed * 0.3)), 0.70);
        const toothWave = Math.pow(Math.abs(Math.sin(coord * 17.5 + 0.3 * warpCoarse)), 0.56);
        groove = clamp((1 - bucketSpan) * 0.65 + (1 - toothWave) * 0.55, 0, 1) * faceStrength;
        h = Math.max(0, h - groove * 0.08);
    } else {
        const alongCoord = isHorizAlong ? x : z;
        const pillar = (fbm(alongCoord * 3.1, seed * 0.17, seed + 173, 2) - 0.5) * 0.20;
        const crackN = fbm(x * 4.9 + z * 1.1, z * 4.9 - x * 1.1, seed + 221, 3);
        const fissure = smoothstep(0.30, 0.09, Math.abs(crackN - 0.5));
        groove = clamp(fissure * 0.90 + Math.max(0, -pillar * 2.5), 0, 1) * faceStrength;
        h = Math.max(0, h + pillar * faceStrength * 0.22 - fissure * faceStrength * 0.075);
    }

    // Rugged outcrop relief along rock faces only (never bumps flat ramp lanes)
    const rockBump = (fbm(x * 3.9, z * 3.9, seed + 401, 3) - 0.5) * (isPit ? 0.045 : 0.12) * ridgeMask;
    h = clamp(h + rockBump * (0.25 + 0.75 * faceStrength), 0, 1.15);

    return { h, t: tNorm, alpha: clamp(alpha, 0, 1), shadowAlpha: clamp(shadowAlpha, 0, 1), face: faceStrength, lip: clamp(lip, 0, 1), rampMix, rut, groove };
}

function addTalusBoulders(THREE, parent, spec, pal, seed, isPit, depth, heightScale) {
    const rng = mulberry32(seed + 887);
    const count = isPit ? 9 : 12;
    const baseColor = isPit ? (depth === 2 ? pal.pitDeepFace : pal.pitFace) : pal.talus;

    for (let i = 0; i < count; i++) {
        let bx = 0;
        let bz = 0;
        let bh = 0;
        let ok = false;
        for (let attempt = 0; attempt < 24; attempt++) {
            const tx = (rng() - 0.5) * 3.4;
            const tz = (rng() - 0.5) * 3.4;
            const s = edgeProfileForSpec(spec, tx, tz, seed, isPit);
            // Place stones right along the foot toe & near shadow, clear of open ramps/gaps
            if (((s.shadowAlpha > 0.30 && s.shadowAlpha < 0.85) || (s.alpha > 0.18 && s.t < 0.18)) && s.rampMix < 0.15) {
                bx = tx;
                bz = tz;
                bh = s.h * heightScale;
                ok = true;
                break;
            }
        }
        if (!ok) continue;
        const r = (isPit ? 0.048 : 0.062) + rng() * 0.072;
        const geo = new THREE.DodecahedronGeometry(r, 0);
        const pos = geo.attributes.position;
        for (let k = 0; k < pos.count; k++) {
            const vx = pos.getX(k);
            const vy = pos.getY(k);
            const vz = pos.getZ(k);
            const n = 0.72 + 0.46 * hash2(k + i * 7, Math.round(vx * 100), seed + 99);
            pos.setXYZ(k, vx * n * 1.18, vy * n * 0.62, vz * n);
        }
        geo.computeVertexNormals();
        const shade = 0.76 + rng() * 0.32;
        const c = scaleRgb(baseColor, shade);
        const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color().setRGB(srgbToLinear(c[0]), srgbToLinear(c[1]), srgbToLinear(c[2]), THREE.LinearSRGBColorSpace),
            roughness: 0.92,
            metalness: 0.03,
            flatShading: true
        });
        const mesh = new THREE.Mesh(geo, mat);
        // Match full 45° oblique screen-lock compensation (z' = z + elev)
        const elev = bh + r * 0.22;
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

    const segs = 56;
    const spanX = PIECE_WORLD_SPAN * 0.92;
    const spanZ = PIECE_WORLD_SPAN * 1.24; // taller in Z to cover 45° foreshortening cleanly
    const heightScale = spec.kind === "terrace" ? 0.50 : (isPit ? (depth === 2 ? 0.48 : 0.40) : (spec.side === "north" ? 0.26 : 0.50));

    const geo = new THREE.PlaneGeometry(spanX, spanZ, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const maskColors = new Float32Array(pos.count * 3);
    const alphas = new Float32Array(pos.count);

    const shadowGeo = new THREE.PlaneGeometry(spanX, spanZ, segs, segs);
    shadowGeo.rotateX(-Math.PI / 2);
    const shPos = shadowGeo.attributes.position;
    const shColors = new Float32Array(shPos.count * 3);
    const shVals = new Float32Array(shPos.count);

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const s = edgeProfileForSpec(spec, x, z, vSeed, isPit);
        const elev = s.h * heightScale;
        // Full 45° oblique screen-lock compensation: screen Y depends strictly on z,
        // so north-facing lips NEVER self-occlude and south faces measure exact target pixels!
        pos.setY(i, elev);
        pos.setZ(i, z + elev);
        alphas[i] = s.alpha;

        const micro = fbm(x * 7.8, z * 7.8, vSeed + 613, 2);
        let rgb;
        if (isPit) {
            const rimCol = depth === 2 ? pal.pitDeepRim : pal.pitRim;
            const faceCol = depth === 2 ? pal.pitDeepFace : pal.pitFace;
            const grooveCol = depth === 2 ? pal.pitDeepGroove : pal.pitGroove;
            const dirtCol = depth === 2 ? scaleRgb(pal.rampDirt, 0.54) : scaleRgb(pal.rampDirt, 0.84);
            const rutCol = depth === 2 ? scaleRgb(pal.rampRut, 0.50) : scaleRgb(pal.rampRut, 0.80);

            const isFoot = 1 - smoothstep(0.04, 0.24, s.t);
            rgb = mixRgb(faceCol, rimCol, clamp(s.lip * 0.92, 0, 1));
            rgb = mixRgb(rgb, grooveCol, clamp(s.groove * 0.92 + isFoot * 0.34, 0, 1));
            // Suppress soil banding stripes inside ramp lanes for clean wheel tracks
            const strataBand = lerp(0.92 + 0.14 * Math.sin(s.t * 18.0 + micro * 1.4), 1.0, s.rampMix);
            rgb = scaleRgb(rgb, strataBand * (0.91 + 0.18 * micro));
            rgb = mixRgb(rgb, dirtCol, s.rampMix * 0.92);
            rgb = mixRgb(rgb, rutCol, s.rut * 0.78);
        } else {
            const isFoot = 1 - smoothstep(0.04, 0.26, s.t);
            const bandMix = 0.5 + 0.5 * Math.sin(s.t * 15.0 + micro * 1.6);

            // Pure rock cliff face + bright sunlit stone lip (ZERO turf band!)
            let rock = mixRgb(pal.rockMid, pal.strataAlt, bandMix * 0.52);
            rock = mixRgb(rock, pal.rockLit, smoothstep(0.38, 0.82, s.t) * 0.52);
            rock = mixRgb(rock, pal.rockDark, clamp(s.groove * 0.86 + isFoot * 0.50, 0, 1));
            rgb = mixRgb(rock, pal.lipEdge, clamp(s.lip * 0.95, 0, 1));
            rgb = scaleRgb(rgb, 0.90 + 0.20 * micro);
            rgb = mixRgb(rgb, pal.rampDirt, s.rampMix * 0.90);
            rgb = mixRgb(rgb, pal.rampRut, s.rut * 0.76);
        }

        colors[i * 3] = srgbToLinear(rgb[0]);
        colors[i * 3 + 1] = srgbToLinear(rgb[1]);
        colors[i * 3 + 2] = srgbToLinear(rgb[2]);

        // Smooth edge feathering strictly eliminating hard rectangular halos
        const m = smoothstep(0.08, 0.58, s.alpha);
        maskColors[i * 3] = m;
        maskColors[i * 3 + 1] = m;
        maskColors[i * 3 + 2] = m;

        // Ground-plane soft translucent contact shadow intensity (0..1)
        const sh = clamp(s.shadowAlpha * (depth === 2 && isPit ? 1.0 : 0.88), 0, 1);
        shVals[i] = sh;
        shColors[i * 3] = sh;
        shColors[i * 3 + 1] = sh;
        shColors[i * 3 + 2] = sh;
    }

    // Drop triangles strictly outside the feathered contour
    const idx = geo.index;
    const kept = [];
    for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t);
        const b = idx.getX(t + 1);
        const c = idx.getX(t + 2);
        if (alphas[a] > 0.05 || alphas[b] > 0.05 || alphas[c] > 0.05) {
            kept.push(a, b, c);
        }
    }
    geo.setIndex(kept);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: isPit ? 0.88 : 0.84,
        metalness: 0.04,
        flatShading: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    colorGroup.add(mesh);

    // Separate flat unlit mask mesh for crisp rock alpha feathering
    const mGeo = geo.clone();
    mGeo.setAttribute("color", new THREE.BufferAttribute(maskColors, 3));
    const mMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const mMesh = new THREE.Mesh(mGeo, mMat);
    maskGroup.add(mMesh);

    // Unlit ground-plane shadow intensity mesh (combined as translucent dark shadow in compositor)
    const shIdx = shadowGeo.index;
    const shKept = [];
    for (let t = 0; t < shIdx.count; t += 3) {
        const a = shIdx.getX(t);
        const b = shIdx.getX(t + 1);
        const c = shIdx.getX(t + 2);
        if (shVals[a] > 0.02 || shVals[b] > 0.02 || shVals[c] > 0.02) {
            shKept.push(a, b, c);
        }
    }
    shadowGeo.setIndex(shKept);
    shadowGeo.setAttribute("color", new THREE.BufferAttribute(shColors, 3));
    const shMesh = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    shadowGroup.add(shMesh);

    // Scattered 3D fallen talus stones / spoil rubble on the rock foot & shadow zone
    const talusColorGroup = new THREE.Group();
    addTalusBoulders(THREE, talusColorGroup, spec, pal, vSeed, isPit, depth, heightScale);
    colorGroup.add(talusColorGroup);

    // Mirror talus silhouettes into mask so boulders stay solid and crisp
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

/**
 * Determine semantic role, height step, blocked flag, and ramp flag for a tile
 * (tx, ty) covered by a cliff or pit piece.
 *
 * Tile (tx, ty) is relative to the frame anchor (108, 108) with TILE_PX = 48:
 *   x in [108 + tx*48, 108 + (tx+1)*48)
 *   y in [108 + ty*48, 108 + (ty+1)*48)
 *
 * As in the original Tiberian Dawn S01-S38 templates:
 *   - Face row, lip row, corners, and flanking shoulders block (`blocked: true`).
 *   - ONLY ramp lane tiles and gap pass tiles are free (`blocked: false`).
 */
export function classifyTileForSpec(spec, tx, ty) {
    const isPit = Boolean(spec.isPit);
    const depth = spec.depth || 1;
    // Center of tile (tx, ty) in world coordinates (accounting for lookAt Y=0.25)
    const cx = tx + 0.5;
    const cz = ((ty + 0.5) * 1.0 - CAM_LOOK_Y * COS45) / COS45;

    const baseHigh = isPit ? (depth === 2 ? -1 : 0) : (spec.kind === "terrace" ? 2 : 1);
    const baseLow = isPit ? (depth === 2 ? -2 : -1) : 0;

    if (spec.kind === "gap") {
        const isEW = spec.axis === "ew";
        const along = isEW ? cx : cz * COS45;
        const inGap = Math.abs(along) <= 0.65;
        if (inGap) {
            return { tx, ty, heightStep: baseLow, blocked: false, ramp: false, role: "gap" };
        }
        return { tx, ty, heightStep: baseHigh, blocked: true, ramp: false, role: "shoulder" };
    }

    if (spec.kind === "ramp") {
        const isSN = spec.side === "south" || spec.side === "north";
        const along = isSN ? cx : cz * COS45;
        const across = spec.side === "south" ? -cz
            : spec.side === "north" ? cz
                : spec.side === "west" ? cx : -cx;
        const inLane = Math.abs(along) <= 0.65;
        if (inLane) {
            const step = across > 0 ? baseHigh : baseLow;
            return { tx, ty, heightStep: step, blocked: false, ramp: true, role: "ramp" };
        }
        return { tx, ty, heightStep: across > 0 ? baseHigh : baseLow, blocked: true, ramp: false, role: "shoulder" };
    }

    const sample = edgeProfileForSpec(spec, cx, cz, 12000, isPit);
    if (spec.kind === "terrace") {
        const step = sample.t >= 0.72 ? baseHigh : sample.t >= 0.28 ? (isPit ? baseLow + 1 : 1) : baseLow;
        const role = sample.t >= 0.72 ? "lip" : sample.t >= 0.28 ? "bench" : "face";
        return { tx, ty, heightStep: step, blocked: true, ramp: false, role };
    }

    const isLip = sample.t >= 0.50 || sample.lip > 0.35;
    return {
        tx,
        ty,
        heightStep: isLip ? baseHigh : baseLow,
        blocked: true,
        ramp: false,
        role: isLip ? "lip" : "face"
    };
}

/**
 * Build a complete tile table entry for `spec` from the union of tiles covered
 * by solid rock pixels across rendered versions (plus explicit free pass tiles
 * for ramps and gaps so pathfinding knows the opening!).
 */
export function buildPieceTileTable(spec, rockTileSet) {
    const tiles = [];
    const seen = new Set();

    const add = (tx, ty) => {
        const key = `${tx},${ty}`;
        if (seen.has(key)) return;
        seen.add(key);
        tiles.push(classifyTileForSpec(spec, tx, ty));
    };

    for (const key of rockTileSet) {
        const [tx, ty] = key.split(",").map(Number);
        add(tx, ty);
    }

    // Explicitly include free ramp/gap pass tiles even if center gap is 100% transparent!
    if (spec.kind === "gap") {
        if (spec.axis === "ew") {
            add(-1, 0);
            add(0, 0);
        } else {
            add(0, -1);
            add(0, 0);
        }
    } else if (spec.kind === "ramp") {
        if (spec.side === "south" || spec.side === "north") {
            add(-1, -1);
            add(0, -1);
            add(-1, 0);
            add(0, 0);
        } else {
            add(-1, -1);
            add(0, -1);
            add(-1, 0);
            add(0, 0);
        }
    }

    tiles.sort((a, b) => (a.ty - b.ty) || (a.tx - b.tx));

    const blockedCount = tiles.filter((t) => t.blocked).length;
    const freeCount = tiles.length - blockedCount;
    const minTx = tiles.length ? Math.min(...tiles.map((t) => t.tx)) : 0;
    const maxTx = tiles.length ? Math.max(...tiles.map((t) => t.tx)) : 0;
    const minTy = tiles.length ? Math.min(...tiles.map((t) => t.ty)) : 0;
    const maxTy = tiles.length ? Math.max(...tiles.map((t) => t.ty)) : 0;

    return {
        kind: spec.kind,
        side: spec.side || spec.corner || spec.dir || spec.axis || null,
        depth: spec.isPit ? (spec.depth || 1) : 0,
        bounds: { minTx, maxTx, minTy, maxTy, width: maxTx - minTx + 1, height: maxTy - minTy + 1 },
        blockedCount,
        freeCount,
        tiles
    };
}
