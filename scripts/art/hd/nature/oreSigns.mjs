/**
 * Deterministic Three.js WebGL 3D geometry builder for GV69:
 *  - `n-ore-signs-<climate>` (`temperate`, `desert`, `winter`), 64x64 px, anchor [0.5, 0.5]
 *
 * Follows `docs/gameplay/where-ore-lies.md` and `docs/design-system/terrain-art-spec.md`:
 *  - Ground stains & bleached caps (`stain-iron`, `stain-copper`, `stain-limestone`)
 *  - 1950s field geology survey props (`survey-stakes`, `drill-rig`, `core-box-*`, `test-shaft`)
 *  - Plain rock floor & overburden clearing (`patch-rock-floor`, `overburden-clearing`)
 *  - Thin broken pit-wall ore bands (`band-iron-wall`, `band-copper-wall`, `band-limestone-wall`, `band-coal-wall`)
 *  - Three mining country rocks & soils (`soil-ironstone`, `rocks-ironstone`,
 *    `soil-copper-mountain`, `rocks-copper-mountain`, `soil-oil-basin`, `rocks-oil-basin`)
 *
 * Nothing may look like a crystal field: zero emissive glow, zero blue/cyan hues,
 * zero pointed crystal spires, strictly matte earthy PBR materials.
 * Copper ground stain is rust/ochre/yellow gossan only — trace malachite green
 * appears ONLY inside the cut rock cylinders of `core-box-copper`.
 *
 * Strictly deterministic (zero Math.random()). Identical geometry seeds across climates.
 * Fixed upper-left sun (-10, 14, -8) matching `quarryCliffs.mjs` and `render-hd-buildings.mjs`.
 */

export const TILE_PX = 48;
export const SIGN_PX = 64;
export const SIGN_WORLD_SPAN = SIGN_PX / TILE_PX; // 1.3333 tile units wide/tall

export const ORE_SIGN_SPECS = Object.freeze([
    // Ground stains & bleached caps (softly feathered over deep floor or terrain ground)
    { name: "stain-iron", kind: "stain", ore: "iron", frames: 4, baseSeed: 31000 },
    { name: "stain-copper", kind: "stain", ore: "copper", frames: 4, baseSeed: 31400 },
    { name: "stain-limestone", kind: "stain", ore: "limestone", frames: 4, baseSeed: 31800 },

    // Survey & field geology props (1950s exploration gear)
    { name: "survey-stakes", kind: "stakes", frames: 4, baseSeed: 32200 },
    { name: "drill-rig", kind: "drill", frames: 4, baseSeed: 32600 },
    { name: "core-box-iron", kind: "corebox", ore: "iron", frames: 2, baseSeed: 33000 },
    { name: "core-box-copper", kind: "corebox", ore: "copper", frames: 2, baseSeed: 33300 },
    { name: "core-box-limestone", kind: "corebox", ore: "limestone", frames: 2, baseSeed: 33600 },
    { name: "core-box-rock", kind: "corebox", ore: "rock", frames: 2, baseSeed: 33900 },
    { name: "test-shaft", kind: "shaft", frames: 4, baseSeed: 34200 },

    // Buried patch plain rock floor & overburden clearing (replaces coloured seam-* tiles)
    { name: "patch-rock-floor", kind: "patch-rock", frames: 4, baseSeed: 34600 },
    { name: "overburden-clearing", kind: "clearing", frames: 4, baseSeed: 35000 },

    // Thin broken geological bands for the lowest pit wall (EC46 / M54)
    { name: "band-iron-wall", kind: "wall-band", ore: "iron", frames: 4, baseSeed: 35400 },
    { name: "band-copper-wall", kind: "wall-band", ore: "copper", frames: 4, baseSeed: 35800 },
    { name: "band-limestone-wall", kind: "wall-band", ore: "limestone", frames: 4, baseSeed: 36200 },
    { name: "band-coal-wall", kind: "wall-band", ore: "coal", frames: 4, baseSeed: 36600 },

    // Rocks and soil for ironstone country, copper mountain, and oil basin (M53)
    { name: "soil-ironstone", kind: "soil", country: "ironstone", frames: 4, baseSeed: 37000 },
    { name: "rocks-ironstone", kind: "rocks", country: "ironstone", frames: 4, baseSeed: 37400 },
    { name: "soil-copper-mountain", kind: "soil", country: "copper-mountain", frames: 4, baseSeed: 37800 },
    { name: "rocks-copper-mountain", kind: "rocks", country: "copper-mountain", frames: 4, baseSeed: 38200 },
    { name: "soil-oil-basin", kind: "soil", country: "oil-basin", frames: 4, baseSeed: 38600 },
    { name: "rocks-oil-basin", kind: "rocks", country: "oil-basin", frames: 4, baseSeed: 39000 }
]);

const PALETTES = {
    temperate: {
        deepFloor: [0.26, 0.24, 0.21],
        deepAlt: [0.21, 0.19, 0.17],
        rockLit: [0.47, 0.44, 0.39],
        rockMid: [0.35, 0.33, 0.29],
        rockDark: [0.21, 0.19, 0.17],
        ironStain: [0.47, 0.23, 0.16],
        ironStainSoft: [0.39, 0.25, 0.19],
        copperRust: [0.50, 0.31, 0.17],
        copperOchre: [0.57, 0.45, 0.22],
        limeBleach: [0.64, 0.62, 0.56],
        limeDust: [0.53, 0.51, 0.46],
        ironSoil: [0.45, 0.24, 0.18],
        copperSoil: [0.49, 0.35, 0.21],
        saltPatch: [0.63, 0.61, 0.56],
        oilSeep: [0.16, 0.14, 0.12],
        ironRock: [0.37, 0.23, 0.19],
        ironRockLit: [0.49, 0.31, 0.25],
        copperRock: [0.46, 0.34, 0.24],
        copperRockLit: [0.57, 0.43, 0.31],
        shaleRock: [0.54, 0.52, 0.47],
        shaleRockLit: [0.66, 0.64, 0.58],
        coalDark: [0.11, 0.11, 0.12],
        coalSheen: [0.19, 0.18, 0.19],
        wood: [0.46, 0.34, 0.21],
        woodDark: [0.29, 0.21, 0.13],
        woodLight: [0.59, 0.47, 0.32],
        steel: [0.41, 0.43, 0.44],
        steelDark: [0.24, 0.25, 0.26],
        rigPaint: [0.42, 0.45, 0.34],
        rustMetal: [0.46, 0.28, 0.18],
        mudCollar: [0.31, 0.26, 0.20]
    },
    desert: {
        deepFloor: [0.35, 0.28, 0.22],
        deepAlt: [0.28, 0.22, 0.17],
        rockLit: [0.60, 0.48, 0.36],
        rockMid: [0.45, 0.35, 0.26],
        rockDark: [0.27, 0.20, 0.15],
        ironStain: [0.53, 0.26, 0.17],
        ironStainSoft: [0.49, 0.31, 0.22],
        copperRust: [0.56, 0.35, 0.19],
        copperOchre: [0.64, 0.50, 0.25],
        limeBleach: [0.74, 0.69, 0.60],
        limeDust: [0.64, 0.58, 0.49],
        ironSoil: [0.54, 0.29, 0.20],
        copperSoil: [0.58, 0.41, 0.24],
        saltPatch: [0.73, 0.69, 0.61],
        oilSeep: [0.19, 0.16, 0.13],
        ironRock: [0.46, 0.27, 0.20],
        ironRockLit: [0.58, 0.35, 0.26],
        copperRock: [0.55, 0.40, 0.27],
        copperRockLit: [0.67, 0.50, 0.35],
        shaleRock: [0.66, 0.60, 0.51],
        shaleRockLit: [0.76, 0.70, 0.61],
        coalDark: [0.14, 0.12, 0.12],
        coalSheen: [0.23, 0.20, 0.19],
        wood: [0.52, 0.38, 0.24],
        woodDark: [0.34, 0.24, 0.15],
        woodLight: [0.66, 0.53, 0.37],
        steel: [0.45, 0.44, 0.42],
        steelDark: [0.27, 0.26, 0.25],
        rigPaint: [0.51, 0.47, 0.35],
        rustMetal: [0.52, 0.31, 0.19],
        mudCollar: [0.42, 0.33, 0.24]
    },
    winter: {
        deepFloor: [0.29, 0.32, 0.36],
        deepAlt: [0.23, 0.26, 0.30],
        rockLit: [0.50, 0.54, 0.58],
        rockMid: [0.37, 0.41, 0.45],
        rockDark: [0.22, 0.25, 0.29],
        ironStain: [0.48, 0.26, 0.21],
        ironStainSoft: [0.43, 0.31, 0.28],
        copperRust: [0.51, 0.34, 0.22],
        copperOchre: [0.58, 0.48, 0.29],
        limeBleach: [0.66, 0.68, 0.70], // kept <= 68% lightness per DS03/DS15
        limeDust: [0.56, 0.58, 0.61],
        ironSoil: [0.46, 0.28, 0.24],
        copperSoil: [0.50, 0.38, 0.27],
        saltPatch: [0.65, 0.66, 0.67],
        oilSeep: [0.16, 0.16, 0.18],
        ironRock: [0.39, 0.27, 0.25],
        ironRockLit: [0.51, 0.36, 0.33],
        copperRock: [0.47, 0.38, 0.31],
        copperRockLit: [0.58, 0.47, 0.38],
        shaleRock: [0.55, 0.57, 0.60],
        shaleRockLit: [0.65, 0.67, 0.69],
        coalDark: [0.12, 0.13, 0.15],
        coalSheen: [0.21, 0.22, 0.25],
        wood: [0.44, 0.35, 0.26],
        woodDark: [0.28, 0.22, 0.16],
        woodLight: [0.57, 0.48, 0.38],
        steel: [0.42, 0.45, 0.48],
        steelDark: [0.25, 0.28, 0.31],
        rigPaint: [0.40, 0.45, 0.42],
        rustMetal: [0.46, 0.30, 0.22],
        mudCollar: [0.34, 0.36, 0.39]
    }
};

