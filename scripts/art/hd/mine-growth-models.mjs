/**
 * GV66 — Deterministic Three.js WebGL 3D PBR builders for mines that grow:
 *   1. `n-mine-growth-pit-<climate>`: steel/copper/stone bench rings, longer
 *      ramps, edge being cleared, 4 sizes of waste heaps, ramp cracks & slides.
 *   2. `n-mine-growth-water`: 4 rising pit-water levels x 4 animated ripple frames.
 *   3. `n-mine-growth-works-{a,b,c}`: 1950s UNCC, NALF, and GEC level 2-4 mine
 *      works (second shovel, drill rig, rim crusher & conveyor, pump raft with
 *      hoses, winding tower with visibly turning wheel, second quarry face,
 *      plus broken pump raft and broken winding tower states).
 *
 * Uses the repo's exact 45-degree oblique camera, upper-left sun (-10, 16, 6),
 * DS15 climate palettes (winter lightness < 68%), and zero Math.random().
 */

export const MINE_GROWTH_WORLD_SPAN = 3.0;

const PALETTES = {
    temperate: {
        ground: [0.35, 0.40, 0.28],
        lipLit: [0.64, 0.61, 0.53],
        rockLit: [0.52, 0.49, 0.42],
        rockMid: [0.38, 0.35, 0.30],
        rockDark: [0.22, 0.20, 0.17],
        dirt: [0.46, 0.39, 0.31],
        dirtDark: [0.28, 0.23, 0.18],
        gravel: [0.48, 0.44, 0.38],
        rut: [0.23, 0.20, 0.17],
        spoilBase: [0.40, 0.37, 0.32],
        spoilFresh: [0.54, 0.50, 0.42],
        spoilDark: [0.24, 0.22, 0.19]
    },
    desert: {
        ground: [0.60, 0.52, 0.38],
        lipLit: [0.78, 0.68, 0.53],
        rockLit: [0.65, 0.51, 0.38],
        rockMid: [0.49, 0.37, 0.26],
        rockDark: [0.29, 0.21, 0.15],
        dirt: [0.61, 0.49, 0.36],
        dirtDark: [0.39, 0.29, 0.20],
        gravel: [0.62, 0.51, 0.38],
        rut: [0.33, 0.25, 0.18],
        spoilBase: [0.53, 0.42, 0.31],
        spoilFresh: [0.68, 0.56, 0.42],
        spoilDark: [0.31, 0.23, 0.17]
    },
    winter: {
        // DS15 §3: winter lightness kept strictly below 68%
        ground: [0.58, 0.62, 0.66],
        lipLit: [0.67, 0.71, 0.75],
        rockLit: [0.52, 0.56, 0.61],
        rockMid: [0.38, 0.42, 0.47],
        rockDark: [0.20, 0.24, 0.28],
        dirt: [0.43, 0.46, 0.50],
        dirtDark: [0.26, 0.29, 0.33],
        gravel: [0.48, 0.52, 0.56],
        rut: [0.24, 0.28, 0.32],
        spoilBase: [0.40, 0.44, 0.49],
        spoilFresh: [0.58, 0.62, 0.66],
        spoilDark: [0.22, 0.26, 0.30]
    }
};

const ORE_PALETTES = {
    steel: {
        bandA: [0.62, 0.25, 0.15], // rust-red ironstone
        bandB: [0.46, 0.51, 0.57], // blue-grey steel ore
        dust: [0.52, 0.29, 0.20],
        nugget: "#7E8994"
    },
    copper: {
        bandA: [0.20, 0.55, 0.43], // malachite green-teal
        bandB: [0.82, 0.47, 0.22], // warm copper-orange
        dust: [0.44, 0.48, 0.33],
        nugget: "#CE783B"
    },
    stone: {
        bandA: [0.76, 0.73, 0.65], // pale bedded limestone
        bandB: [0.62, 0.59, 0.52], // warm ashlar strata
        dust: [0.72, 0.69, 0.62],
        nugget: "#D4CFC0"
    }
};

const FACTION_STYLES = {
    a: {
        // UNCC 1950s (Ruhr/US steelworks): olive drab, brick, concrete, yellow hazard
        body: "#606B49",
        bodyDark: "#3F4630",
        trim: "#D8A52C",
        accent: "#477BA8",
        masonry: "#824C3C",
        concrete: "#747873",
        steel: "#555B60",
        steelLight: "#8B939A",
        roof: "#434A4E",
        wheel: "#D9A832",
        hose: "#262A2D",
        wood: "#6B5238",
        wear: 0.36
    },
    b: {
        // NALF 1950s (small quarries/salvage): rust iron, ochre, corrugated tin, crimson
        body: "#B05A2E",
        bodyDark: "#6A3920",
        trim: "#D49B4E",
        accent: "#B82A2A",
        masonry: "#8A6D4E",
        concrete: "#8B7B60",
        steel: "#6E4A36",
        steelLight: "#8B897F",
        roof: "#726F66",
        wheel: "#C83228",
        hose: "#2B2622",
        wood: "#6E4F33",
        wear: 0.62
    },
    c: {
        // GEC 1950s (alpine Basel works): ivory concrete, granite, stainless, brass
        body: "#DCD6C6",
        bodyDark: "#53606B",
        trim: "#B89A58",
        accent: "#3FA4E8",
        masonry: "#7F8486",
        concrete: "#C6C2B6",
        steel: "#647078",
        steelLight: "#C7D2D9",
        roof: "#4B5660",
        wheel: "#3FA4E8",
        hose: "#333D45",
        wood: "#8A765C",
        wear: 0.22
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

function scaleRgb(rgb, f) {
    return [clamp(rgb[0] * f, 0, 1), clamp(rgb[1] * f, 0, 1), clamp(rgb[2] * f, 0, 1)];
}

function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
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
        sum += amp * noise2(x * freq, y * freq, seed + o * 149);
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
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

function applySide(side, x, z) {
    if (side === "south") return { along: x, across: -z };
    if (side === "north") return { along: x, across: z };
    if (side === "west") return { along: z, across: x };
    return { along: z, across: -x }; // east
}

function makeColorMat(THREE, hex, roughness = 0.85, metalness = 0.08, flatShading = false) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness, flatShading });
}

function addShadowCatcher(THREE, colorGroup, span = 2.6, opacity = 0.36) {
    const catcherGeo = new THREE.PlaneGeometry(span, span);
    catcherGeo.rotateX(-Math.PI / 2);
    const catcherMat = new THREE.ShadowMaterial({ color: 0x090b0f, opacity });
    const catcher = new THREE.Mesh(catcherGeo, catcherMat);
    catcher.position.y = -0.004;
    catcher.receiveShadow = true;
    colorGroup.add(catcher);
}

function buildReliefMesh(THREE, span, segs, sampler, { roughness = 0.88, metalness = 0.04, flatShading = true, opacityThreshold = 0.16 } = {}) {
    const colorGroup = new THREE.Group();
    const maskGroup = new THREE.Group();
    const geo = new THREE.PlaneGeometry(span, span, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const maskColors = new Float32Array(pos.count * 3);
    const alphas = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const s = sampler(x, z);
        pos.setY(i, s.h);
        pos.setZ(i, z + s.h * 0.22);
        alphas[i] = clamp(s.alpha, 0, 1);
        colors[i * 3] = srgbToLinear(clamp(s.rgb[0], 0, 1));
        colors[i * 3 + 1] = srgbToLinear(clamp(s.rgb[1], 0, 1));
        colors[i * 3 + 2] = srgbToLinear(clamp(s.rgb[2], 0, 1));
        const m = smoothstep(opacityThreshold, Math.min(0.95, opacityThreshold + 0.42), alphas[i]) * (s.maskScale ?? 1);
        maskColors[i * 3] = m;
        maskColors[i * 3 + 1] = m;
        maskColors[i * 3 + 2] = m;
    }

    const idx = geo.index;
    const kept = [];
    for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t);
        const b = idx.getX(t + 1);
        const c = idx.getX(t + 2);
        if (alphas[a] > opacityThreshold && alphas[b] > opacityThreshold && alphas[c] > opacityThreshold) {
            kept.push(a, b, c);
        }
    }
    geo.setIndex(kept);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness,
        metalness,
        flatShading
    }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    colorGroup.add(mesh);

    const mGeo = geo.clone();
    mGeo.setAttribute("color", new THREE.BufferAttribute(maskColors, 3));
    const mMesh = new THREE.Mesh(mGeo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    maskGroup.add(mMesh);

    return { colorGroup, maskGroup };
}

