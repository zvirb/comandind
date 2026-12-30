/**
 * GV21 — 3D HD PBR catalog, procedural organic materials, articulated rigs,
 * and pose/gait animator for all 15 pets, stray animals, and village poultry
 * (`art/shared/n-pet-<slug>/`).
 *
 * Facing convention matches render-animals.mjs:
 *   North = -Z, Up = +Y, East = +X, feet grounded on y = 0.
 * Zero team colour, zero real-world emblems.
 * Pure ESM (no DOM imports at module evaluation time).
 */

export const PET_DENSITY = 2;
export const PET_DISPLAY_SCALE = 0.5;
export const PET_PIXELS_PER_METER = 17.6;

const BASE_ANIMS = {
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    run: Object.freeze({ frames: 4, fps: 13, loop: true }),
    sleep: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.6, loop: true })
};

const FALL_ANIM = Object.freeze({ frames: 3, fps: 8, loop: false });

export const DOG_ANIMS = Object.freeze({
    ...BASE_ANIMS,
    bark: Object.freeze({ frames: 3, fps: 7, loop: true }),
    wag: Object.freeze({ frames: 3, fps: 9, loop: true }),
    fall: FALL_ANIM
});

export const CAT_ANIMS = Object.freeze({
    ...BASE_ANIMS,
    sit: Object.freeze({ frames: 2, fps: 1.4, loop: true }),
    jump: Object.freeze({ frames: 4, fps: 10, loop: false }),
    fall: FALL_ANIM
});

export const TOWN_BIRD_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    run: Object.freeze({ frames: 3, fps: 12, loop: true }),
    sleep: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 4.0, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 13, loop: true }),
    fall: FALL_ANIM
});

export const CAGE_BIRD_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 3.5, loop: true }),
    sleep: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    sing: Object.freeze({ frames: 3, fps: 6.0, loop: true })
});

export const HEN_CHICKS_ANIMS = Object.freeze({
    ...BASE_ANIMS,
    flutter: Object.freeze({ frames: 4, fps: 13, loop: true }),
    fall: FALL_ANIM
});

export const COCKEREL_ANIMS = Object.freeze({
    ...BASE_ANIMS,
    flutter: Object.freeze({ frames: 4, fps: 13, loop: true }),
    crow: Object.freeze({ frames: 3, fps: 5, loop: true }),
    fall: FALL_ANIM
});

export const DUCK_ANIMS = Object.freeze({
    ...BASE_ANIMS,
    flutter: Object.freeze({ frames: 4, fps: 12, loop: true }),
    water: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    fall: FALL_ANIM
});

export const HOOFSTOCK_ANIMS = Object.freeze({
    ...BASE_ANIMS,
    fall: FALL_ANIM
});

function spec(id, size, anims, { anchor = [0.5, 0.64], facings = 16, castShadow = true, contourWidth = 2 } = {}) {
    return Object.freeze({
        id,
        team: false,
        size: Object.freeze(size),
        anchor: Object.freeze(anchor),
        facings,
        castShadow,
        contourWidth,
        animations: anims
    });
}

export const VILLAGE_PET_SPECS = Object.freeze([
    // Four kinds of dog
    spec("n-pet-dog-shepherd", [72, 72], DOG_ANIMS),
    spec("n-pet-dog-terrier", [60, 60], DOG_ANIMS),
    spec("n-pet-dog-hound", [72, 72], DOG_ANIMS),
    spec("n-pet-dog-mountain", [80, 80], DOG_ANIMS),
    // Three cats
    spec("n-pet-cat-tabby", [56, 56], CAT_ANIMS),
    spec("n-pet-cat-ginger", [56, 56], CAT_ANIMS),
    spec("n-pet-cat-tuxedo", [56, 56], CAT_ANIMS),
    // Town birds
    spec("n-pet-pigeon", [56, 56], TOWN_BIRD_ANIMS, { anchor: [0.5, 0.62] }),
    spec("n-pet-sparrow", [48, 48], TOWN_BIRD_ANIMS, { anchor: [0.5, 0.62] }),
    spec("n-pet-cage-bird", [48, 48], CAGE_BIRD_ANIMS, { anchor: [0.5, 0.60], facings: 4 }),
    // Village poultry
    spec("n-pet-hen-chicks", [68, 68], HEN_CHICKS_ANIMS, { anchor: [0.5, 0.62] }),
    spec("n-pet-cockerel", [64, 64], COCKEREL_ANIMS),
    spec("n-pet-duck", [56, 56], DUCK_ANIMS, { anchor: [0.5, 0.62] }),
    // Village hoofstock
    spec("n-pet-village-goat", [72, 72], HOOFSTOCK_ANIMS),
    spec("n-pet-donkey", [88, 88], HOOFSTOCK_ANIMS)
]);

const SPEC_BY_ID = new Map(VILLAGE_PET_SPECS.map((s) => [s.id, s]));