const RIBBON_COLORS = [
    [0.68, 0.22, 0.18], // muted survey red
    [0.72, 0.55, 0.18], // matte field yellow-ochre
    [0.69, 0.37, 0.16], // faded burnt orange
    [0.34, 0.46, 0.56]  // muted slate-blue (cloth tape only, matte)
];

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

function makeColor(THREE, rgb) {
    return new THREE.Color().setRGB(
        srgbToLinear(clamp(rgb[0], 0, 1)),
        srgbToLinear(clamp(rgb[1], 0, 1)),
        srgbToLinear(clamp(rgb[2], 0, 1)),
        THREE.LinearSRGBColorSpace
    );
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
        sum += valueNoise(x * freq, y * freq, seed + i * 733) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2;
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

function matteMat(THREE, rgb, roughness = 0.90, metalness = 0.03, flatShading = true) {
    return new THREE.MeshStandardMaterial({
        color: makeColor(THREE, rgb),
        roughness,
        metalness,
        flatShading
    });
}

function whiteMaskMat(THREE) {
    return new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(1, 1, 1, THREE.LinearSRGBColorSpace),
        toneMapped: false
    });
}

function addPart(colorGroup, maskGroup, THREE, geo, mat, maskMat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) {
    const cm = new THREE.Mesh(geo, mat);
    cm.position.set(x, y, z);
    cm.rotation.set(rx, ry, rz);
    cm.castShadow = cast;
    cm.receiveShadow = true;
    colorGroup.add(cm);

    if (maskGroup) {
        const mm = new THREE.Mesh(geo, maskMat);
        mm.position.copy(cm.position);
        mm.rotation.copy(cm.rotation);
        maskGroup.add(mm);
    }
    return cm;
}

function addRod(colorGroup, maskGroup, THREE, ax, ay, az, bx, by, bz, radius, mat, maskMat, segs = 6) {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-4) return null;
    const geo = new THREE.CylinderGeometry(radius, radius, len, segs);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());
    const cm = new THREE.Mesh(geo, mat);
    cm.position.copy(mid);
    cm.quaternion.copy(q);
    cm.castShadow = true;
    cm.receiveShadow = true;
    colorGroup.add(cm);
    if (maskGroup) {
        const mm = new THREE.Mesh(geo, maskMat);
        mm.position.copy(mid);
        mm.quaternion.copy(q);
        maskGroup.add(mm);
    }
    return cm;
}

function makeDeformedBoulder(THREE, radius, sx, sy, sz, seed, detail = 1) {
    const geo = new THREE.IcosahedronGeometry(radius, detail);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n = fbm(vx * 3.2 + vz * 2.1, vy * 3.0 + vx * 1.7, seed, 3);
        const k = 0.72 + n * 0.56;
        // Flatten underside gently so rocks sit grounded instead of rolling spheres
        const yFlat = vy < 0 ? vy * 0.55 : vy;
        pos.setXYZ(i, vx * k * sx, yFlat * k * sy, vz * k * sz);
    }
    geo.computeVertexNormals();
    return geo;
}

function makeSlabRock(THREE, w, h, d, seed) {
    const geo = new THREE.BoxGeometry(w, h, d, 3, 2, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n = fbm(vx * 4.5 + 1.3, vz * 4.5 + 2.7, seed, 3);
        const edge = 0.84 + n * 0.30;
        const yOff = (vy > 0 ? 1 : 0.4) * (n - 0.5) * h * 0.48;
        pos.setXYZ(i, vx * edge, vy + yOff, vz * edge);
    }
    geo.computeVertexNormals();
    return geo;
}

/**
 * Build a soft-alpha ground relief mesh (stains, bleached washes, plain rock patches,
 * soils, overburden clearing). Never touches outer 10% border of the 64x64 frame.
 */
function buildGroundPatch(THREE, segs, sampler, roughness = 0.94, metalness = 0.02, span = SIGN_WORLD_SPAN * 0.92) {
    const colorGeo = new THREE.PlaneGeometry(span, span * Math.SQRT2, segs, segs);
    colorGeo.rotateX(-Math.PI / 2);
    const maskGeo = colorGeo.clone();
    const pos = colorGeo.attributes.position;
    const mPos = maskGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const maskColors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) / span + 0.5;
        const v = pos.getZ(i) / (span * Math.SQRT2) + 0.5;
        const s = sampler(u, v);
        // Zero alpha near outer border to prevent any frame clipping
        const borderFade = smoothstep(0.03, 0.14, u) * (1 - smoothstep(0.86, 0.97, u))
            * smoothstep(0.03, 0.14, v) * (1 - smoothstep(0.86, 0.97, v));
        const a = clamp(s.a * borderFade, 0, 1);
        pos.setY(i, s.h);
        pos.setZ(i, pos.getZ(i) + s.h);
        mPos.setY(i, s.h);
        mPos.setZ(i, mPos.getZ(i) + s.h);
        colors[i * 3] = srgbToLinear(clamp(s.rgb[0], 0, 1));
        colors[i * 3 + 1] = srgbToLinear(clamp(s.rgb[1], 0, 1));
        colors[i * 3 + 2] = srgbToLinear(clamp(s.rgb[2], 0, 1));
        maskColors[i * 3] = a;
        maskColors[i * 3 + 1] = a;
        maskColors[i * 3 + 2] = a;
    }
    colorGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    colorGeo.computeVertexNormals();
    maskGeo.setAttribute("color", new THREE.BufferAttribute(maskColors, 3));

    const colorMesh = new THREE.Mesh(colorGeo, new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness,
        metalness,
        flatShading: false
    }));
    colorMesh.receiveShadow = true;
    colorMesh.castShadow = false;
    colorMesh.userData.isGroundPatch = true;

    const maskMesh = new THREE.Mesh(maskGeo, new THREE.MeshBasicMaterial({
        vertexColors: true,
        toneMapped: false
    }));
    maskMesh.userData.isGroundPatch = true;
    return { colorMesh, maskMesh };
}

