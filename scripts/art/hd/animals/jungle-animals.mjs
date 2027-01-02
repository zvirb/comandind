/**
 * GV101 — 3D HD PBR catalog, procedural tropical fur/feather/hide/wood/glow materials,
 * articulated rigs, and pose/action animator for 19 peaceful jungle animal sprites
 * under `art/shared/n-jungle-<slug>/`.
 *
 * Facing convention matches render-animals.mjs:
 *   North = -Z, Up = +Y, East = +X, feet grounded on y = 0 (waterline y = 0 for wading/diving).
 * Zero team colour, zero blood, zero real-world emblems.
 * Pure ESM (no DOM imports at module evaluation time).
 */

export const JUNGLE_DENSITY = 2;
export const JUNGLE_DISPLAY_SCALE = 0.5;
export const JUNGLE_PIXELS_PER_METER = 17.6;

export const JUNGLE_TERRESTRIAL_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    run: Object.freeze({ frames: 4, fps: 13, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.5, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 6, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 7, loop: false })
});

export const JUNGLE_WADING_ANIMS = Object.freeze({
    ...JUNGLE_TERRESTRIAL_ANIMS,
    wade: Object.freeze({ frames: 4, fps: 7, loop: true })
});

export const MONKEY_ANIMS = Object.freeze({
    ...JUNGLE_TERRESTRIAL_ANIMS,
    sit: Object.freeze({ frames: 2, fps: 1.5, loop: true }),
    climb: Object.freeze({ frames: 4, fps: 9, loop: true }),
    leap: Object.freeze({ frames: 4, fps: 11, loop: false }),
    shout: Object.freeze({ frames: 3, fps: 7, loop: true }),
    steal: Object.freeze({ frames: 4, fps: 11, loop: true })
});

export const JUNGLE_PERCH_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    perch: Object.freeze({ frames: 2, fps: 1.4, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.6, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 7, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 12, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 7, loop: false })
});

export const MACAW_PAIR_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    perch: Object.freeze({ frames: 2, fps: 1.4, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 7, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 12, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 7, loop: false })
});

export const PARROT_FLOCK_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 8, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 12, loop: true }),
    glide: Object.freeze({ frames: 2, fps: 3.0, loop: true })
});

export const BUFFALO_CART_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.4, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 7, loop: true }),
    run: Object.freeze({ frames: 4, fps: 10, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 5, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 6, loop: false })
});

export const BUFFALO_PLOUGH_ANIMS = Object.freeze({
    ...BUFFALO_CART_ANIMS,
    wade: Object.freeze({ frames: 4, fps: 7, loop: true })
});

export const WADER_BIRD_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.5, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 7, loop: true }),
    run: Object.freeze({ frames: 4, fps: 11, loop: true }),
    eat: Object.freeze({ frames: 3, fps: 6, loop: false }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 6, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 10, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 7, loop: false })
});

export const KINGFISHER_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.2, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.8, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 7, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 14, loop: true }),
    dive: Object.freeze({ frames: 4, fps: 11, loop: false }),
    fall: Object.freeze({ frames: 3, fps: 7, loop: false })
});

export const TURTLE_LOG_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.2, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 5, loop: true }),
    dive: Object.freeze({ frames: 4, fps: 8, loop: false }),
    fall: Object.freeze({ frames: 3, fps: 6, loop: false })
});

export const BUTTERFLY_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2.4, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 10, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.4, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 12, loop: true })
});

export const FIREFLY_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 4, fps: 3.5, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 5.0, loop: true }),
    alarm: Object.freeze({ frames: 3, fps: 8.0, loop: true })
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

const LAND_SHADOW_ANIMS = ["idle", "walk", "run", "eat", "rest", "alarm", "fall"];

export const JUNGLE_ANIMAL_SPECS = Object.freeze([
    spec("n-jungle-monkey-macaque", [68, 68], MONKEY_ANIMS, { anchor: [0.5, 0.64] }),
    spec("n-jungle-monkey-capuchin", [68, 68], MONKEY_ANIMS, { anchor: [0.5, 0.64] }),
    spec("n-jungle-parrot", [60, 60], JUNGLE_PERCH_ANIMS, {
        anchor: [0.5, 0.58],
        shadowAnims: ["idle", "perch", "eat", "rest", "alarm", "fall"]
    }),
    spec("n-jungle-macaw-pair", [88, 88], MACAW_PAIR_ANIMS, {
        anchor: [0.5, 0.58],
        shadowAnims: ["idle", "perch", "rest", "alarm"]
    }),
    spec("n-jungle-parrot-flock", [108, 108], PARROT_FLOCK_ANIMS, {
        anchor: [0.5, 0.52],
        facings: 8,
        castShadow: false,
        contourWidth: 1
    }),
    spec("n-jungle-buffalo-wild", [104, 104], JUNGLE_WADING_ANIMS, {
        anchor: [0.5, 0.66],
        shadowAnims: LAND_SHADOW_ANIMS
    }),
    spec("n-jungle-buffalo-tame", [104, 104], JUNGLE_WADING_ANIMS, {
        anchor: [0.5, 0.66],
        shadowAnims: LAND_SHADOW_ANIMS
    }),
    spec("n-jungle-buffalo-cart", [160, 160], BUFFALO_CART_ANIMS, { anchor: [0.5, 0.62] }),
    spec("n-jungle-buffalo-plough", [148, 148], BUFFALO_PLOUGH_ANIMS, {
        anchor: [0.5, 0.62],
        shadowAnims: ["idle", "walk", "run", "rest", "alarm", "fall"]
    }),
    spec("n-jungle-tapir-sa", [92, 92], JUNGLE_WADING_ANIMS, {
        anchor: [0.5, 0.66],
        shadowAnims: LAND_SHADOW_ANIMS
    }),
    spec("n-jungle-tapir-malayan", [92, 92], JUNGLE_WADING_ANIMS, {
        anchor: [0.5, 0.66],
        shadowAnims: LAND_SHADOW_ANIMS
    }),
    spec("n-jungle-capybara-family", [96, 96], JUNGLE_WADING_ANIMS, {
        anchor: [0.5, 0.64],
        shadowAnims: LAND_SHADOW_ANIMS
    }),
    spec("n-jungle-sloth", [76, 76], JUNGLE_TERRESTRIAL_ANIMS, { anchor: [0.5, 0.56] }),
    spec("n-jungle-heron", [84, 84], WADER_BIRD_ANIMS, {
        anchor: [0.5, 0.66],
        shadowAnims: ["idle", "walk", "eat", "rest", "alarm", "fall"]
    }),
    spec("n-jungle-stork", [88, 88], WADER_BIRD_ANIMS, {
        anchor: [0.5, 0.66],
        shadowAnims: ["idle", "walk", "eat", "rest", "alarm", "fall"]
    }),
    spec("n-jungle-kingfisher", [56, 56], KINGFISHER_ANIMS, {
        anchor: [0.5, 0.60],
        shadowAnims: ["idle", "rest", "alarm", "eat", "fall"]
    }),
    spec("n-jungle-turtles-log", [92, 92], TURTLE_LOG_ANIMS, {
        anchor: [0.5, 0.54],
        facings: 8,
        shadowAnims: ["idle", "rest", "eat"]
    }),
    spec("n-jungle-butterflies", [64, 64], BUTTERFLY_ANIMS, {
        anchor: [0.5, 0.52],
        facings: 4,
        castShadow: false,
        contourWidth: 1
    }),
    spec("n-jungle-fireflies", [64, 64], FIREFLY_ANIMS, {
        anchor: [0.5, 0.50],
        facings: 1,
        castShadow: false,
        contourWidth: 0
    })
]);

const SPEC_BY_ID = new Map(JUNGLE_ANIMAL_SPECS.map((s) => [s.id, s]));