export function spriteJsonForPet(id) {
    const s = SPEC_BY_ID.get(id);
    if (!s) throw new Error(`Unknown village pet sprite id: ${id}`);
    return {
        size: [...s.size],
        anchor: [...s.anchor],
        facings: s.facings,
        team: false,
        density: PET_DENSITY,
        displayScale: PET_DISPLAY_SCALE,
        animations: Object.fromEntries(
            Object.entries(s.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

// ---------------------------------------------------------------------------
// Deterministic RNG & Procedural Canvas PBR Materials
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

function finishMat(THREE, colorCanvas, bumpCanvas, { roughness = 0.88, bumpScale = 0.035, metalness = 0.0 } = {}) {
    const map = new THREE.CanvasTexture(colorCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, metalness });
}

function createHideMat(THREE, baseHex, { seed = 1, streakColor = null, stripes = null, patches = null, roughness = 0.86, bumpScale = 0.035, grainCount = 1100, variation = 18 } = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    cctx.fillStyle = baseHex;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 80; i++) {
        const d = (rng() - 0.5) * variation * 1.4;
        cctx.fillStyle = `rgba(${clampByte(br + d)},${clampByte(bg + d)},${clampByte(bb + d)},0.24)`;
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 12 + rng() * 28, 8 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
    }
    if (patches) {
        cctx.fillStyle = patches.color;
        for (const [px, py, rx, ry, rot = 0] of patches.items) {
            cctx.beginPath();
            cctx.ellipse(px * size, py * size, rx * size, ry * size, rot, 0, Math.PI * 2);
            cctx.fill();
        }
    }
    if (stripes) {
        cctx.fillStyle = stripes.color;
        for (let i = 0; i < stripes.count; i++) {
            const y = ((i + 0.5) / stripes.count) * size + (rng() - 0.5) * 6;
            cctx.beginPath();
            cctx.ellipse(size * 0.5, y, size * (stripes.len ?? 0.55), stripes.width ?? 7, (rng() - 0.5) * 0.14, 0, Math.PI * 2);
            cctx.fill();
        }
    }
    const [sr, sg, sb] = streakColor ? hexToRgb(streakColor) : [br, bg, bb];
    for (let i = 0; i < grainCount; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 4 + rng() * 9;
        const d = (rng() - 0.5) * variation * 1.5;
        cctx.strokeStyle = `rgba(${clampByte(sr + d)},${clampByte(sg + d)},${clampByte(sb + d)},0.32)`;
        cctx.lineWidth = 0.8 + rng() * 1.0;
        cctx.beginPath();
        cctx.moveTo(x, y);
        cctx.lineTo(x + (rng() - 0.5) * 2.5, y + len);
        cctx.stroke();
        const bv = clampByte(128 + d * 2.0);
        bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.34)`;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x, y + len);
        bctx.stroke();
    }
    return finishMat(THREE, color, bump, { roughness, bumpScale });
}

function createFeatherMat(THREE, baseHex, accentHex, seed = 77) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    const [ar, ag, ab] = hexToRgb(accentHex);
    cctx.fillStyle = baseHex;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(120,120,120)";
    bctx.fillRect(0, 0, size, size);
    for (let row = 0; row < 20; row++) {
        for (let col = 0; col < 14; col++) {
            const x = col * 19 + (row % 2) * 9;
            const y = row * 13;
            const d = (rng() - 0.5) * 18;
            const [r, g, b] = rng() > 0.60 ? [ar, ag, ab] : [br, bg, bb];
            cctx.fillStyle = `rgba(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d)},0.85)`;
            cctx.beginPath();
            cctx.ellipse(x, y, 10, 6.5, 0, 0, Math.PI * 2);
            cctx.fill();
            bctx.fillStyle = "rgba(176,176,176,0.55)";
            bctx.beginPath();
            bctx.ellipse(x, y, 9, 5.5, 0, 0, Math.PI * 2);
            bctx.fill();
        }
    }
    return finishMat(THREE, color, bump, { roughness: 0.85, bumpScale: 0.05 });
}

function createSolidMat(THREE, hex, roughness = 0.6, metalness = 0.04) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
}

function createWaterRippleMat(THREE, tintHex = "#D8EFF5") {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    const [r, g, b] = hexToRgb(tintHex);
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(${r},${g},${b},0.72)`;
    ctx.lineWidth = 6;
    for (const [rx, ry, a0, a1] of [
        [64, 84, 0.2, 1.8],
        [68, 88, 2.3, 3.6],
        [62, 82, 4.1, 5.7],
        [88, 108, 0.9, 2.2],
        [86, 106, 3.8, 5.1]
    ]) {
        ctx.beginPath();
        ctx.ellipse(128, 128, rx, ry, 0, a0, a1);
        ctx.stroke();
    }
    const map = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.30, side: THREE.DoubleSide });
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
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
    const pos = geo.attributes.position;
    const center = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= tubularSegs; i++) {
        curve.getPointAt(i / tubularSegs, center);
        const r = Math.max(0.01, radiusFn(i / tubularSegs));
        for (let j = 0; j <= radialSegs; j++) {
            const idx = i * (radialSegs + 1) + j;
            v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(r).add(center);
            pos.setXYZ(idx, v.x, v.y, v.z);
        }
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}

function addEyes(THREE, parent, x, y, z, radius = 0.032, hex = "#141418") {
    const mat = createSolidMat(THREE, hex, 0.2, 0.12);
    for (const side of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(radius, 7, 5), mat);
        e.position.set(side * x, y, z);
        parent.add(e);
    }
}

function makeLeg(THREE, { side, x, y, z, upperLen, lowerLen, upperR, lowerR, upperMat, lowerMat, pawMat, pawScale = [1.08, 0.55, 1.35] }) {
    const hip = new THREE.Group();
    hip.position.set(side * x, y, z);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(upperR, Math.max(0.02, upperLen - upperR * 1.3), 4, 8), upperMat);
    upper.position.y = -upperLen * 0.5;
    hip.add(upper);
    const knee = new THREE.Group();
    knee.position.set(0, -upperLen, 0);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(lowerR, Math.max(0.02, lowerLen - lowerR * 1.1), 4, 8), lowerMat);
    lower.position.y = -lowerLen * 0.5;
    knee.add(lower);
    const paw = makeEllipsoid(THREE, lowerR * pawScale[0], lowerR * pawScale[1], lowerR * pawScale[2], pawMat, 7, 5);
    paw.position.set(0, -lowerLen + lowerR * 0.2, -lowerR * 0.3);
    knee.add(paw);
    hip.add(knee);
    return { hip, knee };
}