function addShadowCatcher(colorGroup, THREE) {
    const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(SIGN_WORLD_SPAN * 1.4, SIGN_WORLD_SPAN * 1.8),
        new THREE.ShadowMaterial({ opacity: 0.36 })
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0;
    plane.receiveShadow = true;
    colorGroup.add(plane);
}

/**
 * Stained / bleached ground caps (`stain-iron`, `stain-copper`, `stain-limestone`).
 */
function buildStainFrame(THREE, pal, ore, frame, seed) {
    const rng = seededRng(seed + frame * 131);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const mWhite = whiteMaskMat(THREE);
    const ox = (rng() - 0.5) * 0.14;
    const oy = (rng() - 0.5) * 0.12;
    const rot = rng() * Math.PI;
    const ca = Math.cos(rot);
    const sa = Math.sin(rot);

    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 44, (u, v) => {
        const dx = (u - 0.5 - ox) * 2;
        const dy = (v - 0.5 - oy) * 2;
        const rx = dx * ca - dy * sa;
        const ry = dx * sa + dy * ca;
        const n1 = fbm(u * 5.2 + frame * 0.9, v * 5.2 + frame * 0.4, seed, 4);
        const n2 = fbm(u * 10.5 + frame * 1.7, v * 10.5, seed + 211, 3);
        const dist = Math.hypot(rx * 1.05, ry * 1.22) + (n1 - 0.5) * 0.48 + (n2 - 0.5) * 0.18;
        const core = 1 - smoothstep(0.28, 0.72, dist);
        const outer = 1 - smoothstep(0.45, 0.86, dist);

        let rgb;
        let a;
        if (ore === "iron") {
            // Deep weathered hematite/limonite gossan stain
            rgb = mixRgb(pal.ironStainSoft, pal.ironStain, smoothstep(0.25, 0.82, n1 * 0.65 + core * 0.45));
            rgb = mixRgb(rgb, pal.rockDark, smoothstep(0.68, 0.92, n2) * 0.30);
            a = (outer * 0.58 + core * 0.30) * (0.76 + 0.24 * n2);
        } else if (ore === "copper") {
            // Jarosite yellow-ochre + iron rust gossan cap — NO green on ground!
            rgb = mixRgb(pal.copperRust, pal.copperOchre, smoothstep(0.32, 0.78, n1 * 0.78 + n2 * 0.25));
            rgb = mixRgb(rgb, pal.rockMid, (1 - core) * 0.32);
            a = (outer * 0.54 + core * 0.28) * (0.75 + 0.25 * n2);
        } else {
            // Pale bleached chalk/caliche wash over limestone
            rgb = mixRgb(pal.limeDust, pal.limeBleach, smoothstep(0.28, 0.82, n1 * 0.6 + core * 0.4));
            rgb = mixRgb(rgb, pal.shaleRock, smoothstep(0.62, 0.92, n2) * 0.24);
            a = (outer * 0.52 + core * 0.28) * (0.78 + 0.22 * n1);
        }
        const h = (n2 - 0.5) * 0.015 * outer;
        return { rgb, h, a };
    }, 0.96, 0.01);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    // 3-5 tiny weathered pebbles matching the stain mineral
    const pebColor = ore === "iron" ? pal.ironRock : ore === "copper" ? pal.copperRock : pal.shaleRock;
    const pebMat = matteMat(THREE, pebColor, 0.92, 0.03);
    const count = 3 + (frame % 3);
    for (let i = 0; i < count; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = 0.08 + rng() * 0.24;
        const px = Math.cos(ang) * rad;
        const pz = Math.sin(ang) * rad * 1.1;
        const pr = 0.025 + rng() * 0.024;
        const geo = makeDeformedBoulder(THREE, pr, 1.15, 0.58, 0.95, seed + 500 + frame * 31 + i * 17, 0);
        addPart(colorGroup, maskGroup, THREE, geo, pebMat, mWhite, px, pr * 0.22, pz, 0, rng() * Math.PI, 0);
    }

    return { colorGroup, maskGroup };
}

/**
 * Country soil patches (`soil-ironstone`, `soil-copper-mountain`, `soil-oil-basin`).
 */
function buildSoilFrame(THREE, pal, country, frame, seed) {
    const rng = seededRng(seed + frame * 157);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const mWhite = whiteMaskMat(THREE);
    const rot = rng() * Math.PI;
    const ca = Math.cos(rot);
    const sa = Math.sin(rot);

    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 44, (u, v) => {
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const rx = dx * ca - dy * sa;
        const ry = dx * sa + dy * ca;
        const n1 = fbm(u * 4.8 + frame * 1.1, v * 4.8 + frame * 0.7, seed, 4);
        const n2 = fbm(u * 11.2 + frame * 0.6, v * 11.2, seed + 307, 3);
        const dist = Math.hypot(rx * 0.98, ry * 1.18) + (n1 - 0.5) * 0.45;
        const mask = 1 - smoothstep(0.32, 0.85, dist);

        let rgb;
        let a;
        let h = (n2 - 0.5) * 0.018 * mask;
        if (country === "ironstone") {
            // Rust-red Birmingham soil with fine dark ironstone grit
            rgb = mixRgb(pal.ironSoil, pal.ironStain, smoothstep(0.35, 0.80, n1));
            rgb = mixRgb(rgb, pal.coalDark, smoothstep(0.76, 0.94, n2) * 0.25);
            a = mask * (0.68 + 0.22 * n2);
        } else if (country === "copper-mountain") {
            // Bare russet-ochre gossan earth wash
            rgb = mixRgb(pal.copperSoil, pal.copperOchre, smoothstep(0.45, 0.85, n1) * 0.48);
            rgb = mixRgb(rgb, pal.rockMid, smoothstep(0.25, 0.65, 1 - n2) * 0.30);
            a = mask * (0.68 + 0.20 * n1);
        } else {
            // Oil basin: pale evaporite/salt crust + subtle matte dark tar/oil seep in center
            const seepDist = Math.hypot(rx * 1.35 + (n2 - 0.5) * 0.25, ry * 1.55);
            const seep = (frame === 1 || frame === 3) ? (1 - smoothstep(0.16, 0.44, seepDist)) : 0;
            rgb = mixRgb(pal.shaleRock, pal.saltPatch, smoothstep(0.28, 0.80, n1));
            rgb = mixRgb(rgb, pal.oilSeep, seep * 0.88);
            a = Math.max(mask * 0.72, seep * 0.92);
            h = seep * -0.01 + (1 - seep) * 0.008 * mask;
        }
        return { rgb, h, a };
    }, country === "oil-basin" ? 0.86 : 0.96, 0.01);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    // Small surface grit stones
    const stoneCol = country === "ironstone" ? pal.ironRock : country === "copper-mountain" ? pal.copperRock : pal.shaleRock;
    const stoneMat = matteMat(THREE, stoneCol, 0.92, 0.03);
    const n = 2 + (frame % 3);
    for (let i = 0; i < n; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = 0.12 + rng() * 0.24;
        const geo = makeDeformedBoulder(THREE, 0.028 + rng() * 0.018, 1.3, 0.45, 0.95, seed + 800 + frame * 19 + i * 29, 0);
        addPart(colorGroup, maskGroup, THREE, geo, stoneMat, mWhite, Math.cos(ang) * rad, 0.008, Math.sin(ang) * rad, 0, rng() * Math.PI, 0);
    }

    return { colorGroup, maskGroup };
}

