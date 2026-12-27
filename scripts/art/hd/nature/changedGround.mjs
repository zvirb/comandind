/**
 * Deterministic Three.js WebGL 3D relief & overlay geometry builder for GT13:
 *  - Per-climate soft-edged changed-ground overlays (64x64 px, anchor [0.5, 0.5])
 *  - Shared vehicle track & soldier footprint strips (48x48 px, anchor [0.5, 0.5])
 *
 * Designed to match the 45-degree orthographic camera and upper-left sun of
 * `scripts/art/hd/render-hd-buildings.mjs`. Zero Math.random().
 */

export const TILE_PX = 48;
export const OVERLAY_PX = 64;
export const TRACK_PX = 48;

const CLIMATE_PALETTES = {
    temperate: {
        base: [0.35, 0.40, 0.28],
        damp: [0.27, 0.31, 0.22],
        wet: [0.24, 0.27, 0.21],
        puddle: [0.25, 0.33, 0.37],
        mud: [0.32, 0.25, 0.18],
        mudDark: [0.21, 0.16, 0.11],
        dryCrack: [0.46, 0.41, 0.31],
        crackLine: [0.20, 0.17, 0.13],
        frostRut: [0.43, 0.46, 0.44],
        frostCrest: [0.58, 0.61, 0.60],
        scorch: [0.16, 0.14, 0.13],
        scorchRim: [0.28, 0.24, 0.19],
        ash: [0.39, 0.39, 0.37],
        regrowth: [0.35, 0.45, 0.27],
        subsoil: [0.41, 0.33, 0.24],
        subsoilDark: [0.26, 0.21, 0.15],
        craterWater: [0.23, 0.29, 0.30],
        blight: [0.39, 0.41, 0.38],
        blightDark: [0.25, 0.27, 0.26],
        trampled: [0.39, 0.39, 0.27],
        trail: [0.44, 0.38, 0.29],
        trailEdge: [0.37, 0.36, 0.27]
    },
    desert: {
        base: [0.60, 0.52, 0.38],
        damp: [0.48, 0.40, 0.29],
        wet: [0.41, 0.34, 0.24],
        puddle: [0.31, 0.38, 0.39],
        mud: [0.42, 0.31, 0.21],
        mudDark: [0.27, 0.20, 0.14],
        dryCrack: [0.62, 0.52, 0.37],
        crackLine: [0.29, 0.22, 0.16],
        frostRut: [0.56, 0.50, 0.42],
        frostCrest: [0.66, 0.61, 0.53],
        scorch: [0.23, 0.19, 0.16],
        scorchRim: [0.38, 0.31, 0.24],
        ash: [0.47, 0.44, 0.40],
        regrowth: [0.44, 0.49, 0.31],
        subsoil: [0.52, 0.40, 0.28],
        subsoilDark: [0.34, 0.25, 0.18],
        craterWater: [0.29, 0.34, 0.33],
        blight: [0.50, 0.50, 0.47],
        blightDark: [0.34, 0.35, 0.34],
        trampled: [0.54, 0.46, 0.33],
        trail: [0.52, 0.43, 0.31],
        trailEdge: [0.58, 0.49, 0.36]
    },
    winter: {
        base: [0.60, 0.63, 0.66],
        damp: [0.47, 0.51, 0.56],
        wet: [0.40, 0.45, 0.50],
        puddle: [0.30, 0.38, 0.45],
        mud: [0.34, 0.30, 0.26],
        mudDark: [0.22, 0.20, 0.18],
        dryCrack: [0.54, 0.57, 0.60],
        crackLine: [0.28, 0.31, 0.35],
        frostRut: [0.49, 0.54, 0.60],
        frostCrest: [0.66, 0.70, 0.73],
        scorch: [0.20, 0.20, 0.21],
        scorchRim: [0.35, 0.35, 0.37],
        ash: [0.44, 0.46, 0.48],
        regrowth: [0.39, 0.46, 0.38],
        subsoil: [0.39, 0.38, 0.37],
        subsoilDark: [0.24, 0.25, 0.27],
        craterWater: [0.26, 0.34, 0.41],
        blight: [0.48, 0.51, 0.54],
        blightDark: [0.32, 0.35, 0.39],
        trampled: [0.51, 0.55, 0.59],
        trail: [0.44, 0.46, 0.48],
        trailEdge: [0.53, 0.57, 0.60]
    }
};

