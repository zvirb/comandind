/**
 * Deterministic Three.js WebGL 3D geometry builder for GV68:
 *  - `n-cliff-pieces-<climate>`: multi-tile natural rock-face cliff pieces
 *    (straight 2-4 tile spans on all 4 sides, diagonals, outer/inner corners,
 *    tapered ends, gaps, boulder-shouldered ramps, and 2-step terraces), each
 *    with 3 seeded geological variations.
 *  - `n-pit-pieces-<climate>`: excavated quarry/pit-wall pieces at 2 depths
 *    (`d1` upper bench, `d2` darker deep cut) with vertical power-shovel tooth
 *    grooves, cut shoulders, loose spoil rubble, and graded haul ramps.
 *
 * Strictly deterministic (zero Math.random). Never 2D-mirrored: every facing
 * and slant is built in 3D world space under the fixed upper-left sun (-10,14,-8).
 */

export const TILE_PX = 48;
export const PIECE_PX = 216; // 4.5 x 48 px tiles (holds 4-tile spans + lip + shadow margin)
export const PIECE_WORLD_SPAN = 4.5; // orthographic frustum width/height in tile units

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
    { name: "slant-se", kind: "slant", side: "se", len: 3.1 },
    { name: "slant-sw", kind: "slant", side: "sw", len: 3.1 },
    { name: "slant-ne", kind: "slant", side: "ne", len: 3.1 },
    { name: "slant-nw", kind: "slant", side: "nw", len: 3.1 },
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
    { name: "slant-se", kind: "slant", side: "se", len: 3.0 },
    { name: "slant-sw", kind: "slant", side: "sw", len: 3.0 },
    { name: "slant-ne", kind: "slant", side: "ne", len: 3.0 },
    { name: "slant-nw", kind: "slant", side: "nw", len: 3.0 },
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