/**
 * Country rocks (`rocks-ironstone`, `rocks-copper-mountain`, `rocks-oil-basin`).
 */
function buildCountryRocksFrame(THREE, pal, country, frame, seed) {
    const rng = seededRng(seed + frame * 193);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const mWhite = whiteMaskMat(THREE);
    addShadowCatcher(colorGroup, THREE);

    // Quiet contact rubble halo underneath rocks
    const haloCol = country === "ironstone" ? pal.ironSoil : country === "copper-mountain" ? pal.copperSoil : pal.limeDust;
    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 24, (u, v) => {
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const n = fbm(u * 6 + frame, v * 6, seed + 101, 3);
        const r = Math.hypot(dx * 1.15, dy * 1.35) + (n - 0.5) * 0.35;
        return { rgb: haloCol, h: 0.0, a: (1 - smoothstep(0.28, 0.68, r)) * 0.52 };
    }, 0.96, 0.01);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    if (country === "ironstone") {
        // Dark ironstone boulders + flat bedded coal-streaked shale slab
        const matIron = matteMat(THREE, pal.ironRock, 0.88, 0.08);
        const matIronLit = matteMat(THREE, pal.ironRockLit, 0.86, 0.06);
        const matCoal = matteMat(THREE, pal.coalDark, 0.80, 0.08);
        const main = makeDeformedBoulder(THREE, 0.22, 1.32, 0.68, 0.92, seed + frame * 41, 1);
        addPart(colorGroup, maskGroup, THREE, main, matIron, mWhite, -0.05, 0.08, 0.03, 0, rng() * Math.PI, 0.08);
        const seam = makeSlabRock(THREE, 0.34, 0.045, 0.19, seed + frame * 43 + 5);
        addPart(colorGroup, maskGroup, THREE, seam, matCoal, mWhite, -0.04, 0.055, 0.05, 0.08, 0.25 + rng() * 0.4, 0);
        const side = makeDeformedBoulder(THREE, 0.13, 1.15, 0.62, 0.95, seed + frame * 47 + 9, 1);
        addPart(colorGroup, maskGroup, THREE, side, matIronLit, mWhite, 0.22, 0.05, -0.06, 0, rng() * Math.PI, -0.1);
        for (let i = 0; i < 4; i++) {
            const ang = rng() * Math.PI * 2;
            const r = 0.20 + rng() * 0.16;
            const g = makeDeformedBoulder(THREE, 0.045 + rng() * 0.028, 1.2, 0.55, 0.9, seed + 600 + frame * 23 + i * 11, 0);
            addPart(colorGroup, maskGroup, THREE, g, i % 2 === 0 ? matIron : matIronLit, mWhite, Math.cos(ang) * r, 0.018, Math.sin(ang) * r, 0, rng() * Math.PI, 0);
        }
    } else if (country === "copper-mountain") {
        // Bare broken angular hill rock outcrop + fractured talus scree
        const matCop = matteMat(THREE, pal.copperRock, 0.88, 0.06);
        const matLit = matteMat(THREE, pal.copperRockLit, 0.86, 0.04);
        const matDark = matteMat(THREE, pal.rockDark, 0.92, 0.03);
        const cragCount = 2 + (frame % 2);
        for (let i = 0; i < cragCount; i++) {
            const cx = (i - (cragCount - 1) / 2) * 0.22 + (rng() - 0.5) * 0.08;
            const cz = (rng() - 0.5) * 0.16;
            const h = 0.18 + (i === 0 ? 0.10 : 0.02) + rng() * 0.06;
            const geo = makeSlabRock(THREE, 0.20 + rng() * 0.08, h, 0.16 + rng() * 0.06, seed + frame * 59 + i * 17);
            addPart(colorGroup, maskGroup, THREE, geo, i === 0 ? matCop : matLit, mWhite, cx, h * 0.34, cz, (rng() - 0.5) * 0.28, rng() * Math.PI, (rng() - 0.5) * 0.34);
        }
        // Fractured scree stones fanned downhill
        for (let i = 0; i < 6; i++) {
            const ang = rng() * Math.PI * 2;
            const r = 0.16 + rng() * 0.20;
            const geo = makeSlabRock(THREE, 0.075 + rng() * 0.045, 0.035 + rng() * 0.022, 0.06 + rng() * 0.03, seed + 700 + frame * 31 + i * 13);
            addPart(colorGroup, maskGroup, THREE, geo, i % 3 === 0 ? matDark : matLit, mWhite, Math.cos(ang) * r, 0.015, Math.sin(ang) * r, rng() * 0.2, rng() * Math.PI, (rng() - 0.5) * 0.25);
        }
    } else {
        // Oil basin: flat layered pale limestone & shale sedimentary slabs
        const matShale = matteMat(THREE, pal.shaleRock, 0.91, 0.02);
        const matShaleLit = matteMat(THREE, pal.shaleRockLit, 0.90, 0.02);
        const matMid = matteMat(THREE, pal.rockMid, 0.92, 0.02);
        const layers = 3;
        for (let i = 0; i < layers; i++) {
            const w = 0.52 - i * 0.11 + (rng() - 0.5) * 0.06;
            const d = 0.36 - i * 0.07 + (rng() - 0.5) * 0.05;
            const h = 0.048 + rng() * 0.014;
            const geo = makeSlabRock(THREE, w, h, d, seed + frame * 67 + i * 19);
            const mat = i === 1 ? matMid : i === 2 ? matShaleLit : matShale;
            addPart(colorGroup, maskGroup, THREE, geo, mat, mWhite, (rng() - 0.5) * 0.10, 0.024 + i * 0.042, (rng() - 0.5) * 0.08, 0, (rng() - 0.5) * 0.45, 0);
        }
        // Loose flat plates around the bedding stack
        for (let i = 0; i < 3; i++) {
            const ang = (i / 3) * Math.PI * 2 + rng() * 0.6;
            const r = 0.28 + rng() * 0.09;
            const geo = makeSlabRock(THREE, 0.12 + rng() * 0.05, 0.026, 0.09 + rng() * 0.03, seed + 880 + frame * 17 + i * 23);
            addPart(colorGroup, maskGroup, THREE, geo, matShaleLit, mWhite, Math.cos(ang) * r, 0.012, Math.sin(ang) * r, 0, rng() * Math.PI, 0);
        }
    }

    return { colorGroup, maskGroup };
}

/**
 * Plain rock floor over a buried ore patch (`patch-rock-floor`).
 * Quiet dark fractured bedrock so patches do NOT show bright coloured seams.
 */
function buildPatchRockFrame(THREE, pal, frame, seed) {
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 48, (u, v) => {
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const n1 = fbm(u * 5.0 + frame * 0.7, v * 5.0 + frame * 1.1, seed, 4);
        const n2 = fbm(u * 12.0 + frame * 1.5, v * 12.0, seed + 419, 3);
        // Subtle fracture lines etched across plain dark rock
        const ridge = Math.abs(fbm(u * 7.5 + frame * 0.4, v * 7.5 - frame * 0.3, seed + 827, 3) - 0.5);
        const crack = 1 - smoothstep(0.02, 0.07, ridge);
        const dist = Math.hypot(dx * 0.94, dy * 1.06) + (n1 - 0.5) * 0.32;
        const mask = 1 - smoothstep(0.46, 0.88, dist);

        let rgb = mixRgb(pal.deepAlt, pal.deepFloor, n1 * 0.85);
        rgb = mixRgb(rgb, pal.rockMid, smoothstep(0.55, 0.88, n2) * 0.42);
        rgb = mixRgb(rgb, pal.rockDark, crack * 0.55);
        const h = (n2 - 0.5) * 0.026 * mask - crack * 0.018 * mask;
        return { rgb, h, a: mask * 0.96 };
    }, 0.94, 0.03);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);
    return { colorGroup, maskGroup };
}