function buildQuad(THREE, cfg) {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = cfg.hipY;
    root.add(bodyPivot);

    const chest = makeEllipsoid(THREE, ...cfg.chestR, cfg.bodyMat, 12, 9);
    chest.position.set(0, cfg.chestPos[0], cfg.chestPos[1]);
    bodyPivot.add(chest);
    const barrel = makeEllipsoid(THREE, ...cfg.barrelR, cfg.bodyMat, 12, 9);
    barrel.position.set(0, cfg.barrelPos[0], cfg.barrelPos[1]);
    bodyPivot.add(barrel);
    const rump = makeEllipsoid(THREE, ...cfg.rumpR, cfg.bodyMat, 12, 9);
    rump.position.set(0, cfg.rumpPos[0], cfg.rumpPos[1]);
    bodyPivot.add(rump);

    if (cfg.bellyMat) {
        const belly = makeEllipsoid(THREE, cfg.barrelR[0] * 0.78, cfg.barrelR[1] * 0.56, cfg.barrelR[2] * 1.05, cfg.bellyMat, 10, 7);
        belly.position.set(0, -cfg.barrelR[1] * 0.34, 0.0);
        bodyPivot.add(belly);
    }
    if (cfg.extraBody) cfg.extraBody(THREE, bodyPivot);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, cfg.neckBase[0], cfg.neckBase[1]);
    bodyPivot.add(neckPivot);
    neckPivot.add(makeTube(THREE, cfg.neckPts, cfg.neckRadiusFn, cfg.neckMat || cfg.bodyMat, 8, 7));
    if (cfg.extraNeck) cfg.extraNeck(THREE, neckPivot);

    const headPivot = new THREE.Group();
    const tip = cfg.neckPts[cfg.neckPts.length - 1];
    headPivot.position.set(tip[0], tip[1], tip[2]);
    neckPivot.add(headPivot);
    headPivot.add(makeEllipsoid(THREE, ...cfg.skullR, cfg.headMat || cfg.bodyMat, 11, 8));

    const muzzleMat = cfg.muzzleMat || cfg.headMat || cfg.bodyMat;
    headPivot.add(makeTube(THREE, [
        [0, cfg.muzzleY ?? -0.02, -cfg.skullR[2] * 0.3],
        [0, (cfg.muzzleY ?? -0.02) + (cfg.muzzleDrop ?? -0.02), -cfg.skullR[2] * 0.3 - cfg.muzzleLen]
    ], (t) => cfg.muzzleR0 * (1 - t) + cfg.muzzleR1 * t, muzzleMat, 6, 7));

    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -cfg.skullR[1] * 0.42, -cfg.skullR[2] * 0.2);
    const jaw = makeEllipsoid(THREE, cfg.muzzleR0 * 0.68, cfg.muzzleR1 * 0.40, cfg.muzzleLen * 0.64, muzzleMat, 7, 5);
    jaw.position.set(0, 0, -cfg.muzzleLen * 0.40);
    jawPivot.add(jaw);
    headPivot.add(jawPivot);

    const nose = makeEllipsoid(THREE, cfg.muzzleR1 * 0.68, cfg.muzzleR1 * 0.56, cfg.muzzleR1 * 0.50, cfg.noseMat || createSolidMat(THREE, "#1A1818", 0.35), 7, 5);
    nose.position.set(0, (cfg.muzzleY ?? -0.02) + (cfg.muzzleDrop ?? -0.02), -cfg.skullR[2] * 0.3 - cfg.muzzleLen - cfg.muzzleR1 * 0.2);
    headPivot.add(nose);
    addEyes(THREE, headPivot, cfg.skullR[0] * 0.78, 0.04, -cfg.skullR[2] * 0.62, cfg.eyeR || 0.030, cfg.eyeHex || "#141418");

    const ears = [];
    for (const side of [-1, 1]) {
        const ep = new THREE.Group();
        ep.position.set(side * cfg.earPos[0], cfg.earPos[1], cfg.earPos[2]);
        const ear = makeEllipsoid(THREE, ...cfg.earR, cfg.earMat || cfg.headMat || cfg.bodyMat, 7, 5);
        ear.position.set(side * cfg.earOffset[0], cfg.earOffset[1], cfg.earOffset[2]);
        ear.rotation.set(cfg.earRot[0], side * cfg.earRot[1], side * cfg.earRot[2]);
        ep.add(ear);
        headPivot.add(ep);
        ears.push(ep);
    }
    if (cfg.extraHead) cfg.extraHead(THREE, headPivot);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, cfg.tailBase[0], cfg.tailBase[1]);
    bodyPivot.add(tailPivot);
    if (cfg.buildTail) cfg.buildTail(THREE, tailPivot);

    const legs = [
        makeLeg(THREE, { side: -1, ...cfg.frontLeg }),
        makeLeg(THREE, { side: 1, ...cfg.frontLeg }),
        makeLeg(THREE, { side: -1, ...cfg.rearLeg }),
        makeLeg(THREE, { side: 1, ...cfg.rearLeg })
    ];
    for (const leg of legs) root.add(leg.hip);

    return {
        kind: cfg.kind || "quad",
        root, bodyPivot, neckPivot, headPivot, jawPivot, tailPivot, ears, legs,
        restHipY: cfg.hipY,
        fallSideY: cfg.fallSideY ?? 0.28,
        fallCenterZ: cfg.fallCenterZ ?? 0.06
    };
}

// ---------------------------------------------------------------------------
// Family Builders
// ---------------------------------------------------------------------------

function makeDog(THREE, { coatHex, streakHex, bellyHex, scale = 1.0, floppy = false, collarHex = "#7A2E26", tailUp = false, fluffy = false, beard = false, seed = 10 }) {
    const coat = createHideMat(THREE, coatHex, { seed, streakColor: streakHex, roughness: fluffy ? 0.94 : 0.86, variation: 20 });
    const belly = createHideMat(THREE, bellyHex, { seed: seed + 1, variation: 12 });
    const dark = createHideMat(THREE, streakHex, { seed: seed + 2, variation: 12 });
    const collarMat = createSolidMat(THREE, collarHex, 0.55);
    const rig = buildQuad(THREE, {
        kind: "dog",
        hipY: fluffy ? 0.72 : 0.64,
        chestR: [fluffy ? 0.29 : 0.23, fluffy ? 0.30 : 0.25, 0.31], chestPos: [0.02, -0.28],
        barrelR: [fluffy ? 0.27 : 0.20, fluffy ? 0.27 : 0.21, 0.36], barrelPos: [0.0, 0.02],
        rumpR: [fluffy ? 0.27 : 0.21, fluffy ? 0.27 : 0.22, 0.28], rumpPos: [0.01, 0.28],
        bodyMat: coat, bellyMat: belly,
        neckBase: [0.10, -0.44],
        neckPts: [[0, 0, 0], [0, 0.18, -0.18], [0, 0.32, -0.26]],
        neckRadiusFn: (t) => (fluffy ? 0.21 : 0.16) * (1 - 0.22 * t),
        extraNeck: (T, np) => {
            const c = new THREE.Mesh(new THREE.TorusGeometry(fluffy ? 0.19 : 0.145, 0.032, 6, 12), collarMat);
            c.position.set(0, 0.12, -0.14);
            c.rotation.x = Math.PI * 0.42;
            np.add(c);
        },
        skullR: [fluffy ? 0.17 : 0.14, fluffy ? 0.16 : 0.13, 0.17],
        muzzleLen: beard ? 0.18 : 0.20, muzzleR0: beard ? 0.095 : 0.088, muzzleR1: 0.052, muzzleMat: belly,
        extraHead: beard ? (T, hp) => {
            const b = makeEllipsoid(T, 0.08, 0.085, 0.08, belly, 7, 5);
            b.position.set(0, -0.09, -0.24);
            hp.add(b);
        } : null,
        earPos: [0.11, floppy ? 0.06 : 0.11, 0.02],
        earR: floppy ? [0.045, 0.14, 0.07] : [0.042, 0.11, 0.05],
        earOffset: floppy ? [0.05, -0.07, 0.0] : [0.03, 0.07, 0.0],
        earRot: floppy ? [0.1, 0.15, 0.22] : [0.1, 0.2, -0.26],
        earMat: dark,
        tailBase: [0.06, 0.50],
        buildTail: (T, tp) => {
            const pts = tailUp
                ? [[0, 0, 0], [0, 0.18, 0.14], [0, 0.32, 0.08]]
                : [[0, 0, 0], [0, 0.06, 0.24], [0, 0.20, 0.36]];
            tp.add(makeTube(T, pts, (t) => (fluffy ? 0.095 : 0.068) * (1 - 0.36 * t), dark, 7, 6));
        },
        frontLeg: { x: fluffy ? 0.16 : 0.13, y: fluffy ? 0.58 : 0.52, z: -0.28, upperLen: fluffy ? 0.30 : 0.26, lowerLen: fluffy ? 0.28 : 0.26, upperR: fluffy ? 0.082 : 0.062, lowerR: fluffy ? 0.056 : 0.042, upperMat: coat, lowerMat: belly, pawMat: belly },
        rearLeg: { x: fluffy ? 0.16 : 0.13, y: fluffy ? 0.58 : 0.52, z: 0.28, upperLen: fluffy ? 0.30 : 0.26, lowerLen: fluffy ? 0.28 : 0.26, upperR: fluffy ? 0.095 : 0.072, lowerR: fluffy ? 0.056 : 0.042, upperMat: coat, lowerMat: belly, pawMat: belly },
        fallSideY: 0.24
    });
    if (scale !== 1.0) rig.root.scale.setScalar(scale);
    return rig;
}