export function spriteJsonForJungle(id) {
    const s = SPEC_BY_ID.get(id);
    if (!s) throw new Error(`Unknown jungle animal sprite id: ${id}`);
    return {
        size: [...s.size],
        anchor: [...s.anchor],
        facings: s.facings,
        team: false,
        density: JUNGLE_DENSITY,
        displayScale: JUNGLE_DISPLAY_SCALE,
        animations: Object.fromEntries(
            Object.entries(s.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

// ---------------------------------------------------------------------------
// Deterministic RNG & Procedural Tropical PBR Materials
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

function createFurMat(THREE, baseHex, { seed = 1, streakHex = null, roughness = 0.86, variation = 18, count = 1000 } = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    const [sr, sg, sb] = streakHex ? hexToRgb(streakHex) : [br, bg, bb];
    cctx.fillStyle = `rgb(${br},${bg},${bb})`;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 65; i++) {
        const d = (rng() - 0.5) * variation * 1.2;
        cctx.fillStyle = `rgba(${clampByte(br + d)},${clampByte(bg + d)},${clampByte(bb + d)},0.24)`;
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 12 + rng() * 26, 8 + rng() * 18, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
    }
    for (let i = 0; i < count; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 4 + rng() * 10;
        const d = (rng() - 0.5) * variation * 1.5;
        cctx.strokeStyle = `rgba(${clampByte(sr + d)},${clampByte(sg + d)},${clampByte(sb + d)},0.30)`;
        cctx.beginPath();
        cctx.moveTo(x, y);
        cctx.lineTo(x + (rng() - 0.5) * 2.4, y + len);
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

function createBarkMat(THREE, seed = 3101) {
    return createFurMat(THREE, "#614A34", { seed, streakHex: "#3C2D1F", roughness: 0.92, variation: 22, count: 900 });
}

function createSolidMat(THREE, hex, roughness = 0.58, metalness = 0.0, opts = {}) {
    return new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness, metalness, ...opts });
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

function addEyes(THREE, parent, sepX, y, z, r, irisHex = "#141214") {
    const m = createSolidMat(THREE, irisHex, 0.14, 0.08);
    for (const side of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), m);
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

function makeWaterRingGroup(THREE, innerR, outerR, hex = "#CBE3DE", opacity = 0.24) {
    const g = new THREE.Group();
    const mat = createOverlayMat(THREE, hex, opacity);
    const arcs = [
        [0.18, 1.32],
        [1.90, 1.44],
        [3.68, 1.18],
        [5.18, 0.90]
    ];
    arcs.forEach(([start, len], idx) => {
        const geo = perturbArc(new THREE.RingGeometry(innerR, outerR, 14, 1, start, len), idx * 1.3);
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.userData.noShadow = true;
        g.add(m);
    });
    g.visible = false;
    return g;
}

function makeBranch(THREE, len = 1.6, moss = true) {
    const g = new THREE.Group();
    const bark = createBarkMat(THREE, 3111);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.105, len, 8), bark);
    bar.rotation.z = Math.PI / 2;
    bar.userData.noShadow = true;
    g.add(bar);
    const leafMat = createSolidMat(THREE, "#507834", 0.72);
    for (const side of [-1, 1]) {
        const tuft = makeEllipsoid(THREE, 0.16, 0.08, 0.14, leafMat, 7, 5);
        tuft.position.set(side * (len * 0.48), 0.04, side * 0.04);
        tuft.userData.noShadow = true;
        g.add(tuft);
    }
    if (moss) {
        for (const dx of [-len * 0.30, len * 0.20]) {
            const clump = makeEllipsoid(THREE, 0.18, 0.07, 0.12, leafMat, 7, 5);
            clump.position.set(dx, 0.08, 0.03);
            clump.userData.noShadow = true;
            g.add(clump);
        }
    }
    return g;
}

// ---------------------------------------------------------------------------
// 1) Monkeys (Macaque & Capuchin)
// ---------------------------------------------------------------------------

function buildMonkey(THREE, isCapuchin) {
    const bodyMat = createFurMat(THREE, isCapuchin ? "#2F241D" : "#9E7F4B", {
        seed: isCapuchin ? 3201 : 3211,
        streakHex: isCapuchin ? "#1E1612" : "#7A5E34"
    });
    const paleMat = createFurMat(THREE, isCapuchin ? "#E8DFC8" : "#DCC49A", { seed: 3205 });
    const faceMat = createSolidMat(THREE, isCapuchin ? "#DFC7A8" : "#D4A88B", 0.65);
    const sackMat = createFurMat(THREE, "#B5935A", { seed: 3220, streakHex: "#876A3C" });

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.62, 0);
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.24, 0.30, 0.34, bodyMat, 12, 9);
    torso.rotation.x = 0.28;
    bodyPivot.add(torso);
    const chest = makeEllipsoid(THREE, 0.20, 0.24, 0.20, paleMat, 9, 7);
    chest.position.set(0, 0.08, -0.18);
    bodyPivot.add(chest);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.32, -0.22);
    headPivot.add(makeEllipsoid(THREE, 0.19, 0.18, 0.19, isCapuchin ? paleMat : bodyMat, 10, 8));
    if (isCapuchin) {
        const cap = makeEllipsoid(THREE, 0.18, 0.10, 0.18, bodyMat, 9, 6);
        cap.position.set(0, 0.12, 0.02);
        headPivot.add(cap);
    }
    const face = makeEllipsoid(THREE, 0.135, 0.12, 0.08, faceMat, 8, 6);
    face.position.set(0, -0.02, -0.155);
    headPivot.add(face);
    for (const side of [-1, 1]) {
        const ear = makeEllipsoid(THREE, 0.055, 0.068, 0.036, faceMat, 6, 4);
        ear.position.set(side * 0.185, 0.03, -0.01);
        headPivot.add(ear);
    }
    addEyes(THREE, headPivot, 0.068, 0.03, -0.215, 0.028);
    const mouth = makeEllipsoid(THREE, 0.068, 0.04, 0.04, createSolidMat(THREE, "#4A2A24", 0.6), 6, 4);
    mouth.position.set(0, -0.085, -0.205);
    mouth.visible = false;
    headPivot.add(mouth);
    bodyPivot.add(headPivot);

    // Long curved tail (curled prehensile tip for capuchin)
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.08, 0.30);
    const tailPts = isCapuchin
        ? [[0, 0, 0], [0, 0.24, 0.32], [0, 0.56, 0.44], [0, 0.62, 0.24], [0, 0.48, 0.18]]
        : [[0, 0, 0], [0, 0.20, 0.36], [0, 0.44, 0.58], [0, 0.54, 0.72]];
    tailPivot.add(makeTube(THREE, tailPts, (t) => 0.052 * (1 - 0.35 * t), bodyMat, 12, 6));
    bodyPivot.add(tailPivot);

    const arms = [];
    for (const side of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(side * 0.22, 0.16, -0.14);
        arm.add(makeTube(THREE, [[0, 0, 0], [side * 0.06, -0.26, -0.12], [0, -0.52, -0.14]], () => 0.058, bodyMat, 7, 6));
        const hand = makeEllipsoid(THREE, 0.058, 0.048, 0.068, faceMat, 6, 4);
        hand.position.set(0, -0.54, -0.16);
        arm.add(hand);
        bodyPivot.add(arm);
        arms.push(arm);
    }

    const legs = [];
    for (const side of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.16, -0.20, 0.12);
        leg.add(makeTube(THREE, [[0, 0, 0], [0, -0.24, -0.06], [0, -0.44, 0.02]], () => 0.065, bodyMat, 7, 6));
        const foot = makeEllipsoid(THREE, 0.062, 0.042, 0.10, faceMat, 6, 4);
        foot.position.set(0, -0.46, -0.04);
        leg.add(foot);
        bodyPivot.add(leg);
        legs.push(leg);
    }

    // Stolen burlap food sack (visible only during `steal`)
    const sack = new THREE.Group();
    const sackBody = makeEllipsoid(THREE, 0.20, 0.24, 0.18, sackMat, 9, 7);
    sack.add(sackBody);
    const knot = makeEllipsoid(THREE, 0.08, 0.08, 0.08, createSolidMat(THREE, "#7B5D32", 0.72), 6, 5);
    knot.position.set(0, 0.25, 0);
    sack.add(knot);
    sack.position.set(0.24, 0.04, -0.34);
    sack.visible = false;
    bodyPivot.add(sack);

    return { kind: "monkey", root, bodyPivot, headPivot, tailPivot, arms, legs, mouth, sack, restY: 0.62 };
}

// ---------------------------------------------------------------------------
// 2) Parrots, Macaw Pair & Canopy Flock
// ---------------------------------------------------------------------------