function addBoulder(THREE, colorGroup, maskGroup, x, y, z, r, rgb, rng, sx = 1.15, sy = 0.65, sz = 0.95) {
    const geo = new THREE.DodecahedronGeometry(r, 0);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
        const f = 0.72 + rng() * 0.48;
        pos.setXYZ(k, pos.getX(k) * f * sx, pos.getY(k) * f * sy, pos.getZ(k) * f * sz);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2]), THREE.LinearSRGBColorSpace),
        roughness: 0.90,
        metalness: 0.05,
        flatShading: true
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
    m.castShadow = true;
    m.receiveShadow = true;
    colorGroup.add(m);

    if (maskGroup) {
        const mm = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        mm.position.copy(m.position);
        mm.rotation.copy(m.rotation);
        maskGroup.add(mm);
    }
}

/** Build a solid prop box/cylinder simultaneously in color & silhouette mask groups. */
function addSolid(THREE, colorGroup, maskGroup, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    colorGroup.add(m);

    if (maskGroup) {
        const mm = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        mm.position.copy(m.position);
        mm.rotation.copy(m.rotation);
        maskGroup.add(mm);
    }
    return m;
}

// ---------------------------------------------------------------------------
// 1. PIT EXPANSION PIECES (per climate)
// ---------------------------------------------------------------------------