const TRACK_SURFACE_PALETTES = {
    mud: {
        trough: [0.20, 0.14, 0.09],
        cleat: [0.14, 0.10, 0.07],
        berm: [0.38, 0.29, 0.20],
        wet: [0.24, 0.22, 0.18],
        roughness: 0.45,
        footprintAlpha: 0.78
    },
    snow: {
        trough: [0.38, 0.45, 0.53],
        cleat: [0.28, 0.34, 0.42],
        berm: [0.65, 0.70, 0.74],
        wet: [0.45, 0.51, 0.58],
        roughness: 0.72,
        footprintAlpha: 0.88
    },
    sand: {
        trough: [0.47, 0.38, 0.27],
        cleat: [0.37, 0.29, 0.20],
        berm: [0.66, 0.57, 0.42],
        wet: [0.52, 0.43, 0.31],
        roughness: 0.9,
        footprintAlpha: 0.68
    }
};

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
}

function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function valueNoise(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seed);
    const b = hash2(ix + 1, iy, seed);
    const c = hash2(ix, iy + 1, seed);
    const d = hash2(ix + 1, iy + 1, seed);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function fbm(x, y, seed, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
        sum += valueNoise(x * freq, y * freq, seed + i * 1013) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.03;
    }
    return sum / norm;
}

function seededRng(seed) {
    let s = (Math.imul(seed | 0, 747796405) + 2891336453) >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

/** Voronoi edge distance in [0, ~1] for realistic desiccation cracks. */
function voronoiCrack(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let d1 = 99;
    let d2 = 99;
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const cx = ix + dx + 0.14 + hash2(ix + dx, iy + dy, seed) * 0.72;
            const cy = iy + dy + 0.14 + hash2(ix + dx, iy + dy, seed + 71) * 0.72;
            const dist = Math.hypot(x - cx, y - cy);
            if (dist < d1) {
                d2 = d1;
                d1 = dist;
            } else if (dist < d2) {
                d2 = dist;
            }
        }
    }
    return { edge: d2 - d1, cell: d1 };
}

function mixRgb(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/** Compute smooth organic blob envelope reaching zero before the frame edge. */
function organicEnvelope(nx, ny, radius, seed, wobble = 0.24) {
    // nx, ny in [-1, 1] relative to full frame; clip strictly before ±0.88 so outer pixels stay 0
    const r = Math.hypot(nx, ny);
    const n = fbm(nx * 2.6 + 4.1, ny * 2.6 + 2.7, seed, 4) - 0.5;
    const n2 = fbm(nx * 5.2 + 9.0, ny * 5.2 + 1.3, seed + 331, 3) - 0.5;
    const warped = r + n * wobble + n2 * wobble * 0.4;
    const inner = radius * 0.45;
    const soft = 1 - smoothstep(inner, radius, warped);
    const safeBorder = 1 - smoothstep(0.76, 0.90, Math.max(Math.abs(nx), Math.abs(ny)));
    return soft * safeBorder;
}

/** Helper to turn a height/color/alpha sampler over (nx, ny) ∈ [-1, 1] into paired color & mask meshes. */
function buildReliefMesh(THREE, sizeTiles, segs, sampler, roughness = 0.88, metalness = 0.04) {
    const geo = new THREE.PlaneGeometry(sizeTiles, sizeTiles * Math.SQRT2, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const masks = new Float32Array(count * 3);
    const roughnessBuf = new Float32Array(count);

    for (let i = 0; i < count; i++) {
        const wx = pos.getX(i);
        const wz = pos.getZ(i);
        const nx = wx / (sizeTiles * 0.5);
        const ny = wz / (sizeTiles * Math.SQRT2 * 0.5);
        const s = sampler(nx, ny);
        pos.setY(i, s.h);
        colors[i * 3] = clamp(s.rgb[0], 0, 1);
        colors[i * 3 + 1] = clamp(s.rgb[1], 0, 1);
        colors[i * 3 + 2] = clamp(s.rgb[2], 0, 1);
        const a = clamp(s.a, 0, 1);
        masks[i * 3] = a;
        masks[i * 3 + 1] = a;
        masks[i * 3 + 2] = a;
        roughnessBuf[i] = s.rough ?? roughness;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const maskGeo = geo.clone();
    maskGeo.setAttribute("color", new THREE.BufferAttribute(masks, 3));

    const colorMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness,
        metalness,
        flatShading: false
    });
    const maskMat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        toneMapped: false
    });

    const colorMesh = new THREE.Mesh(geo, colorMat);
    colorMesh.castShadow = true;
    colorMesh.receiveShadow = true;
    const maskMesh = new THREE.Mesh(maskGeo, maskMat);
    void roughnessBuf;
    return { colorMesh, maskMesh };
}