/**
 * Overburden clearing stages (`overburden-clearing`, 4 frames):
 *  0 = intact cracked rock cap
 *  1 = loosened fractured slabs & dust ring
 *  2 = half-cleared pit trench + rubble spoil mound
 *  3 = mostly cleared dark bedrock floor with perimeter spoil lip
 */
function buildClearingFrame(THREE, pal, frame, seed) {
    const rng = seededRng(seed + frame * 211);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const mWhite = whiteMaskMat(THREE);
    addShadowCatcher(colorGroup, THREE);

    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 44, (u, v) => {
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const n1 = fbm(u * 6.0 + frame, v * 6.0, seed, 4);
        const n2 = fbm(u * 13.0, v * 13.0 + frame, seed + 513, 3);
        const r = Math.hypot(dx * 0.98, dy * 1.12) + (n1 - 0.5) * 0.28;
        const outer = 1 - smoothstep(0.50, 0.86, r);
        const trenchR = frame === 0 ? 0 : frame === 1 ? 0.22 : frame === 2 ? 0.42 : 0.58;
        const inTrench = frame === 0 ? 0 : 1 - smoothstep(trenchR - 0.08, trenchR + 0.10, r);
        const rim = Math.max(0, outer - inTrench);

        let rgb = mixRgb(pal.deepFloor, pal.rockLit, smoothstep(0.45, 0.85, n1) * 0.55);
        // Dust lip around cleared rock
        rgb = mixRgb(rgb, pal.limeDust, rim * smoothstep(0.45, 0.8, n2) * (frame > 0 ? 0.34 : 0.12));
        // Darker rough bedrock inside the excavation cut
        rgb = mixRgb(rgb, pal.rockDark, inTrench * (0.45 + 0.25 * n2));
        const h = (0.04 * rim - 0.05 * inTrench) * (0.7 + 0.3 * n1);
        return { rgb, h, a: outer * 0.94 };
    }, 0.94, 0.02);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    const matLit = matteMat(THREE, pal.rockLit, 0.92, 0.03);
    const matMid = matteMat(THREE, pal.rockMid, 0.94, 0.02);
    const matDark = matteMat(THREE, pal.rockDark, 0.95, 0.02);
    const slabs = [
        [0, 0.02, 0.02, 0.42, 0.055, 0.32],
        [0, -0.18, -0.06, 0.20, 0.045, 0.16]
    ];
    if (frame === 0) {
        for (let i = 0; i < slabs.length; i++) {
            const [, x, z, w, h, d] = slabs[i];
            addPart(colorGroup, maskGroup, THREE, makeSlabRock(THREE, w, h, d, seed + 100 + i * 17), i === 0 ? matMid : matLit, mWhite, x, h * 0.4, z, 0, rng() * 0.3, 0);
        }
    } else if (frame === 1) {
        // Broken loosened chunks still sitting across patch
        for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2 + rng() * 0.4;
            const r = 0.08 + rng() * 0.22;
            const geo = makeSlabRock(THREE, 0.13 + rng() * 0.06, 0.042 + rng() * 0.02, 0.10 + rng() * 0.04, seed + 200 + i * 19);
            addPart(colorGroup, maskGroup, THREE, geo, i % 2 === 0 ? matLit : matMid, mWhite, Math.cos(ang) * r, 0.024, Math.sin(ang) * r, (rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.35);
        }
    } else if (frame === 2) {
        // Spoil mound pushed to one side (east/north-east) while left half opens
        const spoilGeo = makeDeformedBoulder(THREE, 0.16, 1.35, 0.72, 1.1, seed + 301, 1);
        addPart(colorGroup, maskGroup, THREE, spoilGeo, matLit, mWhite, 0.23, 0.06, -0.05, 0, 0.4, 0.12);
        for (let i = 0; i < 5; i++) {
            const ang = -0.9 + rng() * 1.9;
            const r = 0.20 + rng() * 0.18;
            const geo = makeDeformedBoulder(THREE, 0.048 + rng() * 0.026, 1.15, 0.6, 0.9, seed + 320 + i * 11, 0);
            addPart(colorGroup, maskGroup, THREE, geo, i % 2 === 0 ? matMid : matDark, mWhite, Math.cos(ang) * r, 0.02, Math.sin(ang) * r, 0, rng() * Math.PI, 0);
        }
    } else {
        // Mostly cleared dark rim with small outer spoil collar
        for (let i = 0; i < 9; i++) {
            const ang = (i / 9) * Math.PI * 2 + rng() * 0.3;
            const r = 0.34 + rng() * 0.09;
            const geo = makeDeformedBoulder(THREE, 0.042 + rng() * 0.024, 1.25, 0.52, 0.95, seed + 420 + i * 13, 0);
            addPart(colorGroup, maskGroup, THREE, geo, i % 3 === 0 ? matLit : matMid, mWhite, Math.cos(ang) * r, 0.018, Math.sin(ang) * r, 0, rng() * Math.PI, 0);
        }
    }

    return { colorGroup, maskGroup };
}

/**
 * Thin broken mineral bands etched into the lowest pit wall (`band-{iron,copper,limestone,coal}-wall`).
 * Subtle, horizontal, interrupted geological strata — never bright glowing blobs.
 */
function buildWallBandFrame(THREE, pal, ore, frame, seed) {
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();

    const bandColor = ore === "iron" ? pal.ironStain
        : ore === "copper" ? pal.copperRust
            : ore === "limestone" ? pal.limeBleach
                : pal.coalDark;
    const bandAlt = ore === "iron" ? pal.ironRockLit
        : ore === "copper" ? pal.copperOchre
            : ore === "limestone" ? pal.shaleRockLit
                : pal.coalSheen;

    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 44, (u, v) => {
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const n1 = fbm(u * 6.0 + frame * 1.1, v * 8.0, seed, 4);
        const n2 = fbm(u * 14.0 + frame * 0.5, v * 10.0, seed + 293, 3);
        // Horizontal wavy strata band window
        const wave = (n1 - 0.5) * 0.14;
        const band1 = Math.exp(-(((dy + wave + 0.18) / 0.075) ** 2));
        const band2 = Math.exp(-(((dy - wave * 0.8 - 0.14) / 0.06) ** 2));
        const breakMask = smoothstep(0.36, 0.62, fbm(u * 5.2 + frame * 2.1, v * 2.5, seed + 617, 3));
        const ends = 1 - smoothstep(0.56, 0.86, Math.abs(dx));
        const strength = Math.max(band1, band2 * 0.82) * breakMask * ends;

        // Subtle dark host-rock shadow cradle so the thin band reads crisply against pit walls
        const hostEnv = Math.exp(-(((dy + wave * 0.5) / 0.34) ** 2)) * ends;
        let rgb = mixRgb(pal.rockDark, bandColor, smoothstep(0.18, 0.72, strength));
        rgb = mixRgb(rgb, bandAlt, smoothstep(0.45, 0.85, n2) * strength * 0.55);
        const h = strength * 0.025 + (n2 - 0.5) * 0.01 * hostEnv;
        const a = Math.max(strength * 0.94, hostEnv * 0.34);
        return { rgb, h, a };
    }, ore === "coal" ? 0.78 : 0.89, ore === "coal" ? 0.06 : 0.08);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);
    return { colorGroup, maskGroup };
}