function makeParrotBird(THREE, { bodyHex, wingHex, tailHex, accentHex, seed = 3301 }) {
    const bodyMat = createSolidMat(THREE, bodyHex, 0.56);
    const wingMat = createSolidMat(THREE, wingHex, 0.58);
    const tailMat = createSolidMat(THREE, tailHex, 0.60);
    const accentMat = createSolidMat(THREE, accentHex, 0.54);
    const beakMat = createSolidMat(THREE, "#EAE2D0", 0.40);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.44, 0);
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.18, 0.21, 0.28, bodyMat, 10, 8);
    torso.rotation.x = 0.36;
    bodyPivot.add(torso);
    const chest = makeEllipsoid(THREE, 0.15, 0.16, 0.18, accentMat, 8, 6);
    chest.position.set(0, 0.02, -0.14);
    bodyPivot.add(chest);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.25, -0.16);
    headPivot.add(makeEllipsoid(THREE, 0.135, 0.135, 0.145, bodyMat, 9, 7));
    const cheek = makeEllipsoid(THREE, 0.115, 0.095, 0.09, createSolidMat(THREE, "#F0EFEA", 0.7), 8, 6);
    cheek.position.set(0, 0.0, -0.075);
    headPivot.add(cheek);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.15, 6), beakMat);
    beak.position.set(0, -0.03, -0.17);
    beak.rotation.x = -Math.PI * 0.74;
    headPivot.add(beak);
    addEyes(THREE, headPivot, 0.092, 0.03, -0.095, 0.024);
    bodyPivot.add(headPivot);

    // Long tapered parrot/macaw wedge tail
    const tail = makeEllipsoid(THREE, 0.09, 0.026, seed % 2 === 0 ? 0.52 : 0.32, tailMat, 7, 4);
    tail.position.set(0, -0.16, seed % 2 === 0 ? 0.44 : 0.32);
    tail.rotation.x = -0.34;
    bodyPivot.add(tail);

    const wings = [];
    for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.16, 0.08, -0.02);
        const w = makeEllipsoid(THREE, 0.36, 0.036, 0.15, wingMat, 8, 5);
        w.position.set(side * 0.30, 0, 0.06);
        shoulder.add(w);
        const tip = makeEllipsoid(THREE, 0.16, 0.026, 0.10, accentMat, 7, 4);
        tip.position.set(side * 0.56, 0, 0.10);
        shoulder.add(tip);
        bodyPivot.add(shoulder);
        wings.push({ side, shoulder });
    }
    return { root, bodyPivot, headPivot, wings, restY: 0.44 };
}

function buildParrotSprite(THREE, mode) {
    const root = new THREE.Group();
    if (mode === "single") {
        const branch = makeBranch(THREE, 1.1, true);
        branch.position.y = 0.24;
        root.add(branch);
        const bird = makeParrotBird(THREE, { bodyHex: "#2F9E4A", wingHex: "#227A3A", tailHex: "#2B88B8", accentHex: "#E8C938", seed: 3301 });
        bird.root.position.set(0, 0.06, 0);
        root.add(bird.root);
        return { kind: "parrot-group", root, branch, birds: [{ rig: bird, px: 0, py: 0.06, pz: 0, ox: 0, oy: 0 }] };
    }
    if (mode === "pair") {
        const branch = makeBranch(THREE, 1.9, true);
        branch.position.y = 0.28;
        root.add(branch);
        const scarlet = makeParrotBird(THREE, { bodyHex: "#D13628", wingHex: "#2672BA", tailHex: "#C93224", accentHex: "#E8BE34", seed: 3312 });
        const blueGold = makeParrotBird(THREE, { bodyHex: "#2478C4", wingHex: "#1E5FA0", tailHex: "#2E8ED8", accentHex: "#E8BE34", seed: 3322 });
        scarlet.root.position.set(-0.48, 0.08, 0.02);
        blueGold.root.position.set(0.48, 0.08, -0.02);
        root.add(scarlet.root, blueGold.root);
        return {
            kind: "parrot-group", root, branch,
            birds: [
                { rig: scarlet, px: -0.48, py: 0.08, pz: 0.02, ox: -0.62, oy: 0.28 },
                { rig: blueGold, px: 0.48, py: 0.08, pz: -0.02, ox: 0.62, oy: 0.14 }
            ]
        };
    }
    // Flock of 6 bright parrots/macaws
    const branch = makeBranch(THREE, 2.4, true);
    branch.position.y = 0.34;
    root.add(branch);
    const palettes = [
        { bodyHex: "#2FA24B", wingHex: "#1F7836", tailHex: "#318FC4", accentHex: "#E8CA3A", seed: 3331 },
        { bodyHex: "#D4382A", wingHex: "#2570B8", tailHex: "#C83426", accentHex: "#E6C23A", seed: 3332 },
        { bodyHex: "#267BC6", wingHex: "#1D5E9E", tailHex: "#3092D8", accentHex: "#ECC436", seed: 3333 },
        { bodyHex: "#34A652", wingHex: "#227E3B", tailHex: "#2F8EC0", accentHex: "#EBD042", seed: 3334 },
        { bodyHex: "#D83C2E", wingHex: "#E8BE34", tailHex: "#2674BA", accentHex: "#2A74BA", seed: 3336 },
        { bodyHex: "#267AC4", wingHex: "#289C56", tailHex: "#E6BE34", accentHex: "#F0C83A", seed: 3337 }
    ];
    const birds = [];
    for (let i = 0; i < palettes.length; i++) {
        const b = makeParrotBird(THREE, palettes[i]);
        b.root.scale.setScalar(0.68);
        const px = -0.95 + (i % 3) * 0.95;
        const pz = i < 3 ? -0.10 : 0.16;
        const py = 0.14 + (i % 2) * 0.18;
        b.root.position.set(px, py, pz);
        root.add(b.root);
        birds.push({ rig: b, px, py, pz, ox: px * 1.15, oy: 0.25 + (i % 3) * 0.22 });
    }
    return { kind: "parrot-group", root, branch, birds };
}

// ---------------------------------------------------------------------------
// 3) Water Buffalo (wild, tame, cart, plough)
// ---------------------------------------------------------------------------

function makeBuffaloActor(THREE, { tame = false, yoke = false, scale = 1.0, seed = 3401 } = {}) {
    const hide = createFurMat(THREE, "#3F4248", { seed, streakHex: "#26282E", roughness: 0.72, count: 800 });
    const hornMat = createSolidMat(THREE, "#C8C1B2", 0.56);
    const hoofMat = createSolidMat(THREE, "#1C1B1E", 0.60);
    const ropeMat = createSolidMat(THREE, "#D6B778", 0.80);
    const woodMat = createBarkMat(THREE, 3411);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.96, 0);
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.48, 0.44, 0.88, hide, 14, 10);
    bodyPivot.add(torso);
    const hump = makeEllipsoid(THREE, 0.42, 0.28, 0.42, hide, 11, 8);
    hump.position.set(0, 0.28, -0.44);
    bodyPivot.add(hump);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.14, -0.78);
    bodyPivot.add(neckPivot);

    const head = makeEllipsoid(THREE, 0.25, 0.22, 0.34, hide, 11, 8);
    head.position.set(0, -0.04, -0.22);
    neckPivot.add(head);
    const muzzle = makeEllipsoid(THREE, 0.16, 0.12, 0.14, createSolidMat(THREE, "#2B2D32", 0.48), 8, 6);
    muzzle.position.set(0, -0.08, -0.50);
    neckPivot.add(muzzle);
    addEyes(THREE, neckPivot, 0.18, 0.04, -0.32, 0.036);

    // Wide sweeping crescent water buffalo horns
    for (const side of [-1, 1]) {
        neckPivot.add(makeTube(THREE, [
            [side * 0.16, 0.16, -0.14],
            [side * 0.56, 0.22, -0.04],
            [side * 0.72, 0.34, 0.26],
            [side * 0.48, 0.42, 0.50]
        ], (t) => 0.080 * (1 - 0.68 * t) + 0.015, hornMat, 12, 7));
    }

    if (tame || yoke) {
        const halter = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 12), ropeMat);
        halter.position.set(0, -0.05, -0.44);
        neckPivot.add(halter);
    }
    if (yoke) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.05, 8), woodMat);
        beam.rotation.z = Math.PI / 2;
        beam.position.set(0, 0.44, -0.48);
        bodyPivot.add(beam);
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 7, 14), ropeMat);
        collar.position.set(0, 0.16, -0.58);
        collar.rotation.x = 0.25;
        bodyPivot.add(collar);
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.08, 0.84);
    tailPivot.add(makeTube(THREE, [[0, 0, 0], [0, -0.34, 0.12], [0, -0.62, 0.08]], (t) => 0.045 * (1 - 0.35 * t), hide, 6, 5));
    bodyPivot.add(tailPivot);

    const legs = [];
    for (const [x, z] of [[-0.26, -0.48], [0.26, -0.48], [-0.26, 0.48], [0.26, 0.48]]) {
        const hip = new THREE.Group();
        hip.position.set(x, 0.62, z);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.56, 7), hide);
        leg.position.y = -0.28;
        hip.add(leg);
        const hoof = makeEllipsoid(THREE, 0.095, 0.055, 0.11, hoofMat, 7, 5);
        hoof.position.set(0, -0.56, -0.02);
        hip.add(hoof);
        root.add(hip);
        legs.push(hip);
    }

    const ring = makeWaterRingGroup(THREE, 0.78, 1.18, "#C6DFDA", 0.24);
    ring.position.y = 0.03;
    root.add(ring);

    if (scale !== 1.0) root.scale.setScalar(scale);
    return { kind: "quadruped", root, bodyPivot, neckPivot, tailPivot, legs, ring, restY: 0.96, wadeDepth: -0.36 };
}

