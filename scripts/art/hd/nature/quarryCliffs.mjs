/**
 * Deterministic Three.js WebGL 3D geometry builder for RA04:
 *  - `n-cliffs-<climate>` (48x48, opaque, 12 CLIFF_VARIANTS = 32 frames/climate):
 *    EXACT same 3D bevelled rock geometry seeds across temperate, desert, and
 *    winter; only PBR climate materials differ.
 *  - `n-quarry-<climate>` (48x48, terraced excavations + embedded rock seams):
 *    outer `bench-*` walls with transparent ground lip outside the jagged 3D
 *    rock crest (zero blocky squares!), `bench-flat`, darker `deep-*` steps,
 *    `deep-floor`, `haul-road`, 4-lane `ramp-{north,south,east,west}`, and
 *    embedded 3D `seam-{steel,copper,concrete}-{wall,floor}` in full / half-dug / empty.
 *
 * Uses the exact 45° orthographic camera and upper-left sun of
 * `scripts/art/hd/render-hd-buildings.mjs`. Zero Math.random().
 */

export const TILE_PX = 48;

const CLIMATE_GROUND = {
    temperate: [0x5a / 255, 0x66 / 255, 0x48 / 255],
    desert: [0x9a / 255, 0x85 / 255, 0x62 / 255],
    winter: [0x9f / 255, 0xa8 / 255, 0xb0 / 255]
};

const PALETTES = {
    temperate: {
        ground: CLIMATE_GROUND.temperate,
        rimTop: [0.43, 0.48, 0.34],
        lipLit: [0.60, 0.58, 0.51],
        rockLit: [0.49, 0.47, 0.42],
        rockMid: [0.35, 0.33, 0.29],
        rockDark: [0.21, 0.19, 0.17],
        benchFloor: [0.38, 0.35, 0.30],
        benchAlt: [0.31, 0.28, 0.24],
        deepFloor: [0.24, 0.22, 0.19],
        deepAlt: [0.19, 0.17, 0.15],
        rubble: [0.48, 0.45, 0.40],
        road: [0.43, 0.39, 0.33],
        track: [0.24, 0.21, 0.18],
        berm: [0.51, 0.47, 0.40]
    },
    desert: {
        ground: CLIMATE_GROUND.desert,
        rimTop: [0.68, 0.59, 0.45],
        lipLit: [0.76, 0.66, 0.51],
        rockLit: [0.62, 0.49, 0.36],
        rockMid: [0.46, 0.35, 0.25],
        rockDark: [0.27, 0.20, 0.14],
        benchFloor: [0.53, 0.42, 0.31],
        benchAlt: [0.44, 0.34, 0.25],
        deepFloor: [0.34, 0.26, 0.19],
        deepAlt: [0.27, 0.20, 0.15],
        rubble: [0.63, 0.51, 0.38],
        road: [0.57, 0.46, 0.35],
        track: [0.33, 0.25, 0.18],
        berm: [0.67, 0.56, 0.43]
    },
    winter: {
        ground: CLIMATE_GROUND.winter,
        rimTop: [0.66, 0.70, 0.73],
        lipLit: [0.72, 0.75, 0.78],
        rockLit: [0.50, 0.54, 0.58],
        rockMid: [0.35, 0.39, 0.43],
        rockDark: [0.19, 0.22, 0.26],
        benchFloor: [0.42, 0.45, 0.49],
        benchAlt: [0.34, 0.37, 0.41],
        deepFloor: [0.26, 0.29, 0.33],
        deepAlt: [0.20, 0.23, 0.26],
        rubble: [0.55, 0.59, 0.63],
        road: [0.47, 0.51, 0.55],
        track: [0.24, 0.28, 0.32],
        berm: [0.60, 0.64, 0.68]
    }
};