function addDetailPair(colorGroup, maskGroup, THREE, geo, colorMat, maskMat, x, y, z, rx, ry, rz, sx = 1, sy = 1, sz = 1) {
    const cm = new THREE.Mesh(geo, colorMat);
    cm.position.set(x, y, z);
    cm.rotation.set(rx, ry, rz);
    cm.scale.set(sx, sy, sz);
    cm.castShadow = true;
    cm.receiveShadow = true;
    colorGroup.add(cm);

    const mm = new THREE.Mesh(geo, maskMat);
    mm.position.set(x, y, z);
    mm.rotation.set(rx, ry, rz);
    mm.scale.set(sx, sy, sz);
    maskGroup.add(mm);
}

function makeMaskMat(THREE, alpha) {
    const a = clamp(alpha, 0, 1);
    return new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(a, a, a, THREE.LinearSRGBColorSpace),
        toneMapped: false
    });
}

function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function colorFromRgb(THREE, rgb) {
    return new THREE.Color().setRGB(
        srgbToLinear(clamp(rgb[0], 0, 1)),
        srgbToLinear(clamp(rgb[1], 0, 1)),
        srgbToLinear(clamp(rgb[2], 0, 1)),
        THREE.LinearSRGBColorSpace
    );
}

function setRgbLinear(rgb) {
    return [srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2])];
}

