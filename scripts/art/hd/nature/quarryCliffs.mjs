/**
 * Deterministic Three.js WebGL 3D geometry builder for RA04 (v2 — seamless tiling):
 *  - `n-cliffs-<climate>` (64x64, anchor [0.5, 0.5], 8 px skirt around 48x48 tile):
 *    Unified 8-neighbor topology (81 valid codes + 4 graded ramps = 102 frames/climate),
 *    connecting straight escarpments, bends, T-junctions, concave plateau corners,
 *    and 1-tile-thick diagonal cliff ridges seamlessly. Alpha-feathered at both
 *    the rock foot and interior plateau top so zero mismatching squares show.
 *    EXACT same 3D rock geometry seeds across temperate, desert, and winter.
 *  - `n-quarry-<climate>` (48x48, anchor [0, 0], 152 frames/climate):
 *    DS15 16-corner-mask `bench-m1..m14` and `deep-m1..m14` stepped rock rims
 *    (BOTH transparent outside their jagged rock lip, joining seamlessly at
 *    corners, diagonal steps, and concave bends), strictly periodic `bench-flat`
 *    and `deep-floor`, 3-stage x 4-lane feathered haul ramps (`mouth / grade / toe`),
 *    alpha-feathered `haul-track` wheel ruts, and strictly rock-embedded 3D
 *    `seam-{steel,copper,concrete}-{wall,floor}` in full / half-dug / empty.
 *
 * Uses the exact 45° orthographic camera and upper-left sun of
 * `scripts/art/hd/render-hd-buildings.mjs`. Zero Math.random().
 */

export const TILE_PX = 48;
export const CLIFF_PX = 64;
export const CLIFF_SKIRT_PX = (CLIFF_PX - TILE_PX) / 2;

/** Classic DS15 plateau-rim names mapped from their 8-neighbor topology code. */
export const CLIFF_CLASSIC_BY_CODE = Object.freeze({
    59: "south",
    206: "north",
    157: "east",
    103: "west",
    70: "corner-nw",
    140: "corner-ne",
    35: "corner-sw",
    25: "corner-se"
});

export const CLIFF_CLASSIC_CODES = Object.freeze(
    Object.fromEntries(Object.entries(CLIFF_CLASSIC_BY_CODE).map(([code, name]) => [name, Number(code)]))
);

/**
 * Compute canonical 8-neighbor cliff topology code in [0..255]:
 * bits: n=1, e=2, s=4, w=8, cNW=16, cNE=32, cSE=64, cSW=128.
 * Corners only participate when their two adjacent cardinals agree:
 *  - both 1 -> 2x2 plateau interior corner
 *  - both 0 -> 1-tile diagonal ridge link
 */
export function cliffTopologyCode(n, e, s, w, nw, ne, se, sw) {
    const bn = Boolean(n);
    const be = Boolean(e);
    const bs = Boolean(s);
    const bw = Boolean(w);
    const cNW = (bn === bw) && Boolean(nw) ? 1 : 0;
    const cNE = (bn === be) && Boolean(ne) ? 1 : 0;
    const cSE = (bs === be) && Boolean(se) ? 1 : 0;
    const cSW = (bs === bw) && Boolean(sw) ? 1 : 0;
    return (bn ? 1 : 0) | (be ? 2 : 0) | (bs ? 4 : 0) | (bw ? 8 : 0)
        | (cNW ? 16 : 0) | (cNE ? 32 : 0) | (cSE ? 64 : 0) | (cSW ? 128 : 0);
}