function makeCat(THREE, { coatHex, streakHex, bellyHex, stripes = null, eyeHex = "#86C24A", seed = 40 }) {
    const coat = createHideMat(THREE, coatHex, { seed, streakColor: streakHex, stripes, roughness: 0.80, variation: 16 });
    const belly = createHideMat(THREE, bellyHex, { seed: seed + 1, variation: 8 });
    return buildQuad(THREE, {
        kind: "cat",
        hipY: 0.44,
        chestR: [0.16, 0.17, 0.22], chestPos: [0.02, -0.20],
        barrelR: [0.15, 0.16, 0.28], barrelPos: [0.0, 0.0],
        rumpR: [0.17, 0.18, 0.22], rumpPos: [0.02, 0.20],
        bodyMat: coat, bellyMat: belly,
        neckBase: [0.08, -0.34],
        neckPts: [[0, 0, 0], [0, 0.12, -0.10], [0, 0.22, -0.16]],
        neckRadiusFn: () => 0.11,
        skullR: [0.12, 0.11, 0.13], muzzleLen: 0.09, muzzleR0: 0.068, muzzleR1: 0.042, muzzleMat: belly,
        earPos: [0.085, 0.095, 0.01], earR: [0.036, 0.072, 0.03], earOffset: [0.02, 0.04, 0], earRot: [0.05, 0.1, -0.28],
        eyeHex, eyeR: 0.026, noseMat: createSolidMat(THREE, "#D99296", 0.5),
        tailBase: [0.05, 0.38],
        buildTail: (T, tp) => tp.add(makeTube(T, [[0, 0, 0], [0, 0.14, 0.22], [0, 0.34, 0.30], [0, 0.46, 0.22]], (t) => 0.036 * (1 - 0.18 * t), coat, 8, 5)),
        frontLeg: { x: 0.10, y: 0.36, z: -0.22, upperLen: 0.18, lowerLen: 0.18, upperR: 0.048, lowerR: 0.034, upperMat: coat, lowerMat: coat, pawMat: belly },
        rearLeg: { x: 0.10, y: 0.36, z: 0.22, upperLen: 0.18, lowerLen: 0.18, upperR: 0.056, lowerR: 0.036, upperMat: coat, lowerMat: coat, pawMat: belly },
        fallSideY: 0.18
    });
}

function makeSmallBird(THREE, { bodyHex, accentHex, headHex, beakHex = "#3A322E", legHex = "#C2706C", scale = 1.0, seed = 80 }) {
    const plumage = createFeatherMat(THREE, bodyHex, accentHex, seed);
    const headMat = createSolidMat(THREE, headHex, 0.65);
    const wingMat = createFeatherMat(THREE, accentHex, "#2A2C30", seed + 1);
    const beakMat = createSolidMat(THREE, beakHex, 0.42);
    const legMat = createSolidMat(THREE, legHex, 0.55);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.28;
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.18, 0.19, 0.28, plumage, 10, 8);
    torso.rotation.x = 0.38;
    bodyPivot.add(torso);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.22, -0.18);
    headPivot.add(makeEllipsoid(THREE, 0.11, 0.11, 0.12, headMat, 9, 7));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.13, 6), beakMat);
    beak.position.set(0, -0.01, -0.14);
    beak.rotation.x = -Math.PI / 2;
    headPivot.add(beak);
    addEyes(THREE, headPivot, 0.08, 0.03, -0.08, 0.022);
    bodyPivot.add(headPivot);

    const tail = makeEllipsoid(THREE, 0.13, 0.04, 0.24, wingMat, 7, 5);
    tail.position.set(0, -0.08, 0.30);
    tail.rotation.x = -0.32;
    bodyPivot.add(tail);

    const wings = [];
    for (const side of [-1, 1]) {
        const wp = new THREE.Group();
        wp.position.set(side * 0.14, 0.08, -0.02);
        const w = makeEllipsoid(THREE, 0.36, 0.04, 0.18, wingMat, 8, 5);
        w.position.set(side * 0.30, 0, 0.04);
        wp.add(w);
        bodyPivot.add(wp);
        wings.push(wp);
    }

    const legs = [];
    for (const side of [-1, 1]) {
        const lp = new THREE.Group();
        lp.position.set(side * 0.08, -0.14, 0.0);
        lp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.18, 5), legMat));
        const foot = makeEllipsoid(THREE, 0.045, 0.022, 0.068, legMat, 6, 4);
        foot.position.set(0, -0.10, -0.02);
        lp.add(foot);
        bodyPivot.add(lp);
        legs.push(lp);
    }

    if (scale !== 1.0) root.scale.setScalar(scale);
    return { kind: "small-bird", root, bodyPivot, headPivot, wings, legs, restHipY: 0.28 };
}

function buildCageBird(THREE) {
    const brass = createSolidMat(THREE, "#C7A44E", 0.34, 0.72);
    const wood = createSolidMat(THREE, "#7A5432", 0.80);
    const yellow = createSolidMat(THREE, "#E6CA44", 0.62);
    const beakMat = createSolidMat(THREE, "#D99132", 0.45);
    const root = new THREE.Group();

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.16, 14), brass);
    base.position.y = 0.08;
    root.add(base);
    const ringMid = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.028, 6, 16), brass);
    ringMid.position.y = 0.72;
    ringMid.rotation.x = Math.PI / 2;
    root.add(ringMid);
    const domeCap = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), brass);
    domeCap.position.y = 1.48;
    root.add(domeCap);
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        root.add(makeTube(THREE, [[c * 0.55, 0.14, s * 0.55], [c * 0.56, 0.72, s * 0.56], [c * 0.38, 1.18, s * 0.38], [0, 1.46, 0]], () => 0.020, brass, 8, 4));
    }
    const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 6), wood);
    perch.position.y = 0.58;
    perch.rotation.z = Math.PI / 2;
    root.add(perch);

    // Bright yellow canary inside
    const birdPivot = new THREE.Group();
    birdPivot.position.set(0, 0.72, 0);
    birdPivot.add(makeEllipsoid(THREE, 0.12, 0.13, 0.19, yellow, 8, 7));
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.16, -0.10);
    headPivot.add(makeEllipsoid(THREE, 0.088, 0.088, 0.095, yellow, 8, 6));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.09, 5), beakMat);
    beak.position.set(0, -0.01, -0.10);
    beak.rotation.x = -Math.PI / 2;
    headPivot.add(beak);
    addEyes(THREE, headPivot, 0.06, 0.025, -0.06, 0.018);
    birdPivot.add(headPivot);
    const tail = makeEllipsoid(THREE, 0.06, 0.03, 0.16, createSolidMat(THREE, "#C7AC36", 0.7), 6, 4);
    tail.position.set(0, -0.04, 0.22);
    tail.rotation.x = -0.35;
    birdPivot.add(tail);
    root.add(birdPivot);
    root.scale.setScalar(0.68);
    return { kind: "cage-bird", root, birdPivot, headPivot };
}