export function buildMineGrowthPitFrame(THREE, { climate = "temperate", spec, version = 0, seed = 4000 }) {
    const pal = PALETTES[climate] || PALETTES.temperate;
    const vSeed = seed + version * 733;
    const rng = mulberry32(vSeed + 91);
    const span = MINE_GROWTH_WORLD_SPAN * 0.90;

    if (spec.kind === "bench-ring") {
        const ore = ORE_PALETTES[spec.ore] || ORE_PALETTES.steel;
        const { colorGroup, maskGroup } = buildReliefMesh(THREE, span, 64, (x, z) => {
            const { along, across } = applySide(spec.side, x, z);
            const warp = (fbm(x * 1.9, z * 1.9, vSeed, 3) - 0.5) * 0.14;
            const curve = -0.14 * along * along; // subtle concave ring curvature to hug pit wall
            const a = across - curve + warp;
            // Two stepped pushback ledges forming a new ore bench ring
            const stepLower = smoothstep(-0.66, -0.34, a);
            const stepUpper = smoothstep(0.06, 0.38, a);
            const h = stepLower * 0.44 + stepUpper * 0.44;
            const envAlong = 1 - smoothstep(0.95, 1.24, Math.abs(along));
            const envAcross = smoothstep(-0.88, -0.58, a) * (1 - smoothstep(0.58, 0.90, a));
            const alpha = envAlong * envAcross;
            const face = Math.max(
                smoothstep(-0.62, -0.48, a) * (1 - smoothstep(-0.42, -0.28, a)),
                smoothstep(0.10, 0.24, a) * (1 - smoothstep(0.30, 0.44, a))
            );
            // Vertical power-shovel grooves
            const coord = (spec.side === "east" || spec.side === "west") ? z : x;
            const groove = Math.pow(1 - Math.abs(Math.sin(coord * 9.0 + vSeed * 0.1)), 1.4) * face;
            const band = 0.5 + 0.5 * Math.sin(h * 14.0 + fbm(x * 4.5, z * 4.5, vSeed + 31, 2) * 2.0);
            const oreCol = mixRgb(ore.bandA, ore.bandB, band);
            const micro = fbm(x * 7.0, z * 7.0, vSeed + 199, 2);
            let rgb = mixRgb(pal.rockMid, oreCol, 0.38 + face * 0.52);
            rgb = mixRgb(rgb, pal.lipLit, smoothstep(0.74, 0.92, h) * 0.32);
            rgb = mixRgb(rgb, pal.rockDark, groove * 0.58);
            rgb = mixRgb(rgb, ore.dust, (1 - smoothstep(0.04, 0.22, h)) * 0.36);
            rgb = scaleRgb(rgb, 0.88 + 0.22 * micro);
            return { h: Math.max(0, h - groove * 0.045), alpha, rgb };
        }, { roughness: spec.ore === "stone" ? 0.90 : 0.76, metalness: spec.ore === "stone" ? 0.04 : 0.24 });

        // Scatter loose ore boulders along bench toe
        for (let i = 0; i < 6; i++) {
            const along = (rng() - 0.5) * 1.65;
            const across = -0.58 + (rng() - 0.5) * 0.22 + (-0.14 * along * along);
            const px = (spec.side === "east" || spec.side === "west") ? (spec.side === "west" ? across : -across) : along;
            const pz = (spec.side === "east" || spec.side === "west") ? along : (spec.side === "south" ? -across : across);
            const col = i % 2 === 0 ? ore.bandA : ore.bandB;
            addBoulder(THREE, colorGroup, maskGroup, px, 0.06, pz, 0.075 + rng() * 0.055, col, rng);
        }
        addShadowCatcher(THREE, colorGroup, span, 0.34);
        return { colorGroup, maskGroup };
    }

    if (spec.kind === "long-ramp") {
        const { colorGroup, maskGroup } = buildReliefMesh(THREE, span, 64, (x, z) => {
            const { along, across } = applySide(spec.side, x, z);
            const warp = (fbm(x * 2.2, z * 2.2, vSeed + 41, 3) - 0.5) * 0.06;
            const grade = smoothstep(-1.05, 1.02, across);
            const inLane = 1 - smoothstep(0.42, 0.56, Math.abs(along + warp * 0.6));
            const berm = Math.exp(-(((Math.abs(along + warp * 0.6) - 0.54) / 0.13) ** 2))
                * smoothstep(-0.98, -0.70, across) * (1 - smoothstep(0.76, 1.02, across));
            const h = grade * 0.78 * (0.35 + 0.65 * inLane) + berm * 0.15;
            const envAlong = 1 - smoothstep(0.68, 0.84, Math.abs(along + warp * 0.6));
            const envAcross = smoothstep(-1.14, -0.82, across) * (1 - smoothstep(0.84, 1.14, across));
            const alpha = envAlong * envAcross;
            const r1 = Math.exp(-(((along + 0.21 + warp * 0.5) / 0.075) ** 2));
            const r2 = Math.exp(-(((along - 0.21 + warp * 0.5) / 0.075) ** 2));
            const rut = clamp((r1 + r2) * inLane, 0, 1);
            const micro = fbm(x * 8.0, z * 8.0, vSeed + 101, 2);
            let rgb = mixRgb(pal.rockMid, pal.gravel, inLane * 0.90);
            rgb = mixRgb(rgb, pal.lipLit, berm * 0.62);
            rgb = mixRgb(rgb, pal.rut, rut * 0.72);
            rgb = scaleRgb(rgb, 0.90 + 0.20 * micro);
            return { h, alpha, rgb };
        }, { roughness: 0.92, metalness: 0.03 });

        // Timber safety marker posts seated flush in the gravel berm along the long ramp
        const postMat = makeColorMat(THREE, "#5A422B", 0.90, 0.04);
        const capMat = makeColorMat(THREE, "#E0AC2B", 0.45, 0.12);
        for (const s of [-0.54, 0.54]) {
            for (const a of [-0.58, 0.0, 0.58]) {
                const px = (spec.side === "east" || spec.side === "west") ? (spec.side === "west" ? a : -a) : s;
                const pz = (spec.side === "east" || spec.side === "west") ? s : (spec.side === "south" ? -a : a);
                const grade = smoothstep(-1.05, 1.02, a);
                const bermH = Math.exp(-(((Math.abs(s) - 0.54) / 0.13) ** 2))
                    * smoothstep(-0.98, -0.70, a) * (1 - smoothstep(0.76, 1.02, a)) * 0.15;
                const inLane = 1 - smoothstep(0.42, 0.56, Math.abs(s));
                const py = grade * 0.78 * (0.35 + 0.65 * inLane) + bermH;
                addSolid(THREE, colorGroup, maskGroup, new THREE.CylinderGeometry(0.028, 0.032, 0.22, 6), postMat, px, py + 0.05, pz + py * 0.22);
                addSolid(THREE, colorGroup, maskGroup, new THREE.BoxGeometry(0.065, 0.055, 0.045), capMat, px, py + 0.15, pz + py * 0.22);
            }
        }
        // Skip ground-plane shadow catcher on elevated long-ramp to avoid detached edge shadows
        return { colorGroup, maskGroup };
    }

    if (spec.kind === "edge-clearing") {
        const { colorGroup, maskGroup } = buildReliefMesh(THREE, span, 56, (x, z) => {
            const { along, across } = applySide(spec.side, x, z);
            const warp = (fbm(x * 2.4, z * 2.4, vSeed + 17, 3) - 0.5) * 0.18;
            const shelf = smoothstep(-0.20, 0.28, across + warp);
            const mound = Math.exp(-(((across - 0.46) / 0.22) ** 2)) * (0.14 + 0.09 * fbm(x * 4.0, z * 4.0, vSeed + 77, 2));
            const h = shelf * 0.24 + mound;
            const envAlong = 1 - smoothstep(0.92, 1.18, Math.abs(along));
            const envAcross = smoothstep(-0.78, -0.44, across + warp * 0.6) * (1 - smoothstep(0.60, 0.92, across + warp * 0.6));
            const alpha = envAlong * envAcross;
            const scrape = Math.sin(along * 16.0 + across * 4.0) * 0.5 + 0.5;
            const micro = fbm(x * 7.5, z * 7.5, vSeed + 205, 3);
            let rgb = mixRgb(pal.dirtDark, pal.dirt, 0.38 + scrape * 0.32 + shelf * 0.28);
            rgb = mixRgb(rgb, pal.lipLit, mound * 1.4);
            rgb = scaleRgb(rgb, 0.88 + 0.24 * micro);
            return { h, alpha, rgb };
        }, { roughness: 0.94, metalness: 0.02 });

        // Orange survey stakes & cleared spoil/timber logs
        const stakeMat = makeColorMat(THREE, "#6D5132", 0.90, 0.04);
        const flagMat = makeColorMat(THREE, "#E06324", 0.62, 0.08);
        for (const a of [-0.68, -0.18, 0.30, 0.72]) {
            const c = -0.34 + (rng() - 0.5) * 0.14;
            const px = (spec.side === "east" || spec.side === "west") ? (spec.side === "west" ? c : -c) : a;
            const pz = (spec.side === "east" || spec.side === "west") ? a : (spec.side === "south" ? -c : c);
            addSolid(THREE, colorGroup, maskGroup, new THREE.CylinderGeometry(0.022, 0.026, 0.22, 5), stakeMat, px, 0.10, pz);
            addSolid(THREE, colorGroup, maskGroup, new THREE.BoxGeometry(0.11, 0.07, 0.02), flagMat, px + 0.055, 0.18, pz);
        }
        // Cut timber logs piled at rim
        const logMat = makeColorMat(THREE, "#5C4026", 0.92, 0.02);
        for (let i = 0; i < 3; i++) {
            const along = -0.45 + i * 0.10;
            const across = 0.38 + (i % 2) * 0.05;
            const px = (spec.side === "east" || spec.side === "west") ? (spec.side === "west" ? across : -across) : along;
            const pz = (spec.side === "east" || spec.side === "west") ? along : (spec.side === "south" ? -across : across);
            addSolid(THREE, colorGroup, maskGroup, new THREE.CylinderGeometry(0.05, 0.055, 0.42, 7), logMat, px, 0.24 + (i === 2 ? 0.06 : 0), pz + 0.05, 0, rng() * 0.3, Math.PI / 2);
        }
        for (let i = 0; i < 5; i++) {
            const along = (rng() - 0.5) * 1.5;
            const across = -0.15 + rng() * 0.55;
            const px = (spec.side === "east" || spec.side === "west") ? (spec.side === "west" ? across : -across) : along;
            const pz = (spec.side === "east" || spec.side === "west") ? along : (spec.side === "south" ? -across : across);
            addBoulder(THREE, colorGroup, maskGroup, px, 0.09, pz, 0.06 + rng() * 0.05, pal.rockLit, rng);
        }
        addShadowCatcher(THREE, colorGroup, span, 0.30);
        return { colorGroup, maskGroup };
    }

    if (spec.kind === "waste-heap") {
        // Sizes 1..4 clearly escalate in both footprint radius and terraced height
        const sizeCfg = [
            null,
            { rx: 0.42, rz: 0.36, h: 0.36, lobes: 1, tiers: 1 },
            { rx: 0.64, rz: 0.52, h: 0.58, lobes: 2, tiers: 1 },
            { rx: 0.86, rz: 0.72, h: 0.82, lobes: 3, tiers: 2 },
            { rx: 1.08, rz: 0.90, h: 1.08, lobes: 4, tiers: 3 }
        ][spec.size || 1];
        const { colorGroup, maskGroup } = buildReliefMesh(THREE, span, 60, (x, z) => {
            const warp = (fbm(x * 3.1, z * 3.1, vSeed + 12, 3) - 0.5) * 0.14;
            let field = Math.hypot(x / sizeCfg.rx, z / sizeCfg.rz);
            if (sizeCfg.lobes >= 2) {
                field = Math.min(field, Math.hypot((x - sizeCfg.rx * 0.32) / (sizeCfg.rx * 0.68), (z + sizeCfg.rz * 0.15) / (sizeCfg.rz * 0.65)));
            }
            if (sizeCfg.lobes >= 3) {
                field = Math.min(field, Math.hypot((x + sizeCfg.rx * 0.35) / (sizeCfg.rx * 0.64), (z - sizeCfg.rz * 0.18) / (sizeCfg.rz * 0.64)));
            }
            if (sizeCfg.lobes >= 4) {
                field = Math.min(field, Math.hypot((x + sizeCfg.rx * 0.12) / (sizeCfg.rx * 0.74), (z + sizeCfg.rz * 0.36) / (sizeCfg.rz * 0.56)));
            }
            const d = 1 - (field + warp * 0.45);
            const alpha = smoothstep(-0.08, 0.22, d);
            let hNorm = clamp(d * 1.15, 0, 1);
            if (sizeCfg.tiers >= 2) {
                // Terraced flat truck-tipping crown on larger waste heaps
                const stepped = Math.floor(hNorm * sizeCfg.tiers) / sizeCfg.tiers;
                const frac = (hNorm * sizeCfg.tiers) % 1;
                hNorm = lerp(hNorm, stepped + smoothstep(0.18, 0.58, frac) / sizeCfg.tiers, 0.42);
            }
            // Erosion gullies down heap sides
            const angle = Math.atan2(z, x);
            const gully = Math.pow(Math.abs(Math.sin(angle * (6 + spec.size * 2) + vSeed)), 1.8) * (1 - hNorm) * 0.08;
            const h = Math.max(0, (hNorm - gully) * sizeCfg.h);
            const micro = fbm(x * 8.5, z * 8.5, vSeed + 313, 3);
            let rgb = mixRgb(pal.spoilDark, pal.spoilBase, smoothstep(0.05, 0.55, hNorm));
            rgb = mixRgb(rgb, pal.spoilFresh, smoothstep(0.62, 0.96, hNorm) * 0.85);
            rgb = mixRgb(rgb, pal.spoilDark, gully * 4.5);
            rgb = scaleRgb(rgb, 0.88 + 0.24 * micro);
            return { h, alpha, rgb };
        }, { roughness: 0.94, metalness: 0.03 });

        const bCount = 2 + spec.size * 2;
        for (let i = 0; i < bCount; i++) {
            const ang = (i / bCount) * Math.PI * 2 + rng() * 0.5;
            const rr = sizeCfg.rx * (0.68 + rng() * 0.28);
            addBoulder(THREE, colorGroup, maskGroup, Math.cos(ang) * rr, 0.05, Math.sin(ang) * rr * 0.82, 0.05 + rng() * 0.055, pal.rockMid, rng);
        }
        addShadowCatcher(THREE, colorGroup, span, 0.36);
        return { colorGroup, maskGroup };
    }

    if (spec.kind === "ramp-cracks" || spec.kind === "ramp-slide") {
        const isSlide = spec.kind === "ramp-slide";
        const stage = spec.stage || 1;
        const { colorGroup, maskGroup } = buildReliefMesh(THREE, span, 64, (x, z) => {
            const grade = smoothstep(-0.96, 0.96, -z);
            const inLane = 1 - smoothstep(0.46, 0.62, Math.abs(x));
            let h = grade * 0.54 * (0.3 + 0.7 * inLane);
            const envX = 1 - smoothstep(0.68, 0.92, Math.abs(x));
            const envZ = smoothstep(-1.08, -0.78, -z) * (1 - smoothstep(0.78, 1.08, -z));
            const alpha = envX * envZ;
            const r1 = Math.exp(-(((x + 0.22) / 0.08) ** 2));
            const r2 = Math.exp(-(((x - 0.22) / 0.08) ** 2));
            const rut = clamp((r1 + r2) * inLane, 0, 1);
            const micro = fbm(x * 8.0, z * 8.0, vSeed + 207, 2);
            let rgb = mixRgb(pal.rockMid, pal.gravel, inLane * 0.88);
            rgb = mixRgb(rgb, pal.rut, rut * 0.65);

            // Jagged subsidence tension cracks
            const crackNoise = (fbm(x * 4.5, z * 4.5, vSeed + 511, 2) - 0.5) * 0.14;
            const crackWidth = stage === 2 ? 0.085 : 0.045;
            const c1 = Math.exp(-(((z + 0.18 * x - 0.12 + crackNoise) / crackWidth) ** 2));
            const c2 = Math.exp(-(((z - 0.35 * x + 0.26 - crackNoise) / (crackWidth * 0.85)) ** 2));
            const c3 = stage === 2 ? Math.exp(-(((x + 0.10 + crackNoise * 0.8) / 0.06) ** 2)) * smoothstep(-0.4, 0.4, z) : 0;
            const crack = clamp(c1 + c2 + c3, 0, 1);
            h = Math.max(0, h - crack * (stage === 2 ? 0.14 : 0.07));
            rgb = mixRgb(rgb, [0.06, 0.05, 0.05], crack * 0.90);

            // Rockslide debris fan pouring from the west shoulder across the ramp
            if (isSlide) {
                const fanX = stage === 2 ? 0.18 : -0.18;
                const dSlide = Math.hypot((x - fanX) / (stage === 2 ? 0.82 : 0.54), (z - 0.05) / (stage === 2 ? 0.62 : 0.45));
                const slideMask = clamp(1 - dSlide + crackNoise * 1.1, 0, 1);
                h += slideMask * (stage === 2 ? 0.46 : 0.26);
                rgb = mixRgb(rgb, mixRgb(pal.spoilDark, pal.rockLit, smoothstep(0.2, 0.8, slideMask)), smoothstep(0.08, 0.45, slideMask) * 0.92);
            }
            rgb = scaleRgb(rgb, 0.90 + 0.20 * micro);
            return { h, alpha, rgb };
        }, { roughness: 0.92, metalness: 0.03 });

        if (isSlide) {
            const count = stage === 2 ? 14 : 7;
            for (let i = 0; i < count; i++) {
                const bx = (stage === 2 ? 0.12 : -0.22) + (rng() - 0.5) * (stage === 2 ? 1.18 : 0.68);
                const bz = (rng() - 0.5) * (stage === 2 ? 0.92 : 0.62);
                const by = smoothstep(-0.96, 0.96, -bz) * 0.50 + 0.08 + rng() * 0.12;
                addBoulder(THREE, colorGroup, maskGroup, bx, by, bz + by * 0.18, 0.07 + rng() * 0.09, i % 3 === 0 ? pal.rockLit : pal.rockMid, rng);
            }
        }
        // Tilted/broken warning posts showing ground failure
        const postMat = makeColorMat(THREE, "#5A422B", 0.90, 0.04);
        const capMat = makeColorMat(THREE, "#D86A22", 0.50, 0.12);
        addSolid(THREE, colorGroup, maskGroup, new THREE.CylinderGeometry(0.028, 0.032, 0.22, 6), postMat, 0.54, 0.36, -0.22, 0.18, 0, stage === 2 ? 0.62 : 0.28);
        addSolid(THREE, colorGroup, maskGroup, new THREE.BoxGeometry(0.07, 0.055, 0.045), capMat, 0.59, 0.45, -0.20, 0.18, 0, stage === 2 ? 0.62 : 0.28);
        addSolid(THREE, colorGroup, maskGroup, new THREE.CylinderGeometry(0.028, 0.032, 0.22, 6), postMat, -0.54, 0.26, 0.25, -0.15, 0, stage === 2 ? -0.78 : -0.22);
        addShadowCatcher(THREE, colorGroup, span, 0.36);
        return { colorGroup, maskGroup };
    }

    // Fallback empty safe group
    return { colorGroup: new THREE.Group(), maskGroup: new THREE.Group() };
}