function evalChangedGroundSampler(overlay, pal, strength, version, seed) {
    const sAmt = [0.46, 0.72, 0.96][strength];
    const rad = [0.58, 0.72, 0.85][strength];
    const ox = (hash2(version, strength, seed + 17) - 0.5) * 0.14;
    const oy = (hash2(strength, version, seed + 29) - 0.5) * 0.14;

    return (nxRaw, nyRaw) => {
        const nx = nxRaw - ox;
        const ny = nyRaw - oy;
        const r = Math.hypot(nx, ny);
        const nLo = fbm(nx * 2.4 + 3.7, ny * 2.4 + 1.9, seed, 4);
        const nHi = fbm(nx * 6.5 + 8.3, ny * 6.5 + 4.1, seed + 701, 3);
        const env = organicEnvelope(nxRaw, nyRaw, rad, seed + 41, 0.25);

        let rgb = pal.damp;
        let h = 0;
        let a = env * sAmt;

        if (overlay === "damp") {
            rgb = mixRgb(pal.base, pal.damp, 0.55 + nLo * 0.4);
            h = (nHi - 0.5) * 0.015;
            a = env * [0.34, 0.56, 0.76][strength] * (0.72 + nLo * 0.35);
        } else if (overlay === "wet") {
            const puddleField = fbm(nx * 3.2 + 1.2, ny * 3.2 + 6.4, seed + 109, 4);
            const puddleCut = [0.60, 0.52, 0.45][strength];
            const isPuddle = smoothstep(puddleCut - 0.11, puddleCut + 0.08, puddleField);
            const sheen = isPuddle * smoothstep(0.56, 0.78, nHi) * 0.22;
            rgb = mixRgb(pal.wet, pal.puddle, isPuddle * 0.92);
            rgb = mixRgb(rgb, [0.76, 0.84, 0.90], sheen);
            h = -isPuddle * 0.048 + (nHi - 0.5) * 0.02 * (1 - isPuddle);
            a = env * ([0.42, 0.64, 0.84][strength] * (0.48 + isPuddle * 0.58));
        } else if (overlay === "mud") {
            const ridge = fbm(nx * 4.5 + 2.0, ny * 4.5 + 3.3, seed + 211, 4);
            const bog = smoothstep(0.32, 0.72, nLo);
            rgb = mixRgb(pal.mudDark, pal.mud, ridge * 0.85 + 0.1);
            h = (ridge - 0.5) * 0.095 * env;
            a = env * [0.48, 0.74, 0.94][strength] * (0.65 + bog * 0.45);
        } else if (overlay === "cracked-dry") {
            const scale = [3.0, 3.6, 4.3][strength];
            const v = voronoiCrack(nx * scale + nLo * 0.45, ny * scale + nHi * 0.45, seed + 307);
            const crackW = [0.055, 0.08, 0.11][strength];
            const crack = 1 - smoothstep(crackW * 0.35, crackW, v.edge);
            rgb = mixRgb(pal.dryCrack, pal.crackLine, crack);
            h = -crack * 0.085 + (1 - crack) * Math.min(0.025, v.cell * 0.05) * env;
            a = env * (crack * [0.68, 0.86, 0.98][strength] + (1 - crack) * [0.22, 0.38, 0.54][strength]);
        } else if (overlay === "frozen-ruts") {
            const ang = (version - 1.5) * 0.38;
            const u = nx * Math.cos(ang) - ny * Math.sin(ang);
            const v = nx * Math.sin(ang) + ny * Math.cos(ang);
            const rutA = Math.exp(-(((v - 0.20) / 0.11) ** 2));
            const rutB = Math.exp(-(((v + 0.20) / 0.11) ** 2));
            const ruts = Math.max(rutA, rutB);
            const crestA = Math.exp(-(((Math.abs(v - 0.20) - 0.12) / 0.055) ** 2));
            const crestB = Math.exp(-(((Math.abs(v + 0.20) - 0.12) / 0.055) ** 2));
            const crest = Math.max(crestA, crestB) * smoothstep(0.05, 0.9, nHi + 0.25);
            const fadeEnd = 1 - smoothstep(0.55, 0.85, Math.abs(u));
            rgb = mixRgb(pal.frostRut, pal.frostCrest, crest * 0.92);
            rgb = mixRgb(rgb, pal.crackLine, ruts * 0.35);
            h = (crest * 0.055 - ruts * 0.068) * env * fadeEnd;
            a = env * fadeEnd * (0.28 + ruts * 0.45 + crest * 0.28) * [0.56, 0.78, 0.96][strength];
        } else if (overlay === "scorched") {
            const soot = smoothstep(0.18, 0.75, nLo);
            rgb = mixRgb(pal.scorchRim, pal.scorch, clamp((1 - r / rad) * 0.85 + soot * 0.35, 0, 1));
            h = (nHi - 0.5) * 0.032 * env;
            a = env * [0.46, 0.68, 0.88][strength];
        } else if (overlay === "ash-regrowth") {
            const ashBase = mixRgb(pal.scorchRim, pal.ash, 0.55 + nLo * 0.4);
            const patch = smoothstep(0.54 - strength * 0.08, 0.70 - strength * 0.06, nHi);
            rgb = mixRgb(ashBase, pal.regrowth, patch * (0.35 + strength * 0.28));
            h = (nHi - 0.45) * 0.025 * env;
            a = env * [0.46, 0.68, 0.88][strength];
        } else if (overlay === "churned") {
            const clod = fbm(nx * 6.0 + 1.1, ny * 6.0 + 5.7, seed + 449, 4);
            rgb = mixRgb(pal.subsoilDark, pal.subsoil, clod);
            h = (clod - 0.5) * 0.14 * env;
            a = env * [0.48, 0.72, 0.94][strength] * (0.68 + clod * 0.4);
        } else if (overlay === "crater-small-dry" || overlay === "crater-small-wet" || overlay === "crater-large-dry" || overlay === "crater-large-wet") {
            const isLarge = overlay.includes("large");
            const isWet = overlay.endsWith("wet");
            const cRad = (isLarge ? 0.50 : 0.32) + strength * (isLarge ? 0.09 : 0.06);
            const warpR = r + (nLo - 0.5) * (isLarge ? 0.14 : 0.11);
            const normR = warpR / cRad;
            const bowl = normR < 1 ? Math.cos(normR * Math.PI * 0.5) : 0;
            const rim = Math.exp(-(((normR - 1.0) / 0.24) ** 2));
            const ejecta = 1 - smoothstep(1.0, isLarge ? 1.55 : 1.75, normR);
            const depth = (isLarge ? 0.28 : 0.18) * (0.65 + strength * 0.25);
            const lipH = (isLarge ? 0.085 : 0.055) * (0.65 + strength * 0.25);
            h = -bowl * bowl * depth + rim * lipH + (nHi - 0.5) * 0.045 * ejecta;

            const bowlRgb = mixRgb(pal.subsoilDark, pal.scorch, clamp((1 - normR) * 0.65, 0, 1));
            const rimRgb = mixRgb(pal.subsoil, pal.scorchRim, 0.42 + nHi * 0.3);
            rgb = normR < 0.88 ? bowlRgb : rimRgb;
            if (isWet && normR < 0.72) {
                const waterMix = smoothstep(0.72, 0.48, normR);
                rgb = mixRgb(rgb, pal.craterWater, waterMix * 0.88);
                h = Math.max(h, -depth * (isLarge ? 0.42 : 0.38));
            }
            const safeBorder = 1 - smoothstep(0.76, 0.90, Math.max(Math.abs(nxRaw), Math.abs(nyRaw)));
            a = Math.max(ejecta * [0.58, 0.78, 0.95][strength], rim * 0.92) * safeBorder;
        } else if (overlay === "crystal-blight") {
            const brittle = mixRgb(pal.blightDark, pal.blight, 0.45 + nLo * 0.5);
            const v = voronoiCrack(nx * 3.8 + nLo * 0.6, ny * 3.8 + nHi * 0.6, seed + 887);
            const veinW = [0.025, 0.055, 0.085][strength];
            const vein = strength === 0
                ? (1 - smoothstep(0.015, 0.04, v.edge)) * 0.32
                : (1 - smoothstep(veinW * 0.3, veinW, v.edge));
            const veinColor = strength === 2 ? [0.56, 0.84, 1.0] : [0.30, 0.72, 1.0];
            rgb = mixRgb(brittle, veinColor, vein * (strength === 0 ? 0.45 : 0.92));
            h = vein * [0.01, 0.03, 0.05][strength] + (nHi - 0.5) * 0.02 * env;
            a = env * ([0.40, 0.64, 0.86][strength] + vein * 0.35);
        } else if (overlay === "trampled") {
            const stripe = fbm(nx * 7.5 + 2.0, ny * 2.5 + 1.0, seed + 613, 3);
            rgb = mixRgb(pal.damp, pal.trampled, stripe);
            h = (stripe - 0.5) * 0.022 * env;
            a = env * [0.36, 0.56, 0.76][strength] * (0.65 + stripe * 0.4);
        } else if (overlay === "bare-trail") {
            const ang = (version - 1.5) * 0.4;
            const u = nx * Math.cos(ang) - ny * Math.sin(ang);
            const v = nx * Math.sin(ang) + ny * Math.cos(ang);
            const warp = (nLo - 0.5) * 0.28 + (nHi - 0.5) * 0.14;
            const capDist = Math.hypot(u * 1.05, v * (1.85 - strength * 0.22)) + warp;
            const core = 1 - smoothstep(0.28 + strength * 0.10, 0.72 + strength * 0.10, capDist);
            const safeBorder = 1 - smoothstep(0.76, 0.90, Math.max(Math.abs(nxRaw), Math.abs(nyRaw)));
            rgb = mixRgb(pal.trailEdge, pal.trail, clamp(core * 0.9 + nHi * 0.25, 0, 1));
            h = -core * 0.025 + (nHi - 0.5) * 0.02 * core;
            a = core * safeBorder * [0.46, 0.70, 0.92][strength];
        }

        return { rgb: setRgbLinear(rgb), h, a };
    };
}