const PALETTES = {
    temperate: {
        turfTop: [0.45, 0.52, 0.35],
        turfLit: [0.60, 0.64, 0.45],
        lipEdge: [0.68, 0.64, 0.54],
        rockLit: [0.62, 0.58, 0.50],
        rockMid: [0.47, 0.44, 0.38],
        rockDark: [0.27, 0.25, 0.22],
        strataAlt: [0.56, 0.50, 0.42],
        talus: [0.49, 0.46, 0.39],
        rampDirt: [0.53, 0.48, 0.39],
        rampRut: [0.33, 0.29, 0.24],
        pitRim: [0.54, 0.49, 0.41],
        pitFace: [0.49, 0.44, 0.37],
        pitGroove: [0.28, 0.25, 0.21],
        pitDeepRim: [0.35, 0.32, 0.28],
        pitDeepFace: [0.30, 0.27, 0.24],
        pitDeepGroove: [0.15, 0.14, 0.12]
    },
    desert: {
        turfTop: [0.70, 0.60, 0.45],
        turfLit: [0.80, 0.71, 0.55],
        lipEdge: [0.83, 0.72, 0.56],
        rockLit: [0.74, 0.58, 0.42],
        rockMid: [0.58, 0.43, 0.30],
        rockDark: [0.34, 0.24, 0.16],
        strataAlt: [0.68, 0.47, 0.31],
        talus: [0.62, 0.49, 0.36],
        rampDirt: [0.66, 0.55, 0.41],
        rampRut: [0.40, 0.30, 0.21],
        pitRim: [0.66, 0.53, 0.39],
        pitFace: [0.58, 0.43, 0.31],
        pitGroove: [0.33, 0.23, 0.15],
        pitDeepRim: [0.42, 0.33, 0.24],
        pitDeepFace: [0.35, 0.26, 0.19],
        pitDeepGroove: [0.18, 0.13, 0.09]
    },
    winter: {
        turfTop: [0.60, 0.64, 0.68], // stays under 68% lightness per DS15
        turfLit: [0.66, 0.70, 0.74],
        lipEdge: [0.68, 0.72, 0.76],
        rockLit: [0.56, 0.61, 0.66],
        rockMid: [0.42, 0.46, 0.52],
        rockDark: [0.22, 0.26, 0.31],
        strataAlt: [0.50, 0.55, 0.60],
        talus: [0.48, 0.52, 0.57],
        rampDirt: [0.51, 0.55, 0.60],
        rampRut: [0.28, 0.32, 0.37],
        pitRim: [0.56, 0.60, 0.64],
        pitFace: [0.46, 0.50, 0.55],
        pitGroove: [0.24, 0.28, 0.33],
        pitDeepRim: [0.36, 0.40, 0.44],
        pitDeepFace: [0.28, 0.32, 0.37],
        pitDeepGroove: [0.14, 0.17, 0.21]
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

function edgeProfileForSpec(spec, x, z, seed, isPit) {
    // Returns { h: [0..1+], alpha: [0..1], faceFactor: [0..1], isRamp: [0..1], rut: [0..1], isTerraceLedge: [0..1] }
    const warp = (fbm(x * 1.45 + 3.1, z * 1.45 - 1.7, seed, 3) - 0.5) * (isPit ? 0.12 : 0.24);
    const fineWarp = (fbm(x * 3.8, z * 3.8, seed + 59, 2) - 0.5) * (isPit ? 0.05 : 0.09);

    const wallShape = (signedDist, wallWidth = isPit ? 0.52 : 0.66) => {
        // signedDist > 0 is high side, < 0 is low side
        const d = signedDist + warp + fineWarp;
        const t = smoothstep(-wallWidth * 0.58, wallWidth * 0.38, d);
        // Subtle stratified ledges along slope
        const strata = isPit
            ? 0.03 * Math.sin(t * Math.PI * 3.0)
            : 0.055 * Math.sin(t * Math.PI * 5.0 + warp * 4.5);
        const h = clamp(t + strata * smoothstep(0.06, 0.94, t) * (1 - smoothstep(0.86, 0.99, t)), 0, 1);
        const face = smoothstep(0.05, 0.25, t) * (1 - smoothstep(0.76, 0.95, t));
        return { h, face, d };
    };

    const spanAlpha = (along, halfLen, soft = 0.28) => 1 - smoothstep(halfLen - soft, halfLen + 0.04, Math.abs(along));
    const bandAlpha = (across, backExtent = 0.92, frontExtent = 0.88) => {
        const backFade = smoothstep(-frontExtent - 0.1, -frontExtent + 0.22, across);
        const frontFade = 1 - smoothstep(backExtent - 0.36, backExtent + 0.02, across);
        return backFade * frontFade;
    };

    const applySideCoords = (side) => {
        if (side === "south") return { along: x, across: -z }; // high north (-z), low south (+z)
        if (side === "north") return { along: x, across: z };  // high south (+z), low north (-z)
        if (side === "west") return { along: z, across: x };   // high east (+x), low west (-x)
        if (side === "east") return { along: z, across: -x };  // high west (-x), low east (+x)
        return { along: x, across: -z };
    };

    let h = 0;
    let face = 0;
    let alpha = 0;
    let rampMix = 0;
    let rut = 0;
    let ridgeMask = 0;

    if (spec.kind === "straight") {
        const { along, across } = applySideCoords(spec.side);
        const halfLen = (spec.len || 3) * 0.46;
        const w = wallShape(across);
        h = w.h;
        face = w.face;
        alpha = spanAlpha(along, halfLen, 0.22) * bandAlpha(across, 0.92, 0.84);
        ridgeMask = alpha;
    } else if (spec.kind === "terrace") {
        const { along, across } = applySideCoords(spec.side);
        const halfLen = 1.65;
        // Two distinct stacked cliff faces separated by a narrow flat rocky bench
        const lower = wallShape(across + 0.50, isPit ? 0.38 : 0.46);
        const upper = wallShape(across - 0.44, isPit ? 0.38 : 0.46);
        h = 0.54 * lower.h + 0.66 * upper.h; // total ~1.20 units (towering multi-step!)
        face = Math.max(lower.face, upper.face);
        alpha = spanAlpha(along, halfLen, 0.24) * bandAlpha(across, 1.32, 1.24);
        ridgeMask = alpha;
    } else if (spec.kind === "slant") {
        const s = 0.70710678;
        let along;
        let across;
        if (spec.side === "se") {
            along = (x - z) * s;
            across = (-x - z) * s; // high NW, low SE
        } else if (spec.side === "sw") {
            along = (x + z) * s;
            across = (x - z) * s; // high NE, low SW
        } else if (spec.side === "ne") {
            along = (x + z) * s;
            across = (-x + z) * s; // high SW, low NE
        } else {
            along = (x - z) * s;
            across = (x + z) * s; // high SE, low NW
        }
        const halfLen = (spec.len || 3.0) * 0.46;
        const w = wallShape(across);
        h = w.h;
        face = w.face;
        alpha = spanAlpha(along, halfLen, 0.25) * bandAlpha(across, 0.96, 0.86);
        ridgeMask = alpha;
    } else if (spec.kind === "outer") {
        // Convex plateau corner jutting toward `corner`
        const cx = spec.corner.includes("e") ? 1 : -1;
        const cz = spec.corner.includes("s") ? 1 : -1;
        const dx = (x * cx) - 0.48;
        const dz = (z * cz) - 0.48;
        // Rounded-square SDF: negative inside high plateau
        const qx = Math.max(dx + 0.22, 0);
        const qz = Math.max(dz + 0.22, 0);
        const outside = Math.hypot(qx, qz) + Math.min(Math.max(dx + 0.22, dz + 0.22), 0) - 0.22;
        const w = wallShape(-outside, isPit ? 0.48 : 0.62);
        h = w.h;
        face = w.face;
        const envX = spanAlpha(x + cx * 0.15, 1.55, 0.28);
        const envZ = spanAlpha(z + cz * 0.15, 1.55, 0.28);
        alpha = envX * envZ * smoothstep(-0.98, -0.52, -outside) * (1 - smoothstep(0.68, 1.15, -outside));
        ridgeMask = alpha;
    } else if (spec.kind === "inner") {
        // Concave bay cut into plateau opening toward `corner`
        const cx = spec.corner.includes("e") ? 1 : -1;
        const cz = spec.corner.includes("s") ? 1 : -1;
        const dx = (x * cx) - 0.12;
        const dz = (z * cz) - 0.12;
        // Low pocket inside dx > 0 && dz > 0
        const qx = Math.max(-dx + 0.28, 0);
        const qz = Math.max(-dz + 0.28, 0);
        const lowDist = Math.hypot(qx, qz) + Math.min(Math.max(-dx + 0.28, -dz + 0.28), 0) - 0.28;
        const signed = -lowDist; // > 0 on surrounding high plateau, < 0 inside bay
        const w = wallShape(-signed + 0.10, isPit ? 0.50 : 0.62);
        h = w.h;
        face = w.face;
        const env = (1 - smoothstep(1.38, 1.72, Math.abs(x))) * (1 - smoothstep(1.38, 1.72, Math.abs(z)));
        const band = smoothstep(-0.98, -0.50, -signed + 0.10) * (1 - smoothstep(0.72, 1.12, -signed + 0.10));
        alpha = env * band;
        ridgeMask = alpha;
    } else if (spec.kind === "end") {
        const rot = spec.dir === "east" ? { along: x, across: -z }
            : spec.dir === "west" ? { along: -x, across: -z }
                : spec.dir === "south" ? { along: z, across: x }
                    : { along: -z, across: x };
        // Ridge runs from negative `along` and tapers to a rocky spur nose at `along ~ +0.8`
        const noseTaper = smoothstep(0.95, -0.45, rot.along);
        const baseWall = wallShape(rot.across, isPit ? 0.48 : 0.60);
        const noseDrop = smoothstep(1.05, 0.15, rot.along + warp * 0.4);
        h = baseWall.h * (0.25 + 0.75 * noseDrop) * (0.12 + 0.88 * noseTaper);
        face = Math.max(baseWall.face * noseDrop, smoothstep(0.05, 0.28, noseDrop) * (1 - smoothstep(0.78, 0.96, noseDrop)) * smoothstep(-0.2, 0.3, baseWall.h));
        const lenFade = smoothstep(-1.55, -1.15, rot.along) * (1 - smoothstep(0.82, 1.26, rot.along));
        alpha = lenFade * bandAlpha(rot.across, 0.90, 0.82);
        ridgeMask = alpha;
    } else if (spec.kind === "gap") {
        const along = spec.axis === "ew" ? x : z;
        const across = spec.axis === "ew" ? -z : x;
        const w = wallShape(across, isPit ? 0.48 : 0.60);
        // Split open in the center [-0.62, +0.62] leaving a clean flat pass between two rock shoulders
        const shoulder = smoothstep(0.50, 0.95, Math.abs(along) + warp * 0.35);
        h = w.h * shoulder;
        face = w.face * shoulder + smoothstep(0.08, 0.30, shoulder) * (1 - smoothstep(0.72, 0.94, shoulder)) * w.h;
        alpha = spanAlpha(along, 1.78, 0.22) * bandAlpha(across, 0.94, 0.88);
        ridgeMask = alpha * smoothstep(0.05, 0.25, shoulder);
    } else if (spec.kind === "ramp") {
        const { along, across } = applySideCoords(spec.side);
        const w = wallShape(across, isPit ? 0.48 : 0.60);
        const inRamp = 1 - smoothstep(0.56, 0.96, Math.abs(along));
        const gradeT = smoothstep(-0.76, 0.72, across);
        const flank = wallShape(across, isPit ? 0.48 : 0.60);
        h = lerp(flank.h, gradeT * 0.96, inRamp);
        face = flank.face * (1 - inRamp * 0.88);
        rampMix = inRamp;
        // Twin wheel ruts cleanly inside the ramp lane
        const r1 = Math.exp(-(((along + 0.24) / 0.085) ** 2));
        const r2 = Math.exp(-(((along - 0.24) / 0.085) ** 2));
        rut = clamp((r1 + r2) * inRamp * smoothstep(0.04, 0.22, gradeT) * (1 - smoothstep(0.84, 0.99, gradeT)), 0, 1);
        alpha = spanAlpha(along, 1.76, 0.22) * bandAlpha(across, 0.98, 0.92);
        ridgeMask = alpha;
    }

    // Add carved vertical fissures / power-shovel bucket tooth marks
    const faceStrength = clamp(face * (1 - rampMix * 0.92), 0, 1);
    let groove = 0;
    if (isPit) {
        const coord = (spec.side === "east" || spec.side === "west" || spec.dir === "north" || spec.dir === "south" || spec.axis === "ns") ? z : x;
        // Bold vertical power-shovel bucket gouges + finer paired tooth scars
        const bucketSpan = Math.pow(Math.abs(Math.sin(coord * 5.6 + seed * 0.3)), 0.72);
        const toothWave = Math.pow(Math.abs(Math.sin(coord * 17.0 + 0.3 * warp)), 0.58);
        groove = clamp((1 - bucketSpan) * 0.65 + (1 - toothWave) * 0.55, 0, 1) * faceStrength;
        h = Math.max(0, h - groove * 0.105);
    } else {
        const alongCoord = (spec.side === "east" || spec.side === "west" || spec.dir === "north" || spec.dir === "south" || spec.axis === "ns") ? z : x;
        // Craggy rock buttress pillars and vertical fracture cracks along the face
        const pillar = (fbm(alongCoord * 2.9, seed * 0.17, seed + 173, 2) - 0.5) * 0.24;
        const crackN = fbm(x * 4.8 + z * 1.1, z * 4.8 - x * 1.1, seed + 221, 3);
        const fissure = smoothstep(0.30, 0.10, Math.abs(crackN - 0.5));
        groove = clamp(fissure * 0.92 + Math.max(0, -pillar * 2.6), 0, 1) * faceStrength;
        h = Math.max(0, h + pillar * faceStrength * 0.32 - fissure * faceStrength * 0.095);
    }

    // Extra rugged outcrop relief along natural rock faces
    const rockBump = (fbm(x * 3.8, z * 3.8, seed + 401, 3) - 0.5) * (isPit ? 0.065 : 0.20) * ridgeMask;
    h = clamp(h + rockBump * (0.35 + 0.65 * faceStrength), 0, 1.32);

    return { h, alpha: clamp(alpha, 0, 1), face: faceStrength, rampMix, rut, groove };
}

function addTalusBoulders(THREE, parent, spec, pal, seed, isPit, depth) {
    const rng = mulberry32(seed + 887);
    const count = isPit ? 7 : 10;
    const baseColor = isPit ? (depth === 2 ? pal.pitDeepFace : pal.pitFace) : pal.talus;

    for (let i = 0; i < count; i++) {
        // Sample positions on the lower toe of the piece
        let bx = (rng() - 0.5) * 2.8;
        let bz = (rng() - 0.5) * 2.8;
        let ok = false;
        for (let attempt = 0; attempt < 18; attempt++) {
            const tx = (rng() - 0.5) * 3.1;
            const tz = (rng() - 0.5) * 3.1;
            const s = edgeProfileForSpec(spec, tx, tz, seed, isPit);
            if (s.alpha > 0.35 && s.h > 0.02 && s.h < 0.24 && s.rampMix < 0.25) {
                bx = tx;
                bz = tz;
                ok = true;
                break;
            }
        }
        if (!ok) continue;
        const r = (isPit ? 0.055 : 0.07) + rng() * 0.08;
        const geo = new THREE.DodecahedronGeometry(r, 0);
        const pos = geo.attributes.position;
        for (let k = 0; k < pos.count; k++) {
            const vx = pos.getX(k);
            const vy = pos.getY(k);
            const vz = pos.getZ(k);
            const n = 0.72 + 0.48 * hash2(k + i * 7, Math.round(vx * 100), seed + 99);
            pos.setXYZ(k, vx * n * 1.15, vy * n * 0.62, vz * n);
        }
        geo.computeVertexNormals();
        const shade = 0.78 + rng() * 0.32;
        const c = scaleRgb(baseColor, shade);
        const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color().setRGB(srgbToLinear(c[0]), srgbToLinear(c[1]), srgbToLinear(c[2]), THREE.LinearSRGBColorSpace),
            roughness: 0.92,
            metalness: 0.03,
            flatShading: true
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(bx, r * 0.22, bz);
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

    const segs = 72;
    const span = PIECE_WORLD_SPAN * 0.86; // fits comfortably inside frame with clean zero-alpha border
    const heightScale = spec.kind === "terrace" ? 0.92 : (isPit ? (depth === 2 ? 0.90 : 0.84) : 0.98);

    const geo = new THREE.PlaneGeometry(span, span, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const maskColors = new Float32Array(pos.count * 3);
    const alphas = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const s = edgeProfileForSpec(spec, x, z, vSeed, isPit);
        const elev = s.h * heightScale;
        // 45° oblique screen-lock compensation: push higher vertices slightly forward in Z so faces never overhang upside-down
        pos.setY(i, elev);
        pos.setZ(i, z + elev * 0.22);
        alphas[i] = s.alpha;

        const micro = fbm(x * 7.5, z * 7.5, vSeed + 613, 2);
        let rgb;
        if (isPit) {
            const rimCol = depth === 2 ? pal.pitDeepRim : pal.pitRim;
            const faceCol = depth === 2 ? pal.pitDeepFace : pal.pitFace;
            const grooveCol = depth === 2 ? pal.pitDeepGroove : pal.pitGroove;
            const dirtCol = depth === 2 ? scaleRgb(pal.rampDirt, 0.56) : scaleRgb(pal.rampDirt, 0.84);
            const rutCol = depth === 2 ? scaleRgb(pal.rampRut, 0.52) : scaleRgb(pal.rampRut, 0.80);

            const isTop = smoothstep(0.76, 0.96, s.h);
            const isFoot = 1 - smoothstep(0.04, 0.24, s.h);
            rgb = mixRgb(faceCol, rimCol, isTop);
            // Darken steep lower foot and vertical shovel grooves
            rgb = mixRgb(rgb, grooveCol, clamp(s.groove * 0.92 + isFoot * 0.32, 0, 1));
            rgb = mixRgb(rgb, dirtCol, s.rampMix * 0.9);
            rgb = mixRgb(rgb, rutCol, s.rut * 0.72);
            // Slight horizontal soil stratification in excavated bank
            const band = 0.92 + 0.14 * Math.sin(s.h * 20.0 + micro * 1.4);
            rgb = scaleRgb(rgb, band * (0.90 + 0.20 * micro));
        } else {
            const isTop = smoothstep(0.78, 0.95, s.h);
            const isLip = smoothstep(0.66, 0.82, s.h) * (1 - smoothstep(0.86, 0.98, s.h));
            const isFoot = 1 - smoothstep(0.04, 0.26, s.h);
            const bandMix = 0.5 + 0.5 * Math.sin(s.h * 17.0 + micro * 1.6);

            let rock = mixRgb(pal.rockMid, pal.strataAlt, bandMix * 0.55);
            rock = mixRgb(rock, pal.rockLit, smoothstep(0.45, 0.82, s.h) * 0.45);
            rock = mixRgb(rock, pal.rockDark, clamp(s.groove * 0.85 + isFoot * 0.48, 0, 1));
            rgb = mixRgb(rock, pal.lipEdge, isLip * 0.65);
            rgb = mixRgb(rgb, mixRgb(pal.turfTop, pal.turfLit, micro * 0.85), isTop);
            rgb = mixRgb(rgb, pal.rampDirt, s.rampMix * 0.88);
            rgb = mixRgb(rgb, pal.rampRut, s.rut * 0.68);
            // Darken crevice lines strongly for greyscale readability (DS15 §4)
            rgb = scaleRgb(rgb, 0.89 + 0.22 * micro);
        }

        colors[i * 3] = srgbToLinear(rgb[0]);
        colors[i * 3 + 1] = srgbToLinear(rgb[1]);
        colors[i * 3 + 2] = srgbToLinear(rgb[2]);

        // Smooth edge feathering strictly eliminating rectangular halo fringes
        const m = smoothstep(0.18, 0.62, s.alpha);
        maskColors[i * 3] = m;
        maskColors[i * 3 + 1] = m;
        maskColors[i * 3 + 2] = m;
    }

    // Drop triangles strictly outside the feathered contour so no sharp bright edge rim survives
    const idx = geo.index;
    const kept = [];
    for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t);
        const b = idx.getX(t + 1);
        const c = idx.getX(t + 2);
        if (alphas[a] > 0.22 && alphas[b] > 0.22 && alphas[c] > 0.22) {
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

    // Separate flat mask mesh (unlit) so transparent edges feather smoothly without dark WebGL alpha fringe
    const mGeo = geo.clone();
    mGeo.setAttribute("color", new THREE.BufferAttribute(maskColors, 3));
    const mMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const mMesh = new THREE.Mesh(mGeo, mMat);
    maskGroup.add(mMesh);

    // Soft cast-shadow catcher on the lower ground (only catches directional shadow from upper-left sun)
    const catcherGeo = new THREE.PlaneGeometry(span * 0.94, span * 0.94);
    catcherGeo.rotateX(-Math.PI / 2);
    const catcherMat = new THREE.ShadowMaterial({ color: 0x090b0f, opacity: isPit && depth === 2 ? 0.44 : 0.34 });
    const catcher = new THREE.Mesh(catcherGeo, catcherMat);
    catcher.position.y = -0.004;
    catcher.receiveShadow = true;
    colorGroup.add(catcher);

    // Add scattered talus stones / spoil rubble on the rock foot
    const talusColorGroup = new THREE.Group();
    addTalusBoulders(THREE, talusColorGroup, spec, pal, vSeed, isPit, depth);
    colorGroup.add(talusColorGroup);

    // Mirror talus silhouettes into mask so boulders stay solid
    talusColorGroup.traverse((o) => {
        if (o.isMesh) {
            const tm = new THREE.Mesh(o.geometry.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff }));
            tm.position.copy(o.position);
            tm.rotation.copy(o.rotation);
            tm.scale.copy(o.scale);
            maskGroup.add(tm);
        }
    });

    return { colorGroup, maskGroup };
}