// ---------------------------------------------------------------------------
// 2. RISING PIT WATER (4 levels x 4 animated ripple frames)
// ---------------------------------------------------------------------------

export function buildMineGrowthWaterFrame(THREE, { spec, frame = 0, seed = 8000 }) {
    const level = spec.level || 1;
    const phase = (frame / (spec.frames || 4)) * Math.PI * 2;
    const span = MINE_GROWTH_WORLD_SPAN * 0.90;
    const cfg = [
        null,
        { rx: 0.50, rz: 0.36, base: [0.23, 0.33, 0.32], deep: [0.14, 0.22, 0.24], foam: 0.35, elev: 0.02 },
        { rx: 0.74, rz: 0.56, base: [0.19, 0.33, 0.38], deep: [0.10, 0.21, 0.27], foam: 0.50, elev: 0.08 },
        { rx: 0.96, rz: 0.74, base: [0.15, 0.31, 0.42], deep: [0.07, 0.17, 0.28], foam: 0.65, elev: 0.16 },
        { rx: 1.14, rz: 0.92, base: [0.12, 0.29, 0.45], deep: [0.05, 0.14, 0.29], foam: 0.85, elev: 0.24 }
    ][level];

    const { colorGroup, maskGroup } = buildReliefMesh(THREE, span, 60, (x, z) => {
        const warp = (fbm(x * 2.2, z * 2.2, seed + level * 19, 3) - 0.5) * 0.18;
        const dist = Math.hypot(x / cfg.rx, z / cfg.rz) + warp * 0.35;
        const alpha = 1 - smoothstep(0.84, 1.02, dist);
        const depth = clamp(1 - dist, 0, 1);
        const ring = 0.5 + 0.5 * Math.sin(dist * (12 + level * 5) - phase);
        const wave = Math.sin(x * 7.5 + phase) * 0.012 + Math.cos(z * 6.5 - phase) * 0.010;
        const h = cfg.elev + wave * smoothstep(0.05, 0.30, depth);

        let rgb = mixRgb(cfg.base, cfg.deep, smoothstep(0.10, 0.65, depth));
        // Subtle light-blue mineral ripple crest
        const glint = Math.pow(ring, 4) * smoothstep(0.12, 0.70, depth) * 0.24;
        rgb = mixRgb(rgb, [0.64, 0.80, 0.88], glint);
        // Shoreline foam ring hugging the rising pit edge
        const foamEdge = Math.exp(-(((dist - 0.88) / 0.065) ** 2)) * (0.45 + 0.35 * Math.sin(Math.atan2(z, x) * 9 + phase));
        rgb = mixRgb(rgb, [0.76, 0.82, 0.85], foamEdge * cfg.foam);
        return { h, alpha, rgb, maskScale: lerp(0.76, 0.94, depth) };
    }, { roughness: 0.18, metalness: 0.35, flatShading: false, opacityThreshold: 0.10 });

    // Floating timber plank debris at flood levels 3-4
    if (level >= 3) {
        const plankMat = makeColorMat(THREE, "#5A442C", 0.90, 0.04);
        const bob = Math.sin(phase) * 0.016;
        addSolid(THREE, colorGroup, maskGroup, new THREE.BoxGeometry(0.32, 0.035, 0.08), plankMat, -0.35 + Math.cos(phase) * 0.04, cfg.elev + 0.03 + bob, 0.22, 0.04, 0.42, 0.03);
        if (level === 4) {
            addSolid(THREE, colorGroup, maskGroup, new THREE.BoxGeometry(0.24, 0.035, 0.075), plankMat, 0.42, cfg.elev + 0.03 - bob, -0.18, -0.03, -0.55, 0.05);
        }
    }
    return { colorGroup, maskGroup };
}