function buildBuffaloCart(THREE) {
    const root = new THREE.Group();
    const ox = makeBuffaloActor(THREE, { tame: true, yoke: true, scale: 0.78, seed: 3421 });
    ox.root.position.set(0, 0, -1.02);
    root.add(ox.root);

    const wood = createBarkMat(THREE, 3431);
    const darkWood = createSolidMat(THREE, "#473322", 0.85);
    const sackMat = createFurMat(THREE, "#C2A268", { seed: 3435, streakHex: "#967844" });

    // Hitch shafts connecting yoke to cart
    for (const side of [-0.36, 0.36]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.48, 6), wood);
        pole.rotation.x = Math.PI / 2;
        pole.position.set(side, 0.82, -0.26);
        root.add(pole);
    }

    const cart = new THREE.Group();
    cart.position.set(0, 0.56, 0.86);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 1.38), wood);
    cart.add(bed);
    for (const sx of [-0.56, 0.56]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 1.38), darkWood);
        rail.position.set(sx, 0.24, 0);
        cart.add(rail);
    }
    // Rice sacks piled in cart
    for (const [x, y, z] of [[-0.24, 0.22, -0.26], [0.24, 0.22, -0.22], [0.0, 0.22, 0.28], [0.0, 0.44, -0.02]]) {
        const sack = makeEllipsoid(THREE, 0.28, 0.16, 0.36, sackMat, 8, 6);
        sack.position.set(x, y, z);
        cart.add(sack);
    }

    const wheels = [];
    for (const side of [-0.66, 0.66]) {
        const w = new THREE.Group();
        w.position.set(side, -0.04, 0.04);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 7, 16), darkWood);
        rim.rotation.y = Math.PI / 2;
        w.add(rim);
        for (let i = 0; i < 4; i++) {
            const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.90, 5), wood);
            sp.rotation.x = (i / 4) * Math.PI;
            w.add(sp);
        }
        cart.add(w);
        wheels.push(w);
    }
    root.add(cart);
    root.scale.setScalar(1.22);
    return { kind: "buffalo-cart", root, ox, cart, wheels };
}

function buildBuffaloPlough(THREE) {
    const root = new THREE.Group();
    const ox = makeBuffaloActor(THREE, { tame: true, yoke: true, scale: 0.78, seed: 3441 });
    ox.root.position.set(0, 0, -0.86);
    root.add(ox.root);

    const wood = createBarkMat(THREE, 3445);
    const iron = createSolidMat(THREE, "#50565E", 0.46, 0.65);

    const plough = new THREE.Group();
    const beam = makeTube(THREE, [[0, 0.84, -0.96], [0, 0.42, 0.34], [0, 0.24, 0.96]], () => 0.050, wood, 9, 6);
    plough.add(beam);
    const share = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 5), iron);
    share.position.set(0, 0.14, 0.94);
    share.rotation.x = Math.PI * 0.62;
    plough.add(share);
    const handle = makeTube(THREE, [[0, 0.24, 0.92], [0, 0.98, 1.38]], () => 0.042, wood, 6, 5);
    plough.add(handle);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.62, 6), wood);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.98, 1.38);
    plough.add(bar);
    root.add(plough);

    const wake = makeWaterRingGroup(THREE, 0.65, 1.25, "#CCE4E0", 0.22);
    wake.position.set(0, 0.03, 0.55);
    root.add(wake);

    root.scale.setScalar(1.22);
    return { kind: "buffalo-plough", root, ox, plough, wake };
}

// ---------------------------------------------------------------------------
// 4) Tapirs (South American & Malayan), Capybara Family, Sloth
// ---------------------------------------------------------------------------

function buildTapir(THREE, isMalayan) {
    const dark = createFurMat(THREE, isMalayan ? "#25262B" : "#5B4A3C", { seed: isMalayan ? 3501 : 3511, streakHex: isMalayan ? "#16171A" : "#3E3228" });
    const pale = createFurMat(THREE, "#E6E2D6", { seed: 3505, streakHex: "#CBC6B8" });
    const hoof = createSolidMat(THREE, "#221F1D", 0.58);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.72, 0);
    root.add(bodyPivot);

    bodyPivot.add(makeEllipsoid(THREE, 0.40, 0.36, 0.74, dark, 13, 10));
    if (isMalayan) {
        const blanket = makeEllipsoid(THREE, 0.415, 0.365, 0.40, pale, 12, 9);
        blanket.position.set(0, 0.01, 0.14);
        bodyPivot.add(blanket);
    } else {
        const mane = makeEllipsoid(THREE, 0.06, 0.12, 0.34, createSolidMat(THREE, "#382C23", 0.8), 7, 5);
        mane.position.set(0, 0.34, -0.44);
        bodyPivot.add(mane);
    }

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.12, -0.66);
    bodyPivot.add(neckPivot);
    neckPivot.add(makeEllipsoid(THREE, 0.22, 0.22, 0.28, dark, 10, 8));
    // Drooping flexible proboscis trunk
    neckPivot.add(makeTube(THREE, [[0, 0.02, -0.22], [0, -0.06, -0.44], [0, -0.20, -0.50]], (t) => 0.11 * (1 - 0.36 * t), dark, 7, 6));
    addEyes(THREE, neckPivot, 0.16, 0.05, -0.18, 0.030);
    for (const side of [-1, 1]) {
        const ear = makeEllipsoid(THREE, 0.05, 0.10, 0.06, dark, 6, 4);
        ear.position.set(side * 0.16, 0.18, -0.02);
        neckPivot.add(ear);
        const rim = makeEllipsoid(THREE, 0.044, 0.04, 0.044, pale, 6, 4);
        rim.position.set(side * 0.165, 0.26, -0.02);
        neckPivot.add(rim);
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.04, 0.72);
    tailPivot.add(makeEllipsoid(THREE, 0.06, 0.06, 0.08, dark, 6, 4));
    bodyPivot.add(tailPivot);

    const legs = [];
    for (const [x, z] of [[-0.22, -0.40], [0.22, -0.40], [-0.22, 0.42], [0.22, 0.42]]) {
        const hip = new THREE.Group();
        hip.position.set(x, 0.48, z);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.44, 6), dark);
        leg.position.y = -0.22;
        hip.add(leg);
        const foot = makeEllipsoid(THREE, 0.075, 0.045, 0.09, hoof, 6, 4);
        foot.position.set(0, -0.44, -0.02);
        hip.add(foot);
        root.add(hip);
        legs.push(hip);
    }

    const ring = makeWaterRingGroup(THREE, 0.62, 0.96, "#C6DFDA", 0.24);
    ring.position.y = 0.03;
    root.add(ring);
    return { kind: "quadruped", root, bodyPivot, neckPivot, tailPivot, legs, ring, restY: 0.72, wadeDepth: -0.32 };
}

function makeCapybaraActor(THREE, scale = 1.0, seed = 3601) {
    const coat = createFurMat(THREE, "#8B5E38", { seed, streakHex: "#664326" });
    const dark = createSolidMat(THREE, "#3B281B", 0.62);
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.48, 0);
    root.add(bodyPivot);
    bodyPivot.add(makeEllipsoid(THREE, 0.32, 0.28, 0.56, coat, 12, 9));
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.14, -0.46);
    neckPivot.add(makeEllipsoid(THREE, 0.18, 0.18, 0.24, coat, 10, 7));
    const snout = makeEllipsoid(THREE, 0.14, 0.14, 0.14, dark, 8, 6);
    snout.position.set(0, -0.02, -0.22);
    neckPivot.add(snout);
    addEyes(THREE, neckPivot, 0.13, 0.09, -0.14, 0.028);
    bodyPivot.add(neckPivot);
    const tailPivot = new THREE.Group();
    bodyPivot.add(tailPivot);
    const legs = [];
    for (const [x, z] of [[-0.18, -0.30], [0.18, -0.30], [-0.18, 0.30], [0.18, 0.30]]) {
        const hip = new THREE.Group();
        hip.position.set(x, 0.30, z);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.28, 6), dark);
        leg.position.y = -0.14;
        hip.add(leg);
        root.add(hip);
        legs.push(hip);
    }
    if (scale !== 1.0) root.scale.setScalar(scale);
    return { root, bodyPivot, neckPivot, tailPivot, legs, restY: 0.48 };
}