/**
 * Survey stakes with matte cloth flagging ribbons (`survey-stakes`, 4 frames).
 */
function buildSurveyStakesFrame(THREE, pal, frame, seed) {
    const rng = seededRng(seed + frame * 241);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const mWhite = whiteMaskMat(THREE);
    addShadowCatcher(colorGroup, THREE);

    const woodMat = matteMat(THREE, pal.woodLight, 0.90, 0.02);
    const woodDarkMat = matteMat(THREE, pal.woodDark, 0.92, 0.02);
    const stakeCount = frame === 0 ? 3 : frame === 1 ? 4 : frame === 2 ? 2 : 3;
    const ribbonRgb = RIBBON_COLORS[frame % RIBBON_COLORS.length];
    const ribbonMat = matteMat(THREE, ribbonRgb, 0.84, 0.01);
    const ribbonAltMat = matteMat(THREE, RIBBON_COLORS[(frame + 1) % RIBBON_COLORS.length], 0.84, 0.01);

    const positions = [
        [-0.24, 0.08],
        [0.18, -0.14],
        [0.24, 0.22],
        [-0.08, -0.24]
    ];

    // Faint disturbed earth dots beneath stakes
    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 24, (u, v) => {
        let a = 0;
        for (let i = 0; i < stakeCount; i++) {
            const [sx, sz] = positions[i];
            const pu = 0.5 + sx / (SIGN_WORLD_SPAN * 0.92);
            const pv = 0.5 + sz / (SIGN_WORLD_SPAN * 0.92 * Math.SQRT2);
            const d = Math.hypot(u - pu, v - pv);
            a = Math.max(a, (1 - smoothstep(0.03, 0.11, d)) * 0.45);
        }
        return { rgb: pal.mudCollar, h: 0.0, a };
    }, 0.96, 0.01);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    for (let i = 0; i < stakeCount; i++) {
        const [px, pz] = positions[i];
        const jx = px + (rng() - 0.5) * 0.06;
        const jz = pz + (rng() - 0.5) * 0.06;
        const h = 0.40 + rng() * 0.14;
        const tiltX = (rng() - 0.5) * 0.22;
        const tiltZ = (rng() - 0.5) * 0.26;
        const topX = jx + Math.sin(tiltZ) * h;
        const topZ = jz + Math.sin(tiltX) * h;

        // Driven wooden peg (tapered box looks crisper at low res than ultra-thin cyl)
        addRod(colorGroup, maskGroup, THREE, jx, 0.0, jz, topX, h, topZ, 0.024, i % 2 === 0 ? woodMat : woodDarkMat, mWhite, 4);

        // Small white painted stake top mark / cross-tag on first stake
        if (i === 0) {
            addPart(colorGroup, maskGroup, THREE, new THREE.BoxGeometry(0.11, 0.065, 0.022), matteMat(THREE, pal.limeBleach, 0.88, 0.01), mWhite, topX, h - 0.09, topZ + 0.015, tiltX, 0.2, tiltZ);
        }

        // Drooping cloth flagging ribbon trailing east-southeast (consistent breeze)
        const rMat = i % 2 === 0 ? ribbonMat : ribbonAltMat;
        const ribGeo = new THREE.BoxGeometry(0.16, 0.055, 0.014);
        addPart(colorGroup, maskGroup, THREE, ribGeo, rMat, mWhite, topX + 0.085, h - 0.05, topZ + 0.03, 0.15, -0.25, -0.26 + rng() * 0.18);
        const tailGeo = new THREE.BoxGeometry(0.09, 0.042, 0.012);
        addPart(colorGroup, maskGroup, THREE, tailGeo, rMat, mWhite, topX + 0.175, h - 0.10, topZ + 0.055, 0.22, -0.35, -0.58 + rng() * 0.2);
    }

    // Thin string line linking stake 0 and stake 1 on frames 0 and 1
    if (stakeCount >= 2 && (frame === 0 || frame === 1)) {
        const [ax, az] = positions[0];
        const [bx, bz] = positions[1];
        addRod(colorGroup, maskGroup, THREE, ax, 0.20, az, bx, 0.20, bz, 0.008, ribbonMat, mWhite, 4);
    }

    return { colorGroup, maskGroup };
}

/**
 * Small 1950s portable diamond-core exploration drill rig (`drill-rig`, 4 frames).
 */
function buildDrillRigFrame(THREE, pal, frame, seed) {
    const rng = seededRng(seed + frame * 263);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const mWhite = whiteMaskMat(THREE);
    addShadowCatcher(colorGroup, THREE);

    // Subtle disturbed mud/rock drill collar pad underneath
    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 28, (u, v) => {
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const n = fbm(u * 7 + frame, v * 7, seed + 17, 3);
        const r = Math.hypot(dx * 1.1, dy * 1.25) + (n - 0.5) * 0.30;
        const a = (1 - smoothstep(0.32, 0.72, r)) * 0.78;
        const rgb = mixRgb(pal.mudCollar, pal.rockMid, smoothstep(0.45, 0.85, n));
        return { rgb, h: (n - 0.5) * 0.015 * a, a };
    }, 0.94, 0.02);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    const woodMat = matteMat(THREE, pal.wood, 0.90, 0.02);
    const steelMat = matteMat(THREE, pal.steel, 0.70, 0.26);
    const darkMat = matteMat(THREE, pal.steelDark, 0.74, 0.28);
    const bodyMat = matteMat(THREE, pal.rigPaint, 0.76, 0.16);
    const rustMat = matteMat(THREE, pal.rustMetal, 0.84, 0.14);

    const yaw = (frame - 1.5) * 0.22;
    const rig = new THREE.Group();
    const rigMask = new THREE.Group();
    rig.rotation.y = yaw;
    rigMask.rotation.y = yaw;
    rig.scale.setScalar(0.86);
    rigMask.scale.setScalar(0.86);
    rig.position.set(-0.04, 0, -0.02);
    rigMask.position.set(-0.04, 0, -0.02);

    // Timber skid runners
    addPart(rig, rigMask, THREE, new THREE.BoxGeometry(0.11, 0.06, 0.68), woodMat, mWhite, -0.22, 0.03, 0.04);
    addPart(rig, rigMask, THREE, new THREE.BoxGeometry(0.11, 0.06, 0.68), woodMat, mWhite, 0.22, 0.03, 0.04);
    // Plank platform deck
    addPart(rig, rigMask, THREE, new THREE.BoxGeometry(0.58, 0.04, 0.58), woodMat, mWhite, 0, 0.075, 0.04);

    // Small 1950s diesel motor housing + exhaust + winch drum on back of skid
    addPart(rig, rigMask, THREE, new THREE.BoxGeometry(0.32, 0.22, 0.24), bodyMat, mWhite, 0, 0.20, -0.10);
    addPart(rig, rigMask, THREE, new THREE.BoxGeometry(0.10, 0.18, 0.14), rustMat, mWhite, -0.18, 0.19, -0.09);
    // Muffler stack
    addRod(rig, rigMask, THREE, -0.12, 0.30, -0.15, -0.12, 0.45, -0.15, 0.025, darkMat, mWhite, 6);
    // Winch drum
    addPart(rig, rigMask, THREE, new THREE.CylinderGeometry(0.08, 0.08, 0.24, 8), darkMat, mWhite, 0.06, 0.18, 0.08, 0, 0, Math.PI / 2);

    // Borehole casing collar in front of skid
    addPart(rig, rigMask, THREE, new THREE.CylinderGeometry(0.075, 0.09, 0.08, 8), darkMat, mWhite, 0, 0.08, 0.24);

    // Steel tripod / A-frame derrick rising over borehole
    const apexX = 0;
    const apexY = 0.88;
    const apexZ = 0.22;
    addRod(rig, rigMask, THREE, -0.25, 0.09, 0.28, apexX, apexY, apexZ, 0.024, steelMat, mWhite, 6);
    addRod(rig, rigMask, THREE, 0.25, 0.09, 0.28, apexX, apexY, apexZ, 0.024, steelMat, mWhite, 6);
    addRod(rig, rigMask, THREE, 0, 0.18, -0.18, apexX, apexY, apexZ, 0.024, steelMat, mWhite, 6);
    // Horizontal cross-brace near mid-height
    addRod(rig, rigMask, THREE, -0.14, 0.46, 0.25, 0.14, 0.46, 0.25, 0.017, steelMat, mWhite, 6);
    // Pulley sheave housing at apex
    addPart(rig, rigMask, THREE, new THREE.BoxGeometry(0.11, 0.10, 0.11), rustMat, mWhite, apexX, apexY - 0.02, apexZ);
    // Vertical steel drill rod descending into collar
    const rodOffset = (frame % 2) * 0.06;
    addRod(rig, rigMask, THREE, 0, 0.05, 0.24, 0, apexY - 0.08 + rodOffset * 0.4, 0.23, 0.018, darkMat, mWhite, 6);

    // Spare core-drill casing pipes racked on side (frames 0, 1, 2)
    if (frame < 3) {
        const leanX = 0.34;
        for (let i = 0; i < 2; i++) {
            addRod(rig, rigMask, THREE, leanX + i * 0.05, 0.04, 0.14 + (rng() - 0.5) * 0.05, 0.18 + i * 0.03, 0.58, 0.22, 0.016, steelMat, mWhite, 5);
        }
    }

    // Slight frame-variant flag/lantern marker on rig
    const flagCol = RIBBON_COLORS[frame % RIBBON_COLORS.length];
    addPart(rig, rigMask, THREE, new THREE.BoxGeometry(0.13, 0.06, 0.015), matteMat(THREE, flagCol, 0.84, 0.01), mWhite, 0.08, apexY - 0.05, apexZ, 0, 0, -0.12);

    colorGroup.add(rig);
    maskGroup.add(rigMask);
    return { colorGroup, maskGroup };
}