// ---------------------------------------------------------------------------
// 3. FACTION 1950s MINE WORKS (levels 2, 3, 4 + broken states)
// ---------------------------------------------------------------------------

function makeFactionMats(THREE, materials, faction, broken = false) {
    const st = FACTION_STYLES[faction] || FACTION_STYLES.a;
    const darken = (hex) => broken ? new THREE.Color(hex).multiplyScalar(0.58) : hex;
    return {
        st,
        body: makeColorMat(THREE, darken(st.body), 0.52 + (broken ? 0.3 : 0), broken ? 0.25 : 0.42),
        bodyDark: makeColorMat(THREE, darken(st.bodyDark), 0.60, 0.45),
        trim: makeColorMat(THREE, darken(st.trim), 0.48, 0.35),
        accent: makeColorMat(THREE, darken(st.accent), 0.44, 0.28),
        masonry: makeColorMat(THREE, darken(st.masonry), 0.88, 0.06),
        concrete: makeColorMat(THREE, darken(st.concrete), 0.86, 0.08),
        steel: makeColorMat(THREE, darken(st.steel), broken ? 0.72 : 0.44, broken ? 0.42 : 0.66),
        steelLight: makeColorMat(THREE, darken(st.steelLight), broken ? 0.68 : 0.36, broken ? 0.45 : 0.74),
        roof: makeColorMat(THREE, darken(st.roof), 0.76, 0.28),
        wheel: makeColorMat(THREE, darken(st.wheel), 0.42, 0.50),
        hose: makeColorMat(THREE, st.hose, 0.84, 0.12),
        wood: makeColorMat(THREE, darken(st.wood), 0.90, 0.04),
        rubber: makeColorMat(THREE, "#1E2023", 0.92, 0.05),
        glass: makeColorMat(THREE, broken ? "#1B1E20" : "#2D526B", 0.18, 0.48),
        scorch: makeColorMat(THREE, "#1B1917", 0.96, 0.05),
        lamp: materials?.createEmissiveMaterial
            ? materials.createEmissiveMaterial(faction === "c" ? "#1CA8FF" : "#FFB448", broken ? 0.08 : 1.3)
            : makeColorMat(THREE, faction === "c" ? "#1CA8FF" : "#FFB448", 0.3, 0.1),
        oreRock: makeColorMat(THREE, "#6B675E", 0.92, 0.06, true)
    };
}

function addHoseTube(THREE, colorGroup, maskGroup, pts, radius, mat) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const geo = new THREE.TubeGeometry(curve, 18, radius, 8, false);
    addSolid(THREE, colorGroup, maskGroup, geo, mat, 0, 0, 0);
}

function buildShovel2(THREE, m, faction, frame, total) {
    const c = new THREE.Group();
    const k = new THREE.Group();
    const phase = (frame / total) * Math.PI * 2;
    const swing = Math.sin(phase) * 0.42;
    const dip = 0.5 + 0.5 * Math.cos(phase);

    // Crawler undercarriage
    for (const s of [-0.46, 0.46]) {
        addSolid(THREE, c, k, new THREE.BoxGeometry(0.28, 0.24, 1.32), m.rubber, s, 0.12, 0);
        addSolid(THREE, c, k, new THREE.BoxGeometry(0.32, 0.09, 1.18), m.steel, s, 0.22, 0);
    }
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.92, 0.16, 0.88), m.bodyDark, 0, 0.24, 0);

    // Rotating upper cab & machinery house
    const cab = new THREE.Group();
    const cabMask = new THREE.Group();
    cab.rotation.y = swing;
    cabMask.rotation.y = swing;
    c.add(cab);
    k.add(cabMask);

    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.86, 0.56, 1.06), m.body, 0, 0.60, 0.06);
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.90, 0.12, 0.34), m.bodyDark, 0, 0.54, 0.56); // counterweight
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.88, 0.10, 1.08), m.trim, 0, 0.88, 0.06); // roof trim stripe
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.30, 0.32, 0.38), m.glass, 0.24, 0.68, -0.32); // operator window
    addSolid(THREE, cab, cabMask, new THREE.CylinderGeometry(0.06, 0.06, 0.34, 8), m.steel, -0.24, 1.02, 0.28); // exhaust stack
    if (faction === "c") {
        // Geneva: clean dome ventilation housing & blue assay band
        addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.90, 0.08, 0.90), m.accent, 0, 0.42, 0.04);
    } else if (faction === "b") {
        // NALF: corrugated sun-canopy shade
        addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.98, 0.05, 1.18), m.roof, 0, 1.02, 0.02, 0.05, 0, 0);
    }

    // A-frame gantry & inclined lattice boom
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.08, 0.62, 0.08), m.steel, -0.26, 1.16, 0.08, -0.22, 0, 0);
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.08, 0.62, 0.08), m.steel, 0.26, 1.16, 0.08, -0.22, 0, 0);
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.11, 0.11, 1.48), m.steelLight, -0.14, 1.02, -0.78, -0.62, 0, 0);
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.11, 0.11, 1.48), m.steelLight, 0.14, 1.02, -0.78, -0.62, 0, 0);
    for (let i = 0; i < 4; i++) {
        addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.32, 0.05, 0.05), m.trim, 0, 0.72 + i * 0.21, -0.36 - i * 0.28);
    }
    // Dipper arm & bucket extending/lifting with animation phase
    const armY = 0.68 + dip * 0.34;
    const armZ = -1.04 - (1 - dip) * 0.22;
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.10, 0.66, 0.10), m.steel, 0, armY, armZ, 0.35 - dip * 0.55, 0, 0);
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.42, 0.30, 0.34), m.bodyDark, 0, armY - 0.30, armZ - 0.16, 0.2 - dip * 0.5, 0, 0);
    addSolid(THREE, cab, cabMask, new THREE.BoxGeometry(0.38, 0.08, 0.10), m.steelLight, 0, armY - 0.22, armZ - 0.33); // bucket teeth

    // Hoist cable from boom tip to bucket
    addHoseTube(THREE, cab, cabMask, [[0, 1.48, -1.28], [0, armY - 0.18, armZ - 0.10]], 0.022, m.hose);
    addHoseTube(THREE, cab, cabMask, [[0, 1.42, 0.02], [0, 1.48, -1.28]], 0.022, m.hose);

    addShadowCatcher(THREE, c, 2.5, 0.36);
    return { colorGroup: c, maskGroup: k };
}