/** Build paired color & mask Three.js groups for one changed-ground frame. */
export function buildChangedGroundFrame(THREE, { climate, overlay, strength, version, seed }) {
    const pal = CLIMATE_PALETTES[climate] || CLIMATE_PALETTES.temperate;
    const rng = seededRng(seed + strength * 97 + version * 313);
    const sizeTiles = OVERLAY_PX / TILE_PX; // 1.3333 tiles = 64 px

    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const roughness = overlay === "wet" || overlay === "mud" ? 0.34
        : overlay === "frozen-ruts" ? 0.52
            : overlay === "scorched" ? 0.95
                : 0.88;
    const metalness = overlay === "wet" ? 0.16 : overlay === "mud" ? 0.08 : 0.02;

    const { colorMesh, maskMesh } = buildReliefMesh(
        THREE,
        sizeTiles,
        44,
        evalChangedGroundSampler(overlay, pal, strength, version, seed),
        roughness,
        metalness
    );
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    const clodGeo = new THREE.DodecahedronGeometry(0.032, 0);
    // 3D secondary details matching the material
    if (overlay === "mud" || overlay === "churned") {
        const count = (overlay === "churned" ? 10 : 6) + strength * 6;
        const clodMat = new THREE.MeshStandardMaterial({
            color: colorFromRgb(THREE, overlay === "mud" ? pal.mudDark : pal.subsoil),
            roughness: overlay === "mud" ? 0.42 : 0.92
        });
        const mm = makeMaskMat(THREE, 0.75 + strength * 0.1);
        for (let i = 0; i < count; i++) {
            const ang = rng() * Math.PI * 2;
            const rad = 0.08 + rng() * (0.28 + strength * 0.1);
            const sx = 0.65 + rng() * 0.9;
            const sy = 0.45 + rng() * 0.5;
            const sz = 0.65 + rng() * 0.9;
            addDetailPair(colorGroup, maskGroup, THREE, clodGeo, clodMat, mm,
                Math.cos(ang) * rad, 0.012, Math.sin(ang) * rad * Math.SQRT2,
                rng() * 0.7, rng() * 3, rng() * 0.7, sx, sy, sz);
        }
    } else if (overlay.startsWith("crater-")) {
        const isLarge = overlay.includes("large");
        const isWet = overlay.endsWith("wet");
        const clodCount = (isLarge ? 12 : 7) + strength * 5;
        const clodMat = new THREE.MeshStandardMaterial({ color: colorFromRgb(THREE, pal.subsoil), roughness: 0.92 });
        const mm = makeMaskMat(THREE, 0.85);
        for (let i = 0; i < clodCount; i++) {
            const ang = rng() * Math.PI * 2;
            const rad = (isLarge ? 0.34 : 0.22) + rng() * 0.18 + strength * 0.04;
            const sx = 0.55 + rng() * 0.95;
            const sy = 0.4 + rng() * 0.55;
            const sz = 0.55 + rng() * 0.9;
            addDetailPair(colorGroup, maskGroup, THREE, clodGeo, clodMat, mm,
                Math.cos(ang) * rad, 0.025, Math.sin(ang) * rad * Math.SQRT2,
                rng() * 1.2, rng() * 3, rng() * 1.2, sx, sy, sz);
        }
        if (isWet) {
            const poolR = (isLarge ? 0.21 : 0.13) + strength * (isLarge ? 0.04 : 0.025);
            const poolGeo = new THREE.CircleGeometry(poolR, 20);
            poolGeo.rotateX(-Math.PI / 2);
            poolGeo.scale(1, 1, Math.SQRT2);
            const poolMat = new THREE.MeshStandardMaterial({
                color: colorFromRgb(THREE, pal.craterWater),
                roughness: 0.09,
                metalness: 0.28
            });
            const pm = new THREE.Mesh(poolGeo, poolMat);
            pm.position.y = isLarge ? -0.10 : -0.055;
            pm.receiveShadow = true;
            colorGroup.add(pm);
            const pMask = new THREE.Mesh(poolGeo, makeMaskMat(THREE, 0.82 + strength * 0.06));
            pMask.position.y = pm.position.y;
            maskGroup.add(pMask);
        }
    } else if (overlay === "ash-regrowth" && strength > 0) {
        const bladeGeo = new THREE.ConeGeometry(0.015, 0.08, 4);
        bladeGeo.translate(0, 0.04, 0);
        const bladeMat = new THREE.MeshStandardMaterial({ color: colorFromRgb(THREE, pal.regrowth), roughness: 0.82 });
        const mm = makeMaskMat(THREE, 0.88);
        const count = strength * 10;
        for (let i = 0; i < count; i++) {
            const ang = rng() * Math.PI * 2;
            const rad = rng() * (0.28 + strength * 0.11);
            addDetailPair(colorGroup, maskGroup, THREE, bladeGeo, bladeMat, mm,
                Math.cos(ang) * rad, 0.006, Math.sin(ang) * rad * Math.SQRT2,
                (rng() - 0.5) * 0.35, rng() * 3.1, (rng() - 0.5) * 0.35,
                0.75 + rng() * 0.7, 0.65 + rng() * 0.9, 0.75 + rng() * 0.7);
        }
    } else if (overlay === "crystal-blight") {
        // Thin Cherenkovite blue shards emerging along fractures at strength 1..2 (never green)
        const shardCount = strength === 0 ? 0 : strength === 1 ? 4 : 9;
        const shardGeo = new THREE.OctahedronGeometry(0.025, 0);
        const shardMat = new THREE.MeshStandardMaterial({
            color: colorFromRgb(THREE, [0.30, 0.72, 1.0]),
            emissive: colorFromRgb(THREE, [0.22, 0.56, 0.92]),
            emissiveIntensity: 0.65,
            roughness: 0.18,
            metalness: 0.25
        });
        const mm = makeMaskMat(THREE, 0.92);
        for (let i = 0; i < shardCount; i++) {
            const ang = rng() * Math.PI * 2;
            const rad = 0.08 + rng() * 0.28;
            addDetailPair(colorGroup, maskGroup, THREE, shardGeo, shardMat, mm,
                Math.cos(ang) * rad, 0.02, Math.sin(ang) * rad * Math.SQRT2,
                (rng() - 0.5) * 0.6, rng() * 3.1, (rng() - 0.5) * 0.6,
                0.55 + rng() * 0.4, 1.1 + rng() * 1.1, 0.55 + rng() * 0.4);
        }
    }

    return { colorGroup, maskGroup, sizeTiles };
}