function buildCapybaraFamily(THREE) {
    const root = new THREE.Group();
    const mom = makeCapybaraActor(THREE, 1.0, 3601);
    const pup1 = makeCapybaraActor(THREE, 0.54, 3611);
    const pup2 = makeCapybaraActor(THREE, 0.48, 3621);
    mom.root.position.set(-0.24, 0, -0.08);
    pup1.root.position.set(0.46, 0, 0.14);
    pup2.root.position.set(0.28, 0, -0.58);
    root.add(mom.root, pup1.root, pup2.root);
    const ring = makeWaterRingGroup(THREE, 0.72, 1.15, "#C8E2DD", 0.22);
    ring.position.y = 0.03;
    root.add(ring);
    return { kind: "capy-family", root, members: [mom, pup1, pup2], ring };
}

function buildSloth(THREE) {
    const fur = createFurMat(THREE, "#7B7A66", { seed: 3701, streakHex: "#55614A" }); // mossy greenish-grey
    const face = createSolidMat(THREE, "#E6DFCB", 0.78);
    const mask = createSolidMat(THREE, "#3E352A", 0.72);
    const claw = createSolidMat(THREE, "#D6CEB8", 0.45);
    const branch = makeBranch(THREE, 1.55, true);
    branch.position.y = 1.06;

    const root = new THREE.Group();
    root.add(branch);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.68, 0);
    root.add(bodyPivot);

    // Rounded upside-down hanging sloth torso
    bodyPivot.add(makeEllipsoid(THREE, 0.28, 0.24, 0.44, fur, 12, 9));
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.02, -0.44);
    headPivot.add(makeEllipsoid(THREE, 0.18, 0.16, 0.16, fur, 10, 8));
    const disc = makeEllipsoid(THREE, 0.14, 0.12, 0.07, face, 8, 6);
    disc.position.set(0, 0, -0.13);
    headPivot.add(disc);
    for (const side of [-1, 1]) {
        const band = makeEllipsoid(THREE, 0.05, 0.032, 0.03, mask, 6, 4);
        band.position.set(side * 0.065, 0.02, -0.185);
        headPivot.add(band);
    }
    addEyes(THREE, headPivot, 0.065, 0.02, -0.20, 0.022);
    bodyPivot.add(headPivot);

    const limbs = [];
    for (const [x, z] of [[-0.18, -0.26], [0.18, -0.26], [-0.18, 0.28], [0.18, 0.28]]) {
        const l = new THREE.Group();
        l.position.set(x, 0.10, z);
        l.add(makeTube(THREE, [[0, 0, 0], [x * 0.4, 0.22, 0], [0, 0.36, 0]], () => 0.055, fur, 6, 5));
        const hook = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.12, 5), claw);
        hook.position.set(0, 0.39, 0.03);
        hook.rotation.x = Math.PI * 0.65;
        l.add(hook);
        bodyPivot.add(l);
        limbs.push(l);
    }

    return { kind: "sloth", root, branch, bodyPivot, headPivot, limbs };
}

// ---------------------------------------------------------------------------
// 5) Waders (Heron, Stork) & Kingfisher
// ---------------------------------------------------------------------------

function buildWader(THREE, species) {
    const isStork = species === "stork";
    const bodyMat = createSolidMat(THREE, isStork ? "#F0F2F4" : "#6B7E94", 0.66);
    const wingMat = createSolidMat(THREE, isStork ? "#22252B" : "#55687C", 0.66);
    const legMat = createSolidMat(THREE, isStork ? "#9B6A4A" : "#7B7A68", 0.58); // warm ochre-tan, zero blood-red!
    const billMat = createSolidMat(THREE, isStork ? "#B8863E" : "#D9A83A", 0.46);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.96, 0);
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.22, 0.22, 0.42, bodyMat, 11, 8);
    torso.rotation.x = 0.28;
    bodyPivot.add(torso);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.16, -0.34);
    const neckPts = isStork
        ? [[0, 0, 0], [0, 0.38, -0.18], [0, 0.72, -0.26]]
        : [[0, 0, 0], [0, 0.18, 0.12], [0, 0.48, -0.06], [0, 0.68, -0.18]];
    neckPivot.add(makeTube(THREE, neckPts, () => 0.056, bodyMat, 10, 6));
    const headPos = isStork ? [0, 0.72, -0.26] : [0, 0.68, -0.18];
    const head = makeEllipsoid(THREE, 0.10, 0.095, 0.13, bodyMat, 8, 6);
    head.position.set(...headPos);
    neckPivot.add(head);
    const bill = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.36, 5), billMat);
    bill.position.set(0, headPos[1] - 0.02, headPos[2] - 0.26);
    bill.rotation.x = -Math.PI * 0.52;
    neckPivot.add(bill);
    addEyes(THREE, neckPivot, 0.075, headPos[1] + 0.03, headPos[2] - 0.06, 0.022);
    bodyPivot.add(neckPivot);

    const wings = [];
    for (const side of [-1, 1]) {
        const w = new THREE.Group();
        w.position.set(side * 0.18, 0.10, -0.02);
        const panel = makeEllipsoid(THREE, 0.72, 0.034, 0.24, isStork ? bodyMat : wingMat, 9, 5);
        panel.position.set(side * 0.60, 0, 0.04);
        w.add(panel);
        if (isStork) {
            const tip = makeEllipsoid(THREE, 0.34, 0.030, 0.19, wingMat, 8, 4);
            tip.position.set(side * 1.12, 0, 0.08);
            w.add(tip);
        }
        bodyPivot.add(w);
        wings.push({ side, group: w });
    }

    const legs = [];
    for (const side of [-1, 1]) {
        const lp = new THREE.Group();
        lp.position.set(side * 0.11, 0.84, 0.04);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.84, 6), legMat);
        leg.position.y = -0.42;
        lp.add(leg);
        const foot = makeEllipsoid(THREE, 0.065, 0.024, 0.14, legMat, 6, 4);
        foot.position.set(0, -0.84, -0.04);
        lp.add(foot);
        root.add(lp);
        legs.push(lp);
    }
    return { kind: "wader", species, root, bodyPivot, neckPivot, wings, legs, restY: 0.96 };
}

function buildKingfisher(THREE) {
    const blue = createSolidMat(THREE, "#1896BA", 0.36, 0.24);
    const orange = createSolidMat(THREE, "#C86A2E", 0.56);
    const dark = createSolidMat(THREE, "#1C2026", 0.40);
    const reedMat = createSolidMat(THREE, "#5F783C", 0.72);

    const root = new THREE.Group();
    const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.56, 6), reedMat);
    reed.position.set(0, 0.28, 0.04);
    root.add(reed);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.62, 0);
    root.add(bodyPivot);
    bodyPivot.add(makeEllipsoid(THREE, 0.15, 0.17, 0.24, blue, 10, 8));
    const breast = makeEllipsoid(THREE, 0.13, 0.13, 0.17, orange, 8, 6);
    breast.position.set(0, -0.04, -0.10);
    bodyPivot.add(breast);
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.18, -0.16);
    headPivot.add(makeEllipsoid(THREE, 0.125, 0.12, 0.14, blue, 9, 7));
    const bill = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.26, 5), dark);
    bill.position.set(0, -0.02, -0.22);
    bill.rotation.x = -Math.PI * 0.52;
    headPivot.add(bill);
    addEyes(THREE, headPivot, 0.088, 0.03, -0.08, 0.024);
    const fish = makeEllipsoid(THREE, 0.04, 0.032, 0.14, createSolidMat(THREE, "#BAC8D2", 0.35, 0.35), 6, 4);
    fish.position.set(0, -0.04, -0.34);
    fish.rotation.y = Math.PI / 2;
    fish.visible = false;
    headPivot.add(fish);
    bodyPivot.add(headPivot);

    const wings = [];
    for (const side of [-1, 1]) {
        const w = new THREE.Group();
        w.position.set(side * 0.13, 0.06, -0.02);
        const panel = makeEllipsoid(THREE, 0.30, 0.030, 0.12, blue, 8, 4);
        panel.position.set(side * 0.24, 0, 0.04);
        w.add(panel);
        bodyPivot.add(w);
        wings.push({ side, group: w });
    }
    const ring = makeWaterRingGroup(THREE, 0.22, 0.44, "#D2EAE6", 0.24);
    ring.position.y = 0.03;
    root.add(ring);

    return { kind: "kingfisher", root, reed, bodyPivot, headPivot, wings, fish, ring, waterClipConstant: 50 };
}

