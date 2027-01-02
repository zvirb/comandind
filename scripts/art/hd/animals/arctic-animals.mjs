/**
 * GV100 — 3D HD PBR catalog, procedural arctic fur/feather/hide/ice materials,
 * articulated rigs, and pose/action animator for 14 arctic wildlife sprites
 * under `art/shared/n-arctic-<slug>/`.
 *
 * Facing convention matches render-animals.mjs:
 *   North = -Z, Up = +Y, East = +X, feet grounded on y = 0 (waterline y = 0 for whales/seal dive).
 * Zero team colour, zero blood, zero real-world emblems, ZERO penguins.
 * Pure ESM (no DOM imports at module evaluation time).
 */

export const ARCTIC_DENSITY = 2;
export const ARCTIC_DISPLAY_SCALE = 0.5;
export const ARCTIC_PIXELS_PER_METER = 17.6;

export const TERRESTRIAL_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    run: Object.freeze({ frames: 4, fps: 13, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.6, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 6, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 7, loop: false })
});

export const RINGED_SEAL_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    look: Object.freeze({ frames: 3, fps: 3.5, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 6, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 6, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.4, loop: true }),
    slip: Object.freeze({ frames: 4, fps: 9, loop: false }),
    water: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 6, loop: false })
});

export const MUSK_OX_ANIMS = Object.freeze({
    ...TERRESTRIAL_ANIMS,
    snort: Object.freeze({ frames: 3, fps: 6, loop: true })
});

export const MUSK_OX_RING_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.4, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 6, loop: true }),
    scatter: Object.freeze({ frames: 4, fps: 9, loop: false })
});

export const SNOWY_OWL_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.4, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 6, loop: true }),
    takeoff: Object.freeze({ frames: 4, fps: 10, loop: false }),
    fly: Object.freeze({ frames: 4, fps: 11, loop: true }),
    glide: Object.freeze({ frames: 2, fps: 2.8, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 7, loop: false })
});

export const AUK_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 3.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 7, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 14, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 7, loop: false })
});

export const ARCTIC_GULL_ANIMS = Object.freeze({
    ...AUK_ANIMS,
    glide: Object.freeze({ frames: 2, fps: 3.0, loop: true })
});

export const SEABIRD_FLOCK_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.1, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 8, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 12, loop: true }),
    cloud: Object.freeze({ frames: 4, fps: 11, loop: true })
});

export const ARCTIC_WHALE_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.5, loop: true }),
    swim: Object.freeze({ frames: 4, fps: 6, loop: true }),
    breathe: Object.freeze({ frames: 4, fps: 6, loop: false }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 9, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 5, loop: false })
});

function spec(id, size, anims, {
    anchor = [0.5, 0.64],
    facings = 16,
    castShadow = true,
    shadowAnims = null,
    contourWidth = 2
} = {}) {
    return Object.freeze({
        id,
        team: false,
        size: Object.freeze(size),
        anchor: Object.freeze(anchor),
        facings,
        castShadow,
        shadowAnims: shadowAnims ? Object.freeze(shadowAnims) : null,
        contourWidth,
        animations: anims
    });
}

export const ARCTIC_ANIMAL_SPECS = Object.freeze([
    spec("n-arctic-ringed-seal", [84, 84], RINGED_SEAL_ANIMS, {
        anchor: [0.5, 0.56],
        castShadow: true,
        shadowAnims: ["idle", "rest", "look", "alarm", "walk", "eat", "fall"]
    }),
    spec("n-arctic-musk-ox", [104, 104], MUSK_OX_ANIMS, { anchor: [0.5, 0.66] }),
    spec("n-arctic-musk-ox-calf", [72, 72], TERRESTRIAL_ANIMS, { anchor: [0.5, 0.66] }),
    spec("n-arctic-musk-ox-ring", [128, 128], MUSK_OX_RING_ANIMS, { anchor: [0.5, 0.56], facings: 8 }),
    spec("n-arctic-fox-white", [72, 72], TERRESTRIAL_ANIMS, { anchor: [0.5, 0.66] }),
    spec("n-arctic-fox-brown", [72, 72], TERRESTRIAL_ANIMS, { anchor: [0.5, 0.66] }),
    spec("n-arctic-hare-white", [60, 60], TERRESTRIAL_ANIMS, { anchor: [0.5, 0.64] }),
    spec("n-arctic-hare-brown", [60, 60], TERRESTRIAL_ANIMS, { anchor: [0.5, 0.64] }),
    spec("n-arctic-snowy-owl", [68, 68], SNOWY_OWL_ANIMS, {
        anchor: [0.5, 0.58],
        shadowAnims: ["idle", "rest", "alarm", "eat", "fall"]
    }),
    spec("n-arctic-auk", [60, 60], AUK_ANIMS, {
        anchor: [0.5, 0.58],
        shadowAnims: ["idle", "rest", "walk", "eat", "alarm", "fall"]
    }),
    spec("n-arctic-gull", [64, 64], ARCTIC_GULL_ANIMS, {
        anchor: [0.5, 0.58],
        shadowAnims: ["idle", "rest", "walk", "eat", "alarm", "fall"]
    }),
    spec("n-arctic-seabird-flock", [112, 112], SEABIRD_FLOCK_ANIMS, {
        anchor: [0.5, 0.54],
        facings: 8,
        castShadow: false,
        contourWidth: 1
    }),
    spec("n-arctic-beluga", [148, 148], ARCTIC_WHALE_ANIMS, {
        anchor: [0.5, 0.50],
        castShadow: false
    }),
    spec("n-arctic-narwhal", [164, 164], ARCTIC_WHALE_ANIMS, {
        anchor: [0.5, 0.50],
        castShadow: false
    })
]);

const SPEC_BY_ID = new Map(ARCTIC_ANIMAL_SPECS.map((s) => [s.id, s]));