function buildPoultry(THREE, kind) {
    const isCock = kind === "cockerel";
    const isDuck = kind === "duck";
    const bodyMat = isDuck
        ? createFeatherMat(THREE, "#8B7B68", "#5E5142", 141)
        : isCock
            ? createFeatherMat(THREE, "#9E4F26", "#D4882E", 131)
            : createFeatherMat(THREE, "#A86C3E", "#6F4324", 121);
    const headMat = isDuck
        ? createSolidMat(THREE, "#226342", 0.42, 0.18)
        : isCock
            ? createFeatherMat(THREE, "#D98C2B", "#B84C1E", 132)
            : bodyMat;
    const redMat = createSolidMat(THREE, "#C02D2A", 0.55);
    const footMat = createSolidMat(THREE, isDuck ? "#DB8624" : "#D19D36", 0.55);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = isCock ? 0.52 : isDuck ? 0.36 : 0.42;
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, isDuck ? 0.26 : 0.25, isDuck ? 0.22 : 0.26, isDuck ? 0.38 : 0.32, bodyMat, 11, 8);
    bodyPivot.add(torso);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.14, isDuck ? -0.24 : -0.18);
    if (isDuck) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 5, 10), createSolidMat(THREE, "#F0EFEA", 0.7));
        ring.position.set(0, 0.12, -0.04);
        ring.rotation.x = Math.PI * 0.45;
        neckPivot.add(ring);
    }
    neckPivot.add(makeTube(THREE, [[0, 0, 0], [0, isCock ? 0.28 : 0.22, -0.08]], (t) => 0.11 * (1 - 0.15 * t), headMat, 6, 6));
    const headPivot = new THREE.Group();
    headPivot.position.set(0, isCock ? 0.28 : 0.22, -0.08);
    headPivot.add(makeEllipsoid(THREE, 0.12, 0.11, 0.13, headMat, 8, 6));
    if (isDuck) {
        const bill = makeEllipsoid(THREE, 0.085, 0.038, 0.14, footMat, 7, 5);
        bill.position.set(0, -0.02, -0.16);
        headPivot.add(bill);
    } else {
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 5), footMat);
        beak.position.set(0, -0.01, -0.16);
        beak.rotation.x = -Math.PI / 2;
        headPivot.add(beak);
        const comb = makeEllipsoid(THREE, 0.035, isCock ? 0.12 : 0.07, isCock ? 0.12 : 0.08, redMat, 7, 5);
        comb.position.set(0, isCock ? 0.14 : 0.10, -0.02);
        headPivot.add(comb);
        const wattle = makeEllipsoid(THREE, 0.032, isCock ? 0.08 : 0.045, 0.032, redMat, 6, 4);
        wattle.position.set(0, -0.09, -0.10);
        headPivot.add(wattle);
    }
    addEyes(THREE, headPivot, 0.088, 0.03, -0.075, 0.022);
    neckPivot.add(headPivot);
    bodyPivot.add(neckPivot);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.08, isDuck ? 0.34 : 0.26);
    if (isCock) {
        const plumeMat = createSolidMat(THREE, "#1C3B31", 0.45, 0.15);
        for (const [dx, h] of [[-0.08, 0.46], [0, 0.56], [0.08, 0.46]]) {
            tailPivot.add(makeTube(THREE, [[dx * 0.4, 0, 0], [dx, h, 0.14], [dx, h - 0.16, 0.34]], (t) => 0.055 * (1 - 0.55 * t), plumeMat, 7, 5));
        }
    } else {
        const tail = makeEllipsoid(THREE, 0.14, 0.10, 0.18, bodyMat, 7, 5);
        tail.position.set(0, 0.08, 0.08);
        tail.rotation.x = 0.5;
        tailPivot.add(tail);
    }
    bodyPivot.add(tailPivot);

    const wings = [];
    for (const side of [-1, 1]) {
        const wp = new THREE.Group();
        wp.position.set(side * 0.20, 0.05, 0.0);
        const w = makeEllipsoid(THREE, 0.26, 0.05, 0.20, bodyMat, 8, 5);
        w.position.set(side * 0.18, 0, 0.02);
        wp.add(w);
        bodyPivot.add(wp);
        wings.push(wp);
    }

    const legs = [];
    for (const side of [-1, 1]) {
        const lp = new THREE.Group();
        lp.position.set(side * 0.11, isCock ? 0.32 : isDuck ? 0.20 : 0.26, 0.0);
        lp.userData.submergedHide = isDuck;
        lp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, isCock ? 0.32 : isDuck ? 0.20 : 0.26, 5), footMat));
        const foot = makeEllipsoid(THREE, isDuck ? 0.08 : 0.055, 0.025, isDuck ? 0.10 : 0.085, footMat, 6, 4);
        foot.position.set(0, -(isCock ? 0.16 : isDuck ? 0.10 : 0.13), -0.04);
        lp.add(foot);
        root.add(lp);
        legs.push(lp);
    }

    // Add 3 fluffy yellow chicks orbiting safely inside radius <= 0.55 m for n-pet-hen-chicks
    const chicks = [];
    if (kind === "hen-chicks") {
        const chickMat = createSolidMat(THREE, "#ECC84A", 0.78);
        for (const [cx, cz] of [[-0.44, 0.28], [0.44, 0.24], [0.06, 0.52]]) {
            const cg = new THREE.Group();
            cg.position.set(cx, 0.12, cz);
            cg.userData.base = [cx, cz];
            cg.add(makeEllipsoid(THREE, 0.11, 0.10, 0.12, chickMat, 7, 5));
            const ch = makeEllipsoid(THREE, 0.075, 0.075, 0.08, chickMat, 6, 5);
            ch.position.set(0, 0.09, -0.06);
            cg.add(ch);
            const cb = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.055, 4), footMat);
            cb.position.set(0, 0.08, -0.14);
            cb.rotation.x = -Math.PI / 2;
            cg.add(cb);
            root.add(cg);
            chicks.push(cg);
        }
    }

    let waterDisc = null;
    if (isDuck) {
        const geo = new THREE.PlaneGeometry(1.3, 1.5);
        geo.rotateX(-Math.PI / 2);
        waterDisc = new THREE.Mesh(geo, createWaterRippleMat(THREE));
        waterDisc.position.y = 0.025;
        waterDisc.visible = false;
        waterDisc.userData.noShadow = true;
        root.add(waterDisc);
    }

    return { kind: "poultry", poultryKind: kind, root, bodyPivot, neckPivot, headPivot, tailPivot, wings, legs, chicks, waterDisc, restHipY: bodyPivot.position.y };
}