/** Enumerate all 81 valid cliff topology codes (0..254, excluding enclosed 255). */
export function listValidCliffCodes() {
    const codes = [];
    for (let n = 0; n <= 1; n++) {
        for (let e = 0; e <= 1; e++) {
            for (let s = 0; s <= 1; s++) {
                for (let w = 0; w <= 1; w++) {
                    const nwVals = n === w ? [0, 1] : [0];
                    const neVals = n === e ? [0, 1] : [0];
                    const seVals = s === e ? [0, 1] : [0];
                    const swVals = s === w ? [0, 1] : [0];
                    for (const nw of nwVals) {
                        for (const ne of neVals) {
                            for (const se of seVals) {
                                for (const sw of swVals) {
                                    const code = cliffTopologyCode(n, e, s, w, nw, ne, se, sw);
                                    if (code !== 255) codes.push(code);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    return [...new Set(codes)].sort((a, b) => a - b);
}

/** Sprite animation name for a valid cliff topology code (`null` when enclosed 255). */
export function cliffCodeToAnimName(code) {
    if (code === 255) return null;
    return CLIFF_CLASSIC_BY_CODE[code] || `c${code}`;
}

const CLIMATE_GROUND = {
    temperate: [0x5a / 255, 0x66 / 255, 0x48 / 255],
    desert: [0x9a / 255, 0x85 / 255, 0x62 / 255],
    winter: [0x9f / 255, 0xa8 / 255, 0xb0 / 255]
};

const PALETTES = {
    temperate: {
        ground: CLIMATE_GROUND.temperate,
        rimTop: [0.43, 0.47, 0.36],
        lipLit: [0.64, 0.61, 0.54],
        rockLit: [0.51, 0.48, 0.42],
        rockMid: [0.36, 0.34, 0.30],
        rockDark: [0.22, 0.20, 0.18],
        benchFloor: [0.39, 0.36, 0.31],
        benchAlt: [0.33, 0.30, 0.26],
        deepFloor: [0.24, 0.22, 0.19],
        deepAlt: [0.19, 0.18, 0.16],
        rubble: [0.49, 0.46, 0.40],
        road: [0.44, 0.40, 0.34],
        track: [0.25, 0.22, 0.19],
        berm: [0.54, 0.50, 0.43]
    },
    desert: {
        ground: CLIMATE_GROUND.desert,
        rimTop: [0.67, 0.58, 0.44],
        lipLit: [0.78, 0.68, 0.53],
        rockLit: [0.63, 0.50, 0.37],
        rockMid: [0.47, 0.36, 0.26],
        rockDark: [0.28, 0.21, 0.15],
        benchFloor: [0.53, 0.43, 0.32],
        benchAlt: [0.46, 0.36, 0.27],
        deepFloor: [0.32, 0.25, 0.19],
        deepAlt: [0.26, 0.20, 0.15],
        rubble: [0.64, 0.52, 0.39],
        road: [0.57, 0.46, 0.35],
        track: [0.34, 0.26, 0.19],
        berm: [0.68, 0.57, 0.43]
    },
    winter: {
        ground: CLIMATE_GROUND.winter,
        rimTop: [0.66, 0.70, 0.74],
        lipLit: [0.74, 0.78, 0.81],
        rockLit: [0.52, 0.56, 0.60],
        rockMid: [0.37, 0.41, 0.45],
        rockDark: [0.21, 0.25, 0.29],
        benchFloor: [0.44, 0.47, 0.51],
        benchAlt: [0.37, 0.40, 0.44],
        deepFloor: [0.27, 0.30, 0.34],
        deepAlt: [0.21, 0.24, 0.28],
        rubble: [0.56, 0.60, 0.64],
        road: [0.48, 0.52, 0.56],
        track: [0.26, 0.30, 0.34],
        berm: [0.61, 0.65, 0.69]
    }
};

const SEAM_PALETTES = {
    steel: {
        primary: [0.60, 0.25, 0.15],   // rust-red iron oxide (#9A3F26)
        secondary: [0.48, 0.53, 0.58], // metallic steel-grey (#7B8794)
        glint: [0.74, 0.79, 0.84],
        roughness: 0.60,
        metalness: 0.34
    },
    copper: {
        primary: [0.24, 0.56, 0.44],   // oxidized malachite green (#3D8E70)
        secondary: [0.83, 0.46, 0.24], // warm copper-orange (#D4763E)
        glint: [0.92, 0.62, 0.38],
        roughness: 0.50,
        metalness: 0.38
    },
    concrete: {
        primary: [0.79, 0.76, 0.70],   // bedded pale limestone (#C9C2B2)
        secondary: [0.87, 0.85, 0.79], // chalk strata (#DED8CA)
        glint: [0.92, 0.90, 0.85],
        roughness: 0.90,
        metalness: 0.04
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

/** Gentler bevel curve (lower peak slope than pure smoothstep so lockScreenY never inverts normals). */
function bevelCurve(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return lerp(t * t * (3 - 2 * t), t, 0.45);
}

function smax(a, b, k = 0.08) {
    const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
    return lerp(a, b, h) + k * h * (1 - h);
}

function mixRgb(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearRgb(rgb) {
    return [srgbToLinear(clamp(rgb[0], 0, 1)), srgbToLinear(clamp(rgb[1], 0, 1)), srgbToLinear(clamp(rgb[2], 0, 1))];
}

function makeColor(THREE, rgb) {
    const l = linearRgb(rgb);
    return new THREE.Color().setRGB(l[0], l[1], l[2], THREE.LinearSRGBColorSpace);
}

function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function wrapInt(i, period) {
    return ((i % period) + period) % period;
}

function periodicValueNoise(x, y, px, py, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const x0 = wrapInt(ix, px);
    const x1 = wrapInt(ix + 1, px);
    const y0 = wrapInt(iy, py);
    const y1 = wrapInt(iy + 1, py);
    return lerp(
        lerp(hash2(x0, y0, seed), hash2(x1, y0, seed), ux),
        lerp(hash2(x0, y1, seed), hash2(x1, y1, seed), ux),
        uy
    );
}

/** Strictly tile-periodic fBm: exact same value AND derivative at u=0,1 and v=0,1. */
function periodicFbm(u, v, basePeriod, seed, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let p = basePeriod;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
        sum += periodicValueNoise(u * p, v * p, p, p, seed + i * 977) * amp;
        norm += amp;
        amp *= 0.5;
        p *= 2;
    }
    return sum / norm;
}

/** C1 border-pinning envelope: equals 0 AND has zero derivative at t=0 and t=1. */
function pinEdge(t) {
    const s = Math.sin(Math.PI * clamp(t, 0, 1));
    return s * s;
}

function pinC1(u, v) {
    return pinEdge(u) * pinEdge(v);
}

function seededRng(seed) {
    let s = (Math.imul(seed | 0, 747796405) + 2891336453) >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

/** Signed distance inside a segment capsule (positive inside radius `r`). */
function sdSegment(u, v, ax, ay, bx, by, r) {
    const pax = u - ax;
    const pay = v - ay;
    const bax = bx - ax;
    const bay = by - ay;
    const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay || 1e-6), 0, 1);
    return r - Math.hypot(pax - bax * h, pay - bay * h);
}

/** Signed distance inside an axis-aligned box expanded by radius `r`. */
function sdBox(u, v, x0, y0, x1, y1, r) {
    const cx = (x0 + x1) * 0.5;
    const cy = (y0 + y1) * 0.5;
    const hx = (x1 - x0) * 0.5;
    const hy = (y1 - y0) * 0.5;
    const dx = Math.abs(u - cx) - hx;
    const dy = Math.abs(v - cy) - hy;
    const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    const inside = Math.min(Math.max(dx, dy), 0);
    return r - (outside + inside);
}

/**
 * Build paired color + mask meshes for a skirted tile relief.
 * `viewportTileScale = 1.0` for 48x48 tiles; `64 / 48` for 64x64 skirted cliff tiles.
 * Mesh always extends beyond the camera frustum so edge normals and shadows stay continuous.
 */
function buildTileRelief(THREE, segs, sampler, roughness = 0.88, metalness = 0.04, flatShading = false, {
    viewportTileScale = 1.0,
    pad = 1.44,
    lockScreenY = true
} = {}) {
    const geo = new THREE.PlaneGeometry(pad, Math.SQRT2 * pad, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const masks = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
        const uRaw = pos.getX(i) * viewportTileScale + 0.5;
        const vRaw = (pos.getZ(i) / Math.SQRT2) * viewportTileScale + 0.5;
        const s = sampler(uRaw, vRaw);
        pos.setY(i, s.h);
        if (lockScreenY) {
            // Exact 45° oblique compensation: screen Y stays locked to tile UV grid
            pos.setZ(i, pos.getZ(i) + s.h);
        }
        const l = linearRgb(s.rgb);
        colors[i * 3] = l[0];
        colors[i * 3 + 1] = l[1];
        colors[i * 3 + 2] = l[2];
        const a = clamp(s.a ?? 1, 0, 1);
        masks[i * 3] = a;
        masks[i * 3 + 1] = a;
        masks[i * 3 + 2] = a;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const maskGeo = geo.clone();
    maskGeo.setAttribute("color", new THREE.BufferAttribute(masks, 3));

    const colorMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness,
        metalness,
        flatShading
    }));
    colorMesh.castShadow = true;
    colorMesh.receiveShadow = true;

    const maskMesh = new THREE.Mesh(maskGeo, new THREE.MeshBasicMaterial({
        vertexColors: true,
        toneMapped: false
    }));
    return { colorMesh, maskMesh };
}

function addRockChunk(colorGroup, maskGroup, THREE, colorMat, maskMat, u, v, h, r, rng, scale = 1, sx = 1, sy = 0.72, sz = 1) {
    const geo = new THREE.DodecahedronGeometry(r, 0);
    const cm = new THREE.Mesh(geo, colorMat);
    const x = (u - 0.5) / scale;
    const z = (v - 0.5) * Math.SQRT2 / scale + h;
    cm.position.set(x, h, z);
    cm.rotation.set(rng() * 1.4, rng() * Math.PI * 2, rng() * 1.4);
    cm.scale.set(sx * (0.82 + rng() * 0.4), sy * (0.72 + rng() * 0.45), sz * (0.82 + rng() * 0.4));
    cm.castShadow = true;
    cm.receiveShadow = true;
    colorGroup.add(cm);

    if (maskGroup) {
        const mm = new THREE.Mesh(geo, maskMat);
        mm.position.copy(cm.position);
        mm.rotation.copy(cm.rotation);
        mm.scale.copy(cm.scale);
        maskGroup.add(mm);
    }
}

function rockColorFromSlope(pal, t, strata, crack, lipBoost) {
    let rgb = mixRgb(pal.rockDark, pal.rockMid, smoothstep(0.08, 0.46, t));
    rgb = mixRgb(rgb, pal.rockLit, smoothstep(0.44, 0.84, t));
    rgb = mixRgb(rgb, pal.lipLit, strata * 0.28);
    rgb = mixRgb(rgb, pal.rockDark, crack * 0.48);
    rgb = mixRgb(rgb, pal.rimTop, smoothstep(0.86, 0.98, t) * 0.55);
    rgb = mixRgb(rgb, pal.lipLit, lipBoost * 0.52);
    return rgb;
}

/** Shared periodic base sampler for quarry `bench-flat` and `deep-floor` (guarantees < 2/255 border diffs). */
function sampleQuarryFloor(pal, isDeep, u, v, frame, seedBase) {
    const base = isDeep ? pal.deepFloor : pal.benchFloor;
    const alt = isDeep ? pal.deepAlt : pal.benchAlt;
    const n = periodicFbm(u, v, 4, seedBase, 4);
    const hi = periodicFbm(u, v, 8, seedBase + 503, 3);
    const pin = pinC1(u, v);
    const vNoise = periodicFbm(u + frame * 0.27, v + frame * 0.19, 4, seedBase + 71, 3);

    let rgb = mixRgb(alt, base, 0.32 + n * 0.56);
    rgb = mixRgb(rgb, pal.lipLit, (hi - 0.5) * 0.14);
    if (frame === 1) rgb = mixRgb(rgb, pal.rubble, smoothstep(0.58, 0.80, vNoise) * 0.22 * pin);
    if (frame === 2) rgb = mixRgb(rgb, pal.rockDark, smoothstep(0.56, 0.78, vNoise) * 0.34 * pin);
    if (frame === 3) rgb = mixRgb(rgb, pal.lipLit, smoothstep(0.60, 0.82, vNoise) * 0.22 * pin);
    const h = (n - 0.5) * 0.022 + (hi - 0.5) * 0.012 + (vNoise - 0.5) * 0.02 * pin;
    return { rgb, h };
}

const RIM_ARC = 0.42;
/** Distance to the edge of a quarter plane with a wide round corner; `a` and `b` are the distances inside its two sides. */
function quarterField(a, b) {
    const x = RIM_ARC - a;
    const y = RIM_ARC - b;
    return RIM_ARC - Math.hypot(Math.max(x, 0), Math.max(y, 0)) - Math.min(Math.max(x, y), 0);
}

/**
 * Signed field for any of the 81 valid 8-neighbor cliff codes.
 * Uses smooth maximum of central hub, active cardinal arms, active 2x2 plateau
 * quadrants, and 1-tile diagonal links. Opposite-half features never disturb
 * shared tile boundaries.
 */
function cliffField8(code, u, v) {
    const n = (code & 1) !== 0;
    const e = (code & 2) !== 0;
    const s = (code & 4) !== 0;
    const w = (code & 8) !== 0;
    const cNW = (code & 16) !== 0;
    const cNE = (code & 32) !== 0;
    const cSE = (code & 64) !== 0;
    const cSW = (code & 128) !== 0;

    const tl2x2 = n && w && cNW;
    const tr2x2 = n && e && cNE;
    const br2x2 = s && e && cSE;
    const bl2x2 = s && w && cSW;

    const nwDiag = !n && !w && cNW;
    const neDiag = !n && !e && cNE;
    const seDiag = !s && !e && cSE;
    const swDiag = !s && !w && cSW;

    const rCard = 0.08;
    const rDiag = 0.075;
    const ext = 0.48;
    const hasCard = n || e || s || w;
    const hasDiag = nwDiag || neDiag || seDiag || swDiag;

    // The rim of a plateau: one, two or three of the four quarters are high ground and nothing else touches the tile.
    // Its line is a straight edge or a wide arc, so that a diagonal rim runs in waves and not in right angles (M100).
    const quads = [tl2x2, tr2x2, br2x2, bl2x2];
    const high = quads.filter(Boolean).length;
    const cards = [n, e, s, w].filter(Boolean).length;
    if (high === 1 && cards === 2) {
        return quarterField(tl2x2 || bl2x2 ? 0.5 + rCard - u : u - 0.5 + rCard, tl2x2 || tr2x2 ? 0.5 + rCard - v : v - 0.5 + rCard);
    }
    if (high === 2 && cards === 3) {
        if (tl2x2 && tr2x2) return 0.5 + rCard - v;
        if (bl2x2 && br2x2) return v - 0.5 + rCard;
        if (tl2x2 && bl2x2) return 0.5 + rCard - u;
        if (tr2x2 && br2x2) return u - 0.5 + rCard;
    }
    if (high === 3) {
        return -quarterField(!tl2x2 || !bl2x2 ? 0.5 - rCard - u : u - 0.5 - rCard, !tl2x2 || !tr2x2 ? 0.5 - rCard - v : v - 0.5 - rCard);
    }

    let d = -Math.hypot(u - 0.5, v - 0.5) + (hasCard ? 0.09 : hasDiag ? 0.075 : 0.14);

    if (n) d = smax(d, sdSegment(u, v, 0.5, 0.5, 0.5, -ext, rCard), 0.07);
    if (e) d = smax(d, sdSegment(u, v, 0.5, 0.5, 1 + ext, 0.5, rCard), 0.07);
    if (s) d = smax(d, sdSegment(u, v, 0.5, 0.5, 0.5, 1 + ext, rCard), 0.07);
    if (w) d = smax(d, sdSegment(u, v, 0.5, 0.5, -ext, 0.5, rCard), 0.07);

    if (tl2x2) d = smax(d, sdBox(u, v, -ext, -ext, 0.5, 0.5, rCard), 0.07);
    if (tr2x2) d = smax(d, sdBox(u, v, 0.5, -ext, 1 + ext, 0.5, rCard), 0.07);
    if (br2x2) d = smax(d, sdBox(u, v, 0.5, 0.5, 1 + ext, 1 + ext, rCard), 0.07);
    if (bl2x2) d = smax(d, sdBox(u, v, -ext, 0.5, 0.5, 1 + ext, rCard), 0.07);

    if (nwDiag && seDiag) {
        d = smax(d, sdSegment(u, v, -ext, -ext, 1 + ext, 1 + ext, rDiag), 0.06);
    } else {
        if (nwDiag) d = smax(d, sdSegment(u, v, 0.5, 0.5, -ext, -ext, rDiag), 0.07);
        if (seDiag) d = smax(d, sdSegment(u, v, 0.5, 0.5, 1 + ext, 1 + ext, rDiag), 0.07);
    }
    if (neDiag && swDiag) {
        d = smax(d, sdSegment(u, v, 1 + ext, -ext, -ext, 1 + ext, rDiag), 0.06);
    } else {
        if (neDiag) d = smax(d, sdSegment(u, v, 0.5, 0.5, 1 + ext, -ext, rDiag), 0.07);
        if (swDiag) d = smax(d, sdSegment(u, v, 0.5, 0.5, -ext, 1 + ext, rDiag), 0.07);
    }

    return d;
}

/**
 * Build one 3D cliff tile (`n-cliffs-<climate>`, 64x64 with 8 px skirt around 48x48 tile).
 * Geometry seeds depend ONLY on `(codeOrVariant, version)`, never on `climate`,
 * so temperate, desert, and winter share IDENTICAL 3D rock shapes.
 */
export function buildCliffTileFrame(THREE, { climate, variant, code, version, seed }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    const isRamp = variant.startsWith("ramp-");
    const rng = seededRng(seed + version * 499);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const opaqueMask = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(1, 1, 1, THREE.LinearSRGBColorSpace),
        toneMapped: false
    });
    const cliffScale = CLIFF_PX / TILE_PX;

    const sampler = (u, v) => {
        // Strictly periodic base rock noise shared across all adjacent cliff tiles
        const nBase = periodicFbm(u, v, 4, 3101, 4);
        const hi = periodicFbm(u, v, 8, 3709, 3);
        const rib = periodicFbm(u, v, 8, 4217, 3);
        const pin = pinC1(u, v);
        const vNoise = periodicFbm(u + version * 0.31, v + version * 0.17, 4, seed + 19, 3);

        if (isRamp) {
            const horiz = variant === "ramp-east" || variant === "ramp-west";
            const along = horiz ? u : v;
            const across = horiz ? v : u;
            const highAtZero = variant === "ramp-south" || variant === "ramp-east";
            const s = highAtZero ? along : 1 - along; // 0 = upper plateau edge, 1 = lower ground edge

            // Rock cheek flanks match classic south/north/east/west cliff profiles at across = 0 and 1
            const plateauCode = variant === "ramp-south" ? 59
                : variant === "ramp-north" ? 206
                    : variant === "ramp-east" ? 157 : 103;
            const flankD = cliffField8(plateauCode, u, v) + (nBase - 0.5) * 0.05;
            const flankT = bevelCurve(-0.34, 0.02, flankD);
            const flankBlend = smoothstep(0.16, 0.36, Math.abs(across - 0.5));
            const rampSlope = bevelCurve(0.18, 0.88, 1 - s); // 1 at plateau lip, 0 at lower ground
            const ruts = Math.exp(-(((Math.abs(across - 0.5) - 0.14) / 0.065) ** 2)) * (1 - flankBlend);

            const t = lerp(rampSlope, flankT, flankBlend);
            const strata = 0.5 + 0.5 * Math.sin((t * 10 + hi * 0.9) * Math.PI);
            const crack = smoothstep(0.64, 0.82, rib) * smoothstep(0.06, 0.25, t) * (1 - smoothstep(0.80, 0.96, t));
            const lipBoost = Math.exp(-(((t - 0.80) / 0.10) ** 2));

            let roadRgb = mixRgb(pal.road, pal.track, ruts * 0.72);
            roadRgb = mixRgb(roadRgb, pal.berm, smoothstep(0.24, 0.36, Math.abs(across - 0.5)) * (1 - flankBlend) * 0.45);
            roadRgb = mixRgb(roadRgb, pal.lipLit, (hi - 0.5) * 0.14);
            const flankRgb = rockColorFromSlope(pal, flankT, strata, crack, lipBoost);
            const rgb = mixRgb(roadRgb, flankRgb, flankBlend);

            // Fade smoothly at upper plateau end and lower ground foot,
            // matching adjacent classic cliff cheek alpha fade identically on shared flanks.
            const endFade = smoothstep(0.12, 0.28, s) * (1 - smoothstep(0.82, 0.98, s));
            const flankFade = smoothstep(0.01, 0.16, flankT) * (1 - smoothstep(0.18, 0.36, flankD));
            const a = lerp(endFade, flankFade, flankBlend);
            const h = t * 0.22 - ruts * 0.02 + (nBase - 0.5) * 0.016 + (vNoise - 0.5) * 0.014 * pin;
            return { rgb, h, a: clamp(a, 0, 1) };
        }

        const baseD = cliffField8(code, u, v);
        // Shared periodic wobble keeps every matching neighbor edge joined seamlessly;
        // per-version crag jitter is C1-pinned strictly to tile interior.
        const wobble = (nBase - 0.5) * 0.065 + (vNoise - 0.5) * 0.065 * pin;
        const d = baseD + wobble;

        // Safe slope bevel (-0.34 .. +0.02, span 0.36, hMax 0.22 -> peak |dh/dv| <= 0.75 < sqrt(2))
        const t = bevelCurve(-0.34, 0.02, d);
        const strata = 0.5 + 0.5 * Math.sin((t * 11 + hi * 1.1) * Math.PI);
        const crack = smoothstep(0.64, 0.82, rib) * smoothstep(0.05, 0.25, t) * (1 - smoothstep(0.78, 0.96, t));
        const lipBoost = Math.exp(-(((t - 0.82) / 0.11) ** 2));

        // Subtle organic rock shadow at foot; fade interior plateau top (d > 0.20) to alpha=0
        // so adjacent plateau ground tiles never show a mismatching rimTop square!
        const footAlpha = smoothstep(0.01, 0.16, t);
        const plateauInnerFade = 1 - smoothstep(0.18, 0.36, baseD);
        const a = footAlpha * plateauInnerFade;

        const h = t * 0.22 + (rib - 0.5) * 0.028 * smoothstep(0.06, 0.28, t) * (1 - smoothstep(0.80, 0.98, t)) + (vNoise - 0.5) * 0.02 * pin;
        const rgb = rockColorFromSlope(pal, t, strata, crack, lipBoost);
        return { rgb, h, a };
    };

    const { colorMesh, maskMesh } = buildTileRelief(THREE, 64, sampler, 0.89, 0.04, false, {
        viewportTileScale: cliffScale,
        pad: 1.56,
        lockScreenY: true
    });
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    // Small bevelled 3D talus boulders strictly inside [0.16, 0.84] at the lower rock foot
    const boulderMat = new THREE.MeshStandardMaterial({ color: makeColor(THREE, pal.rubble), roughness: 0.9, flatShading: true });
    const count = isRamp ? 3 : 5;
    for (let i = 0; i < count; i++) {
        const bu = 0.18 + rng() * 0.64;
        const bv = 0.18 + rng() * 0.64;
        if (!isRamp) {
            const d = cliffField8(code, bu, bv);
            if (d < -0.32 || d > -0.10) continue;
            addRockChunk(colorGroup, maskGroup, THREE, boulderMat, opaqueMask, bu, bv, 0.03, 0.032 + rng() * 0.022, rng, cliffScale);
        } else {
            const horiz = variant === "ramp-east" || variant === "ramp-west";
            const side = i % 2 === 0 ? 0.20 : 0.80;
            const ru = horiz ? bu : side;
            const rv = horiz ? side : bv;
            addRockChunk(colorGroup, maskGroup, THREE, boulderMat, opaqueMask, ru, rv, 0.04, 0.028 + rng() * 0.018, rng, cliffScale);
        }
    }

    return { colorGroup, maskGroup };
}

/**
 * Build one `n-quarry-<climate>` tile (48x48, anchor [0, 0]):
 *  - `bench-flat`, `deep-floor`: strictly periodic rock/earth floors
 *  - `bench-m1..m14`, `deep-m1..m14`: DS15 16-corner-mask stepped rock rims,
 *    transparent outside their jagged crest, blending cleanly into `bench-flat` / `deep-floor`
 *  - `ramp-{north,south,east,west}`: `frame = stage * 4 + lane` (`stage`: 0=mouth, 1=grade, 2=toe; `lane`: 0..3)
 *  - `haul-track`: alpha-feathered worn wheel ruts over `deep-floor` (`0=ns, 1=ew, 2=hub, 3=turn`)
 */
export function buildQuarryTileFrame(THREE, { climate, animation, frame, seed }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    const rng = seededRng(seed + frame * 389);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const opaqueMask = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(1, 1, 1, THREE.LinearSRGBColorSpace),
        toneMapped: false
    });

    const isBenchMask = animation.startsWith("bench-m");
    const isDeepMask = animation.startsWith("deep-m");
    const isMaskEdge = isBenchMask || isDeepMask;
    const isRamp = animation.startsWith("ramp-");
    const isHaul = animation === "haul-track";
    const isFlatFloor = animation === "bench-flat" || animation === "deep-floor";
    const isTransparent = isMaskEdge || isRamp || isHaul;

    const maskVal = isMaskEdge ? Number(animation.slice(isBenchMask ? 7 : 6)) : 15;
    const tl = (maskVal & 1) ? 1 : 0;
    const tr = (maskVal & 2) ? 1 : 0;
    const br = (maskVal & 4) ? 1 : 0;
    const bl = (maskVal & 8) ? 1 : 0;

    // Shared periodic noise seeds so floor edges match mask interiors identically
    const benchSeed = 5113;
    const deepSeed = 5711;

    const sampler = (u, v) => {
        const hi = periodicFbm(u, v, 8, 6101, 3);
        const rib = periodicFbm(u, v, 8, 6421, 3);
        const pin = pinC1(u, v);

        if (isFlatFloor) {
            const isDeep = animation === "deep-floor";
            const f = sampleQuarryFloor(pal, isDeep, u, v, frame, isDeep ? deepSeed : benchSeed);
            return { rgb: f.rgb, h: f.h, a: 1 };
        }

        if (isHaul) {
            // Directional 1-tile tapered rut continuation matching ramp lanes 1 & 2 identically
            const horiz = frame === 2 || frame === 3;
            const across = horiz ? v : u;
            const along = horiz ? u : v;
            const inward = (frame === 0 || frame === 2) ? along : 1 - along; // 0=meets ramp toe, 1=pit floor fade
            const rut = Math.exp(-(((Math.abs(across - 0.5) - 0.16) / 0.09) ** 2));
            const rgb = mixRgb(pal.deepFloor, pal.track, 0.72 * rut);
            const a = rut * 0.30 * smoothstep(0.0, 0.18, inward) * (1 - smoothstep(0.28, 0.90, inward));
            return { rgb, h: -rut * 0.012 * (1 - inward), a };
        }

        if (isRamp) {
            const dir = animation.slice(5);
            const horiz = dir === "east" || dir === "west";
            const along = horiz ? u : v;
            const across = horiz ? v : u;
            const inward = (dir === "north" || dir === "west") ? along : 1 - along; // 0=outer ground, 1=pit floor
            const stage = Math.floor(frame / 4); // 0=mouth, 1=grade, 2=toe
            const lane = frame % 4;              // 0..3 across the 4-tile ramp
            const xAcross = (lane + across) / 4; // continuous [0..1] across entire 4-tile ramp!

            // Two 2x-truck lanes centered at xAcross=0.25 and 0.75 with 0.68-tile wheel spacing (0.085 in xAcross)
            // so all three inter-lane seams (0.25, 0.50, 0.75) sit on flat zero-slope gravel!
            const rutL = Math.exp(-(((Math.abs(xAcross - 0.25) - 0.085) / 0.022) ** 2));
            const rutR = Math.exp(-(((Math.abs(xAcross - 0.75) - 0.085) / 0.022) ** 2));
            const ruts = Math.max(rutL, rutR);
            const bermOuter = smoothstep(0.14, 0.04, Math.min(xAcross, 1 - xAcross));
            const bermAlpha = smoothstep(0.02, 0.09, Math.min(xAcross, 1 - xAcross));
            const corridorMask = Math.max(
                Math.exp(-(((xAcross - 0.25) / 0.17) ** 2)),
                Math.exp(-(((xAcross - 0.75) / 0.17) ** 2))
            );

            // Longitudinal grade pinned to canonical midGrade=0.50 at stage 1 borders so
            // 0, 1, 2, or 3 stacked middle rows match mouth (0) and toe (2) with 0.0 seam!
            let grade;
            let a;
            let bermEff = bermOuter;
            if (stage === 0) {
                grade = lerp(0.0, 0.50, bevelCurve(0.0, 1.0, inward));
                const cornerFade = smoothstep(0.42, 0.98, inward);
                const trackFade = corridorMask * smoothstep(0.06, 0.88, inward);
                bermEff = bermOuter * cornerFade;
                a = bermAlpha * Math.max(cornerFade, trackFade);
            } else if (stage === 1) {
                grade = 0.50 + (inward - 0.5) * 0.08 * pinEdge(inward);
                a = bermAlpha;
            } else {
                grade = lerp(0.50, 1.0, bevelCurve(0.0, 1.0, inward));
                const roadAlpha = 1 - smoothstep(0.08, 0.94, inward);
                bermEff = bermOuter * roadAlpha;
                a = bermAlpha * roadAlpha;
            }

            // Stage 0 blends smoothly from climate ground -> road -> deepFloor
            const startRgb = stage === 0 ? pal.ground : pal.benchFloor;
            let rgb = grade <= 0.5
                ? mixRgb(startRgb, pal.road, grade * 2)
                : mixRgb(pal.road, pal.deepFloor, (grade - 0.5) * 2);
            rgb = mixRgb(rgb, pal.track, ruts * 0.26 * (0.76 + 0.24 * hi) * (1 - bermEff));
            rgb = mixRgb(rgb, pal.berm, bermEff * 0.22);
            rgb = mixRgb(rgb, pal.lipLit, (hi - 0.5) * 0.10);

            const h = lerp(0.10, -0.04, grade) + bermEff * 0.05 - ruts * 0.010 + (hi - 0.5) * 0.012 * pinEdge(across);
            return { rgb, h, a };
        }

        // DS15 16-corner-mask stepped terrace wall (`bench-m1..m14` and `deep-m1..m14`)
        // C1 Hermite coordinates ensure zero normal crease across every shared tile edge!
        const eu = clamp(u, 0, 1);
        const ev = clamp(v, 0, 1);
        const su = eu * eu * (3 - 2 * eu);
        const sv = ev * ev * (3 - 2 * ev);
        const bilinear = tl * (1 - su) * (1 - sv)
            + tr * su * (1 - sv)
            + br * su * sv
            + bl * (1 - su) * sv;
        // Shared periodic wobble keeps every matching neighbor edge pinned identically
        const bNoise = periodicFbm(u, v, 4, 6701, 3);
        const vNoise = periodicFbm(u + frame * 0.31, v + frame * 0.19, 4, seed + 17, 3);
        const b = bilinear + (bNoise - 0.5) * 0.09 * pinEdge(u) * pinEdge(v) + (vNoise - 0.5) * 0.06 * pin;

        // Safe slope bevel across b ∈ [0.34, 0.72] (span 0.38, drop 0.22 -> max |dh/dv| <= 0.78 < sqrt(2))
        const t = bevelCurve(0.34, 0.72, b);
        const strata = 0.5 + 0.5 * Math.sin((t * 10 + hi * 1.1) * Math.PI);
        const crack = smoothstep(0.62, 0.80, rib) * smoothstep(0.08, 0.28, t) * (1 - smoothstep(0.75, 0.95, t));

        const topHeight = isBenchMask ? 0.20 : 0.15;
        const floorData = sampleQuarryFloor(pal, isDeepMask, u, v, 0, isDeepMask ? deepSeed : benchSeed);
        const h = lerp(topHeight, floorData.h, t) + (rib - 0.5) * 0.022 * smoothstep(0.08, 0.30, t) * (1 - smoothstep(0.74, 0.96, t));

        const lipRgb = isBenchMask ? pal.lipLit : pal.rubble;
        const wallLit = isBenchMask ? pal.rockLit : pal.rockMid;
        const wallDark = isBenchMask ? pal.rockMid : pal.rockDark;
        const rimOuter = isBenchMask ? pal.rimTop : pal.benchFloor;

        let rgb;
        if (t < 0.18) {
            rgb = mixRgb(rimOuter, lipRgb, smoothstep(0.0, 0.18, t));
        } else if (t < 0.76) {
            const wt = (t - 0.18) / 0.58;
            rgb = mixRgb(lipRgb, wallLit, smoothstep(0.0, 0.22, wt));
            rgb = mixRgb(rgb, wallDark, smoothstep(0.32, 0.95, wt));
            rgb = mixRgb(rgb, lipRgb, strata * 0.25);
            rgb = mixRgb(rgb, pal.rockDark, crack * 0.45);
        } else {
            rgb = mixRgb(wallDark, floorData.rgb, smoothstep(0.76, 1.0, t));
        }
        // BOTH bench-m* and deep-m* are alpha-transparent outside their jagged rock lip!
        const a = smoothstep(0.24, 0.36, b);
        return { rgb, h, a };
    };

    const { colorMesh, maskMesh } = buildTileRelief(THREE, 64, sampler, 0.90, 0.04, false, {
        viewportTileScale: 1.0,
        pad: 1.44,
        lockScreenY: true
    });
    colorGroup.add(colorMesh);
    if (isTransparent) maskGroup.add(maskMesh);
    else maskGroup.add(new THREE.Mesh(colorMesh.geometry.clone(), opaqueMask));

    // Loose talus rubble chunks strictly inside the excavated pit side of terrace walls & rubble floor frames
    const rubbleMat = new THREE.MeshStandardMaterial({
        color: makeColor(THREE, isDeepMask || animation === "deep-floor" ? pal.rockMid : pal.rubble),
        roughness: 0.92,
        flatShading: true
    });
    const rubbleCount = isMaskEdge ? 7 : isFlatFloor && frame === 1 ? 8 : isRamp && (frame % 4 === 0 || frame % 4 === 3) ? 4 : 0;
    for (let i = 0; i < rubbleCount; i++) {
        const bu = 0.16 + rng() * 0.68;
        const bv = 0.16 + rng() * 0.68;
        if (isMaskEdge) {
            const b = tl * (1 - bu) * (1 - bv) + tr * bu * (1 - bv) + br * bu * bv + bl * (1 - bu) * bv;
            if (b < 0.64 || b > 0.88) continue;
        }
        if (isRamp) {
            const dir = animation.slice(5);
            const horiz = dir === "east" || dir === "west";
            const lane = frame % 4;
            const across = lane === 0 ? 0.28 + rng() * 0.18 : 0.54 + rng() * 0.18;
            const ru = horiz ? bu : across;
            const rv = horiz ? across : bv;
            addRockChunk(colorGroup, maskGroup, THREE, rubbleMat, opaqueMask, ru, rv, 0.03, 0.025 + rng() * 0.018, rng, 1.0);
            continue;
        }
        addRockChunk(
            colorGroup,
            isMaskEdge ? maskGroup : null,
            THREE,
            rubbleMat,
            opaqueMask,
            bu,
            bv,
            0.02,
            0.026 + rng() * 0.022,
            rng,
            1.0
        );
    }

    return { colorGroup, maskGroup: isTransparent ? maskGroup : null };
}

/**
 * Embedded stratified 3D mineral seam (`seam-{steel,copper,concrete}-{wall,floor}`).
 * Strictly localized inside a blasted geological crevice (r <= 0.27) with ZERO
 * pale background halo, so wall seams never spill onto sand/grass outside the pit rim.
 * Frame = `state * 2 + version` where `0 = full`, `1 = half-dug`, `2 = empty`.
 */
export function buildSeamFrame(THREE, { climate, resource, placement, state, version, seed }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    const seamPal = SEAM_PALETTES[resource];
    const rng = seededRng(seed + state * 313 + version * 127);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();

    const isWall = placement === "wall";
    const fillScale = [1.0, 0.64, 0.36][state];

    const sampler = (u, v) => {
        const nx = (u - 0.5) * 2;
        const ny = (v - 0.5) * 2;
        const n = periodicFbm(u + version * 0.23, v + state * 0.19, 4, seed, 4);
        const hi = periodicFbm(u, v, 8, seed + 409, 3);
        // Tight crevice footprint (<= 0.54 in [-1..1] = radius <= 0.27 in UV = 13 px)
        const r = Math.hypot(nx * (isWall ? 0.86 : 1.00), ny * (isWall ? 1.24 : 1.08)) + (n - 0.5) * 0.24;
        const safeBox = 1 - smoothstep(0.56, 0.72, Math.max(Math.abs(nx), Math.abs(ny)));
        const env = (1 - smoothstep(0.32 * fillScale + 0.08, 0.54, r)) * safeBox;

        // Horizontal/tilted geological strata bands nestled in dark blasted bedrock socket
        const bands = 0.5 + 0.5 * Math.sin(((u * 2.0 + v * 6.5 + n * 1.1) * Math.PI));
        let rgb;
        let h;
        if (state === 2) {
            rgb = mixRgb(pal.rockDark, pal.rockMid, 0.22 + hi * 0.25);
            rgb = mixRgb(rgb, seamPal.primary, smoothstep(0.74, 0.92, bands) * 0.14);
            h = -0.06 * env;
        } else {
            const vein = smoothstep(0.34, 0.74, bands);
            rgb = mixRgb(pal.rockDark, seamPal.primary, 0.45 + vein * 0.55);
            rgb = mixRgb(rgb, seamPal.secondary, smoothstep(0.48, 0.88, 1 - bands + hi * 0.2) * (state === 0 ? 0.88 : 0.58));
            if (state === 1) rgb = mixRgb(rgb, pal.rockDark, 0.28);
            // Blend outer 30% of seam collar into surrounding bedrock face
            const outerRock = mixRgb(pal.rockDark, pal.rockMid, isWall ? 0.38 : 0.20);
            rgb = mixRgb(outerRock, rgb, smoothstep(0.18, 0.48, env));
            h = (state === 0 ? 0.045 : -0.01) * env + vein * 0.025 * env;
        }
        // Only draw pixels inside the crevice — zero pale halo around the seam
        const a = smoothstep(0.18, 0.52, env) * (state === 2 ? 0.76 : 0.96);
        return { rgb, h, a };
    };

    const { colorMesh, maskMesh } = buildTileRelief(
        THREE,
        36,
        sampler,
        state === 2 ? 0.94 : seamPal.roughness,
        state === 2 ? 0.04 : seamPal.metalness,
        false,
        { viewportTileScale: 1.0, pad: 1.1, lockScreenY: true }
    );
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    // Tilted 3D stratified ore/limestone slabs embedded tightly inside the crevice (shrink as mined out)
    const count = state === 0 ? 7 : state === 1 ? 4 : 0;
    const matA = new THREE.MeshStandardMaterial({ color: makeColor(THREE, seamPal.primary), roughness: seamPal.roughness, metalness: seamPal.metalness, flatShading: true });
    const matB = new THREE.MeshStandardMaterial({ color: makeColor(THREE, seamPal.secondary), roughness: seamPal.roughness * 0.9, metalness: seamPal.metalness, flatShading: true });
    const mm = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.96, 0.96, 0.96, THREE.LinearSRGBColorSpace), toneMapped: false });

    for (let i = 0; i < count; i++) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2 + rng() * 0.5;
        const rad = 0.04 + rng() * 0.13;
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad * (isWall ? 0.62 : 0.95) * Math.SQRT2;
        const geo = resource === "concrete"
            ? new THREE.BoxGeometry(0.10, 0.036, 0.07)
            : new THREE.BoxGeometry(0.085, 0.038, 0.065);
        const cm = new THREE.Mesh(geo, i % 2 === 0 ? matA : matB);
        const sy = state === 0 ? (isWall ? 0.055 : 0.048) : (isWall ? 0.025 : 0.018);
        cm.position.set(x, sy, z + sy);
        cm.rotation.set(0.15 + rng() * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.4);
        cm.castShadow = true;
        cm.receiveShadow = true;
        colorGroup.add(cm);

        const mMesh = new THREE.Mesh(geo, mm);
        mMesh.position.copy(cm.position);
        mMesh.rotation.copy(cm.rotation);
        maskGroup.add(mMesh);
    }

    return { colorGroup, maskGroup };
}