/**
 * Open partitioned wooden box of cylindrical stone cores (`core-box-{iron,copper,limestone,rock}`).
 * Copper core boxes show a subtle trace of malachite green INSIDE the rock cores only (M54).
 */
function buildCoreBoxFrame(THREE, pal, ore, frame, seed) {
    const rng = seededRng(seed + frame * 179);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const mWhite = whiteMaskMat(THREE);
    addShadowCatcher(colorGroup, THREE);

    const woodOuter = matteMat(THREE, pal.wood, 0.90, 0.02);
    const woodLid = matteMat(THREE, pal.woodLight, 0.89, 0.02);
    const woodDark = matteMat(THREE, pal.woodDark, 0.92, 0.02);

    const box = new THREE.Group();
    const boxMask = new THREE.Group();
    const yaw = frame === 0 ? -0.26 : 0.28;
    box.rotation.y = yaw;
    boxMask.rotation.y = yaw;
    box.scale.setScalar(0.95);
    boxMask.scale.setScalar(0.95);

    // Slight contact ground darkening directly beneath box
    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 16, (u, v) => {
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const r = Math.hypot(dx * 1.15, dy * 1.55);
        return { rgb: pal.rockDark, h: 0.0, a: (1 - smoothstep(0.32, 0.68, r)) * 0.40 };
    }, 0.96, 0.01);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    const W = 0.78;
    const D = 0.48;
    const H = 0.14;
    // Tray bottom & outer walls
    addPart(box, boxMask, THREE, new THREE.BoxGeometry(W, 0.04, D), woodDark, mWhite, 0, 0.02, 0);
    addPart(box, boxMask, THREE, new THREE.BoxGeometry(W, H, 0.04), woodOuter, mWhite, 0, H / 2, D / 2 - 0.02);
    addPart(box, boxMask, THREE, new THREE.BoxGeometry(W, H, 0.04), woodOuter, mWhite, 0, H / 2, -D / 2 + 0.02);
    addPart(box, boxMask, THREE, new THREE.BoxGeometry(0.04, H, D), woodOuter, mWhite, -W / 2 + 0.02, H / 2, 0);
    addPart(box, boxMask, THREE, new THREE.BoxGeometry(0.04, H, D), woodOuter, mWhite, W / 2 - 0.02, H / 2, 0);

    // 3 internal longitudinal wooden dividers -> 4 neat core trays
    const rowZs = [-0.145, -0.048, 0.048, 0.145];
    for (const dz of [-0.096, 0, 0.096]) {
        addPart(box, boxMask, THREE, new THREE.BoxGeometry(W - 0.07, H * 0.85, 0.024), woodLid, mWhite, 0, H * 0.44, dz);
    }

    // Propped-open wooden lid behind the core box (classic field inspection pose)
    addPart(box, boxMask, THREE, new THREE.BoxGeometry(W, 0.028, D * 0.85), woodLid, mWhite, 0, 0.24, -D / 2 - 0.12, 1.05, 0, 0);

    // Cylindrical stone cores inside each compartment (some gaps where half was assayed)
    const hostMat = matteMat(THREE, pal.rockMid, 0.89, 0.04);
    const orePalette = ore === "iron"
        ? [pal.ironRockLit, pal.ironStain, pal.rockDark]
        : ore === "copper"
            ? [pal.copperRock, [0.30, 0.50, 0.40], pal.copperOchre] // trace malachite green INSIDE cores only!
            : ore === "limestone"
                ? [pal.limeBleach, pal.shaleRockLit, pal.limeDust]
                : [pal.rockMid, pal.rockLit, pal.rockDark];

    const oreMats = orePalette.map((rgb) => matteMat(THREE, rgb, 0.85, ore === "copper" || ore === "iron" ? 0.12 : 0.02));
    for (let ri = 0; ri < 4; ri++) {
        let xCursor = -W / 2 + 0.09;
        const rz = rowZs[ri];
        let segIdx = 0;
        while (xCursor < W / 2 - 0.11) {
            const segLen = 0.10 + rng() * 0.09;
            const leaveGap = (ri === 2 && segIdx === 2 && frame === 0) || (ri === 1 && segIdx === 1 && frame === 1);
            if (!leaveGap) {
                const useOre = ore === "copper"
                    ? (segIdx % 3 === 1 ? 1 : (segIdx % 2 === 0 ? 0 : 2))
                    : ((ri + segIdx) % oreMats.length);
                const mat = segIdx === 0 && ore !== "limestone" ? hostMat : oreMats[useOre];
                const coreGeo = new THREE.CylinderGeometry(0.033, 0.033, segLen, 8);
                addPart(box, boxMask, THREE, coreGeo, mat, mWhite, xCursor + segLen / 2, 0.078, rz, 0, 0, Math.PI / 2);
            }
            xCursor += segLen + 0.022;
            segIdx++;
        }
    }

    // Wooden sample tag card resting beside box
    addPart(colorGroup, maskGroup, THREE, new THREE.BoxGeometry(0.16, 0.02, 0.11), matteMat(THREE, pal.limeBleach, 0.90, 0.01), mWhite, 0.28, 0.015, 0.34, 0, 0.22, 0);

    colorGroup.add(box);
    maskGroup.add(boxMask);
    return { colorGroup, maskGroup };
}