function buildDrillRig(THREE, m, faction, frame, total) {
    const c = new THREE.Group();
    const k = new THREE.Group();
    const stroke = Math.sin((frame / total) * Math.PI * 2) * 0.18;

    // Skid base & 4 outrigger leveling jacks
    addSolid(THREE, c, k, new THREE.BoxGeometry(1.16, 0.18, 1.56), m.concrete, 0, 0.09, 0.06);
    for (const sx of [-0.66, 0.66]) {
        for (const sz of [-0.54, 0.66]) {
            addSolid(THREE, c, k, new THREE.BoxGeometry(0.16, 0.24, 0.16), m.trim, sx, 0.12, sz);
        }
    }
    // Engine house & winch drum
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.92, 0.58, 0.84), m.body, 0, 0.46, 0.28);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.96, 0.10, 0.88), m.roof, 0, 0.78, 0.28);
    addSolid(THREE, c, k, new THREE.CylinderGeometry(0.18, 0.18, 0.58, 10), m.steel, 0, 0.38, -0.22, 0, 0, Math.PI / 2);
    addSolid(THREE, c, k, new THREE.CylinderGeometry(0.06, 0.06, 0.40, 8), m.steelLight, -0.32, 0.96, 0.42);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.32, 0.22, 0.06), m.accent, 0, 0.52, 0.72);

    // Tall 1950s lattice derrick mast
    const mastH = 1.92;
    for (const sx of [-0.24, 0.24]) {
        for (const sz of [-0.66, -0.24]) {
            addSolid(THREE, c, k, new THREE.BoxGeometry(0.075, mastH, 0.075), faction === "b" ? m.wood : m.steelLight, sx, 0.18 + mastH / 2, sz);
        }
    }
    for (let i = 0; i < 4; i++) {
        const y = 0.52 + i * 0.42;
        addSolid(THREE, c, k, new THREE.BoxGeometry(0.54, 0.05, 0.48), m.trim, 0, y, -0.45);
    }
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.58, 0.10, 0.54), m.bodyDark, 0, 0.18 + mastH, -0.45);
    // Crown sheave pulley & reciprocating drill stem
    addSolid(THREE, c, k, new THREE.CylinderGeometry(0.16, 0.16, 0.10, 12), m.wheel, 0, 0.18 + mastH + 0.06, -0.45, 0, 0, Math.PI / 2);
    addSolid(THREE, c, k, new THREE.CylinderGeometry(0.065, 0.065, 1.56, 8), m.steel, 0, 0.92 + stroke, -0.45);
    addSolid(THREE, c, k, new THREE.ConeGeometry(0.15, 0.26, 8), m.bodyDark, 0, 0.18 + stroke * 0.3, -0.45, Math.PI, 0, 0);
    // Spoil cuttings ring at borehole
    addSolid(THREE, c, k, new THREE.TorusGeometry(0.24, 0.06, 6, 12), m.oreRock, 0, 0.08, -0.45, Math.PI / 2, 0, 0);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.12, 0.12, 0.12), m.lamp, 0.26, 0.18 + mastH + 0.10, -0.24);

    addShadowCatcher(THREE, c, 2.5, 0.36);
    return { colorGroup: c, maskGroup: k };
}

function buildCrusherConveyor(THREE, m, faction, frame, total) {
    const c = new THREE.Group();
    const k = new THREE.Group();
    const t = frame / total;

    // Concrete rim pad & jaw-crusher tower
    addSolid(THREE, c, k, new THREE.BoxGeometry(1.18, 0.20, 1.12), m.concrete, -0.58, 0.10, 0.18);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.92, 0.72, 0.88), m.body, -0.58, 0.56, 0.18);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.98, 0.12, 0.92), m.trim, -0.58, 0.94, 0.18);
    // Open steel flared ore hopper on top of crusher
    addSolid(THREE, c, k, new THREE.CylinderGeometry(0.56, 0.30, 0.44, 4), m.steel, -0.58, 1.22, 0.18, 0, Math.PI / 4, 0);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.46, 0.14, 0.46), m.oreRock, -0.58, 1.24, 0.18);
    // Rotating flywheel on crusher flank
    const fw = new THREE.Group();
    const fwMask = new THREE.Group();
    fw.position.set(-0.58, 0.58, 0.68);
    fw.rotation.z = t * Math.PI * 2;
    fwMask.position.copy(fw.position);
    fwMask.rotation.copy(fw.rotation);
    c.add(fw);
    k.add(fwMask);
    addSolid(THREE, fw, fwMask, new THREE.TorusGeometry(0.22, 0.05, 8, 14), m.wheel, 0, 0, 0);
    addSolid(THREE, fw, fwMask, new THREE.BoxGeometry(0.44, 0.06, 0.06), m.steelLight, 0, 0, 0);
    addSolid(THREE, fw, fwMask, new THREE.BoxGeometry(0.06, 0.44, 0.06), m.steelLight, 0, 0, 0);

    // Inclined truss conveyor belt leading from rim crusher out to discharge chute
    addSolid(THREE, c, k, new THREE.BoxGeometry(1.78, 0.16, 0.36), m.steelLight, 0.36, 0.88, -0.06, 0, 0, 0.24);
    addSolid(THREE, c, k, new THREE.BoxGeometry(1.76, 0.06, 0.26), m.rubber, 0.36, 0.96, -0.06, 0, 0, 0.24);
    if (faction === "c") {
        // Geneva cleanroom enclosed tube belt
        addSolid(THREE, c, k, new THREE.CylinderGeometry(0.20, 0.20, 1.66, 10), m.body, 0.36, 1.04, -0.06, 0, 0, Math.PI / 2 - 0.24);
    } else {
        // Open conveyor with moving ore chunks
        for (let i = 0; i < 4; i++) {
            const p = ((i / 4) + t) % 1;
            const ox = -0.32 + p * 1.38;
            const oy = 0.80 + p * 0.34;
            addSolid(THREE, c, k, new THREE.DodecahedronGeometry(0.09, 0), m.oreRock, ox, oy, -0.06);
        }
    }
    // Support trestle A-legs & discharge chute
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.10, 0.98, 0.44), m.steel, 0.62, 0.48, -0.06);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.10, 1.18, 0.44), m.steel, 1.08, 0.56, -0.06);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.40, 0.46, 0.42), m.bodyDark, 1.14, 0.92, -0.06);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.32, 0.10, 0.32), m.accent, -0.58, 0.72, 0.64);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.14, 0.14, 0.14), m.lamp, 1.14, 1.24, -0.06);

    addShadowCatcher(THREE, c, 2.7, 0.36);
    return { colorGroup: c, maskGroup: k };
}