export function buildPet(THREE, id) {
    switch (id) {
        case "n-pet-dog-shepherd":
            return makeDog(THREE, { coatHex: "#B5854D", streakHex: "#242220", bellyHex: "#D9B277", seed: 11 });
        case "n-pet-dog-terrier":
            return makeDog(THREE, { coatHex: "#ECE8DC", streakHex: "#B88E5B", bellyHex: "#F5F2E9", scale: 0.72, tailUp: true, beard: true, collarHex: "#2B5E8C", seed: 15 });
        case "n-pet-dog-hound":
            return makeDog(THREE, { coatHex: "#9E5E36", streakHex: "#5C351E", bellyHex: "#EFEAE0", floppy: true, collarHex: "#3C6E47", seed: 19 });
        case "n-pet-dog-mountain":
            return makeDog(THREE, { coatHex: "#5C3825", streakHex: "#2E1C12", bellyHex: "#F0ECE4", fluffy: true, scale: 1.05, collarHex: "#8C2C26", seed: 23 });
        case "n-pet-cat-tabby":
            return makeCat(THREE, { coatHex: "#8F8578", streakHex: "#4E473F", bellyHex: "#DCD6C8", stripes: { color: "#3A342E", count: 8, width: 6, len: 0.5 }, seed: 41 });
        case "n-pet-cat-ginger":
            return makeCat(THREE, { coatHex: "#D47F37", streakHex: "#9E541E", bellyHex: "#F2EAE0", stripes: { color: "#A8591E", count: 6, width: 5, len: 0.45 }, seed: 45 });
        case "n-pet-cat-tuxedo":
            return makeCat(THREE, { coatHex: "#24262A", streakHex: "#151618", bellyHex: "#F2F0EC", eyeHex: "#66C24E", seed: 49 });
        case "n-pet-pigeon":
            return makeSmallBird(THREE, { bodyHex: "#8C939B", accentHex: "#5E646C", headHex: "#47695E", scale: 1.05, seed: 81 });
        case "n-pet-sparrow":
            return makeSmallBird(THREE, { bodyHex: "#9E7852", accentHex: "#5C4026", headHex: "#6E3F24", beakHex: "#262320", legHex: "#7A6252", scale: 0.79, seed: 85 });
        case "n-pet-cage-bird":
            return buildCageBird(THREE);
        case "n-pet-hen-chicks":
            return buildPoultry(THREE, "hen-chicks");
        case "n-pet-cockerel":
            return buildPoultry(THREE, "cockerel");
        case "n-pet-duck":
            return buildPoultry(THREE, "duck");
        case "n-pet-village-goat": {
            const coat = createHideMat(THREE, "#C29263", { seed: 161, patches: { color: "#EFEAE0", items: [[0.5, 0.52, 0.34, 0.38, 0.1]] } });
            const cream = createHideMat(THREE, "#EFEAE0", { seed: 162 });
            const hornMat = createSolidMat(THREE, "#CFC4AE", 0.55);
            const bellMat = createSolidMat(THREE, "#D1AE46", 0.32, 0.72);
            return buildQuad(THREE, {
                hipY: 0.68,
                chestR: [0.24, 0.27, 0.28], chestPos: [0.02, -0.26],
                barrelR: [0.25, 0.27, 0.34], barrelPos: [0.0, 0.02],
                rumpR: [0.23, 0.25, 0.28], rumpPos: [0.02, 0.28],
                bodyMat: coat, bellyMat: cream,
                neckBase: [0.10, -0.40],
                neckPts: [[0, 0, 0], [0, 0.26, -0.14], [0, 0.44, -0.20]],
                neckRadiusFn: (t) => 0.14 * (1 - 0.22 * t),
                extraNeck: (T, np) => {
                    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), bellMat);
                    bell.position.set(0, 0.16, -0.20);
                    np.add(bell);
                },
                skullR: [0.11, 0.12, 0.15], muzzleLen: 0.16, muzzleR0: 0.075, muzzleR1: 0.048, muzzleMat: cream,
                earPos: [0.10, 0.08, 0.02], earR: [0.04, 0.11, 0.05], earOffset: [0.06, 0.02, 0], earRot: [0, 0.2, -1.0],
                extraHead: (T, hp) => {
                    for (const side of [-1, 1]) {
                        hp.add(makeTube(T, [[side * 0.05, 0.11, 0.0], [side * 0.10, 0.24, 0.12], [side * 0.12, 0.30, 0.26]], (t) => 0.032 * (1 - 0.6 * t), hornMat, 6, 5));
                    }
                    const beard = makeEllipsoid(T, 0.04, 0.09, 0.045, cream, 6, 4);
                    beard.position.set(0, -0.11, -0.18);
                    hp.add(beard);
                },
                tailBase: [0.08, 0.50],
                buildTail: (T, tp) => {
                    const t = makeEllipsoid(T, 0.05, 0.11, 0.05, cream, 6, 4);
                    t.position.set(0, 0.06, 0.04);
                    tp.add(t);
                },
                frontLeg: { x: 0.13, y: 0.58, z: -0.26, upperLen: 0.29, lowerLen: 0.29, upperR: 0.065, lowerR: 0.042, upperMat: coat, lowerMat: cream, pawMat: createSolidMat(THREE, "#221E1B", 0.5) },
                rearLeg: { x: 0.13, y: 0.58, z: 0.26, upperLen: 0.29, lowerLen: 0.29, upperR: 0.078, lowerR: 0.044, upperMat: coat, lowerMat: cream, pawMat: createSolidMat(THREE, "#221E1B", 0.5) },
                fallSideY: 0.26
            });
        }
        case "n-pet-donkey": {
            const coat = createHideMat(THREE, "#8E8A82", { seed: 171, streakColor: "#6B6760", variation: 18 });
            const pale = createHideMat(THREE, "#DCD6CA", { seed: 172, variation: 10 });
            const dark = createSolidMat(THREE, "#383430", 0.85);
            return buildQuad(THREE, {
                hipY: 0.94,
                chestR: [0.32, 0.34, 0.40], chestPos: [0.04, -0.38],
                barrelR: [0.33, 0.34, 0.50], barrelPos: [0.0, 0.02],
                rumpR: [0.32, 0.34, 0.38], rumpPos: [0.02, 0.42],
                bodyMat: coat, bellyMat: pale,
                extraBody: (T, bp) => {
                    // Characteristic donkey dorsal stripe and shoulder cross
                    const dorsal = makeEllipsoid(T, 0.045, 0.03, 0.64, dark, 7, 5);
                    dorsal.position.set(0, 0.34, 0.02);
                    bp.add(dorsal);
                    const cross = makeEllipsoid(T, 0.32, 0.06, 0.055, dark, 7, 5);
                    cross.position.set(0, 0.24, -0.34);
                    bp.add(cross);
                },
                neckBase: [0.12, -0.58],
                neckPts: [[0, 0, 0], [0, 0.30, -0.22], [0, 0.56, -0.34]],
                neckRadiusFn: (t) => 0.20 * (1 - 0.20 * t),
                extraNeck: (T, np) => {
                    const mane = makeEllipsoid(T, 0.042, 0.28, 0.09, dark, 6, 5);
                    mane.position.set(0, 0.28, -0.10);
                    mane.rotation.x = -0.45;
                    np.add(mane);
                },
                skullR: [0.15, 0.16, 0.22], muzzleLen: 0.26, muzzleR0: 0.11, muzzleR1: 0.088, muzzleMat: pale,
                earPos: [0.10, 0.14, 0.04], earR: [0.055, 0.28, 0.065], earOffset: [0.06, 0.16, 0.02], earRot: [0.08, 0.18, -0.32],
                tailBase: [0.08, 0.72],
                buildTail: (T, tp) => {
                    tp.add(makeTube(T, [[0, 0, 0], [0, -0.32, 0.12], [0, -0.56, 0.14]], (t) => 0.036 + (t > 0.78 ? 0.035 : 0), dark, 7, 5));
                },
                frontLeg: { x: 0.18, y: 0.78, z: -0.40, upperLen: 0.40, lowerLen: 0.38, upperR: 0.088, lowerR: 0.056, upperMat: coat, lowerMat: coat, pawMat: dark },
                rearLeg: { x: 0.18, y: 0.78, z: 0.40, upperLen: 0.40, lowerLen: 0.38, upperR: 0.105, lowerR: 0.058, upperMat: coat, lowerMat: coat, pawMat: dark },
                fallSideY: 0.32, fallCenterZ: 0.10
            });
        }
        default:
            throw new Error(`Unknown village pet id: ${id}`);
    }
}