/** Distance to a straight horizontal track pair, 90° curve (W→S), or crossing X pair in [-1, 1] space. */
function trackField(nx, ny, shape, halfSep, halfW, cleatFreq, seed, n) {
    const sampleLine = (distAlong, distAcross) => {
        const taper = 1 - smoothstep(0.62, 0.88, Math.abs(distAlong));
        const dA = Math.abs(distAcross - halfSep);
        const dB = Math.abs(distAcross + halfSep);
        const d = Math.min(dA, dB);
        const trough = (1 - smoothstep(halfW * 0.55, halfW, d)) * taper;
        const berm = (Math.exp(-(((d - halfW * 1.12) / (halfW * 0.52)) ** 2))) * taper;
        const cleat = cleatFreq > 0 ? 0.5 + 0.5 * Math.sin(distAlong * cleatFreq * Math.PI + (n - 0.5) * 0.8) : 0;
        return { trough, berm, cleat };
    };

    const combine = (a, b) => ({
        trough: Math.max(a.trough, b.trough),
        berm: Math.max(a.berm, b.berm) * (1 - Math.max(a.trough, b.trough) * 0.6),
        cleat: a.trough >= b.trough ? a.cleat : b.cleat
    });

    if (shape === "straight") {
        const wob = (n - 0.5) * 0.04;
        return sampleLine(nx, ny + wob);
    }
    if (shape === "curved") {
        // Arc centered at (-0.82, 0.82) curving smoothly from west edge (-X) to south edge (+Y)
        const cx = -0.82;
        const cy = 0.82;
        const dx = nx - cx;
        const dy = ny - cy;
        const rad = Math.hypot(dx, dy);
        const arcR = 0.82;
        const ang = Math.atan2(-dy, dx); // 0 along +X (south side), PI/2 along -Y (west side)
        const along = (ang - Math.PI * 0.25) * 1.55;
        return sampleLine(along, rad - arcR + (n - 0.5) * 0.03);
    }
    // crossing: two gentle diagonal passes intersecting near center
    const c1 = 0.819;
    const s1 = 0.574;
    const a1 = sampleLine(nx * c1 - ny * s1, nx * s1 + ny * c1 + (hash2(1, 2, seed) - 0.5) * 0.05);
    const a2 = sampleLine(nx * c1 + ny * s1, -nx * s1 + ny * c1 + (hash2(3, 4, seed) - 0.5) * 0.05);
    return combine(a1, a2);
}