function buildPumpRaft(THREE, m, faction, frame, total, broken = false) {
    const c = new THREE.Group();
    const k = new THREE.Group();
    const phase = (frame / total) * Math.PI * 2;

    const raft = new THREE.Group();
    const raftMask = new THREE.Group();
    if (broken) {
        // Heavily listing & partially submerged broken pump raft
        raft.rotation.set(0.22, 0.16, -0.26);
        raft.position.set(0, -0.06, 0);
    } else {
        raft.position.set(0, Math.sin(phase) * 0.025, 0);
        raft.rotation.z = Math.sin(phase) * 0.025;
    }
    raftMask.position.copy(raft.position);
    raftMask.rotation.copy(raft.rotation);
    c.add(raft);
    k.add(raftMask);

    // Subtle water ring beneath raft
    const waterRingMat = makeColorMat(THREE, broken ? "#293334" : "#2D6480", 0.25, 0.35);
    addSolid(THREE, c, k, new THREE.TorusGeometry(0.76 + Math.sin(phase) * 0.03, 0.06, 6, 20), waterRingMat, 0, 0.03, 0, Math.PI / 2, 0, 0);

    // Twin pontoons (steel drums/catamaran floats) + timber/grated deck
    for (const sx of [-0.50, 0.50]) {
        addSolid(THREE, raft, raftMask, new THREE.CylinderGeometry(0.19, 0.19, 1.46, 12), faction === "b" ? m.body : m.steelLight, sx, 0.18, 0, Math.PI / 2, 0, 0);
        addSolid(THREE, raft, raftMask, new THREE.BoxGeometry(0.42, 0.09, 0.10), m.trim, sx, 0.20, -0.68);
        addSolid(THREE, raft, raftMask, new THREE.BoxGeometry(0.42, 0.09, 0.10), m.trim, sx, 0.20, 0.68);
    }
    addSolid(THREE, raft, raftMask, new THREE.BoxGeometry(1.18, 0.10, 1.24), m.wood, 0, 0.36, 0);

    // Centrifugal diesel pump housing & manifold pipes
    addSolid(THREE, raft, raftMask, new THREE.BoxGeometry(0.72, 0.44, 0.66), broken ? m.scorch : m.body, -0.06, 0.62, 0.04);
    addSolid(THREE, raft, raftMask, new THREE.CylinderGeometry(0.20, 0.20, 0.38, 12), m.steel, 0.28, 0.56, -0.14, 0, 0, Math.PI / 2);
    addSolid(THREE, raft, raftMask, new THREE.BoxGeometry(0.76, 0.08, 0.70), m.accent, -0.06, 0.86, 0.04);
    addSolid(THREE, raft, raftMask, new THREE.CylinderGeometry(0.055, 0.055, 0.36, 8), m.steel, -0.24, 1.00, 0.22, broken ? 0.5 : 0, 0, broken ? 0.3 : 0);
    // Handrail corner stanchions
    for (const sx of [-0.52, 0.52]) {
        for (const sz of [-0.54, 0.54]) {
            addSolid(THREE, raft, raftMask, new THREE.BoxGeometry(0.05, broken ? 0.22 : 0.34, 0.05), m.trim, sx, 0.54, sz, broken ? 0.35 : 0, 0, broken ? -0.3 : 0);
        }
    }
    addSolid(THREE, raft, raftMask, new THREE.BoxGeometry(0.11, 0.11, 0.11), m.lamp, 0.28, 0.90, 0.28);

    // Snaking suction & discharge hoses leading off the raft
    if (broken) {
        addHoseTube(THREE, c, k, [[0.34, 0.48, -0.16], [0.70, 0.32, -0.34], [0.92, 0.08, -0.44]], 0.065, m.hose);
        addHoseTube(THREE, c, k, [[-0.22, 0.40, -0.34], [-0.48, 0.12, -0.78]], 0.060, m.hose);
        addSolid(THREE, raft, raftMask, new THREE.DodecahedronGeometry(0.16, 0), m.scorch, -0.08, 0.88, -0.08);
    } else {
        const pulse = Math.sin(phase) * 0.04;
        addHoseTube(THREE, c, k, [[0.36, 0.56, -0.14], [0.78, 0.52 + pulse, -0.38], [1.14, 0.26, -0.58], [1.28, 0.08, -0.66]], 0.065, m.hose);
        addHoseTube(THREE, c, k, [[-0.26, 0.52, -0.26], [-0.72, 0.46 - pulse, -0.52], [-1.08, 0.14, -0.68]], 0.060, m.hose);
    }

    addShadowCatcher(THREE, c, 2.5, 0.32);
    return { colorGroup: c, maskGroup: k };
}