// ---------------------------------------------------------------------------
// Pose & Gait Animator
// ---------------------------------------------------------------------------

function resetRig(rig) {
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    if (rig.waterDisc) rig.waterDisc.visible = false;
    rig.root.traverse((o) => {
        if (o.userData?.submergedHide) o.visible = true;
    });
    if (rig.bodyPivot) {
        rig.bodyPivot.position.set(0, rig.restHipY ?? 0, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
    }
    if (rig.birdPivot) rig.birdPivot.position.set(0, 0.72, 0);
    if (rig.neckPivot) rig.neckPivot.rotation.set(0, 0, 0);
    if (rig.headPivot) rig.headPivot.rotation.set(0, 0, 0);
    if (rig.jawPivot) rig.jawPivot.rotation.set(0, 0, 0);
    if (rig.tailPivot) rig.tailPivot.rotation.set(0, 0, 0);
    if (rig.wings) for (const w of rig.wings) w.rotation.set(0, 0, 0);
    if (rig.legs) {
        for (const l of rig.legs) {
            if (l.hip) {
                l.hip.rotation.set(0, 0, 0);
                l.knee.rotation.set(0, 0, 0);
            } else {
                l.rotation.set(0, 0, 0);
            }
        }
    }
    if (rig.chicks) {
        for (const cg of rig.chicks) {
            const [bx, bz] = cg.userData.base;
            cg.position.set(bx, 0.12, bz);
            cg.rotation.set(0, 0, 0);
        }
    }
}

export function applyPetPose(rig, id, anim, frameIdx, totalFrames) {
    resetRig(rig);
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const angle = t * Math.PI * 2;
    const wave = totalFrames === 2 ? Math.cos(angle) : Math.sin(angle);

    if (rig.kind === "cage-bird") {
        if (anim === "idle") {
            rig.birdPivot.position.y = 0.72 + (frameIdx === 1 ? 0.04 : 0);
            rig.headPivot.rotation.y = frameIdx === 0 ? -0.25 : 0.25;
        } else if (anim === "eat") {
            rig.headPivot.rotation.x = frameIdx === 1 ? -0.55 : -0.15;
        } else if (anim === "sleep") {
            rig.birdPivot.position.y = 0.68 + wave * 0.025;
            rig.headPivot.rotation.y = 1.05 + wave * 0.08;
        } else if (anim === "sing") {
            rig.birdPivot.position.y = 0.75 + Math.abs(Math.sin(angle)) * 0.05;
            rig.headPivot.rotation.x = 0.35 + Math.sin(angle) * 0.2;
            rig.headPivot.rotation.y = Math.cos(angle) * 0.35;
        }
        return;
    }

    if (rig.kind === "small-bird") {
        if (anim === "fly") {
            rig.bodyPivot.position.y = 0.68 + Math.sin(angle) * 0.12;
            rig.bodyPivot.rotation.x = -0.22;
            rig.wings[0].rotation.z = -0.25 - Math.sin(angle) * 0.55;
            rig.wings[1].rotation.z = 0.25 + Math.sin(angle) * 0.55;
        } else if (anim === "walk" || anim === "run") {
            const hop = Math.abs(Math.sin(angle));
            const stride = Math.sin(angle);
            rig.bodyPivot.position.y = rig.restHipY + hop * (anim === "run" ? 0.12 : 0.06);
            rig.bodyPivot.rotation.x = stride * (anim === "run" ? 0.18 : 0.10);
            rig.headPivot.rotation.x = -stride * (anim === "run" ? 0.24 : 0.14);
            rig.wings[0].rotation.z = 1.05 - Math.max(0, stride) * 0.10;
            rig.wings[1].rotation.z = -1.05 + Math.max(0, stride) * 0.10;
        } else if (anim === "eat") {
            rig.bodyPivot.rotation.x = frameIdx === 1 ? -0.45 : -0.10;
            rig.wings[0].rotation.z = 1.05;
            rig.wings[1].rotation.z = -1.05;
        } else if (anim === "sleep") {
            rig.bodyPivot.position.y = 0.20 + wave * 0.022;
            rig.headPivot.rotation.y = 0.85 + wave * 0.08;
            rig.wings[0].rotation.z = 1.1 + wave * 0.06;
            rig.wings[1].rotation.z = -1.1 - wave * 0.06;
        } else if (anim === "fall") {
            const k = (frameIdx + 1) / totalFrames;
            rig.root.rotation.z = k * (Math.PI / 2);
            rig.root.position.set(k * 0.24, k * 0.14, 0);
            rig.wings[0].rotation.z = 0.8;
            rig.wings[1].rotation.z = -0.8;
        } else {
            rig.headPivot.rotation.y = frameIdx === 0 ? -0.25 : 0.25;
            rig.wings[0].rotation.z = 1.05;
            rig.wings[1].rotation.z = -1.05;
        }
        return;
    }

    if (rig.kind === "poultry") {
        if (anim === "water" && rig.waterDisc) {
            rig.waterDisc.visible = true;
            rig.waterDisc.scale.setScalar(0.95 + wave * 0.07);
            rig.root.traverse((o) => { if (o.userData?.submergedHide) o.visible = false; });
            rig.bodyPivot.position.y = 0.08 + wave * 0.025;
            rig.headPivot.rotation.y = wave * 0.16;
            rig.wings[0].rotation.z = 0.95;
            rig.wings[1].rotation.z = -0.95;
        } else if (anim === "flutter") {
            rig.bodyPivot.position.y = rig.restHipY + 0.18 + Math.abs(Math.sin(angle)) * 0.14;
            rig.bodyPivot.rotation.x = -0.18;
            rig.wings[0].rotation.z = -0.35 - Math.sin(angle) * 0.45;
            rig.wings[1].rotation.z = 0.35 + Math.sin(angle) * 0.45;
            for (let i = 0; i < rig.chicks.length; i++) {
                const [bx, bz] = rig.chicks[i].userData.base;
                rig.chicks[i].position.set(bx * 1.16, 0.14 + Math.abs(Math.sin(angle + i)) * 0.06, bz * 1.10);
            }
        } else if (anim === "crow") {
            rig.bodyPivot.rotation.x = 0.22;
            rig.neckPivot.rotation.x = 0.35 + Math.sin(angle) * 0.12;
            rig.headPivot.rotation.x = 0.25;
            rig.wings[0].rotation.z = 0.55;
            rig.wings[1].rotation.z = -0.55;
        } else if (anim === "walk" || anim === "run") {
            const amp = anim === "run" ? 0.52 : 0.32;
            rig.legs[0].rotation.x = Math.sin(angle) * amp;
            rig.legs[1].rotation.x = -Math.sin(angle) * amp;
            rig.bodyPivot.position.y = rig.restHipY + Math.abs(Math.cos(angle)) * 0.05;
            rig.bodyPivot.rotation.z = rig.poultryKind === "duck" ? Math.sin(angle) * 0.12 : 0;
            rig.wings[0].rotation.z = 0.95;
            rig.wings[1].rotation.z = -0.95;
        } else if (anim === "eat") {
            rig.bodyPivot.rotation.x = frameIdx === 1 ? -0.45 : -0.12;
            rig.neckPivot.rotation.x = frameIdx === 1 ? -0.75 : -0.15;
            rig.wings[0].rotation.z = 0.95;
            rig.wings[1].rotation.z = -0.95;
        } else if (anim === "sleep") {
            rig.bodyPivot.position.y = rig.restHipY * 0.55 + wave * 0.022;
            rig.headPivot.rotation.y = 0.85 + wave * 0.08;
            rig.wings[0].rotation.z = 0.82 + wave * 0.06;
            rig.wings[1].rotation.z = -0.82 - wave * 0.06;
            for (const cg of rig.chicks) {
                const [bx, bz] = cg.userData.base;
                cg.position.set(bx * 0.65, 0.10 + wave * 0.014, bz * 0.65);
            }
        } else if (anim === "fall") {
            const k = (frameIdx + 1) / totalFrames;
            rig.root.rotation.z = k * (Math.PI / 2);
            rig.root.position.set(k * 0.32, k * 0.18, 0);
            rig.wings[0].rotation.z = 0.6;
            rig.wings[1].rotation.z = -0.6;
        } else {
            rig.headPivot.rotation.y = frameIdx === 0 ? -0.22 : 0.22;
            rig.wings[0].rotation.z = 0.95;
            rig.wings[1].rotation.z = -0.95;
        }
        return;
    }

    // Quadrupeds: dogs, cats, village goat, donkey
    if (anim === "bark") {
        rig.bodyPivot.rotation.x = 0.12;
        rig.neckPivot.rotation.x = 0.25 + (frameIdx === 1 ? 0.18 : 0);
        rig.jawPivot.rotation.x = frameIdx === 1 ? -0.48 : -0.15;
        rig.tailPivot.rotation.z = Math.sin(angle) * 0.30;
    } else if (anim === "wag") {
        rig.bodyPivot.rotation.x = -0.22;
        rig.tailPivot.rotation.z = Math.sin(angle * 2) * 0.72;
        rig.headPivot.rotation.x = 0.24;
    } else if (anim === "sit") {
        rig.bodyPivot.rotation.x = 0.48;
        rig.bodyPivot.position.y = rig.restHipY * 0.86;
        rig.legs[2].hip.rotation.x = -1.05;
        rig.legs[3].hip.rotation.x = -1.05;
        rig.tailPivot.rotation.z = 0.65 + (frameIdx === 1 ? 0.12 : 0);
    } else if (anim === "jump") {
        const lift = Math.sin((frameIdx / Math.max(1, totalFrames - 1)) * Math.PI);
        rig.bodyPivot.position.y = rig.restHipY + lift * 0.42;
        rig.bodyPivot.rotation.x = frameIdx === 0 ? -0.25 : frameIdx === 1 ? 0.25 : frameIdx === 2 ? -0.18 : 0;
        for (const l of rig.legs) l.hip.rotation.x = (frameIdx === 1 ? -0.55 : 0.45) * lift;
    } else if (anim === "eat") {
        rig.neckPivot.rotation.x = -0.82 - frameIdx * 0.12;
        rig.headPivot.rotation.x = 0.30;
        rig.jawPivot.rotation.x = frameIdx === 1 ? -0.18 : 0;
    } else if (anim === "sleep") {
        rig.bodyPivot.position.y = rig.restHipY * 0.42 + wave * 0.028;
        rig.neckPivot.rotation.x = -0.32 + wave * 0.04;
        rig.headPivot.rotation.y = 0.45 + wave * 0.06;
        rig.tailPivot.rotation.z = wave * 0.08;
        for (const l of rig.legs) {
            l.hip.rotation.x = -0.68;
            l.knee.rotation.x = 0.92;
        }
    } else if (anim === "walk" || anim === "run") {
        const fast = anim === "run";
        const amp = fast ? 0.48 : 0.32;
        const phases = fast ? [0, 0.15, 0.5, 0.65] : [0, 0.5, 0.25, 0.75];
        for (let i = 0; i < 4; i++) {
            const p = (t + phases[i]) * Math.PI * 2;
            rig.legs[i].hip.rotation.x = Math.sin(p) * amp;
            rig.legs[i].knee.rotation.x = -Math.max(0, Math.cos(p)) * amp * 0.95;
        }
        rig.bodyPivot.position.y = rig.restHipY + (fast ? Math.max(0, Math.sin(angle)) * 0.10 : Math.sin(angle * 2) * 0.02);
        rig.tailPivot.rotation.z = Math.sin(angle) * 0.24;
    } else if (anim === "fall") {
        const k = (frameIdx + 1) / totalFrames;
        rig.root.rotation.z = k * (Math.PI / 2);
        rig.root.position.set(k * rig.restHipY * 0.85, k * rig.fallSideY, k * rig.fallCenterZ);
        for (const l of rig.legs) l.knee.rotation.x = -0.32 * k;
    } else {
        rig.bodyPivot.position.y = rig.restHipY + (frameIdx === 1 ? 0.016 : 0);
        rig.headPivot.rotation.y = frameIdx === 0 ? -0.14 : 0.14;
        rig.tailPivot.rotation.z = frameIdx === 0 ? -0.16 : 0.16;
    }
}