const SEAM_PALETTES = {
    steel: {
        primary: [0.60, 0.25, 0.15],   // rust-red iron oxide (#9A3F26)
        secondary: [0.48, 0.53, 0.58], // metallic steel-grey (#7B8794)
        glint: [0.72, 0.77, 0.82],
        roughness: 0.62,
        metalness: 0.32
    },
    copper: {
        primary: [0.24, 0.56, 0.44],   // oxidized malachite green (#3D8E70)
        secondary: [0.83, 0.46, 0.24], // warm copper-orange (#D4763E)
        glint: [0.92, 0.62, 0.38],
        roughness: 0.52,
        metalness: 0.38
    },
    concrete: {
        primary: [0.79, 0.76, 0.70],   // bedded pale limestone (#C9C2B2)
        secondary: [0.87, 0.85, 0.79], // chalk strata (#DED8CA)
        glint: [0.92, 0.90, 0.85],
        roughness: 0.92,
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

function valueNoise(x, y, seed) {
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
    for (let i = 0; i < octaves; i++) {
        sum += valueNoise(x * freq, y * freq, seed + i * 977) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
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

/** Build paired color + mask meshes for a displaced 1x1 tile relief. */
function buildTileRelief(THREE, segs, sampler, roughness = 0.88, metalness = 0.04, flatShading = false, { skirt = true, lockScreenY = false } = {}) {
    const padX = skirt ? 1.32 : 1.0;
    const padZ = skirt ? 1.72 : 1.0;
    const geo = new THREE.PlaneGeometry(padX, Math.SQRT2 * padZ, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const masks = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
        const uRaw = pos.getX(i) + 0.5;
        const vRaw = pos.getZ(i) / Math.SQRT2 + 0.5;
        const u = clamp(uRaw, 0, 1);
        const v = clamp(vRaw, 0, 1);
        const s = sampler(u, v);
        pos.setY(i, s.h);
        if (lockScreenY) {
            // Exact 45° oblique compensation so elevated slopes never shear off the tile edge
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

function addRockChunk(colorGroup, maskGroup, THREE, colorMat, maskMat, x, y, z, r, rng, sx = 1, sy = 0.72, sz = 1) {
    const geo = new THREE.DodecahedronGeometry(r, 0);
    const cm = new THREE.Mesh(geo, colorMat);
    cm.position.set(x, y, z);
    cm.rotation.set(rng() * 1.4, rng() * Math.PI * 2, rng() * 1.4);
    cm.scale.set(sx * (0.8 + rng() * 0.45), sy * (0.7 + rng() * 0.55), sz * (0.8 + rng() * 0.45));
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

function rockColorFromSlope(pal, t, strata, crack, topColor) {
    let rgb = mixRgb(pal.rockDark, pal.rockMid, smoothstep(0.12, 0.52, t));
    rgb = mixRgb(rgb, pal.rockLit, smoothstep(0.50, 0.85, t));
    rgb = mixRgb(rgb, pal.lipLit, strata * 0.35);
    rgb = mixRgb(rgb, pal.rockDark, crack * 0.62);
    if (topColor) rgb = mixRgb(rgb, topColor, smoothstep(0.84, 0.96, t));
    return rgb;
}

/**
 * Signed distance to the cliff plateau rim in tile UV [0..1]x[0..1].
 * > 0 = upper plateau, 0 = bright cliff lip, < 0 = lower ground below cliff face.
 */
function cliffField(variant, u, v, n, seed) {
    const wobble = (n - 0.5) * 0.09;
    const pinH = Math.sin(Math.PI * u);
    const pinV = Math.sin(Math.PI * v);
    const edgeWobble = wobble * (0.4 + 0.6 * pinH * pinV);

    if (variant === "south") return (0.28 - v) + wobble * pinH;
    if (variant === "north") return (v - 0.56) + wobble * pinH;
    if (variant === "west") return (u - 0.56) + wobble * pinV;
    if (variant === "east") return (0.36 - u) + wobble * pinV;
    if (variant === "corner-nw") return Math.min(u - 0.50, v - 0.50) + edgeWobble;
    if (variant === "corner-ne") return Math.min(0.50 - u, v - 0.50) + edgeWobble;
    if (variant === "corner-sw") return Math.min(u - 0.50, 0.28 - v) + edgeWobble;
    if (variant === "corner-se") return Math.min(0.50 - u, 0.28 - v) + edgeWobble;
    void seed;
    return 0;
}

/**
 * Build one 3D cliff tile (`n-cliffs-<climate>`). Geometry seeds depend only
 * on (variant, version), so all 3 climates share IDENTICAL 3D rock silhouettes.
 */
export function buildCliffTileFrame(THREE, { climate, variant, version, seed }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    const rng = seededRng(seed + version * 499);
    const colorGroup = new THREE.Group();
    const isRamp = variant.startsWith("ramp-");

    const sampler = (u, v) => {
        const n = fbm(u * 4.5 + version * 3.1, v * 4.5 + version * 1.7, seed, 4);
        const hi = fbm(u * 10.5 + 2.3, v * 10.5 + 6.1, seed + 227, 3);
        const pin = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);

        if (isRamp) {
            const horiz = variant === "ramp-east" || variant === "ramp-west";
            const along = horiz ? u : v;
            const across = horiz ? v : u;
            const down = variant === "ramp-south" || variant === "ramp-east";
            const slope = down ? 1 - along : along;
            const cheek = smoothstep(0.32, 0.44, Math.abs(across - 0.5) + (n - 0.5) * 0.05);
            const ruts = Math.exp(-(((Math.abs(across - 0.5) - 0.14) / 0.06) ** 2));
            const h = lerp(0.0, 0.34, slope) + cheek * 0.22 * (0.45 + slope * 0.55) + (hi - 0.5) * 0.028 * pin;
            let rgb = mixRgb(pal.track, pal.road, 1 - ruts * 0.65);
            rgb = mixRgb(rgb, pal.lipLit, cheek * 0.45);
            rgb = mixRgb(rgb, pal.rockDark, cheek * smoothstep(0.45, 0.50, Math.abs(across - 0.5)) * 0.45);
            return { rgb, h: h * (0.85 + 0.15 * pin), a: 1 };
        }

        const d = cliffField(variant, u, v, n, seed);
        // Face spans ~0.58 tiles below lip so south-facing shadows & strata read loudly in greyscale
        const faceSpan = variant === "north" || variant === "corner-nw" || variant === "corner-ne" ? 0.32 : 0.54;
        const t = smoothstep(-faceSpan, 0.06, d);
        const rib = fbm(u * 13.0 + (variant === "east" || variant === "west" ? v * 2 : 0), v * 13.0, seed + 613, 3);
        const strata = 0.5 + 0.5 * Math.sin((t * 15 + hi * 1.4) * Math.PI);
        const crack = smoothstep(0.62, 0.80, rib) * (1 - smoothstep(0.82, 0.96, t)) * smoothstep(0.04, 0.22, t);
        const lipBoost = Math.exp(-(((t - 0.84) / 0.09) ** 2));

        // Subtle height taper along outer ground borders so neighbours join seamlessly
        let h = t * 0.52 + (rib - 0.5) * 0.08 * smoothstep(0.04, 0.25, t) * (1 - smoothstep(0.82, 0.98, t)) + (hi - 0.5) * 0.025 * pin;
        if (t <= 0.02) h = (hi - 0.5) * 0.015 * pin;

        let rgb;
        let a = 1;
        if (t <= 0.06) {
            rgb = mixRgb(pal.ground, pal.rockDark, smoothstep(0.0, 0.06, t) * 0.55);
            a = smoothstep(0.0, 0.08, t);
        } else {
            rgb = rockColorFromSlope(pal, t, strata, crack, pal.rimTop);
            rgb = mixRgb(rgb, pal.lipLit, lipBoost * 0.62);
            // Darken lower foot slightly for DS15 greyscale blocking clarity
            rgb = mixRgb(pal.rockDark, rgb, 0.35 + 0.65 * smoothstep(0.06, 0.68, t));
        }
        return { rgb, h, a };
    };

    const { colorMesh, maskMesh } = buildTileRelief(THREE, 44, sampler, 0.89, 0.04, false, { skirt: false, lockScreenY: true });
    colorGroup.add(colorMesh);
    const maskGroup = new THREE.Group();
    const opaqueMask = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(1, 1, 1, THREE.LinearSRGBColorSpace),
        toneMapped: false
    });
    if (isRamp) maskGroup.add(new THREE.Mesh(colorMesh.geometry.clone(), opaqueMask));
    else maskGroup.add(maskMesh);

    // Bevelled 3D talus boulders at foot of cliff face (same geometry seeds for all 3 climates)
    const boulderMat = new THREE.MeshStandardMaterial({ color: makeColor(THREE, pal.rubble), roughness: 0.9, flatShading: true });
    const count = isRamp ? 4 : 6;
    for (let i = 0; i < count; i++) {
        let bx = (rng() - 0.5) * 0.78;
        let bz = (rng() - 0.5) * 0.78;
        if (isRamp) {
            const horiz = variant === "ramp-east" || variant === "ramp-west";
            const side = i % 2 === 0 ? -0.40 : 0.40;
            bx = horiz ? (rng() - 0.5) * 0.72 : side;
            bz = horiz ? side : (rng() - 0.5) * 0.72;
        } else if (variant === "south" || variant === "corner-sw" || variant === "corner-se") {
            bz = 0.24 + rng() * 0.16;
        } else if (variant === "north") {
            bz = -0.34 + rng() * 0.18;
        } else if (variant === "west") {
            bx = -0.34 + rng() * 0.18;
        } else if (variant === "east") {
            bx = 0.24 + rng() * 0.16;
        }
        addRockChunk(colorGroup, isRamp ? null : maskGroup, THREE, boulderMat, opaqueMask, bx, 0.04, bz * Math.SQRT2 + 0.04, 0.042 + rng() * 0.032, rng);
    }

    return { colorGroup, maskGroup: isRamp ? null : maskGroup };
}

/**
 * Signed distance inside a quarry step tile (`bench-*` / `deep-*`).
 * Returns `edgeDist`: > 0 = excavated pit terrace/floor, < 0 = ground rim outside lip.
 */
function quarryStepField(dir, u, v, n) {
    const wob = (n - 0.5) * 0.16;
    const pinH = Math.sin(Math.PI * u);
    const pinV = Math.sin(Math.PI * v);
    const pin = 0.35 + 0.65 * Math.max(pinH, pinV);

    if (dir === "n") return (v - 0.28) + wob * pinH;
    if (dir === "s") return (0.72 - v) + wob * pinH;
    if (dir === "w") return (u - 0.26) + wob * pinV;
    if (dir === "e") return (0.74 - u) + wob * pinV;
    if (dir === "nw") return Math.min(u - 0.24, v - 0.26) + wob * pin;
    if (dir === "ne") return Math.min(0.76 - u, v - 0.26) + wob * pin;
    if (dir === "sw") return Math.min(u - 0.24, 0.74 - v) + wob * pin;
    if (dir === "se") return Math.min(0.76 - u, 0.74 - v) + wob * pin;
    return 1;
}

/** Build one `n-quarry-<climate>` tile (terraces, deep floor, haul road, 4-lane ramps). */
export function buildQuarryTileFrame(THREE, { climate, animation, frame, seed }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    const rng = seededRng(seed + frame * 389);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const opaqueMask = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(1, 1, 1, THREE.LinearSRGBColorSpace),
        toneMapped: false
    });

    const isBenchEdge = animation.startsWith("bench-") && animation !== "bench-flat";
    const isDeepEdge = animation.startsWith("deep-") && animation !== "deep-floor";
    const isRamp = animation.startsWith("ramp-");

    const sampler = (u, v) => {
        const n = fbm(u * 5.2 + frame * 2.7, v * 5.2 + frame * 1.9, seed, 4);
        const hi = fbm(u * 12.0 + 4.1, v * 12.0 + 1.3, seed + 503, 3);
        const pin = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);

        if (animation === "bench-flat" || animation === "deep-floor") {
            const isDeep = animation === "deep-floor";
            const base = isDeep ? pal.deepFloor : pal.benchFloor;
            const alt = isDeep ? pal.deepAlt : pal.benchAlt;
            const scuffs = fbm(u * 4.0 + frame, v * 8.0 + frame * 2, seed + 71, 3);
            let rgb = mixRgb(alt, base, 0.35 + n * 0.55);
            if (frame === 2) rgb = mixRgb(rgb, pal.rockDark, smoothstep(0.58, 0.78, scuffs) * 0.42);
            if (frame === 3) rgb = mixRgb(rgb, pal.lipLit, smoothstep(0.62, 0.82, hi) * 0.25);
            const h = (n - 0.5) * 0.055 * pin + (hi - 0.5) * 0.025 * pin;
            return { rgb, h, a: 1 };
        }

        if (animation === "haul-road") {
            const across = Math.abs(v - 0.5);
            const ruts = Math.exp(-(((across - 0.16) / 0.065) ** 2));
            const berm = smoothstep(0.32, 0.44, across);
            const h = berm * 0.08 - ruts * 0.04 + (hi - 0.5) * 0.02 * pin;
            let rgb = mixRgb(pal.road, pal.track, ruts * 0.82);
            rgb = mixRgb(rgb, pal.berm, berm * 0.65);
            if (frame % 2 === 1) rgb = mixRgb(rgb, pal.rockDark, smoothstep(0.7, 0.9, hi) * 0.2);
            return { rgb, h, a: 1 };
        }

        if (isRamp) {
            const dir = animation.slice(5);
            const horiz = dir === "east" || dir === "west";
            const along = horiz ? u : v;
            const across = horiz ? v : u;
            const down = dir === "south" || dir === "east";
            const slope = down ? 1 - along : along;
            // Frame 0..3 maps to the 4 across-ramp lanes (RAMP_WIDTH_TILES = 4)
            const isLeftEdge = frame === 0;
            const isRightEdge = frame === 3;
            const rutPos = isLeftEdge ? 0.66 : isRightEdge ? 0.34 : 0.5;
            const rut = Math.exp(-(((across - rutPos) / 0.13) ** 2)) * 0.72
                + (frame === 1 || frame === 2 ? Math.exp(-(((Math.abs(across - 0.5) - 0.24) / 0.08) ** 2)) * 0.55 : 0);
            const berm = (isLeftEdge ? smoothstep(0.30, 0.08, across) : 0) + (isRightEdge ? smoothstep(0.70, 0.92, across) : 0);
            const h = lerp(-0.18, 0.06, slope) + berm * 0.16 - rut * 0.035 + (hi - 0.5) * 0.02 * pin;
            let rgb = mixRgb(pal.road, pal.track, clamp(rut, 0, 1) * 0.78);
            rgb = mixRgb(rgb, pal.berm, berm * 0.72);
            rgb = mixRgb(rgb, pal.rockDark, berm * smoothstep(0.55, 0.95, berm) * 0.45);
            return { rgb, h, a: 1 };
        }

        // Stepped terrace wall (`bench-*` transparent outside irregular crest; `deep-*` opaque)
        const dir = animation.slice(isBenchEdge ? 6 : 5);
        const edgeDist = quarryStepField(dir, u, v, n);
        const t = smoothstep(-0.06, 0.34, edgeDist);
        const strata = 0.5 + 0.5 * Math.sin((t * 14 + hi * 1.2) * Math.PI);
        const crack = smoothstep(0.62, 0.80, fbm(u * 13, v * 13, seed + 613, 3)) * smoothstep(0.05, 0.3, t) * (1 - smoothstep(0.7, 0.95, t));

        const topLevel = isBenchEdge ? 0.38 : 0.22;
        const floorLevel = isBenchEdge ? -0.10 : -0.34;
        const h = lerp(topLevel, floorLevel, t) + (hi - 0.5) * 0.055 * (1 - t * 0.4);

        const floorRgb = isBenchEdge ? pal.benchFloor : pal.deepFloor;
        const wallLit = isBenchEdge ? pal.rockLit : pal.rockMid;
        const wallDark = isBenchEdge ? pal.rockMid : pal.rockDark;
        const lip = isBenchEdge ? pal.lipLit : pal.rubble;

        let rgb;
        if (t < 0.14) {
            rgb = mixRgb(isBenchEdge ? pal.rimTop : pal.benchFloor, lip, smoothstep(0.02, 0.14, t) * 0.8);
        } else if (t < 0.72) {
            const wt = (t - 0.14) / 0.58;
            rgb = mixRgb(lip, wallLit, smoothstep(0, 0.25, wt));
            rgb = mixRgb(rgb, wallDark, smoothstep(0.35, 0.95, wt));
            rgb = mixRgb(rgb, pal.lipLit, strata * 0.26);
            rgb = mixRgb(rgb, pal.rockDark, crack * 0.65);
        } else {
            rgb = mixRgb(pal.rockDark, floorRgb, smoothstep(0.72, 0.95, t));
        }
        // Jagged organic crest transparency on outer `bench-*` walls so grass/sand/snow meets rock with ZERO squares!
        const a = isBenchEdge ? smoothstep(-0.18, -0.02, edgeDist) : 1;
        return { rgb, h, a };
    };

    const { colorMesh, maskMesh } = buildTileRelief(THREE, 44, sampler, 0.90, 0.04, false, { skirt: false, lockScreenY: true });
    colorGroup.add(colorMesh);
    if (isBenchEdge) maskGroup.add(maskMesh);
    else maskGroup.add(new THREE.Mesh(colorMesh.geometry.clone(), opaqueMask));

    // Loose talus rubble chunks at the foot of each terrace step and on rubble floor frames
    const rubbleMat = new THREE.MeshStandardMaterial({
        color: makeColor(THREE, isDeepEdge || animation === "deep-floor" ? pal.rockMid : pal.rubble),
        roughness: 0.92,
        flatShading: true
    });
    const rubbleCount = isBenchEdge || isDeepEdge ? 10 : (animation === "bench-flat" || animation === "deep-floor") && frame === 1 ? 10 : isRamp && (frame === 0 || frame === 3) ? 5 : 2;
    const stepDir = isBenchEdge ? animation.slice(6) : isDeepEdge ? animation.slice(5) : null;
    for (let i = 0; i < rubbleCount; i++) {
        const bx = (rng() - 0.5) * 0.76;
        const bz = (rng() - 0.5) * 0.76;
        // Keep bench/deep rubble strictly on the excavated floor inside the rock crest (zero floating chunks!)
        if (isBenchEdge && quarryStepField(stepDir, bx + 0.5, bz + 0.5, 0.5) < 0.20) continue;
        const ry = isDeepEdge ? -0.26 : isBenchEdge ? -0.05 : 0.025;
        addRockChunk(
            colorGroup,
            isBenchEdge ? maskGroup : null,
            THREE,
            rubbleMat,
            opaqueMask,
            bx,
            ry,
            bz * Math.SQRT2 + ry,
            0.032 + rng() * 0.028,
            rng
        );
    }

    return { colorGroup, maskGroup: isBenchEdge ? maskGroup : null };
}

/**
 * Embedded 3D mineral seam (`seam-{steel,copper,concrete}-{wall,floor}`).
 * Frame = `state * 2 + version` where `0 = full`, `1 = half-dug`, `2 = empty`.
 */
export function buildSeamFrame(THREE, { climate, resource, placement, state, version, seed }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    const seamPal = SEAM_PALETTES[resource];
    const rng = seededRng(seed + state * 313 + version * 127);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();

    const isWall = placement === "wall";
    const fillScale = [1.0, 0.62, 0.25][state];
    const hostRock = isWall ? pal.rockMid : pal.deepFloor;

    const sampler = (u, v) => {
        const nx = (u - 0.5) * 2;
        const ny = (v - 0.5) * 2;
        const n = fbm(u * 6.0 + version * 2.4, v * 6.0 + state * 1.9, seed, 4);
        const hi = fbm(u * 13.0, v * 13.0, seed + 409, 3);
        const r = Math.hypot(nx * (isWall ? 0.92 : 1.05), ny * (isWall ? 1.25 : 1.05)) + (n - 0.5) * 0.28;
        const safeBorder = 1 - smoothstep(0.76, 0.92, Math.max(Math.abs(nx), Math.abs(ny)));
        const env = (1 - smoothstep(0.45 * fillScale + 0.14, 0.84, r)) * safeBorder;

        // Stratified vein bands embedded inside rock face/floor
        const bands = 0.5 + 0.5 * Math.sin(((u * 2.2 + v * 5.2 + n * 1.4) * Math.PI));
        let rgb;
        let h;
        if (state === 2) {
            // Empty dug-out bedrock cavity with faint residual mineral dust
            rgb = mixRgb(pal.rockDark, hostRock, 0.35 + hi * 0.3);
            rgb = mixRgb(rgb, seamPal.primary, smoothstep(0.72, 0.90, bands) * 0.16);
            h = -0.14 * env + (hi - 0.5) * 0.03 * env;
        } else {
            const vein = smoothstep(0.32, 0.72, bands);
            rgb = mixRgb(hostRock, seamPal.primary, 0.55 + vein * 0.45);
            rgb = mixRgb(rgb, seamPal.secondary, smoothstep(0.48, 0.88, 1 - bands + hi * 0.25) * (state === 0 ? 0.9 : 0.62));
            if (state === 1) rgb = mixRgb(rgb, pal.rockDark, 0.26);
            h = (state === 0 ? 0.08 : -0.02) * env + vein * 0.045 * env + (hi - 0.5) * 0.03 * env;
        }
        return { rgb, h, a: env * (state === 2 ? 0.78 : 0.96) };
    };

    const { colorMesh, maskMesh } = buildTileRelief(
        THREE,
        32,
        sampler,
        state === 2 ? 0.94 : seamPal.roughness,
        state === 2 ? 0.04 : seamPal.metalness,
        false,
        { skirt: false }
    );
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    // 3D embedded mineral outcrops / cut limestone blocks (shrink as seam is mined out)
    const count = state === 0 ? 8 : state === 1 ? 4 : 0;
    const matA = new THREE.MeshStandardMaterial({ color: makeColor(THREE, seamPal.primary), roughness: seamPal.roughness, metalness: seamPal.metalness, flatShading: true });
    const matB = new THREE.MeshStandardMaterial({ color: makeColor(THREE, seamPal.secondary), roughness: seamPal.roughness * 0.9, metalness: seamPal.metalness, flatShading: true });
    const mm = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.95, 0.95, 0.95, THREE.LinearSRGBColorSpace), toneMapped: false });

    for (let i = 0; i < count; i++) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2 + rng() * 0.6;
        const rad = 0.08 + rng() * 0.22;
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad * (isWall ? 0.65 : 1.0) * Math.SQRT2;
        const geo = resource === "concrete"
            ? new THREE.BoxGeometry(0.11, 0.055, 0.09)
            : new THREE.DodecahedronGeometry(0.055 + rng() * 0.025, 0);
        const cm = new THREE.Mesh(geo, i % 2 === 0 ? matA : matB);
        const sy = state === 0 ? (isWall ? 0.115 : 0.095) : (isWall ? 0.045 : 0.025);
        cm.position.set(x, sy, z);
        cm.rotation.set(rng() * 0.5, rng() * 3.1, rng() * 0.5);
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