export function spriteJsonForArctic(id) {
    const s = SPEC_BY_ID.get(id);
    if (!s) throw new Error(`Unknown arctic animal sprite id: ${id}`);
    return {
        size: [...s.size],
        anchor: [...s.anchor],
        facings: s.facings,
        team: false,
        density: ARCTIC_DENSITY,
        displayScale: ARCTIC_DISPLAY_SCALE,
        animations: Object.fromEntries(
            Object.entries(s.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

// ---------------------------------------------------------------------------
// Deterministic RNG & Procedural Arctic PBR Materials
// ---------------------------------------------------------------------------

function makeRng(seed) {
    let s = (seed | 0) % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };
}

function hexToRgb(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
}

function createCanvasPair(size = 256) {
    const color = document.createElement("canvas");
    color.width = size;
    color.height = size;
    const bump = document.createElement("canvas");
    bump.width = size;
    bump.height = size;
    return { color, bump, cctx: color.getContext("2d"), bctx: bump.getContext("2d"), size };
}

function finishMat(THREE, colorCanvas, bumpCanvas, { roughness = 0.86, bumpScale = 0.032, metalness = 0.0 } = {}) {
    const map = new THREE.CanvasTexture(colorCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, metalness });
}

function createFurMat(THREE, baseHex, { seed = 1, streakHex = null, rings = null, mottling = null, bars = null, roughness = 0.88, variation = 18, count = 1100 } = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    const [sr, sg, sb] = streakHex ? hexToRgb(streakHex) : [br, bg, bb];
    cctx.fillStyle = `rgb(${br},${bg},${bb})`;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 70; i++) {
        const d = (rng() - 0.5) * variation * 1.2;
        cctx.fillStyle = `rgba(${clampByte(br + d)},${clampByte(bg + d)},${clampByte(bb + d)},0.24)`;
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 12 + rng() * 28, 8 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
    }
    if (mottling) {
        cctx.fillStyle = mottling.color;
        for (let i = 0; i < mottling.count; i++) {
            cctx.beginPath();
            cctx.ellipse(rng() * size, rng() * size, 3 + rng() * 4, 6 + rng() * 6, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
            cctx.fill();
        }
    }
    if (rings) {
        cctx.strokeStyle = rings.color;
        cctx.lineWidth = rings.width ?? 4;
        for (let i = 0; i < rings.count; i++) {
            cctx.beginPath();
            cctx.ellipse(rng() * size, rng() * size, 10 + rng() * 14, 8 + rng() * 12, rng() * Math.PI, 0, Math.PI * 2);
            cctx.stroke();
        }
    }
    if (bars) {
        cctx.fillStyle = bars.color;
        for (let y = 12; y < size; y += bars.step ?? 28) {
            cctx.fillRect(0, y, size, bars.width ?? 4);
        }
    }
    for (let i = 0; i < count; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 4 + rng() * 10;
        const d = (rng() - 0.5) * variation * 1.5;
        cctx.strokeStyle = `rgba(${clampByte(sr + d)},${clampByte(sg + d)},${clampByte(sb + d)},0.30)`;
        cctx.lineWidth = 0.8 + rng() * 1.1;
        cctx.beginPath();
        cctx.moveTo(x, y);
        cctx.lineTo(x + (rng() - 0.5) * 2.5, y + len);
        cctx.stroke();
        const bv = clampByte(128 + d * 2.0);
        bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.30)`;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x, y + len);
        bctx.stroke();
    }
    return finishMat(THREE, color, bump, { roughness, bumpScale: 0.032 });
}

function createRockMat(THREE, baseHex, speckHex, seed) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(128);
    const rng = makeRng(seed);
    cctx.fillStyle = baseHex;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 160; i++) {
        cctx.fillStyle = i % 5 === 0 ? speckHex : (i % 2 === 0 ? "rgba(220,226,232,0.18)" : "rgba(35,40,46,0.22)");
        const r = 3 + rng() * 11;
        const x = rng() * size;
        const y = rng() * size;
        cctx.beginPath();
        cctx.ellipse(x, y, r, r * 0.75, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
        bctx.fillStyle = i % 2 === 0 ? "rgba(165,165,165,0.3)" : "rgba(92,92,92,0.3)";
        bctx.beginPath();
        bctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
        bctx.fill();
    }
    return finishMat(THREE, color, bump, { roughness: 0.90, bumpScale: 0.045 });
}

function createSolidMat(THREE, hex, roughness = 0.58, metalness = 0.0) {
    return new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness, metalness });
}

function createOverlayMat(THREE, hex, opacity = 0.24) {
    return new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex),
        transparent: true,
        opacity: Math.min(0.28, opacity),
        depthWrite: false,
        side: THREE.DoubleSide
    });
}

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------

function makeEllipsoid(THREE, rx, ry, rz, mat, segW = 12, segH = 9) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segW, segH), mat);
    mesh.scale.set(rx, ry, rz);
    return mesh;
}

function makeTube(THREE, pts, radiusFn, mat, tubularSegs = 10, radialSegs = 7) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const frames = curve.computeFrenetFrames(tubularSegs, false);
    const verts = [];
    const uvs = [];
    const indices = [];
    const pt = new THREE.Vector3();
    for (let i = 0; i <= tubularSegs; i++) {
        const t = i / tubularSegs;
        curve.getPointAt(t, pt);
        const r = Math.max(0.008, radiusFn(t));
        const N = frames.normals[i];
        const B = frames.binormals[i];
        for (let j = 0; j <= radialSegs; j++) {
            const v = (j / radialSegs) * Math.PI * 2;
            const sin = Math.sin(v);
            const cos = Math.cos(v);
            verts.push(
                pt.x + r * (cos * N.x + sin * B.x),
                pt.y + r * (cos * N.y + sin * B.y),
                pt.z + r * (cos * N.z + sin * B.z)
            );
            uvs.push(j / radialSegs, t);
        }
    }
    const stride = radialSegs + 1;
    for (let i = 0; i < tubularSegs; i++) {
        for (let j = 0; j < radialSegs; j++) {
            const a = i * stride + j;
            const b = (i + 1) * stride + j;
            const c = (i + 1) * stride + (j + 1);
            const d = i * stride + (j + 1);
            indices.push(a, b, d, b, c, d);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}

function addEyes(THREE, parent, sepX, y, z, r, irisHex = "#111216") {
    const mat = createSolidMat(THREE, irisHex, 0.14, 0.10);
    for (const side of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), mat);
        e.position.set(side * sepX, y, z);
        parent.add(e);
    }
}

function perturbArc(geo, seedOffset = 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const r = Math.hypot(x, y);
        if (r > 0.001) {
            const a = Math.atan2(y, x) + seedOffset;
            const k = 1 + 0.07 * Math.sin(a * 5) + 0.04 * Math.cos(a * 3);
            pos.setXY(i, x * k, y * k);
        }
    }
    pos.needsUpdate = true;
    return geo;
}

function makeWaterRingGroup(THREE, innerR, outerR, hex = "#D6EAF5", opacity = 0.24) {
    const g = new THREE.Group();
    const mat = createOverlayMat(THREE, hex, opacity);
    const arcs = [
        [0.14, 1.34],
        [1.86, 1.42],
        [3.64, 1.22],
        [5.16, 0.92]
    ];
    arcs.forEach(([start, len], idx) => {
        const geo = perturbArc(new THREE.RingGeometry(innerR, outerR, 14, 1, start, len), idx * 1.3);
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.userData.noShadow = true;
        g.add(m);
    });
    return g;
}

function makeBreathPuffs(THREE, count = 4, hex = "#EBF4FA") {
    const puffs = [];
    for (let i = 0; i < count; i++) {
        const g = new THREE.Group();
        const r = 0.11 + i * 0.036;
        const m = makeEllipsoid(THREE, r, r * 1.15, r, createOverlayMat(THREE, hex, 0.22 - i * 0.02), 8, 6);
        m.userData.noShadow = true;
        g.add(m);
        g.visible = false;
        puffs.push(g);
    }
    return puffs;
}

// ---------------------------------------------------------------------------
// 1) Ringed Seal with Ice Breathing Hole
// ---------------------------------------------------------------------------

function buildRingedSeal(THREE) {
    const hide = createFurMat(THREE, "#6C7885", {
        seed: 2101,
        streakHex: "#47525E",
        rings: { color: "rgba(218,226,232,0.72)", width: 5, count: 38 },
        roughness: 0.44
    });
    const belly = createFurMat(THREE, "#CCD5DC", { seed: 2102, streakHex: "#9EAAB5", roughness: 0.48 });
    const dark = createSolidMat(THREE, "#2B3138", 0.40);
    const holeWaterMat = createSolidMat(THREE, "#182A38", 0.18, 0.10);
    const iceLipMat = createSolidMat(THREE, "#D6E2EB", 0.72);
    const iceShadowMat = createSolidMat(THREE, "#BCCDD9", 0.76);

    const root = new THREE.Group();

    // Irregular ice breathing hole built from 7 overlapping snow/ice rim slabs (shown in `slip` & `water`)
    const holeGroup = new THREE.Group();
    const slabSpecs = [
        [0.00, 0.56, 0.24, 0.045, 0.17, 0.18],
        [0.92, 0.58, 0.21, 0.040, 0.16, -0.35],
        [1.82, 0.55, 0.25, 0.050, 0.18, 0.42],
        [2.72, 0.57, 0.22, 0.038, 0.15, -0.22],
        [3.64, 0.56, 0.26, 0.046, 0.19, 0.28],
        [4.56, 0.58, 0.20, 0.042, 0.15, -0.40],
        [5.44, 0.55, 0.23, 0.048, 0.17, 0.14]
    ];
    slabSpecs.forEach(([ang, rad, sx, sy, sz, rot], idx) => {
        const slab = makeEllipsoid(THREE, sx, sy, sz, idx % 2 === 0 ? iceLipMat : iceShadowMat, 8, 5);
        slab.position.set(Math.cos(ang) * rad, 0.02 + (idx % 3) * 0.006, -0.58 + Math.sin(ang) * rad * 0.94);
        slab.rotation.y = ang + rot;
        slab.userData.noShadow = true;
        holeGroup.add(slab);
    });
    const waterGeo = perturbArc(new THREE.CircleGeometry(0.49, 18), 0.7);
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(waterGeo, holeWaterMat);
    water.position.set(0, 0.012, -0.58);
    water.userData.noShadow = true;
    holeGroup.add(water);
    const splashRing = makeWaterRingGroup(THREE, 0.36, 0.54, "#D6ECF7", 0.24);
    splashRing.position.set(0, 0.032, -0.58);
    holeGroup.add(splashRing);
    holeGroup.visible = false;
    root.add(holeGroup);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.30, 0.08);
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.34, 0.28, 0.76, hide, 14, 10);
    bodyPivot.add(torso);
    const under = makeEllipsoid(THREE, 0.29, 0.18, 0.62, belly, 12, 8);
    under.position.y = -0.11;
    bodyPivot.add(under);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.08, -0.66);
    bodyPivot.add(neckPivot);

    const head = makeEllipsoid(THREE, 0.22, 0.19, 0.27, hide, 11, 8);
    head.position.set(0, 0.06, -0.10);
    neckPivot.add(head);
    const snout = makeEllipsoid(THREE, 0.12, 0.095, 0.14, belly, 8, 6);
    snout.position.set(0, 0.02, -0.32);
    neckPivot.add(snout);
    const nose = makeEllipsoid(THREE, 0.055, 0.04, 0.04, dark, 6, 4);
    nose.position.set(0, 0.04, -0.44);
    neckPivot.add(nose);
    addEyes(THREE, neckPivot, 0.14, 0.12, -0.24, 0.042, "#121014");

    const flippers = [];
    for (const side of [-1, 1]) {
        const f = new THREE.Group();
        f.position.set(side * 0.28, -0.06, -0.36);
        const blade = makeEllipsoid(THREE, 0.26, 0.045, 0.13, dark, 8, 5);
        blade.position.set(side * 0.18, -0.04, 0.10);
        blade.rotation.y = side * -0.45;
        f.add(blade);
        bodyPivot.add(f);
        flippers.push({ side, group: f });
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.04, 0.72);
    for (const side of [-1, 1]) {
        const hf = makeEllipsoid(THREE, 0.11, 0.04, 0.28, dark, 8, 5);
        hf.position.set(side * 0.12, 0, 0.20);
        hf.rotation.y = side * 0.28;
        tailPivot.add(hf);
    }
    bodyPivot.add(tailPivot);

    return { kind: "ringed-seal", root, bodyPivot, neckPivot, tailPivot, flippers, holeGroup, splashRing, waterClipConstant: 50 };
}

// ---------------------------------------------------------------------------
// 2) Musk Ox, Calf & Defensive Ring
// ---------------------------------------------------------------------------

function makeMuskOxActor(THREE, scale = 1.0, isCalf = false, seed = 2201) {
    const skirtMat = createFurMat(THREE, isCalf ? "#543D2C" : "#3E2C20", { seed, streakHex: "#241912", variation: 18, count: 1400 });
    const saddleMat = createFurMat(THREE, isCalf ? "#755C46" : "#8A7D68", { seed: seed + 1, streakHex: isCalf ? "#4F3B2B" : "#4A3828", variation: 16, count: 1600 });
    const hornMat = createSolidMat(THREE, "#DFD2B4", 0.50);
    const hoofMat = createSolidMat(THREE, "#1E1A18", 0.60);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.90, 0);
    root.add(bodyPivot);

    // Humped shaggy body with long drooping wool skirt
    const barrel = makeEllipsoid(THREE, 0.50, 0.48, 0.80, skirtMat, 14, 10);
    bodyPivot.add(barrel);
    const hump = makeEllipsoid(THREE, 0.46, 0.34, 0.46, skirtMat, 12, 9);
    hump.position.set(0, 0.34, -0.36);
    bodyPivot.add(hump);
    const saddle = makeEllipsoid(THREE, 0.35, 0.11, 0.38, saddleMat, 11, 7);
    saddle.position.set(0, 0.33, 0.10);
    bodyPivot.add(saddle);
    // Shaggy coat skirt hanging low over legs
    const skirt = makeEllipsoid(THREE, 0.54, 0.36, 0.78, skirtMat, 12, 8);
    skirt.position.set(0, -0.26, 0.02);
    bodyPivot.add(skirt);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.16, -0.68);
    bodyPivot.add(neckPivot);

    const head = makeEllipsoid(THREE, 0.26, 0.26, 0.34, skirtMat, 11, 9);
    head.position.set(0, -0.02, -0.20);
    neckPivot.add(head);
    const muzzle = makeEllipsoid(THREE, 0.17, 0.15, 0.20, saddleMat, 9, 7);
    muzzle.position.set(0, -0.09, -0.44);
    neckPivot.add(muzzle);
    const nose = makeEllipsoid(THREE, 0.09, 0.06, 0.06, hoofMat, 6, 5);
    nose.position.set(0, -0.08, -0.60);
    neckPivot.add(nose);
    addEyes(THREE, neckPivot, 0.20, 0.05, -0.30, 0.036);

    if (!isCalf) {
        // Broad ivory horn boss sweeping down, out, and curling sharply forward-up
        const boss = makeEllipsoid(THREE, 0.28, 0.10, 0.16, hornMat, 10, 6);
        boss.position.set(0, 0.22, -0.18);
        neckPivot.add(boss);
        for (const side of [-1, 1]) {
            neckPivot.add(makeTube(THREE, [
                [side * 0.18, 0.20, -0.20],
                [side * 0.38, -0.02, -0.24],
                [side * 0.46, -0.14, -0.36],
                [side * 0.44, 0.06, -0.52]
            ], (t) => 0.075 * (1 - 0.65 * t) + 0.015, hornMat, 10, 7));
        }
    } else {
        for (const side of [-1, 1]) {
            const bud = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.12, 6), hornMat);
            bud.position.set(side * 0.14, 0.22, -0.18);
            bud.rotation.z = side * -0.45;
            neckPivot.add(bud);
        }
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.10, 0.78);
    const tail = makeEllipsoid(THREE, 0.08, 0.18, 0.08, skirtMat, 6, 5);
    tail.position.set(0, -0.12, 0.04);
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    const legs = [];
    for (const [x, z] of [[-0.28, -0.42], [0.28, -0.42], [-0.28, 0.42], [0.28, 0.42]]) {
        const hip = new THREE.Group();
        hip.position.set(x, 0.56, z);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.48, 7), skirtMat);
        leg.position.y = -0.24;
        hip.add(leg);
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.20, 7), saddleMat);
        lower.position.y = -0.44;
        hip.add(lower);
        const hoof = makeEllipsoid(THREE, 0.095, 0.055, 0.11, hoofMat, 7, 5);
        hoof.position.set(0, -0.52, -0.02);
        hip.add(hoof);
        root.add(hip);
        legs.push(hip);
    }

    const snortPuffs = makeBreathPuffs(THREE, 3, "#EBF4FA");
    for (const p of snortPuffs) root.add(p);

    if (scale !== 1.0) root.scale.setScalar(scale);
    return { kind: "musk-ox", root, bodyPivot, neckPivot, tailPivot, legs, snortPuffs, restY: 0.90 };
}

function buildMuskOxRing(THREE) {
    const root = new THREE.Group();
    const adults = [];
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const ox = makeMuskOxActor(THREE, 0.68, false, 2240 + i * 7);
        const baseR = 1.24;
        ox.root.position.set(Math.cos(a) * baseR, 0, Math.sin(a) * baseR);
        // Local -Z faces outward radially: rotateY so -Z aligns with (cos(a), sin(a))
        ox.root.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
        root.add(ox.root);
        adults.push({ actor: ox, angle: a, baseR });
    }
    const calves = [];
    for (let i = 0; i < 2; i++) {
        const calf = makeMuskOxActor(THREE, 0.42, true, 2290 + i * 7);
        calf.root.position.set((i === 0 ? -0.34 : 0.34), 0, (i === 0 ? -0.18 : 0.18));
        calf.root.rotation.y = i === 0 ? 0.4 : -2.6;
        root.add(calf.root);
        calves.push({ actor: calf, bx: calf.root.position.x, bz: calf.root.position.z });
    }
    return { kind: "musk-ox-ring", root, adults, calves };
}

// ---------------------------------------------------------------------------
// 3) Arctic Fox (white winter / brown summer)
// ---------------------------------------------------------------------------

function buildArcticFox(THREE, isWhite) {
    const coat = createFurMat(THREE, isWhite ? "#ECEFF2" : "#6D5E52", {
        seed: isWhite ? 2301 : 2311,
        streakHex: isWhite ? "#CED6DF" : "#4A3E35",
        variation: 14
    });
    const belly = createFurMat(THREE, isWhite ? "#F7F9FB" : "#CFC3B2", { seed: 2305, variation: 10 });
    const dark = createSolidMat(THREE, "#221E1C", 0.45);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.62, 0);
    root.add(bodyPivot);

    bodyPivot.add(makeEllipsoid(THREE, 0.24, 0.24, 0.56, coat, 12, 9));
    const chest = makeEllipsoid(THREE, 0.21, 0.18, 0.38, belly, 10, 7);
    chest.position.set(0, -0.07, -0.12);
    bodyPivot.add(chest);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.16, -0.46);
    bodyPivot.add(neckPivot);
    neckPivot.add(makeEllipsoid(THREE, 0.19, 0.19, 0.22, coat, 10, 8));
    neckPivot.add(makeTube(THREE, [[0, -0.02, -0.12], [0, -0.05, -0.34]], (t) => 0.095 * (1 - 0.48 * t), belly, 6, 7));
    const nose = makeEllipsoid(THREE, 0.042, 0.036, 0.038, dark, 6, 4);
    nose.position.set(0, -0.05, -0.36);
    neckPivot.add(nose);
    addEyes(THREE, neckPivot, 0.12, 0.06, -0.15, 0.030);
    // Short rounded arctic-adapted ears
    for (const side of [-1, 1]) {
        const ear = makeEllipsoid(THREE, 0.062, 0.10, 0.055, coat, 7, 5);
        ear.position.set(side * 0.11, 0.19, 0.02);
        ear.rotation.z = side * -0.25;
        neckPivot.add(ear);
    }

    // Huge lush bushy tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.02, 0.52);
    const tail = makeEllipsoid(THREE, 0.16, 0.17, 0.52, coat, 10, 8);
    tail.position.set(0, -0.04, 0.42);
    tail.rotation.x = -0.18;
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    const legs = [];
    for (const [x, z] of [[-0.14, -0.32], [0.14, -0.32], [-0.14, 0.34], [0.14, 0.34]]) {
        const hip = new THREE.Group();
        hip.position.set(x, 0.46, z);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.42, 6), coat);
        leg.position.y = -0.21;
        hip.add(leg);
        const paw = makeEllipsoid(THREE, 0.068, 0.04, 0.088, isWhite ? belly : dark, 6, 4);
        paw.position.set(0, -0.42, -0.02);
        hip.add(paw);
        root.add(hip);
        legs.push(hip);
    }

    return { kind: "fox", root, bodyPivot, neckPivot, tailPivot, legs, restY: 0.62 };
}

// ---------------------------------------------------------------------------
// 4) Arctic Hare (white winter / brown summer)
// ---------------------------------------------------------------------------

function buildArcticHare(THREE, isWhite) {
    const coat = createFurMat(THREE, isWhite ? "#F1F3F6" : "#8A8277", {
        seed: isWhite ? 2401 : 2411,
        streakHex: isWhite ? "#D5DCE4" : "#5D564E",
        variation: 14
    });
    const dark = createSolidMat(THREE, "#1E1D20", 0.55);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.44, 0.02);
    root.add(bodyPivot);

    const body = makeEllipsoid(THREE, 0.25, 0.26, 0.38, coat, 12, 9);
    body.rotation.x = 0.16;
    bodyPivot.add(body);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.22, -0.28);
    headPivot.add(makeEllipsoid(THREE, 0.16, 0.16, 0.20, coat, 10, 8));
    const nose = makeEllipsoid(THREE, 0.036, 0.03, 0.036, createSolidMat(THREE, "#9E7E7C", 0.6), 6, 4);
    nose.position.set(0, -0.01, -0.20);
    headPivot.add(nose);
    addEyes(THREE, headPivot, 0.11, 0.04, -0.10, 0.032);
    for (const side of [-1, 1]) {
        const ear = makeEllipsoid(THREE, 0.048, 0.22, 0.068, coat, 7, 5);
        ear.position.set(side * 0.075, 0.22, 0.04);
        ear.rotation.set(-0.22, 0, side * -0.18);
        headPivot.add(ear);
        const tip = makeEllipsoid(THREE, 0.044, 0.075, 0.060, dark, 6, 4);
        tip.position.set(side * 0.10, 0.38, 0.08);
        tip.rotation.set(-0.22, 0, side * -0.18);
        headPivot.add(tip);
    }
    bodyPivot.add(headPivot);

    const tail = makeEllipsoid(THREE, 0.10, 0.10, 0.11, coat, 7, 5);
    tail.position.set(0, -0.02, 0.38);
    bodyPivot.add(tail);

    const legs = [];
    for (const side of [-1, 1]) {
        const fg = new THREE.Group();
        fg.position.set(side * 0.13, -0.12, -0.18);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.044, 0.28, 6), coat);
        leg.position.y = -0.14;
        fg.add(leg);
        const paw = makeEllipsoid(THREE, 0.058, 0.036, 0.09, coat, 6, 4);
        paw.position.set(0, -0.28, -0.03);
        fg.add(paw);
        bodyPivot.add(fg);
        legs.push(fg);
    }
    const hindLegs = [];
    for (const side of [-1, 1]) {
        const hg = new THREE.Group();
        hg.position.set(side * 0.20, -0.08, 0.18);
        hg.add(makeEllipsoid(THREE, 0.12, 0.18, 0.20, coat, 8, 6));
        const foot = makeEllipsoid(THREE, 0.072, 0.042, 0.24, coat, 7, 5);
        foot.position.set(0, -0.32, -0.10);
        hg.add(foot);
        bodyPivot.add(hg);
        hindLegs.push(hg);
    }

    return { kind: "hare", root, bodyPivot, headPivot, legs, hindLegs, restY: 0.44 };
}

// ---------------------------------------------------------------------------
// 5) Arctic Birds: Snowy Owl on Stone, Little Auk, Glaucous Gull, Seabird Flock
// ---------------------------------------------------------------------------

function buildTwoSegWings(THREE, parent, cfg) {
    const wings = [];
    for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * cfg.attachX, cfg.attachY, cfg.attachZ);
        const inner = makeEllipsoid(THREE, cfg.innerLen * 0.56, cfg.thick, cfg.innerChord, cfg.innerMat, 9, 5);
        inner.position.set(side * cfg.innerLen * 0.46, 0, cfg.innerSweep ?? 0.03);
        shoulder.add(inner);
        const wrist = new THREE.Group();
        wrist.position.set(side * cfg.innerLen * 0.88, 0, cfg.wristZ ?? 0.04);
        const outer = makeEllipsoid(THREE, cfg.outerLen * 0.56, cfg.thick * 0.72, cfg.outerChord, cfg.outerMat, 8, 5);
        outer.position.set(side * cfg.outerLen * 0.46, 0, cfg.outerSweep ?? 0.08);
        outer.rotation.y = side * -0.22;
        wrist.add(outer);
        shoulder.add(wrist);
        parent.add(shoulder);
        wings.push({ side, shoulder, wrist });
    }
    return wings;
}

function buildSnowyOwl(THREE) {
    const snow = createFurMat(THREE, "#F0F2F4", {
        seed: 2501,
        streakHex: "#D4DAE0",
        bars: { color: "rgba(52,58,68,0.44)", step: 34, width: 5 },
        roughness: 0.78
    });
    const white = createSolidMat(THREE, "#F5F7F9", 0.76);
    const beakMat = createSolidMat(THREE, "#222024", 0.42);
    const rockMat = createRockMat(THREE, "#6E737A", "rgba(182,190,145,0.42)", 2509);

    const root = new THREE.Group();
    const stone = makeEllipsoid(THREE, 0.56, 0.24, 0.48, rockMat, 10, 7);
    stone.position.set(0, 0.20, 0.02);
    root.add(stone);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.82, 0);
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.30, 0.34, 0.36, snow, 12, 9);
    torso.rotation.x = 0.30;
    bodyPivot.add(torso);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.32, -0.14);
    headPivot.add(makeEllipsoid(THREE, 0.23, 0.21, 0.22, white, 11, 8));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.13, 5), beakMat);
    beak.position.set(0, -0.04, -0.22);
    beak.rotation.x = -Math.PI * 0.65;
    headPivot.add(beak);
    addEyes(THREE, headPivot, 0.095, 0.03, -0.18, 0.044, "#EAB22C");
    bodyPivot.add(headPivot);

    const tail = makeEllipsoid(THREE, 0.22, 0.035, 0.26, snow, 8, 5);
    tail.position.set(0, -0.18, 0.32);
    tail.rotation.x = -0.26;
    bodyPivot.add(tail);

    const wings = buildTwoSegWings(THREE, bodyPivot, {
        attachX: 0.25, attachY: 0.12, attachZ: -0.02,
        innerLen: 0.68, innerChord: 0.26, thick: 0.046, innerMat: snow,
        outerLen: 0.62, outerChord: 0.22, outerMat: snow
    });

    root.scale.setScalar(0.82);
    return { kind: "snowy-owl", root, stone, bodyPivot, headPivot, wings, restY: 0.82 };
}

function buildArcticBird(THREE, species) {
    const isAuk = species === "auk";
    const backMat = createSolidMat(THREE, isAuk ? "#1C2028" : "#BAC7D4", 0.68);
    const bellyMat = createSolidMat(THREE, "#F2F5F8", 0.72);
    const billMat = createSolidMat(THREE, isAuk ? "#2A2B30" : "#E5B93A", 0.42);
    const legMat = createSolidMat(THREE, isAuk ? "#303238" : "#C8A068", 0.62);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, isAuk ? 0.38 : 0.52, 0);
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, isAuk ? 0.21 : 0.23, isAuk ? 0.20 : 0.22, isAuk ? 0.30 : 0.42, isAuk ? backMat : bellyMat, 11, 8);
    torso.rotation.x = 0.20;
    bodyPivot.add(torso);
    const belly = makeEllipsoid(THREE, isAuk ? 0.17 : 0.20, isAuk ? 0.15 : 0.12, isAuk ? 0.23 : 0.34, isAuk ? bellyMat : backMat, 9, 6);
    belly.position.set(0, isAuk ? -0.07 : 0.12, isAuk ? -0.06 : 0.02);
    bodyPivot.add(belly);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, isAuk ? 0.18 : 0.20, isAuk ? -0.22 : -0.34);
    headPivot.add(makeEllipsoid(THREE, isAuk ? 0.145 : 0.145, isAuk ? 0.14 : 0.135, isAuk ? 0.15 : 0.17, isAuk ? backMat : bellyMat, 9, 7));
    const bill = new THREE.Mesh(new THREE.ConeGeometry(isAuk ? 0.044 : 0.040, isAuk ? 0.12 : 0.22, 6), billMat);
    bill.position.set(0, -0.02, isAuk ? -0.17 : -0.24);
    bill.rotation.x = -Math.PI * 0.52;
    headPivot.add(bill);
    addEyes(THREE, headPivot, 0.095, 0.03, -0.09, 0.024, isAuk ? "#FFFFFF" : "#D6AE2E");
    bodyPivot.add(headPivot);

    const tail = makeEllipsoid(THREE, isAuk ? 0.11 : 0.19, 0.028, isAuk ? 0.16 : 0.24, isAuk ? backMat : bellyMat, 7, 4);
    tail.position.set(0, -0.02, isAuk ? 0.30 : 0.44);
    bodyPivot.add(tail);

    const wings = buildTwoSegWings(THREE, bodyPivot, isAuk ? {
        attachX: 0.17, attachY: 0.06, attachZ: -0.02,
        innerLen: 0.38, innerChord: 0.15, thick: 0.036, innerMat: backMat,
        outerLen: 0.34, outerChord: 0.11, outerMat: backMat
    } : {
        attachX: 0.19, attachY: 0.10, attachZ: -0.04,
        innerLen: 0.68, innerChord: 0.18, thick: 0.038, innerMat: backMat,
        outerLen: 0.68, outerChord: 0.12, outerMat: bellyMat
    });

    const legs = [];
    for (const side of [-1, 1]) {
        const lp = new THREE.Group();
        lp.position.set(side * 0.09, isAuk ? -0.16 : -0.18, 0.0);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.020, isAuk ? 0.20 : 0.32, 6), legMat);
        leg.position.y = isAuk ? -0.10 : -0.16;
        lp.add(leg);
        bodyPivot.add(lp);
        legs.push(lp);
    }

    if (!isAuk) root.scale.setScalar(0.82);
    return { kind: "arctic-bird", species, root, bodyPivot, headPivot, wings, legs, restY: isAuk ? 0.38 : 0.52 };
}

function buildSeabirdFlock(THREE) {
    const cliffMat = createRockMat(THREE, "#3F454E", "rgba(215,225,235,0.45)", 2601);
    const snowCapMat = createSolidMat(THREE, "#E6EEF4", 0.72);
    const root = new THREE.Group();

    const cliff = new THREE.Group();
    const base = makeEllipsoid(THREE, 1.55, 0.52, 0.92, cliffMat, 12, 8);
    base.position.set(0, 0.36, 0.14);
    cliff.add(base);
    const ledge = makeEllipsoid(THREE, 1.38, 0.16, 0.74, snowCapMat, 11, 6);
    ledge.position.set(0, 0.76, 0.10);
    cliff.add(ledge);
    root.add(cliff);

    const rng = makeRng(2609);
    const birds = [];
    for (let i = 0; i < 8; i++) {
        const isAuk = i % 2 === 0;
        const b = buildArcticBird(THREE, isAuk ? "auk" : "gull");
        b.root.scale.setScalar(isAuk ? 0.56 : 0.48);
        const px = -1.05 + (i % 4) * 0.70 + (rng() - 0.5) * 0.18;
        const pz = (i < 4 ? -0.18 : 0.28) + (rng() - 0.5) * 0.16;
        const py = 0.86;
        b.root.position.set(px, py, pz);
        b.root.rotation.y = (rng() - 0.5) * 0.8;
        root.add(b.root);
        birds.push({
            rig: b,
            px, py, pz,
            orbitR: 0.70 + (i % 3) * 0.42,
            orbitA: (i / 8) * Math.PI * 2,
            orbitY: 0.55 + (i % 4) * 0.26
        });
    }

    return { kind: "seabird-flock", root, cliff, birds };
}

// ---------------------------------------------------------------------------
// 6) Beluga & Narwhal (waterline clipped at y = 0, vapor spout <= 0.28 opacity)
// ---------------------------------------------------------------------------

function buildArcticWhale(THREE, isNarwhal) {
    const skinMat = isNarwhal
        ? createFurMat(THREE, "#5A6572", {
            seed: 2701,
            streakHex: "#3C4652",
            mottling: { color: "rgba(220,226,232,0.68)", count: 55 },
            roughness: 0.30,
            count: 200
        })
        : createSolidMat(THREE, "#EAEFF2", 0.28, 0.04);
    const bellyMat = createSolidMat(THREE, isNarwhal ? "#D8E0E6" : "#F5F8FA", 0.32);
    const tuskMat = createSolidMat(THREE, "#EFE7D2", 0.32, 0.06);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Rounded bulbous melon & sleek dorsal-finless cetacean back
    const torso = makeEllipsoid(THREE, 0.58, 0.52, 1.55, skinMat, 16, 12);
    bodyPivot.add(torso);
    const melon = makeEllipsoid(THREE, 0.44, 0.42, 0.50, bellyMat, 12, 10);
    melon.position.set(0, 0.04, -1.28);
    bodyPivot.add(melon);

    const ridge = makeEllipsoid(THREE, 0.09, 0.14, 0.72, bellyMat, 8, 5);
    ridge.position.set(0, 0.48, 0.16);
    bodyPivot.add(ridge);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.04, 1.38);
    const stock = makeTube(THREE, [[0, 0, 0], [0, -0.18, 0.36], [0, -0.32, 0.72]], (t) => 0.28 * (1 - 0.65 * t), skinMat, 8, 7);
    tailPivot.add(stock);
    const fluke = makeEllipsoid(THREE, 0.72, 0.055, 0.26, skinMat, 10, 5);
    fluke.position.set(0, -0.34, 0.80);
    tailPivot.add(fluke);
    bodyPivot.add(tailPivot);

    if (isNarwhal) {
        // Signature long spiraled ivory tusk projecting forward above waterline
        const tusk = makeTube(THREE, [
            [0, 0.06, -1.56], [0, 0.24, -2.18], [0, 0.38, -2.78]
        ], (t) => 0.062 * (1 - 0.80 * t) + 0.012, tuskMat, 12, 7);
        bodyPivot.add(tusk);
        for (let i = 0; i < 6; i++) {
            const band = new THREE.Mesh(new THREE.TorusGeometry(0.052 - i * 0.006, 0.010, 5, 10), createSolidMat(THREE, "#C7B89A", 0.5));
            const f = i / 6;
            band.position.set(0, 0.10 + f * 0.24, -1.68 - f * 0.96);
            band.rotation.set(0.32, 0, i * 0.5);
            bodyPivot.add(band);
        }
    }

    const ring1 = makeWaterRingGroup(THREE, 0.72, 1.05, "#D9ECF5", 0.22);
    ring1.position.y = 0.03;
    root.add(ring1);
    const ring2 = makeWaterRingGroup(THREE, 1.15, 1.48, "#C7E2F0", 0.18);
    ring2.position.y = 0.025;
    root.add(ring2);
    const spout = makeBreathPuffs(THREE, 4, "#F0F7FC");
    for (const p of spout) root.add(p);

    root.scale.setScalar(1.30);
    return { kind: "whale", root, bodyPivot, tailPivot, ring1, ring2, spout, waterClipConstant: 0 };
}

export function buildArcticAnimal(THREE, id) {
    switch (id) {
    case "n-arctic-ringed-seal": return buildRingedSeal(THREE);
    case "n-arctic-musk-ox": return makeMuskOxActor(THREE, 1.0, false, 2201);
    case "n-arctic-musk-ox-calf": return makeMuskOxActor(THREE, 0.60, true, 2211);
    case "n-arctic-musk-ox-ring": return buildMuskOxRing(THREE);
    case "n-arctic-fox-white": return buildArcticFox(THREE, true);
    case "n-arctic-fox-brown": return buildArcticFox(THREE, false);
    case "n-arctic-hare-white": return buildArcticHare(THREE, true);
    case "n-arctic-hare-brown": return buildArcticHare(THREE, false);
    case "n-arctic-snowy-owl": return buildSnowyOwl(THREE);
    case "n-arctic-auk": return buildArcticBird(THREE, "auk");
    case "n-arctic-gull": return buildArcticBird(THREE, "gull");
    case "n-arctic-seabird-flock": return buildSeabirdFlock(THREE);
    case "n-arctic-beluga": return buildArcticWhale(THREE, false);
    case "n-arctic-narwhal": return buildArcticWhale(THREE, true);
    default: throw new Error(`Unknown arctic animal id: ${id}`);
    }
}

// ---------------------------------------------------------------------------
// Pose & Action Animator
// ---------------------------------------------------------------------------

function poseMuskOx(actor, anim, frameIdx, totalFrames) {
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const p = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
    const angle = t * Math.PI * 2;
    const wave = totalFrames === 2 ? Math.cos(angle) : Math.sin(angle);
    actor.bodyPivot.position.set(0, actor.restY, 0);
    actor.bodyPivot.rotation.set(0, 0, 0);
    actor.neckPivot.rotation.set(0, 0, 0);
    actor.tailPivot.rotation.set(0, 0, 0);
    for (const l of actor.legs) l.rotation.set(0, 0, 0);
    for (const pf of actor.snortPuffs) pf.visible = false;

    if (anim === "idle") {
        actor.bodyPivot.position.y = actor.restY + wave * 0.028;
        actor.neckPivot.rotation.y = wave * 0.12;
        actor.tailPivot.rotation.z = wave * 0.10;
    } else if (anim === "walk" || anim === "run") {
        const amp = anim === "run" ? 0.45 : 0.28;
        const phases = [0, 0.5, 0.25, 0.75];
        for (let i = 0; i < 4; i++) actor.legs[i].rotation.x = Math.sin((t + phases[i]) * Math.PI * 2) * amp;
        actor.bodyPivot.position.y = actor.restY + Math.abs(Math.sin(angle * 2)) * (anim === "run" ? 0.09 : 0.03);
    } else if (anim === "eat") {
        actor.neckPivot.rotation.x = -0.52 + wave * 0.14;
        actor.bodyPivot.position.y = actor.restY - 0.02 + wave * 0.02;
    } else if (anim === "rest") {
        actor.bodyPivot.position.y = actor.restY - 0.28 + wave * 0.03;
        actor.neckPivot.rotation.x = -0.10 + wave * 0.07;
        actor.tailPivot.rotation.z = wave * 0.08;
        for (const l of actor.legs) l.rotation.x = 0.85;
    } else if (anim === "alarm" || anim === "snort") {
        actor.neckPivot.rotation.x = -0.34;
        actor.legs[0].rotation.x = Math.sin(angle) * 0.35;
        for (let i = 0; i < actor.snortPuffs.length; i++) {
            const pf = actor.snortPuffs[i];
            pf.visible = true;
            const k = (frameIdx + 1) / totalFrames;
            pf.position.set((i - 1) * 0.14, 0.56 + i * 0.16 * k, -1.28 - i * 0.26 * k);
            pf.scale.setScalar(0.55 + k * 0.65);
        }
    } else if (anim === "fall") {
        actor.bodyPivot.rotation.z = p * (Math.PI * 0.46);
        actor.bodyPivot.position.y = actor.restY - p * 0.36;
    }
}

export function applyArcticPose(rig, id, anim, frameIdx, totalFrames) {
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const p = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
    const angle = t * Math.PI * 2;
    const wave = totalFrames === 2 ? Math.cos(angle) : Math.sin(angle);
    rig.waterClipConstant = 50;

    if (rig.kind === "ringed-seal") {
        rig.bodyPivot.position.set(0, 0.30, 0.08);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.neckPivot.rotation.set(0, 0, 0);
        rig.tailPivot.rotation.set(0, 0, 0);
        rig.holeGroup.visible = anim === "slip" || anim === "water";
        rig.splashRing.visible = anim === "slip";
        for (const f of rig.flippers) f.group.rotation.set(0, 0, 0);

        if (anim === "idle" || anim === "rest") {
            rig.bodyPivot.position.y = 0.28 + (anim === "rest" ? -0.04 : 0) + wave * 0.022;
            rig.neckPivot.rotation.set((anim === "rest" ? -0.08 : 0.10) + wave * 0.06, wave * 0.10, 0);
        } else if (anim === "look") {
            rig.neckPivot.rotation.set(0.46, Math.sin(angle) * 0.35, 0);
        } else if (anim === "alarm") {
            rig.neckPivot.rotation.set(0.54, frameIdx === 1 ? 0.25 : -0.25, 0);
            for (const f of rig.flippers) f.group.rotation.y = f.side * 0.35;
        } else if (anim === "walk") {
            // Ice caterpillar scoot
            rig.bodyPivot.position.y = 0.28 + Math.abs(Math.sin(angle)) * 0.09;
            rig.bodyPivot.rotation.x = Math.cos(angle) * 0.12;
            for (const f of rig.flippers) f.group.rotation.y = f.side * Math.sin(angle) * 0.35;
        } else if (anim === "eat") {
            rig.neckPivot.rotation.x = -0.18 + wave * 0.16;
            rig.bodyPivot.position.y = 0.28 + wave * 0.018;
        } else if (anim === "slip") {
            // Diving nose-first into the ice breathing hole
            rig.waterClipConstant = 0;
            rig.bodyPivot.position.set(0, 0.32 - p * 0.72, 0.08 - p * 0.70);
            rig.bodyPivot.rotation.x = -0.68 - p * 0.55;
            rig.splashRing.scale.setScalar(0.65 + p * 0.75);
        } else if (anim === "water") {
            // Head bobbing inside breathing hole
            rig.waterClipConstant = 0;
            rig.bodyPivot.position.set(0, -0.58 + wave * 0.055, 0.18);
            rig.bodyPivot.rotation.x = -1.10;
            rig.neckPivot.rotation.set(0.72 + wave * 0.08, wave * 0.14, 0);
        } else if (anim === "fall") {
            rig.bodyPivot.rotation.z = p * (Math.PI * 0.45);
        }
        return;
    }

    if (rig.kind === "musk-ox") {
        poseMuskOx(rig, anim, frameIdx, totalFrames);
        return;
    }

    if (rig.kind === "musk-ox-ring") {
        for (const a of rig.adults) {
            const r = anim === "scatter" ? a.baseR + p * 0.65 : a.baseR;
            a.actor.root.position.set(Math.cos(a.angle) * r, 0, Math.sin(a.angle) * r);
            poseMuskOx(a.actor, anim === "scatter" ? "run" : anim, frameIdx, totalFrames);
        }
        for (const c of rig.calves) {
            const mult = anim === "scatter" ? 1 + p * 0.65 : 1.0;
            c.actor.root.position.set(c.bx * mult, 0, c.bz * mult);
            poseMuskOx(c.actor, anim === "scatter" ? "run" : "idle", frameIdx, totalFrames);
        }
        return;
    }

    if (rig.kind === "fox") {
        rig.bodyPivot.position.set(0, rig.restY, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.neckPivot.rotation.set(0, 0, 0);
        rig.tailPivot.rotation.set(0, 0, 0);
        for (const l of rig.legs) l.rotation.set(0, 0, 0);

        if (anim === "idle") {
            rig.neckPivot.rotation.y = wave * 0.18;
            rig.tailPivot.rotation.y = wave * 0.24;
        } else if (anim === "walk" || anim === "run") {
            const amp = anim === "run" ? 0.56 : 0.34;
            const phases = [0, 0.5, 0.25, 0.75];
            for (let i = 0; i < 4; i++) rig.legs[i].rotation.x = Math.sin((t + phases[i]) * Math.PI * 2) * amp;
            rig.bodyPivot.position.y = rig.restY + Math.abs(Math.sin(angle * 2)) * (anim === "run" ? 0.12 : 0.03);
        } else if (anim === "eat") {
            rig.neckPivot.rotation.x = -0.62 + wave * 0.16;
            rig.tailPivot.rotation.y = wave * 0.12;
        } else if (anim === "rest") {
            // Curled into a warm tail-wrapped ball
            rig.bodyPivot.position.y = 0.24 + wave * 0.025;
            rig.neckPivot.rotation.set(-0.12 + wave * 0.06, 0.85, 0);
            rig.tailPivot.rotation.y = 1.25 + wave * 0.08;
            for (const l of rig.legs) l.rotation.x = 1.05;
        } else if (anim === "alarm") {
            const hop = frameIdx === 1 ? 0.07 : 0;
            rig.bodyPivot.position.y = rig.restY + hop;
            rig.neckPivot.rotation.set(0.28 + (frameIdx === 1 ? 0.12 : 0), (frameIdx % 2 === 0 ? -1 : 1) * 0.16, 0);
            rig.tailPivot.rotation.x = 0.35 + (frameIdx === 1 ? 0.18 : 0);
        } else if (anim === "fall") {
            rig.bodyPivot.rotation.z = p * (Math.PI * 0.48);
            rig.bodyPivot.position.y = rig.restY - p * 0.34;
        }
        return;
    }

    if (rig.kind === "hare") {
        rig.bodyPivot.position.set(0, rig.restY, 0.02);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.headPivot.rotation.set(0, 0, 0);
        for (const l of rig.legs) l.rotation.set(0, 0, 0);
        for (const h of rig.hindLegs) h.rotation.set(0, 0, 0);

        if (anim === "idle" || anim === "rest") {
            rig.bodyPivot.position.y = (anim === "rest" ? 0.32 : rig.restY) + wave * 0.022;
            rig.headPivot.rotation.y = wave * 0.18;
        } else if (anim === "eat") {
            rig.headPivot.rotation.x = -0.45 + wave * 0.14;
            rig.bodyPivot.position.y = rig.restY + wave * 0.016;
        } else if (anim === "walk" || anim === "run") {
            const lift = Math.max(0, Math.sin(angle));
            rig.bodyPivot.position.y = rig.restY + lift * (anim === "run" ? 0.38 : 0.16);
            rig.bodyPivot.position.x = anim === "run" ? Math.sin(angle * 2) * 0.18 : 0; // zigzag dash
            rig.bodyPivot.rotation.x = Math.cos(angle) * (anim === "run" ? 0.36 : 0.16);
            for (const h of rig.hindLegs) h.rotation.x = -lift * 0.65;
        } else if (anim === "alarm") {
            // Upright sentry pose on hind legs
            rig.bodyPivot.position.y = rig.restY + 0.22 + (frameIdx === 1 ? 0.05 : 0);
            rig.bodyPivot.rotation.x = 0.66;
            rig.headPivot.rotation.set(-0.58, (frameIdx % 2 === 0 ? -1 : 1) * 0.22, 0);
        } else if (anim === "fall") {
            rig.bodyPivot.rotation.z = p * (Math.PI * 0.48);
            rig.bodyPivot.position.y = rig.restY - p * 0.20;
        }
        return;
    }

    if (rig.kind === "snowy-owl") {
        const perched = anim === "idle" || anim === "rest" || anim === "eat" || anim === "alarm";
        rig.stone.visible = perched;
        rig.bodyPivot.position.set(0, perched ? rig.restY : 0.64, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.headPivot.rotation.set(0, 0, 0);
        if (perched) {
            rig.bodyPivot.position.y = rig.restY + wave * 0.02;
            rig.headPivot.rotation.y = anim === "alarm" ? Math.sin(angle) * 0.72 : wave * 0.28;
            if (anim === "eat") rig.headPivot.rotation.x = -0.45 + wave * 0.14;
            const fold = anim === "alarm" ? -0.42 : -0.96;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0.12, w.side * -0.22, w.side * fold);
                w.wrist.rotation.set(0, 0, w.side * -0.22);
            }
        } else if (anim === "takeoff") {
            rig.bodyPivot.position.y = 0.56 + p * 0.42;
            const s = p < 0.5 ? 0.72 : -0.52;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0.06, w.side * -0.06, w.side * s);
                w.wrist.rotation.set(0, 0, w.side * (s * 0.35));
            }
        } else if (anim === "fly") {
            const s = Math.sin(angle);
            rig.bodyPivot.position.y = 0.66 - s * 0.08;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0.04, w.side * -0.06, w.side * (s * 0.70));
                w.wrist.rotation.set(0, 0, w.side * (Math.cos(angle) * 0.28));
            }
        } else if (anim === "glide") {
            rig.bodyPivot.rotation.z = wave * 0.07;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0, w.side * -0.08, w.side * 0.12);
                w.wrist.rotation.set(0, 0, w.side * -0.06);
            }
        } else if (anim === "fall") {
            rig.bodyPivot.rotation.z = p * (Math.PI * 0.48);
            rig.bodyPivot.position.y = 0.52 - p * 0.22;
        }
        return;
    }

    if (rig.kind === "arctic-bird") {
        rig.bodyPivot.position.set(0, rig.restY, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.headPivot.rotation.set(0, 0, 0);
        for (const l of rig.legs) l.rotation.set(0, 0, 0);

        if (anim === "fly" || anim === "glide") {
            const s = anim === "glide" ? 0.18 + wave * 0.06 : Math.sin(angle);
            rig.bodyPivot.position.y = rig.restY + 0.34 - (anim === "glide" ? wave * 0.03 : s * 0.08);
            rig.bodyPivot.rotation.z = anim === "glide" ? wave * 0.07 : 0;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0.05, w.side * -0.10, w.side * (s * 0.76));
                w.wrist.rotation.set(0, 0, w.side * (anim === "glide" ? -0.18 : Math.cos(angle) * 0.30));
            }
            for (const l of rig.legs) l.rotation.x = 1.24;
        } else {
            const fold = anim === "alarm" ? -0.45 - (frameIdx % 2) * 0.18 : -0.96;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0.12, w.side * -0.24, w.side * fold);
                w.wrist.rotation.set(0, 0, w.side * -0.22);
            }
            if (anim === "walk") {
                rig.legs[0].rotation.x = Math.sin(angle) * 0.38;
                rig.legs[1].rotation.x = -Math.sin(angle) * 0.38;
            } else if (anim === "eat") {
                rig.bodyPivot.rotation.x = -0.42 + wave * 0.14;
                rig.headPivot.rotation.x = wave * 0.12;
            } else if (anim === "alarm") {
                rig.bodyPivot.position.y = rig.restY + (frameIdx === 1 ? 0.05 : 0);
                rig.headPivot.rotation.y = (frameIdx % 2 === 0 ? -1 : 1) * 0.28;
            } else if (anim === "fall") {
                rig.bodyPivot.rotation.z = p * (Math.PI * 0.48);
            } else {
                rig.bodyPivot.position.y = rig.restY + wave * 0.02;
                rig.headPivot.rotation.y = wave * 0.22;
            }
        }
        return;
    }

    if (rig.kind === "seabird-flock") {
        const perched = anim === "idle" || anim === "rest";
        rig.cliff.visible = perched || anim === "alarm";
        for (let i = 0; i < rig.birds.length; i++) {
            const item = rig.birds[i];
            if (perched) {
                item.rig.root.position.set(item.px, item.py, item.pz);
                applyArcticPose(item.rig, item.rig.species, anim, (frameIdx + i) % totalFrames, totalFrames);
            } else if (anim === "alarm") {
                item.rig.root.position.set(item.px * (1 + 0.14 * t), item.py + 0.28 + Math.sin(angle + i) * 0.22, item.pz);
                applyArcticPose(item.rig, item.rig.species, "fly", (frameIdx + i) % totalFrames, totalFrames);
            } else {
                const a = item.orbitA + t * Math.PI * 2;
                const rad = anim === "cloud" ? item.orbitR * 1.15 : item.orbitR * 0.85;
                item.rig.root.position.set(Math.cos(a) * rad, item.orbitY + Math.sin(a * 2) * 0.20, Math.sin(a) * rad * 0.78);
                item.rig.root.rotation.y = -a;
                applyArcticPose(item.rig, item.rig.species, "fly", (frameIdx + i) % totalFrames, totalFrames);
            }
        }
        return;
    }

    if (rig.kind === "whale") {
        rig.waterClipConstant = 0;
        rig.bodyPivot.position.set(0, -0.16, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.tailPivot.rotation.set(0, 0, 0);
        for (const pf of rig.spout) pf.visible = false;

        rig.ring1.scale.setScalar(0.85 + wave * 0.08);
        rig.ring2.scale.setScalar(0.95 + Math.cos(angle) * 0.08);

        if (anim === "idle" || anim === "rest") {
            rig.bodyPivot.position.y = (anim === "rest" ? -0.22 : -0.14) + wave * 0.04;
            rig.tailPivot.rotation.x = -0.12 + wave * 0.05;
        } else if (anim === "swim") {
            rig.bodyPivot.position.y = -0.10 + Math.sin(angle) * 0.08;
            rig.bodyPivot.rotation.x = Math.cos(angle) * 0.08;
            rig.tailPivot.rotation.x = -0.12 + Math.sin(angle) * 0.16;
        } else if (anim === "breathe") {
            rig.bodyPivot.position.y = -0.02 + Math.sin(p * Math.PI) * 0.14;
            rig.tailPivot.rotation.x = -0.18;
            for (let i = 0; i < rig.spout.length; i++) {
                const pf = rig.spout[i];
                pf.visible = true;
                pf.position.set(Math.sin(i * 1.4) * 0.08, 0.56 + (0.28 + i * 0.24) * (0.5 + p * 0.7), -0.62);
                pf.scale.setScalar(0.55 + p * 0.65);
            }
        } else if (anim === "alarm") {
            rig.bodyPivot.position.y = -0.24 - Math.sin(angle) * 0.12;
            rig.bodyPivot.rotation.x = -0.22;
            rig.tailPivot.rotation.x = 0.28 + Math.sin(angle * 2) * 0.26;
        } else if (anim === "fall") {
            rig.bodyPivot.position.y = -0.20 - p * 0.26;
            rig.bodyPivot.rotation.z = p * 0.55;
        }
    }
}