// ---------------------------------------------------------------------------
// 6) Turtles on Log, Butterflies & Glowing Fireflies
// ---------------------------------------------------------------------------

function buildTurtlesOnLog(THREE) {
    const bark = createBarkMat(THREE, 3801);
    const shellMat = createFurMat(THREE, "#546338", { seed: 3805, streakHex: "#353F22", roughness: 0.62 });
    const skinMat = createSolidMat(THREE, "#6D7A4C", 0.65);

    const root = new THREE.Group();
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.75, 10), bark);
    log.rotation.z = Math.PI / 2;
    log.position.set(0, 0.24, 0);
    root.add(log);

    const turtles = [];
    for (const [x, z, s] of [[-0.84, 0.04, 0.92], [0.02, -0.04, 1.05], [0.84, 0.02, 0.80]]) {
        const t = new THREE.Group();
        t.position.set(x, 0.50, z);
        t.scale.setScalar(s);
        t.add(makeEllipsoid(THREE, 0.24, 0.14, 0.28, shellMat, 10, 7));
        const head = makeEllipsoid(THREE, 0.075, 0.06, 0.10, skinMat, 7, 5);
        head.position.set(0, 0.0, -0.32);
        t.add(head);
        for (const [lx, lz] of [[-0.22, -0.14], [0.22, -0.14], [-0.22, 0.16], [0.22, 0.16]]) {
            const flip = makeEllipsoid(THREE, 0.09, 0.036, 0.065, skinMat, 6, 4);
            flip.position.set(lx, -0.04, lz);
            t.add(flip);
        }
        root.add(t);
        turtles.push({ group: t, bx: x, bz: z, head });
    }
    const ring = makeWaterRingGroup(THREE, 0.65, 1.15, "#CBE4DF", 0.24);
    ring.position.set(0, 0.03, -0.68);
    root.add(ring);
    return { kind: "turtles-log", root, turtles, ring, waterClipConstant: 50 };
}

function buildButterflies(THREE) {
    const root = new THREE.Group();
    const specs = [
        { color: "#2A8BE0", rim: "#182C4C", x: -0.44, y: 0.42, z: -0.22 },
        { color: "#E6C232", rim: "#362B18", x: 0.46, y: 0.58, z: 0.12 },
        { color: "#36A8EB", rim: "#1C3554", x: 0.02, y: 0.28, z: 0.36 }
    ];
    const items = [];
    for (const s of specs) {
        const g = new THREE.Group();
        const body = makeEllipsoid(THREE, 0.036, 0.036, 0.16, createSolidMat(THREE, "#221E1C", 0.6), 6, 4);
        g.add(body);
        const wingMat = createSolidMat(THREE, s.color, 0.42, 0.12, { side: THREE.DoubleSide });
        const wings = [];
        for (const side of [-1, 1]) {
            const w = new THREE.Group();
            const fore = makeEllipsoid(THREE, 0.24, 0.018, 0.18, wingMat, 8, 4);
            fore.position.set(side * 0.20, 0, -0.04);
            w.add(fore);
            const hind = makeEllipsoid(THREE, 0.18, 0.016, 0.14, createSolidMat(THREE, s.rim, 0.48, 0.05, { side: THREE.DoubleSide }), 7, 4);
            hind.position.set(side * 0.15, 0, 0.11);
            w.add(hind);
            g.add(w);
            wings.push({ side, group: w });
        }
        g.position.set(s.x, s.y, s.z);
        root.add(g);
        items.push({ group: g, wings, bx: s.x, by: s.y, bz: s.z });
    }
    return { kind: "butterflies", root, items };
}

function buildFireflies(THREE) {
    const root = new THREE.Group();
    const positions = [
        [-0.58, 0.42, -0.36],
        [0.54, 0.62, -0.18],
        [0.02, 0.30, 0.04],
        [-0.36, 0.56, 0.46],
        [0.44, 0.36, 0.42]
    ];
    const flies = [];
    for (let i = 0; i < positions.length; i++) {
        const [x, y, z] = positions[i];
        const g = new THREE.Group();
        // Bright chartreuse-gold cores >= 0.095m so every frame exceeds 20 visible px (alpha>24)
        const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.115, 9, 7),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? "#d8ff58" : "#ffe875" })
        );
        core.userData.noShadow = true;
        g.add(core);
        const halo = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 9, 7),
            new THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? "#c8f848" : "#ffd850",
                transparent: true,
                opacity: 0.28,
                depthWrite: false
            })
        );
        halo.userData.noShadow = true;
        g.add(halo);
        g.position.set(x, y, z);
        root.add(g);
        flies.push({ group: g, halo, bx: x, by: y, bz: z });
    }
    return { kind: "fireflies", root, flies };
}

export function buildJungleAnimal(THREE, id) {
    switch (id) {
    case "n-jungle-monkey-macaque": return buildMonkey(THREE, false);
    case "n-jungle-monkey-capuchin": return buildMonkey(THREE, true);
    case "n-jungle-parrot": return buildParrotSprite(THREE, "single");
    case "n-jungle-macaw-pair": return buildParrotSprite(THREE, "pair");
    case "n-jungle-parrot-flock": return buildParrotSprite(THREE, "flock");
    case "n-jungle-buffalo-wild": return makeBuffaloActor(THREE, { tame: false, yoke: false, seed: 3401 });
    case "n-jungle-buffalo-tame": return makeBuffaloActor(THREE, { tame: true, yoke: true, seed: 3409 });
    case "n-jungle-buffalo-cart": return buildBuffaloCart(THREE);
    case "n-jungle-buffalo-plough": return buildBuffaloPlough(THREE);
    case "n-jungle-tapir-sa": return buildTapir(THREE, false);
    case "n-jungle-tapir-malayan": return buildTapir(THREE, true);
    case "n-jungle-capybara-family": return buildCapybaraFamily(THREE);
    case "n-jungle-sloth": return buildSloth(THREE);
    case "n-jungle-heron": return buildWader(THREE, "heron");
    case "n-jungle-stork": return buildWader(THREE, "stork");
    case "n-jungle-kingfisher": return buildKingfisher(THREE);
    case "n-jungle-turtles-log": return buildTurtlesOnLog(THREE);
    case "n-jungle-butterflies": return buildButterflies(THREE);
    case "n-jungle-fireflies": return buildFireflies(THREE);
    default: throw new Error(`Unknown jungle animal id: ${id}`);
    }
}

// ---------------------------------------------------------------------------
// Pose & Action Animator
// ---------------------------------------------------------------------------

function poseQuadruped(actor, anim, frameIdx, totalFrames) {
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const p = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
    const angle = t * Math.PI * 2;
    const wave = totalFrames === 2 ? Math.cos(angle) : Math.sin(angle);
    actor.bodyPivot.position.set(0, actor.restY, 0);
    actor.bodyPivot.rotation.set(0, 0, 0);
    actor.neckPivot.rotation.set(0, 0, 0);
    actor.tailPivot.rotation.set(0, 0, 0);
    for (const l of actor.legs) l.rotation.set(0, 0, 0);
    if (actor.ring) actor.ring.visible = anim === "wade";

    if (anim === "idle") {
        actor.bodyPivot.position.y = actor.restY + wave * 0.025;
        actor.neckPivot.rotation.y = wave * 0.12;
        actor.tailPivot.rotation.z = wave * 0.10;
    } else if (anim === "walk" || anim === "run") {
        const amp = anim === "run" ? 0.45 : 0.30;
        const phases = [0, 0.5, 0.25, 0.75];
        for (let i = 0; i < 4; i++) actor.legs[i].rotation.x = Math.sin((t + phases[i]) * Math.PI * 2) * amp;
        actor.bodyPivot.position.y = actor.restY + Math.abs(Math.sin(angle * 2)) * (anim === "run" ? 0.09 : 0.03);
    } else if (anim === "eat") {
        actor.neckPivot.rotation.x = -0.52 + wave * 0.12;
        actor.bodyPivot.position.y = actor.restY - 0.03 + wave * 0.02;
    } else if (anim === "rest") {
        actor.bodyPivot.position.y = actor.restY - 0.28 + wave * 0.03;
        actor.neckPivot.rotation.x = -0.10 + wave * 0.06;
        actor.tailPivot.rotation.z = wave * 0.08;
        for (const l of actor.legs) l.rotation.x = 0.85;
    } else if (anim === "alarm") {
        const toss = totalFrames === 3 ? [0.18, 0.36, 0.08][frameIdx % 3] : wave * 0.22;
        actor.neckPivot.rotation.set(0.22 + toss * 0.5, (frameIdx % 2 === 0 ? -1 : 1) * 0.14, 0);
        actor.tailPivot.rotation.x = 0.25 + toss * 0.4;
        actor.bodyPivot.position.y = actor.restY + (frameIdx === 1 ? 0.05 : 0);
    } else if (anim === "wade") {
        actor.bodyPivot.position.y = actor.restY + (actor.wadeDepth ?? -0.32) + wave * 0.04;
        actor.ring.scale.setScalar(0.92 + wave * 0.08);
    } else if (anim === "fall") {
        actor.bodyPivot.rotation.z = p * (Math.PI * 0.46);
        actor.bodyPivot.position.y = actor.restY - p * 0.34;
    }
}