function buildWindingTower(THREE, m, faction, frame, total, broken = false) {
    const c = new THREE.Group();
    const k = new THREE.Group();
    const angle = broken ? 0.42 : (frame / total) * Math.PI * 2;

    // Heavy shaft collar foundation pad + hoist house behind tower
    addSolid(THREE, c, k, new THREE.BoxGeometry(1.56, 0.22, 1.72), m.concrete, 0, 0.11, 0.08);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.68, 0.14, 0.68), m.scorch, -0.18, 0.24, -0.32); // shaft opening pit
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.92, 0.60, 0.72), broken ? m.scorch : m.masonry, 0.22, 0.50, 0.58);
    addSolid(THREE, c, k, new THREE.BoxGeometry(1.00, 0.16, 0.80), m.roof, 0.22, 0.86, 0.58, broken ? 0.18 : 0, 0, broken ? -0.22 : 0);
    if (faction === "c") {
        // Geneva cleanroom blue indicator bar on hoist house
        addSolid(THREE, c, k, new THREE.BoxGeometry(0.76, 0.09, 0.06), m.accent, 0.22, 0.64, 0.96);
    }

    const head = new THREE.Group();
    const headMask = new THREE.Group();
    if (broken) {
        // Buckled, tilted collapsed steel headframe
        head.position.set(-0.18, 0.18, -0.26);
        head.rotation.set(0.28, 0.12, 0.36);
    } else {
        head.position.set(-0.18, 0.22, -0.26);
    }
    headMask.position.copy(head.position);
    headMask.rotation.copy(head.rotation);
    c.add(head);
    k.add(headMask);

    // Four vertical shaft-tower corner legs + cross braces + angled backstays
    const h = 1.96;
    for (const sx of [-0.34, 0.34]) {
        for (const sz of [-0.30, 0.30]) {
            addSolid(THREE, head, headMask, new THREE.BoxGeometry(0.11, h, 0.11), faction === "b" ? m.wood : m.steelLight, sx, h / 2, sz);
        }
        // Angled backstay brace legs reaching toward hoist house
        addSolid(THREE, head, headMask, new THREE.BoxGeometry(0.11, broken ? 1.15 : 1.76, 0.11), m.steel, sx * 0.92, broken ? 0.72 : 0.92, broken ? 0.52 : 0.56, -0.46, 0, 0);
    }
    for (let i = 0; i < 3; i++) {
        addSolid(THREE, head, headMask, new THREE.BoxGeometry(0.76, 0.07, 0.68), m.trim, 0, 0.58 + i * 0.52, 0);
    }
    // Crown deck platform beneath wheel bearings
    addSolid(THREE, head, headMask, new THREE.BoxGeometry(0.92, 0.12, 0.76), m.body, 0, h, 0);

    // LARGE TURNING SHEAVE WHEEL (unmistakably rotates each frame!)
    const wheel = new THREE.Group();
    const wheelMask = new THREE.Group();
    if (broken) {
        wheel.position.set(0.46, 0.44, 0.52);
        wheel.rotation.set(0.72, 0.35, angle);
        c.add(wheel);
        k.add(wheelMask);
        wheelMask.position.copy(wheel.position);
        wheelMask.rotation.copy(wheel.rotation);
    } else {
        wheel.position.set(0, h + 0.48, 0);
        wheel.rotation.z = angle;
        head.add(wheel);
        headMask.add(wheelMask);
        wheelMask.position.copy(wheel.position);
        wheelMask.rotation.copy(wheel.rotation);
    }

    // Thick rim + hub + 3 bold spokes + bright contrasting sector counterweight tab so rotation reads unmistakably
    addSolid(THREE, wheel, wheelMask, new THREE.TorusGeometry(0.54, 0.075, 8, 24), m.steelLight, 0, 0, 0);
    addSolid(THREE, wheel, wheelMask, new THREE.CylinderGeometry(0.12, 0.12, 0.18, 10), m.steel, 0, 0, 0, Math.PI / 2, 0, 0);
    for (let s = 0; s < 3; s++) {
        const rot = (s / 3) * Math.PI;
        addSolid(THREE, wheel, wheelMask, new THREE.BoxGeometry(1.04, 0.075, 0.075), s === 0 ? m.wheel : m.steel, 0, 0, 0, 0, 0, rot);
    }
    addSolid(THREE, wheel, wheelMask, new THREE.BoxGeometry(0.32, 0.26, 0.16), m.wheel, 0.36, 0.04, 0);
    addSolid(THREE, wheel, wheelMask, new THREE.BoxGeometry(0.24, 0.20, 0.16), m.accent, -0.36, -0.04, 0);

    if (!broken) {
        // Moving hoist cage/skip suspended inside shaft frame + taut cable to hoist house
        const cageY = 0.72 + Math.sin(angle) * 0.42;
        addSolid(THREE, head, headMask, new THREE.BoxGeometry(0.38, 0.42, 0.36), m.bodyDark, 0, cageY, 0);
        addSolid(THREE, head, headMask, new THREE.BoxGeometry(0.40, 0.08, 0.38), m.trim, 0, cageY + 0.22, 0);
        addHoseTube(THREE, head, headMask, [[0, cageY + 0.24, 0], [0, h + 0.44, 0], [0.40, 0.60, 0.76]], 0.026, m.hose);
        addSolid(THREE, head, headMask, new THREE.BoxGeometry(0.12, 0.12, 0.12), m.lamp, 0.34, h + 0.18, 0.32);
    } else {
        // Snapped cable & scattered debris
        addHoseTube(THREE, c, k, [[-0.08, 1.38, -0.20], [0.18, 0.88, 0.14], [0.34, 0.34, 0.28]], 0.028, m.hose);
        addSolid(THREE, c, k, new THREE.DodecahedronGeometry(0.18, 0), m.masonry, 0.56, 0.22, -0.22);
        addSolid(THREE, c, k, new THREE.BoxGeometry(0.34, 0.14, 0.22), m.scorch, -0.52, 0.24, 0.48, 0, 0.4, 0.2);
    }

    addShadowCatcher(THREE, c, 2.7, 0.38);
    return { colorGroup: c, maskGroup: k };
}

function buildQuarryFace2(THREE, m, faction, frame, total) {
    const c = new THREE.Group();
    const k = new THREE.Group();
    const swing = Math.sin((frame / total) * Math.PI * 2) * 0.38;

    // Stepped second limestone quarry face block
    addSolid(THREE, c, k, new THREE.BoxGeometry(2.04, 0.20, 1.48), m.concrete, 0, 0.10, 0.10);
    addSolid(THREE, c, k, new THREE.BoxGeometry(1.76, 0.82, 0.72), m.masonry, 0, 0.58, -0.34);
    addSolid(THREE, c, k, new THREE.BoxGeometry(1.76, 0.40, 0.34), m.concrete, 0, 0.40, 0.08);
    // Cut vertical stone strata marks
    for (let i = -3; i <= 3; i++) {
        addSolid(THREE, c, k, new THREE.BoxGeometry(0.08, 0.78, 0.08), m.bodyDark, i * 0.22, 0.58, 0.04);
    }
    // Stiff-leg quarry derrick crane swinging a dressed stone block
    const mast = new THREE.Group();
    const mastMask = new THREE.Group();
    mast.position.set(-0.46, 0.96, -0.26);
    mast.rotation.y = swing;
    mastMask.position.copy(mast.position);
    mastMask.rotation.copy(mast.rotation);
    c.add(mast);
    k.add(mastMask);

    addSolid(THREE, mast, mastMask, new THREE.CylinderGeometry(0.07, 0.09, 1.24, 8), faction === "b" ? m.wood : m.steelLight, 0, 0.58, 0);
    addSolid(THREE, mast, mastMask, new THREE.BoxGeometry(0.10, 0.10, 1.38), m.trim, 0, 0.92, 0.56, 0.36, 0, 0);
    addHoseTube(THREE, mast, mastMask, [[0, 1.18, 0], [0, 0.68, 1.18], [0, 0.12, 1.18]], 0.022, m.hose);
    addSolid(THREE, mast, mastMask, new THREE.BoxGeometry(0.36, 0.28, 0.32), m.concrete, 0, 0.02, 1.18);

    // Narrow-gauge quarry cart & compressed-air tank bank
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.62, 0.30, 0.42), m.body, 0.48, 0.38, 0.46);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.50, 0.22, 0.32), m.oreRock, 0.48, 0.56, 0.46);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.76, 0.05, 0.06), m.steel, 0.48, 0.22, 0.30);
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.76, 0.05, 0.06), m.steel, 0.48, 0.22, 0.62);
    for (const tz of [-0.14, 0.10]) {
        addSolid(THREE, c, k, new THREE.CylinderGeometry(0.11, 0.11, 0.56, 10), m.accent, 0.68, 1.06, -0.32 + tz, 0, 0, Math.PI / 2);
    }
    addSolid(THREE, c, k, new THREE.BoxGeometry(0.12, 0.12, 0.12), m.lamp, 0.72, 1.06, 0.02);

    addShadowCatcher(THREE, c, 2.7, 0.38);
    return { colorGroup: c, maskGroup: k };
}

export function buildMineGrowthWorksFrame(THREE, materials, { faction = "a", spec, frame = 0 }) {
    const broken = spec.kind === "pump-raft-broken" || spec.kind === "winding-tower-broken";
    const m = makeFactionMats(THREE, materials, faction, broken);
    const total = spec.frames || 4;
    if (spec.kind === "shovel-2") return buildShovel2(THREE, m, faction, frame, total);
    if (spec.kind === "drill-rig") return buildDrillRig(THREE, m, faction, frame, total);
    if (spec.kind === "crusher-conveyor") return buildCrusherConveyor(THREE, m, faction, frame, total);
    if (spec.kind === "pump-raft") return buildPumpRaft(THREE, m, faction, frame, total, false);
    if (spec.kind === "pump-raft-broken") return buildPumpRaft(THREE, m, faction, frame, total, true);
    if (spec.kind === "winding-tower") return buildWindingTower(THREE, m, faction, frame, total, false);
    if (spec.kind === "winding-tower-broken") return buildWindingTower(THREE, m, faction, frame, total, true);
    if (spec.kind === "quarry-face-2") return buildQuarryFace2(THREE, m, faction, frame, total);
    return { colorGroup: new THREE.Group(), maskGroup: new THREE.Group() };
}