/**
 * Old prospect test shaft with square wooden frame, windlass, dark opening & spoil heap (`test-shaft`, 4 frames).
 */
function buildTestShaftFrame(THREE, pal, frame, seed) {
    const rng = seededRng(seed + frame * 293);
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const mWhite = whiteMaskMat(THREE);
    addShadowCatcher(colorGroup, THREE);

    // Excavated spoil collar ground pad around shaft
    const { colorMesh, maskMesh } = buildGroundPatch(THREE, 28, (u, v) => {
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const n = fbm(u * 6 + frame, v * 6, seed + 59, 3);
        const r = Math.hypot(dx * 1.05, dy * 1.18) + (n - 0.5) * 0.28;
        const a = (1 - smoothstep(0.36, 0.78, r)) * 0.85;
        const rgb = mixRgb(pal.mudCollar, pal.rockLit, smoothstep(0.45, 0.85, n) * 0.65);
        return { rgb, h: (n - 0.5) * 0.02 * a, a };
    }, 0.95, 0.02);
    colorGroup.add(colorMesh);
    maskGroup.add(maskMesh);

    const woodMat = matteMat(THREE, pal.wood, 0.90, 0.02);
    const woodDarkMat = matteMat(THREE, pal.woodDark, 0.92, 0.02);
    const woodLitMat = matteMat(THREE, pal.woodLight, 0.88, 0.02);
    const steelMat = matteMat(THREE, pal.steelDark, 0.72, 0.28);
    const spoilMat = matteMat(THREE, pal.rockMid, 0.92, 0.03);
    const pitMat = matteMat(THREE, [0.04, 0.04, 0.05], 0.98, 0.0);

    const shaft = new THREE.Group();
    const shaftMask = new THREE.Group();
    const yaw = (frame - 1.5) * 0.16;
    shaft.rotation.y = yaw;
    shaftMask.rotation.y = yaw;

    // Dark recessed shaft opening
    addPart(shaft, shaftMask, THREE, new THREE.BoxGeometry(0.44, 0.04, 0.44), pitMat, mWhite, -0.06, 0.04, 0.02, 0, 0, 0, false);

    // Timber cribbing collar beams stacked 2 high around opening
    for (let layer = 0; layer < 2; layer++) {
        const y = 0.055 + layer * 0.075;
        const m = layer === 0 ? woodDarkMat : woodMat;
        addPart(shaft, shaftMask, THREE, new THREE.BoxGeometry(0.58, 0.07, 0.08), m, mWhite, -0.06, y, 0.24);
        addPart(shaft, shaftMask, THREE, new THREE.BoxGeometry(0.58, 0.07, 0.08), m, mWhite, -0.06, y, -0.20);
        addPart(shaft, shaftMask, THREE, new THREE.BoxGeometry(0.08, 0.07, 0.56), m, mWhite, -0.32, y, 0.02);
        addPart(shaft, shaftMask, THREE, new THREE.BoxGeometry(0.08, 0.07, 0.56), m, mWhite, 0.20, y, 0.02);
    }

    // Old weathered wooden A-frame / gallows headframe
    const topY = frame === 2 ? 0.58 : 0.72; // frame 2 slightly shorter worn frame
    addRod(shaft, shaftMask, THREE, -0.28, 0.12, 0.02, -0.26, topY, 0.02, 0.036, woodLitMat, mWhite, 4);
    addRod(shaft, shaftMask, THREE, 0.16, 0.12, 0.02, 0.14, topY, 0.02, 0.036, woodLitMat, mWhite, 4);
    // Diagonal back braces
    addRod(shaft, shaftMask, THREE, -0.28, 0.12, -0.22, -0.26, topY - 0.14, 0.02, 0.026, woodMat, mWhite, 4);
    addRod(shaft, shaftMask, THREE, 0.16, 0.12, -0.22, 0.14, topY - 0.14, 0.02, 0.026, woodMat, mWhite, 4);
    // Cross-beam lintel
    addPart(shaft, shaftMask, THREE, new THREE.BoxGeometry(0.52, 0.07, 0.08), woodMat, mWhite, -0.06, topY, 0.02);

    // Hand windlass drum + rope + tiny ore bucket on rope
    addPart(shaft, shaftMask, THREE, new THREE.CylinderGeometry(0.052, 0.052, 0.42, 8), woodDarkMat, mWhite, -0.06, 0.38, 0.02, 0, 0, Math.PI / 2);
    addRod(shaft, shaftMask, THREE, 0.15, 0.38, 0.02, 0.24, 0.38, 0.02, 0.015, steelMat, mWhite, 5);
    addRod(shaft, shaftMask, THREE, 0.24, 0.38, 0.02, 0.24, 0.49, 0.02, 0.014, steelMat, mWhite, 5);
    // Rope hanging down into dark shaft
    addRod(shaft, shaftMask, THREE, -0.06, 0.38, 0.02, -0.06, 0.10, 0.02, 0.010, matteMat(THREE, pal.limeDust, 0.92, 0.0), mWhite, 4);
    // Top pulley
    addPart(shaft, shaftMask, THREE, new THREE.CylinderGeometry(0.058, 0.058, 0.04, 8), steelMat, mWhite, -0.06, topY - 0.07, 0.02, 0, 0, Math.PI / 2);

    // Spoil rock heap piled beside the shaft collar
    const heap = makeDeformedBoulder(THREE, 0.17, 1.15, 0.72, 1.05, seed + frame * 37 + 11, 1);
    addPart(shaft, shaftMask, THREE, heap, spoilMat, mWhite, 0.32, 0.06, -0.06, 0, rng() * Math.PI, 0.1);
    for (let i = 0; i < 3; i++) {
        const g = makeDeformedBoulder(THREE, 0.05 + rng() * 0.024, 1.2, 0.6, 0.9, seed + 500 + frame * 17 + i * 19, 0);
        addPart(shaft, shaftMask, THREE, g, i % 2 === 0 ? spoilMat : matteMat(THREE, pal.rockLit, 0.92, 0.02), mWhite, 0.28 + rng() * 0.18, 0.022, 0.12 + rng() * 0.16, 0, rng() * Math.PI, 0);
    }

    // Small warning/survey plank on one corner
    if (frame === 0 || frame === 3) {
        addPart(shaft, shaftMask, THREE, new THREE.BoxGeometry(0.24, 0.025, 0.07), woodLitMat, mWhite, -0.04, 0.15, 0.25, 0.05, 0.18, 0);
    }

    colorGroup.add(shaft);
    maskGroup.add(shaftMask);
    return { colorGroup, maskGroup };
}

/**
 * Main dispatcher used by `render-ore-signs.mjs`.
 */
export function buildOreSignFrame(THREE, { climate, spec, frame, seed }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    switch (spec.kind) {
        case "stain": return buildStainFrame(THREE, pal, spec.ore, frame, seed);
        case "soil": return buildSoilFrame(THREE, pal, spec.country, frame, seed);
        case "rocks": return buildCountryRocksFrame(THREE, pal, spec.country, frame, seed);
        case "patch-rock": return buildPatchRockFrame(THREE, pal, frame, seed);
        case "clearing": return buildClearingFrame(THREE, pal, frame, seed);
        case "wall-band": return buildWallBandFrame(THREE, pal, spec.ore, frame, seed);
        case "stakes": return buildSurveyStakesFrame(THREE, pal, frame, seed);
        case "drill": return buildDrillRigFrame(THREE, pal, frame, seed);
        case "corebox": return buildCoreBoxFrame(THREE, pal, spec.ore, frame, seed);
        case "shaft": return buildTestShaftFrame(THREE, pal, frame, seed);
        default: throw new Error(`Unknown GV69 ore-sign kind: ${spec.kind}`);
    }
}