export function applyJunglePose(rig, id, anim, frameIdx, totalFrames) {
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const p = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
    const angle = t * Math.PI * 2;
    const wave = totalFrames === 2 ? Math.cos(angle) : Math.sin(angle);
    rig.waterClipConstant = 50;

    if (rig.kind === "monkey") {
        rig.bodyPivot.position.set(0, rig.restY, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.headPivot.rotation.set(0, 0, 0);
        rig.mouth.visible = anim === "shout";
        rig.sack.visible = anim === "steal";
        for (const a of rig.arms) a.rotation.set(0, 0, 0);
        for (const l of rig.legs) l.rotation.set(0, 0, 0);

        if (anim === "idle" || anim === "sit") {
            rig.bodyPivot.position.y = rig.restY - (anim === "sit" ? 0.14 : 0) + wave * 0.02;
            rig.headPivot.rotation.y = wave * 0.22;
        } else if (anim === "walk" || anim === "run" || anim === "steal") {
            const amp = anim === "walk" ? 0.35 : 0.56;
            rig.arms[0].rotation.x = Math.sin(angle) * amp;
            rig.arms[1].rotation.x = anim === "steal" ? -0.85 : -Math.sin(angle) * amp;
            rig.legs[0].rotation.x = -Math.sin(angle) * amp;
            rig.legs[1].rotation.x = Math.sin(angle) * amp;
            rig.bodyPivot.position.y = rig.restY + Math.abs(Math.sin(angle)) * (anim === "walk" ? 0.04 : 0.16);
        } else if (anim === "climb") {
            const s = Math.sin(angle);
            rig.arms[0].rotation.x = -1.2 - s * 0.45;
            rig.arms[1].rotation.x = -1.2 + s * 0.45;
            rig.legs[0].rotation.x = -0.5 + s * 0.4;
            rig.legs[1].rotation.x = -0.5 - s * 0.4;
        } else if (anim === "leap") {
            const arc = Math.sin(p * Math.PI);
            const prog = p - 0.5;
            rig.bodyPivot.position.y = rig.restY + arc * 0.65;
            rig.bodyPivot.rotation.x = 0.24 - prog * 0.52;
            rig.arms[0].rotation.x = -1.25 - prog * 0.45;
            rig.arms[1].rotation.x = -1.35 + prog * 0.25;
            rig.legs[0].rotation.x = -0.35 + prog * 0.65;
            rig.legs[1].rotation.x = -0.35 + prog * 0.55;
        } else if (anim === "shout") {
            for (const a of rig.arms) a.rotation.x = -1.6 + (frameIdx % 2 === 0 ? 0.32 : -0.28);
            rig.headPivot.rotation.x = 0.24 + (frameIdx % 2 === 0 ? 0.10 : -0.06);
        } else if (anim === "eat") {
            rig.arms[0].rotation.x = -1.15 + wave * 0.22;
            rig.headPivot.rotation.x = -0.10 + wave * 0.08;
        } else if (anim === "rest") {
            rig.bodyPivot.position.y = rig.restY - 0.24 + wave * 0.03;
            rig.headPivot.rotation.y = wave * 0.14;
        } else if (anim === "alarm") {
            const hop = frameIdx === 1 ? 0.24 : frameIdx === 2 ? 0.10 : 0.14;
            rig.bodyPivot.position.y = rig.restY + hop;
            rig.headPivot.rotation.y = (frameIdx === 1 ? 0.28 : frameIdx === 2 ? -0.24 : 0);
            for (const a of rig.arms) a.rotation.z = 0.55 + (frameIdx === 1 ? 0.32 : 0);
        } else if (anim === "fall") {
            rig.bodyPivot.rotation.z = p * (Math.PI * 0.48);
        }
        return;
    }

    if (rig.kind === "parrot-group") {
        const perched = anim === "idle" || anim === "perch" || anim === "eat" || anim === "rest" || anim === "alarm";
        rig.branch.visible = perched;
        for (let i = 0; i < rig.birds.length; i++) {
            const b = rig.birds[i];
            const bw = totalFrames === 2 ? Math.cos(angle + i * 0.8) : Math.sin(angle + i * 0.8);
            if (perched) {
                b.rig.root.position.set(b.px, b.py + bw * 0.015, b.pz);
                const fold = anim === "alarm" ? -0.35 - (frameIdx % 2) * 0.18 : -0.94;
                for (const w of b.rig.wings) w.shoulder.rotation.set(0.12, w.side * -0.22, w.side * fold);
                b.rig.headPivot.rotation.y = bw * 0.22;
            } else if (anim === "fly" || anim === "glide") {
                const s = anim === "glide" ? 0.18 + bw * 0.08 : Math.sin(angle + i * 1.1);
                const spreadZ = rig.birds.length > 2 ? Math.sin(i * 1.9 + angle * 0.5) * 0.55 : 0;
                const spreadY = rig.birds.length > 2 ? Math.cos(i * 1.5) * 0.30 : 0;
                b.rig.root.position.set(b.px + b.ox * 0.30, b.py + 0.34 + b.oy + spreadY - s * 0.08, b.pz + spreadZ);
                for (const w of b.rig.wings) w.shoulder.rotation.set(0.06, w.side * -0.08, w.side * (s * 0.78));
            } else if (anim === "fall") {
                b.rig.root.rotation.z = p * 1.3;
            }
        }
        return;
    }

    if (rig.kind === "quadruped") {
        if (anim === "wade") rig.waterClipConstant = 0;
        poseQuadruped(rig, anim, frameIdx, totalFrames);
        return;
    }

    if (rig.kind === "buffalo-cart") {
        poseQuadruped(rig.ox, anim, frameIdx, totalFrames);
        if (anim === "walk" || anim === "run") {
            for (const w of rig.wheels) w.rotation.x = angle;
        }
        return;
    }

    if (rig.kind === "buffalo-plough") {
        if (anim === "wade") rig.waterClipConstant = 0;
        rig.wake.visible = anim === "wade";
        poseQuadruped(rig.ox, anim, frameIdx, totalFrames);
        return;
    }

    if (rig.kind === "capy-family") {
        if (anim === "wade") rig.waterClipConstant = 0;
        rig.ring.visible = anim === "wade";
        if (anim === "wade") rig.ring.scale.setScalar(0.92 + wave * 0.10);
        rig.members.forEach((m, idx) => {
            const mw = totalFrames === 2 ? Math.cos(angle + idx * 0.9) : Math.sin(angle + idx * 0.9);
            m.bodyPivot.rotation.set(0, 0, 0);
            m.neckPivot.rotation.set(0, 0, 0);
            if (anim === "wade") {
                m.bodyPivot.position.y = 0.16 + mw * 0.04;
                m.neckPivot.rotation.x = 0.14 + mw * 0.08;
            } else if (anim === "walk" || anim === "run") {
                m.bodyPivot.position.y = m.restY + Math.abs(Math.sin(angle + idx)) * 0.04;
            } else if (anim === "eat") {
                m.bodyPivot.position.y = m.restY - 0.02 + mw * 0.02;
                m.neckPivot.rotation.x = -0.42 + mw * 0.14;
            } else if (anim === "rest") {
                m.bodyPivot.position.y = m.restY - 0.16 + mw * 0.025;
                m.neckPivot.rotation.y = mw * 0.10;
            } else if (anim === "alarm") {
                m.bodyPivot.position.y = m.restY + (frameIdx === 1 ? 0.08 : 0.02);
                m.neckPivot.rotation.set(0.20, (frameIdx % 2 === 0 ? -1 : 1) * 0.18, 0);
            } else if (anim === "fall") {
                m.bodyPivot.rotation.z = p * (Math.PI * 0.45);
                m.bodyPivot.position.y = m.restY - p * 0.22;
            } else {
                m.bodyPivot.position.y = m.restY + mw * 0.025;
                m.neckPivot.rotation.y = mw * 0.14;
            }
            for (const l of m.legs) l.rotation.x = (anim === "walk" || anim === "run") ? Math.sin(angle + idx * 0.6) * 0.32 : (anim === "rest" ? 0.65 : 0);
        });
        return;
    }

    if (rig.kind === "sloth") {
        rig.bodyPivot.position.y = 0.68 + wave * 0.03;
        rig.headPivot.rotation.y = frameIdx === 0 ? -0.18 : 0.18;
        if (anim === "walk" || anim === "run") {
            rig.limbs[0].rotation.x = Math.sin(angle) * 0.18;
            rig.limbs[3].rotation.x = -Math.sin(angle) * 0.18;
        } else if (anim === "fall") {
            rig.bodyPivot.position.y = 0.68 - p * 0.45;
        }
        return;
    }

    if (rig.kind === "wader") {
        rig.bodyPivot.position.set(0, rig.restY, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.neckPivot.rotation.set(0, 0, 0);
        for (const l of rig.legs) l.rotation.set(0, 0, 0);
        if (anim === "fly") {
            const s = Math.sin(angle);
            rig.bodyPivot.position.y = rig.restY + 0.24 - s * 0.08;
            rig.neckPivot.rotation.x = rig.species === "heron" ? 0.48 : -0.82; // Heron tucked S, Stork straight forward!
            for (const w of rig.wings) w.group.rotation.z = w.side * (s * 0.65);
            for (const l of rig.legs) l.rotation.x = 1.48;
        } else {
            for (const w of rig.wings) w.group.rotation.z = w.side * (anim === "alarm" ? -0.58 - (frameIdx % 2) * 0.18 : -0.96);
            if (anim === "walk" || anim === "run") {
                rig.legs[0].rotation.x = Math.sin(angle) * 0.36;
                rig.legs[1].rotation.x = -Math.sin(angle) * 0.36;
            } else if (anim === "eat") {
                // Distinct strike/dip depth on every frame (sin(p*pi) was 0 at both endpoints)
                rig.neckPivot.rotation.x = -0.20 - 0.72 * (frameIdx % 2 === 1 ? 1 : p * 0.5);
                rig.bodyPivot.position.y = rig.restY - 0.03 * (frameIdx % 2);
            } else if (anim === "rest") {
                rig.bodyPivot.position.y = rig.restY - 0.04 + wave * 0.025;
                rig.neckPivot.rotation.x = 0.22 + wave * 0.08;
                rig.legs[1].rotation.x = 0.36;
            } else if (anim === "alarm") {
                rig.bodyPivot.position.y = rig.restY + (frameIdx === 1 ? 0.08 : 0.0);
                rig.neckPivot.rotation.set(0.28, (frameIdx % 2 === 0 ? -1 : 1) * 0.22, 0);
            } else if (anim === "fall") {
                rig.bodyPivot.rotation.z = p * (Math.PI * 0.45);
            } else {
                rig.bodyPivot.position.y = rig.restY + wave * 0.022;
                rig.neckPivot.rotation.y = wave * 0.16;
            }
        }
        return;
    }

    if (rig.kind === "kingfisher") {
        const perched = anim === "idle" || anim === "rest" || anim === "eat" || anim === "alarm";
        rig.reed.visible = perched;
        rig.fish.visible = anim === "eat";
        rig.ring.visible = anim === "dive";
        rig.bodyPivot.position.set(0, 0.62, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        if (perched) {
            if (anim === "alarm") {
                rig.bodyPivot.position.y = 0.62 + (frameIdx === 1 ? 0.06 : 0.0);
                rig.bodyPivot.rotation.y = (frameIdx % 2 === 0 ? -1 : 1) * 0.22;
                rig.reed.rotation.z = (frameIdx % 2 === 0 ? -1 : 1) * 0.06;
            } else if (anim === "eat") {
                rig.bodyPivot.position.y = 0.62 + wave * 0.025;
                rig.bodyPivot.rotation.x = -0.06 + wave * 0.14;
                rig.reed.rotation.z = wave * 0.03;
            } else {
                rig.bodyPivot.position.y = 0.62 + wave * 0.022;
                rig.bodyPivot.rotation.y = wave * 0.18;
                rig.reed.rotation.z = wave * 0.025;
            }
            for (const w of rig.wings) w.group.rotation.z = w.side * (anim === "alarm" ? -0.35 - (frameIdx % 2) * 0.18 : -0.96);
        } else if (anim === "fly") {
            const s = Math.sin(angle);
            rig.bodyPivot.position.y = 0.72 - s * 0.06;
            for (const w of rig.wings) w.group.rotation.z = w.side * (s * 0.85);
        } else if (anim === "dive") {
            rig.waterClipConstant = 0;
            rig.bodyPivot.position.set(0, 0.82 - p * 0.92, -0.10 - p * 0.25);
            rig.bodyPivot.rotation.x = -1.10;
            for (const w of rig.wings) w.group.rotation.z = w.side * -0.85;
            rig.ring.scale.setScalar(0.55 + p * 0.85);
        } else if (anim === "fall") {
            rig.bodyPivot.rotation.z = p * 1.4;
        }
        return;
    }

    if (rig.kind === "turtles-log") {
        rig.ring.visible = anim === "dive";
        for (let i = 0; i < rig.turtles.length; i++) {
            const tr = rig.turtles[i];
            const tw = totalFrames === 2 ? Math.cos(angle + i * 0.8) : Math.sin(angle + i * 0.8);
            if (anim === "dive") {
                rig.waterClipConstant = 0;
                tr.group.position.set(tr.bx, 0.50 - p * 0.56, tr.bz - p * 0.92);
                tr.group.rotation.x = -0.55 * p;
            } else if (anim === "eat") {
                tr.group.position.set(tr.bx, 0.50, tr.bz);
                tr.group.rotation.x = 0.06 * tw;
                tr.head.visible = true;
                tr.head.position.set(0, 0.02 * tw, -0.34 - tw * 0.07);
            } else if (anim === "rest") {
                tr.group.position.set(tr.bx, 0.49 + tw * 0.012, tr.bz);
                tr.group.rotation.x = 0;
                tr.head.visible = true;
                tr.head.position.set(0, -0.01, -0.25 + tw * 0.04);
            } else if (anim === "alarm") {
                tr.group.position.set(tr.bx, 0.50 + (frameIdx === 1 ? 0.02 : 0), tr.bz);
                tr.group.rotation.set(0.08 * (frameIdx === 1 ? 1 : 0), (frameIdx % 2 === 0 ? -1 : 1) * 0.14, 0);
                tr.head.visible = true;
                tr.head.position.set((frameIdx % 2 === 0 ? -1 : 1) * 0.03, 0.05, -0.35);
            } else if (anim === "fall") {
                tr.group.position.set(tr.bx, 0.50 - p * 0.04, tr.bz);
                tr.group.rotation.set(0, 0, p * 0.35 * (i % 2 === 0 ? 1 : -1));
                tr.head.visible = frameIdx === 0;
            } else {
                tr.group.position.set(tr.bx, 0.50 + tw * 0.01, tr.bz);
                tr.group.rotation.set(0, tw * 0.10, 0);
                tr.head.visible = true;
                tr.head.position.set(tw * 0.03, 0.03 + tw * 0.02, -0.32 - Math.abs(tw) * 0.03);
            }
        }
        if (anim === "dive") rig.ring.scale.setScalar(0.6 + p * 0.7);
        return;
    }

    if (rig.kind === "butterflies") {
        for (let i = 0; i < rig.items.length; i++) {
            const it = rig.items[i];
            const flap = anim === "rest" ? 0.85 : Math.sin(angle * (anim === "alarm" ? 2 : 1) + i) * 0.95;
            for (const w of it.wings) w.group.rotation.z = w.side * flap;
            it.group.position.set(
                it.bx + Math.sin(angle + i * 2) * (anim === "rest" ? 0.02 : 0.26),
                it.by + Math.cos(angle + i) * (anim === "rest" ? 0.02 : 0.16),
                it.bz + Math.cos(angle + i * 2) * (anim === "rest" ? 0.02 : 0.18)
            );
        }
        return;
    }

    if (rig.kind === "fireflies") {
        for (let i = 0; i < rig.flies.length; i++) {
            const f = rig.flies[i];
            const pulse = 0.75 + 0.40 * Math.sin(angle + i * 1.4);
            f.group.scale.setScalar(pulse);
            f.group.position.set(
                f.bx + Math.sin(angle + i * 1.7) * (anim === "fly" ? 0.24 : 0.10),
                f.by + Math.cos(angle + i * 1.2) * (anim === "fly" ? 0.16 : 0.08),
                f.bz
            );
        }
    }
}