function footprintField(nx, ny, density, seed) {
    const rng = seededRng(seed);
    const prints = [];
    if (density === "one") {
        for (let i = 0; i < 6; i++) {
            const side = i % 2 === 0 ? -1 : 1;
            prints.push([
                lerp(-0.62, 0.62, i / 5) + (rng() - 0.5) * 0.04,
                side * 0.095 + (rng() - 0.5) * 0.025,
                0.085,
                0.05,
                (rng() - 0.5) * 0.22
            ]);
        }
    } else if (density === "few") {
        const lanes = [-0.26, 0.02, 0.28];
        for (const ly of lanes) {
            for (let i = 0; i < 5; i++) {
                const side = (i + (ly > 0 ? 1 : 0)) % 2 === 0 ? -1 : 1;
                prints.push([
                    lerp(-0.62, 0.62, i / 4) + (rng() - 0.5) * 0.14,
                    ly + side * 0.07 + (rng() - 0.5) * 0.05,
                    0.075,
                    0.045,
                    (rng() - 0.5) * 0.35
                ]);
            }
        }
    } else {
        for (let i = 0; i < 34; i++) {
            prints.push([
                (rng() - 0.5) * 1.32,
                (rng() - 0.5) * 0.92,
                0.07 + rng() * 0.03,
                0.04 + rng() * 0.02,
                (rng() - 0.5) * 0.7
            ]);
        }
    }

    let trough = 0;
    let berm = 0;
    for (const [px, py, rx, ry, ang] of prints) {
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const lx = (nx - px) * c + (ny - py) * s;
        const ly = -(nx - px) * s + (ny - py) * c;
        const d = Math.hypot(lx / rx, ly / ry);
        const inner = 1 - smoothstep(0.65, 1.05, d);
        const rim = Math.exp(-(((d - 1.12) / 0.35) ** 2));
        trough = Math.max(trough, inner);
        berm = Math.max(berm, rim);
    }
    return { trough, berm: berm * (1 - trough * 0.75) };
}

/** Build paired color & mask Three.js groups for one `ground-tracks` animation frame. */
export function buildTrackStripFrame(THREE, { surface, kind, shapeOrDensity, version, seed }) {
    const pal = TRACK_SURFACE_PALETTES[surface] || TRACK_SURFACE_PALETTES.mud;
    const sizeTiles = TRACK_PX / TILE_PX; // 1.0 tile = 48 px
    const isFootprint = kind === "footprints";

    const spec = isFootprint ? null
        : kind === "tank" ? { halfSep: 0.30, halfW: 0.14, cleatFreq: 11.5, depth: 0.095, alpha: 0.92 }
            : kind === "truck" ? { halfSep: 0.25, halfW: 0.095, cleatFreq: 7.5, depth: 0.072, alpha: 0.84 }
                : { halfSep: 0.21, halfW: 0.062, cleatFreq: 0, depth: 0.052, alpha: 0.74 };

    const sampler = (nx, ny) => {
        const n = fbm(nx * 5.0 + 2.3, ny * 5.0 + 4.1, seed + version * 71, 3);
        const safeBorder = 1 - smoothstep(0.76, 0.91, Math.max(Math.abs(nx), Math.abs(ny)));

        if (isFootprint) {
            const f = footprintField(nx, ny, shapeOrDensity, seed + version * 193);
            const rgb = f.trough > f.berm ? mixRgb(pal.trough, pal.cleat, f.trough * 0.55) : pal.berm;
            const h = f.berm * 0.025 - f.trough * 0.055;
            const densityBoost = shapeOrDensity === "many" ? 1.0 : shapeOrDensity === "few" ? 0.92 : 0.88;
            const a = (f.trough * pal.footprintAlpha + f.berm * 0.32) * densityBoost * safeBorder;
            return { rgb: setRgbLinear(rgb), h, a };
        }

        const f = trackField(nx, ny, shapeOrDensity, spec.halfSep, spec.halfW, spec.cleatFreq, seed + version * 257, n);
        const troughRgb = mixRgb(pal.trough, pal.cleat, f.cleat * 0.65);
        const rgb = f.trough >= f.berm * 0.65 ? troughRgb : pal.berm;
        const h = (f.berm * spec.depth * 0.48 - f.trough * spec.depth * (0.72 + f.cleat * 0.36));
        const a = (f.trough * spec.alpha + f.berm * 0.42) * safeBorder;
        return { rgb: setRgbLinear(rgb), h, a };
    };

    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const { colorMesh, maskMesh } = buildReliefMesh(THREE, sizeTiles, 44, sampler, pal.roughness, 0.04);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);
    return { colorGroup, maskGroup, sizeTiles };
}
