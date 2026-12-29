/**
 * 3D HD PBR animal catalog, procedural organic materials, articulated rigs,
 * and pose/gait animator for all 12 wild, farm, and village species (RA12).
 *
 * Facing convention matches render-hd-units.mjs:
 *   North = -Z, Up = +Y, East = +X, feet/hooves planted on y = 0.
 * Pure ESM with no DOM imports at module evaluation time so Node/CLI scripts
 * and Jest tests can import ANIMAL_CATALOG, ANIMAL_ANIMS, and spriteJsonForAnimal.
 */

export const ANIMAL_FACINGS = 16;
export const ANIMAL_DENSITY = 2;
export const ANIMAL_DISPLAY_SCALE = 0.5;
/** Matches rifleman atlas density (8.8 game px/unit * 2 = 17.6 atlas px/unit). */
export const ANIMAL_PIXELS_PER_METER = 17.6;

export const ANIMAL_ANIMS = Object.freeze({
    graze: Object.freeze({ frames: 4, fps: 2.2, loop: true }),
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    walk: Object.freeze({ frames: 6, fps: 9, loop: true }),
    run: Object.freeze({ frames: 6, fps: 14, loop: true }),
    death: Object.freeze({ frames: 4, fps: 9, loop: false })
});

export const ANIMAL_CATALOG = Object.freeze({
    deer: Object.freeze({ size: Object.freeze([96, 96]), anchor: Object.freeze([0.5, 0.66]) }),
    gazelle: Object.freeze({ size: Object.freeze([96, 96]), anchor: Object.freeze([0.5, 0.66]) }),
    reindeer: Object.freeze({ size: Object.freeze([96, 96]), anchor: Object.freeze([0.5, 0.66]) }),
    kangaroo: Object.freeze({ size: Object.freeze([96, 96]), anchor: Object.freeze([0.5, 0.66]) }),
    sheep: Object.freeze({ size: Object.freeze([80, 80]), anchor: Object.freeze([0.5, 0.66]) }),
    pig: Object.freeze({ size: Object.freeze([80, 80]), anchor: Object.freeze([0.5, 0.66]) }),
    hen: Object.freeze({ size: Object.freeze([64, 64]), anchor: Object.freeze([0.5, 0.66]) }),
    goat: Object.freeze({ size: Object.freeze([80, 80]), anchor: Object.freeze([0.5, 0.66]) }),
    cow: Object.freeze({ size: Object.freeze([108, 108]), anchor: Object.freeze([0.5, 0.66]) }),
    horse: Object.freeze({ size: Object.freeze([108, 108]), anchor: Object.freeze([0.5, 0.66]) }),
    camel: Object.freeze({ size: Object.freeze([108, 108]), anchor: Object.freeze([0.5, 0.66]) }),
    dog: Object.freeze({ size: Object.freeze([80, 80]), anchor: Object.freeze([0.5, 0.66]) })
});

export const ANIMAL_SPECIES = Object.freeze(Object.keys(ANIMAL_CATALOG));

export function spriteJsonForAnimal(species) {
    const spec = ANIMAL_CATALOG[species];
    if (!spec) throw new Error(`Unknown animal species: ${species}`);
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: ANIMAL_FACINGS,
        team: false,
        density: ANIMAL_DENSITY,
        displayScale: ANIMAL_DISPLAY_SCALE,
        animations: Object.fromEntries(
            Object.entries(ANIMAL_ANIMS).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

// ---------------------------------------------------------------------------
// Deterministic RNG & Procedural Organic Materials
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

function finishMaterial(THREE, colorCanvas, bumpCanvas, { roughness = 0.88, bumpScale = 0.035, metalness = 0.0 } = {}) {
    const map = new THREE.CanvasTexture(colorCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, metalness });
}

function createHideMaterial(THREE, baseHex, {
    seed = 1,
    streakColor = null,
    patches = null,
    roughness = 0.88,
    bumpScale = 0.03,
    grainCount = 1400,
    variation = 18
} = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    cctx.fillStyle = `rgb(${br},${bg},${bb})`;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    // Subtle organic tonal mottling
    for (let i = 0; i < 90; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const rx = 12 + rng() * 34;
        const ry = 8 + rng() * 22;
        const d = (rng() - 0.5) * variation * 1.4;
        cctx.fillStyle = `rgba(${clampByte(br + d)},${clampByte(bg + d)},${clampByte(bb + d)},0.22)`;
        cctx.beginPath();
        cctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
    }

    // Optional species markings / patches (Holstein dairy cow, pied goat, dog saddle)
    if (patches) {
        cctx.fillStyle = patches.color;
        for (const [px, py, rx, ry, rot = 0] of patches.items) {
            cctx.beginPath();
            cctx.ellipse(px * size, py * size, rx * size, ry * size, rot, 0, Math.PI * 2);
            cctx.fill();
        }
    }

    // Directional fine hair strokes
    const [sr, sg, sb] = streakColor ? hexToRgb(streakColor) : [br, bg, bb];
    for (let i = 0; i < grainCount; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 4 + rng() * 10;
        const d = (rng() - 0.5) * variation * 1.8;
        cctx.strokeStyle = `rgba(${clampByte(sr + d)},${clampByte(sg + d)},${clampByte(sb + d)},0.34)`;
        cctx.lineWidth = 0.8 + rng() * 1.1;
        cctx.beginPath();
        cctx.moveTo(x, y);
        cctx.lineTo(x + (rng() - 0.5) * 2.5, y + len);
        cctx.stroke();

        const bv = clampByte(128 + d * 2.2);
        bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.35)`;
        bctx.lineWidth = 1.0;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x, y + len);
        bctx.stroke();
    }

    return finishMaterial(THREE, color, bump, { roughness, bumpScale });
}

function createWoolMaterial(THREE, baseHex, seed = 42) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    cctx.fillStyle = `rgb(${br},${bg},${bb})`;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(110,110,110)";
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 650; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 3 + rng() * 7;
        const d = (rng() - 0.45) * 32;
        cctx.fillStyle = `rgba(${clampByte(br + d)},${clampByte(bg + d)},${clampByte(bb + d * 0.9)},0.6)`;
        cctx.beginPath();
        cctx.arc(x, y, r, 0, Math.PI * 2);
        cctx.fill();

        const bv = clampByte(128 + d * 2.8);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.65)`;
        bctx.beginPath();
        bctx.arc(x, y, r, 0, Math.PI * 2);
        bctx.fill();
    }
    return finishMaterial(THREE, color, bump, { roughness: 0.94, bumpScale: 0.07 });
}

function createFeatherMaterial(THREE, baseHex, accentHex, seed = 77) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    const [ar, ag, ab] = hexToRgb(accentHex);
    cctx.fillStyle = `rgb(${br},${bg},${bb})`;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(120,120,120)";
    bctx.fillRect(0, 0, size, size);

    for (let row = 0; row < 20; row++) {
        const y = row * 13;
        for (let col = 0; col < 14; col++) {
            const x = col * 19 + (row % 2) * 9;
            const useAccent = rng() > 0.55;
            const d = (rng() - 0.5) * 20;
            const [r, g, b] = useAccent ? [ar, ag, ab] : [br, bg, bb];
            cctx.fillStyle = `rgba(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d)},0.8)`;
            cctx.beginPath();
            cctx.ellipse(x, y, 10, 6.5, 0, 0, Math.PI * 2);
            cctx.fill();

            bctx.fillStyle = "rgba(175,175,175,0.55)";
            bctx.beginPath();
            bctx.ellipse(x, y, 9, 5.5, 0, 0, Math.PI * 2);
            bctx.fill();
            bctx.strokeStyle = "rgba(70,70,70,0.45)";
            bctx.lineWidth = 1.2;
            bctx.stroke();
        }
    }
    return finishMaterial(THREE, color, bump, { roughness: 0.85, bumpScale: 0.05 });
}

function createKeratinMaterial(THREE, hex, roughness = 0.62) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.04 });
}

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------

function makeEllipsoid(THREE, rx, ry, rz, mat, segW = 14, segH = 10) {
    const geo = new THREE.SphereGeometry(1, segW, segH);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(rx, ry, rz);
    return mesh;
}

function makeTube(THREE, pts, radiusFn, mat, tubularSegs = 14, radialSegs = 8) {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
    const pos = geo.attributes.position;
    const center = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= tubularSegs; i++) {
        const t = i / tubularSegs;
        curve.getPointAt(t, center);
        const r = Math.max(0.012, radiusFn(t));
        for (let j = 0; j <= radialSegs; j++) {
            const idx = i * (radialSegs + 1) + j;
            v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(r).add(center);
            pos.setXYZ(idx, v.x, v.y, v.z);
        }
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}

function addEyes(THREE, parent, x, y, z, radius = 0.042, eyeMat = null) {
    const mat = eyeMat || new THREE.MeshStandardMaterial({ color: "#151518", roughness: 0.22, metalness: 0.08 });
    for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), mat);
        eye.position.set(side * x, y, z);
        parent.add(eye);
    }
}

function addAntlers(THREE, headPivot, { mat, baseY, baseZ, spread = 0.14, height = 0.65, width = 0.55, palmate = false }) {
    for (const side of [-1, 1]) {
        const beam = makeTube(THREE, [
            [side * spread, baseY, baseZ],
            [side * (spread + width * 0.45), baseY + height * 0.35, baseZ + (palmate ? -0.10 : 0.08)],
            [side * (spread + width * 0.90), baseY + height * 0.72, baseZ + (palmate ? -0.22 : 0.02)],
            [side * (spread + width * 0.78), baseY + height, baseZ + (palmate ? -0.40 : -0.12)]
        ], (t) => (palmate ? 0.032 + 0.016 * Math.sin(t * Math.PI) : 0.044 * (1 - 0.55 * t)), mat, 12, 6);
        headPivot.add(beam);

        // Brow tine curving forward
        const brow = makeTube(THREE, [
            [side * (spread + width * 0.22), baseY + height * 0.22, baseZ + 0.02],
            [side * (spread + width * 0.28), baseY + height * 0.30, baseZ - 0.24],
            [side * (spread + width * 0.18), baseY + height * 0.42, baseZ - (palmate ? 0.42 : 0.32)]
        ], (t) => (palmate ? 0.025 : 0.028) * (1 - 0.55 * t), mat, 8, 5);
        headPivot.add(brow);

        // Mid tine
        const t2 = makeTube(THREE, [
            [side * (spread + width * 0.62), baseY + height * 0.50, baseZ + (palmate ? -0.12 : 0.06)],
            [side * (spread + width * 0.72), baseY + height * 0.78, baseZ - 0.16]
        ], (t) => 0.030 * (1 - 0.6 * t), mat, 6, 5);
        headPivot.add(t2);

        // Crown fork / palmate shovel tip
        const t3 = makeTube(THREE, [
            [side * (spread + width * 0.86), baseY + height * 0.76, baseZ + (palmate ? -0.24 : 0.0)],
            [side * (spread + width * 1.12), baseY + height * 0.94, baseZ + (palmate ? -0.18 : 0.14)]
        ], (t) => 0.026 * (1 - 0.55 * t), mat, 6, 5);
        headPivot.add(t3);

        if (palmate) {
            const palm = makeEllipsoid(THREE, 0.14, 0.032, 0.20, mat, 8, 6);
            palm.position.set(side * (spread + width * 0.82), baseY + height * 0.86, baseZ - 0.32);
            palm.rotation.set(0.3, side * 0.3, side * -0.4);
            headPivot.add(palm);
        }
    }
}

function makeQuadrupedLeg(THREE, {
    side, x, y, z, upperLen, lowerLen, upperR, lowerR, upperMat, lowerMat, hoofMat, paw = false, isRear = false
}) {
    const hip = new THREE.Group();
    hip.position.set(side * x, y, z);

    const upper = new THREE.Mesh(
        new THREE.CylinderGeometry(upperR * 1.18, upperR * 0.82, upperLen, 10),
        upperMat
    );
    upper.position.set(0, -upperLen * 0.46, 0);
    hip.add(upper);

    // Rounded joint cap at shoulder/thigh
    const jointCap = makeEllipsoid(THREE, upperR * 1.15, upperR * (isRear ? 1.35 : 1.05), upperR * (isRear ? 1.45 : 1.15), upperMat, 10, 8);
    jointCap.position.set(0, -upperLen * 0.12, 0);
    hip.add(jointCap);

    const knee = new THREE.Group();
    knee.position.set(0, -upperLen, 0);
    hip.add(knee);

    const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(lowerR * 1.12, 8, 6), lowerMat);
    knee.add(kneeBall);

    const lower = new THREE.Mesh(
        new THREE.CylinderGeometry(lowerR * 1.05, lowerR * 0.86, lowerLen, 8),
        lowerMat
    );
    lower.position.set(0, -lowerLen * 0.48, 0);
    knee.add(lower);

    if (paw) {
        const foot = makeEllipsoid(THREE, lowerR * 1.25, 0.055, lowerR * 1.65, hoofMat, 8, 6);
        foot.position.set(0, -lowerLen + 0.04, -lowerR * 0.48);
        knee.add(foot);
    } else {
        const hoof = new THREE.Mesh(
            new THREE.CylinderGeometry(lowerR * 0.92, lowerR * 1.24, Math.min(0.11, lowerLen * 0.22), 8),
            hoofMat
        );
        hoof.position.set(0, -lowerLen + Math.min(0.055, lowerLen * 0.11), -0.015);
        knee.add(hoof);
    }

    return { hip, knee, restY: y, upperLen, lowerLen };
}

function buildQuadruped(THREE, cfg) {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, cfg.hipY, 0);
    root.add(bodyPivot);

    // Sculpted ribcage + belly + haunches (smooth organic profile, zero boxy cubes)
    const chest = makeEllipsoid(THREE, cfg.chestR[0], cfg.chestR[1], cfg.chestR[2], cfg.bodyMat, 16, 12);
    chest.position.set(0, cfg.chestPos[0], cfg.chestPos[1]);
    bodyPivot.add(chest);

    const barrel = makeEllipsoid(THREE, cfg.barrelR[0], cfg.barrelR[1], cfg.barrelR[2], cfg.bodyMat, 16, 12);
    barrel.position.set(0, cfg.barrelPos[0], cfg.barrelPos[1]);
    bodyPivot.add(barrel);

    const rump = makeEllipsoid(THREE, cfg.rumpR[0], cfg.rumpR[1], cfg.rumpR[2], cfg.bodyMat, 16, 12);
    rump.position.set(0, cfg.rumpPos[0], cfg.rumpPos[1]);
    bodyPivot.add(rump);

    if (cfg.bellyMat) {
        const belly = makeEllipsoid(THREE, cfg.barrelR[0] * 0.80, cfg.barrelR[1] * 0.62, cfg.barrelR[2] * 0.96, cfg.bellyMat, 12, 8);
        belly.position.set(0, cfg.barrelPos[0] - cfg.barrelR[1] * 0.44, cfg.barrelPos[1]);
        bodyPivot.add(belly);
    }

    if (cfg.extraBody) cfg.extraBody(THREE, bodyPivot);

    // Neck pivot + tapered/curved neck
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, cfg.neckBase[0], cfg.neckBase[1]);
    bodyPivot.add(neckPivot);

    const neck = makeTube(THREE, cfg.neckPts, cfg.neckRadiusFn, cfg.neckMat || cfg.bodyMat, 12, 10);
    neckPivot.add(neck);

    if (cfg.extraNeck) cfg.extraNeck(THREE, neckPivot);

    // Head pivot positioned at tip of neck
    const headTip = cfg.neckPts[cfg.neckPts.length - 1];
    const headPivot = new THREE.Group();
    headPivot.position.set(headTip[0], headTip[1], headTip[2]);
    neckPivot.add(headPivot);

    const skull = makeEllipsoid(THREE, cfg.skullR[0], cfg.skullR[1], cfg.skullR[2], cfg.headMat || cfg.bodyMat, 12, 10);
    skull.position.set(0, 0.02, -cfg.skullR[2] * 0.25);
    headPivot.add(skull);

    const muzzle = makeTube(THREE, [
        [0, 0.0, -cfg.skullR[2] * 0.45],
        [0, cfg.muzzleDrop ?? -0.05, -cfg.skullR[2] * 0.45 - cfg.muzzleLen]
    ], (t) => cfg.muzzleR0 * (1 - t) + cfg.muzzleR1 * t, cfg.muzzleMat || cfg.headMat || cfg.bodyMat, 6, 8);
    headPivot.add(muzzle);

    const noseTip = makeEllipsoid(
        THREE,
        cfg.muzzleR1 * 0.92,
        cfg.muzzleR1 * 0.72,
        cfg.muzzleR1 * 0.65,
        cfg.noseMat,
        8, 6
    );
    noseTip.position.set(0, cfg.muzzleDrop ?? -0.05, -cfg.skullR[2] * 0.45 - cfg.muzzleLen - cfg.muzzleR1 * 0.22);
    headPivot.add(noseTip);

    addEyes(THREE, headPivot, cfg.skullR[0] * 0.82, 0.06, -cfg.skullR[2] * 0.62, cfg.eyeR || 0.036);

    // Ears
    const ears = [];
    for (const side of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(side * cfg.earPos[0], cfg.earPos[1], cfg.earPos[2]);
        const ear = makeEllipsoid(THREE, cfg.earR[0], cfg.earR[1], cfg.earR[2], cfg.earMat || cfg.headMat || cfg.bodyMat, 8, 6);
        ear.position.set(side * cfg.earOffset[0], cfg.earOffset[1], cfg.earOffset[2]);
        ear.rotation.set(cfg.earRot[0], side * cfg.earRot[1], side * cfg.earRot[2]);
        earPivot.add(ear);
        headPivot.add(earPivot);
        ears.push(earPivot);
    }

    if (cfg.extraHead) cfg.extraHead(THREE, headPivot);

    // Tail pivot
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, cfg.tailBase[0], cfg.tailBase[1]);
    bodyPivot.add(tailPivot);
    if (cfg.buildTail) {
        cfg.buildTail(THREE, tailPivot);
    }

    // 4 articulated legs attached directly under hips/shoulders in body space
    const legs = [
        makeQuadrupedLeg(THREE, { side: -1, ...cfg.frontLeg }),
        makeQuadrupedLeg(THREE, { side: 1, ...cfg.frontLeg }),
        makeQuadrupedLeg(THREE, { side: -1, ...cfg.rearLeg, isRear: true }),
        makeQuadrupedLeg(THREE, { side: 1, ...cfg.rearLeg, isRear: true })
    ];
    for (const leg of legs) root.add(leg.hip);

    return {
        kind: "quadruped",
        root,
        bodyPivot,
        neckPivot,
        headPivot,
        tailPivot,
        ears,
        legs,
        restHipY: cfg.hipY,
        restNeckRotX: cfg.restNeckRotX ?? 0,
        restHeadRotX: cfg.restHeadRotX ?? 0,
        grazeNeckRotX: cfg.grazeNeckRotX ?? 1.02,
        grazeHeadRotX: cfg.grazeHeadRotX ?? -0.45,
        fallSideY: cfg.fallSideY ?? 0.34,
        fallCenterZ: cfg.fallCenterZ ?? 0
    };
}

// ---------------------------------------------------------------------------
// 12 Species Builders
// ---------------------------------------------------------------------------

function buildDeer(THREE) {
    const coat = createHideMaterial(THREE, "#9F6B40", { seed: 101, streakColor: "#7E502B", variation: 20 });
    const belly = createHideMaterial(THREE, "#E6DAC2", { seed: 102, variation: 12 });
    const legDark = createHideMaterial(THREE, "#6E4728", { seed: 103, variation: 14 });
    const hoof = createKeratinMaterial(THREE, "#221E1B", 0.55);
    const antler = createKeratinMaterial(THREE, "#D9C9AE", 0.68);
    const nose = createKeratinMaterial(THREE, "#1C1A18", 0.35);

    return buildQuadruped(THREE, {
        hipY: 1.06,
        chestR: [0.34, 0.38, 0.44], chestPos: [0.02, -0.42],
        barrelR: [0.31, 0.34, 0.54], barrelPos: [0.0, 0.0],
        rumpR: [0.35, 0.38, 0.44], rumpPos: [0.04, 0.44],
        bodyMat: coat, bellyMat: belly,
        extraBody: (T, bp) => {
            // Classic white rump patch
            const patch = makeEllipsoid(T, 0.25, 0.25, 0.14, belly, 10, 8);
            patch.position.set(0, 0.04, 0.80);
            bp.add(patch);
        },
        neckBase: [0.14, -0.64],
        neckPts: [[0, 0, 0], [0, 0.38, -0.22], [0, 0.78, -0.34]],
        neckRadiusFn: (t) => 0.23 * (1 - 0.36 * t),
        extraNeck: (T, np) => {
            const throat = makeTube(T, [[0, -0.02, -0.16], [0, 0.46, -0.34]], (t) => 0.12 * (1 - 0.35 * t), belly, 6, 6);
            np.add(throat);
        },
        skullR: [0.14, 0.14, 0.20],
        muzzleLen: 0.24, muzzleR0: 0.095, muzzleR1: 0.062, muzzleDrop: -0.04,
        noseMat: nose,
        earPos: [0.12, 0.12, 0.04], earR: [0.045, 0.14, 0.08], earOffset: [0.07, 0.08, 0.03], earRot: [0.25, 0.45, -0.7],
        extraHead: (T, hp) => addAntlers(T, hp, { mat: antler, baseY: 0.12, baseZ: 0.02, spread: 0.08, height: 0.62, width: 0.46 }),
        tailBase: [0.12, 0.84],
        buildTail: (T, tp) => {
            const tail = makeEllipsoid(T, 0.08, 0.15, 0.07, belly, 8, 6);
            tail.position.set(0, -0.08, 0.08);
            tail.rotation.x = -0.45;
            tp.add(tail);
        },
        frontLeg: { x: 0.19, y: 0.90, z: -0.50, upperLen: 0.46, lowerLen: 0.44, upperR: 0.095, lowerR: 0.056, upperMat: coat, lowerMat: legDark, hoofMat: hoof },
        rearLeg: { x: 0.20, y: 0.94, z: 0.50, upperLen: 0.50, lowerLen: 0.44, upperR: 0.125, lowerR: 0.058, upperMat: coat, lowerMat: legDark, hoofMat: hoof },
        grazeNeckRotX: -1.78, grazeHeadRotX: 0.72, fallSideY: 0.36
    });
}

function buildGazelle(THREE) {
    const coat = createHideMaterial(THREE, "#D5B88B", { seed: 201, streakColor: "#B79668", variation: 14 });
    const white = createHideMaterial(THREE, "#F0ECE0", { seed: 202, variation: 8 });
    const stripe = createHideMaterial(THREE, "#4A3628", { seed: 203, variation: 10 });
    const horn = createKeratinMaterial(THREE, "#2B241E", 0.52);
    const hoof = createKeratinMaterial(THREE, "#1E1A17", 0.55);

    return buildQuadruped(THREE, {
        hipY: 1.08,
        chestR: [0.27, 0.33, 0.40], chestPos: [0.02, -0.38],
        barrelR: [0.25, 0.29, 0.48], barrelPos: [0.0, 0.0],
        rumpR: [0.28, 0.33, 0.38], rumpPos: [0.04, 0.38],
        bodyMat: coat, bellyMat: white,
        extraBody: (T, bp) => {
            // Crisp dark flank bands characteristic of desert gazelles
            for (const side of [-1, 1]) {
                const band = makeEllipsoid(T, 0.045, 0.075, 0.46, stripe, 8, 6);
                band.position.set(side * 0.24, -0.10, 0.0);
                bp.add(band);
            }
            const rumpW = makeEllipsoid(T, 0.22, 0.22, 0.12, white, 10, 8);
            rumpW.position.set(0, 0.04, 0.68);
            bp.add(rumpW);
        },
        neckBase: [0.14, -0.58],
        neckPts: [[0, 0, 0], [0, 0.42, -0.18], [0, 0.80, -0.26]],
        neckRadiusFn: (t) => 0.17 * (1 - 0.34 * t),
        skullR: [0.12, 0.12, 0.18],
        muzzleLen: 0.23, muzzleR0: 0.08, muzzleR1: 0.052, muzzleDrop: -0.04,
        noseMat: hoof,
        earPos: [0.11, 0.11, 0.03], earR: [0.04, 0.15, 0.06], earOffset: [0.08, 0.07, 0.02], earRot: [0.2, 0.35, -0.82],
        extraHead: (T, hp) => {
            for (const side of [-1, 1]) {
                const h = makeTube(T, [
                    [side * 0.06, 0.11, 0.01],
                    [side * 0.11, 0.34, 0.14],
                    [side * 0.12, 0.50, 0.34],
                    [side * 0.09, 0.56, 0.28]
                ], (t) => 0.036 * (1 - 0.62 * t), horn, 10, 6);
                hp.add(h);
            }
        },
        tailBase: [0.09, 0.72],
        buildTail: (T, tp) => {
            const tail = makeTube(T, [[0, 0, 0], [0, -0.14, 0.08], [0, -0.28, 0.05]], (t) => 0.04 - 0.01 * t, stripe, 6, 5);
            tp.add(tail);
        },
        frontLeg: { x: 0.15, y: 0.94, z: -0.45, upperLen: 0.48, lowerLen: 0.46, upperR: 0.072, lowerR: 0.044, upperMat: coat, lowerMat: coat, hoofMat: hoof },
        rearLeg: { x: 0.16, y: 0.98, z: 0.45, upperLen: 0.52, lowerLen: 0.46, upperR: 0.105, lowerR: 0.046, upperMat: coat, lowerMat: coat, hoofMat: hoof },
        grazeNeckRotX: -1.78, grazeHeadRotX: 0.72, fallSideY: 0.30
    });
}

function buildReindeer(THREE) {
    const coat = createHideMaterial(THREE, "#7B7872", { seed: 301, streakColor: "#5C5852", variation: 20 });
    const mane = createWoolMaterial(THREE, "#DFDDD4", 302);
    const legDark = createHideMaterial(THREE, "#4D4A46", { seed: 303, variation: 14 });
    const antler = createKeratinMaterial(THREE, "#CFC7B8", 0.72);
    const hoof = createKeratinMaterial(THREE, "#22201E", 0.6);

    return buildQuadruped(THREE, {
        hipY: 1.04,
        chestR: [0.40, 0.42, 0.48], chestPos: [0.02, -0.44],
        barrelR: [0.38, 0.40, 0.56], barrelPos: [0.0, 0.0],
        rumpR: [0.38, 0.40, 0.45], rumpPos: [0.02, 0.46],
        bodyMat: coat, bellyMat: mane,
        extraBody: (T, bp) => {
            const rumpW = makeEllipsoid(T, 0.27, 0.24, 0.16, mane, 10, 8);
            rumpW.position.set(0, 0.02, 0.80);
            bp.add(rumpW);
        },
        neckBase: [0.10, -0.68],
        neckPts: [[0, 0, 0], [0, 0.28, -0.30], [0, 0.56, -0.50]],
        neckRadiusFn: (t) => 0.28 * (1 - 0.35 * t),
        neckMat: coat,
        extraNeck: (T, np) => {
            // Thick shaggy white winter chest ruff/mane
            const ruff = makeEllipsoid(T, 0.26, 0.26, 0.28, mane, 10, 8);
            ruff.position.set(0, 0.04, -0.18);
            np.add(ruff);
            const dewlap = makeEllipsoid(T, 0.18, 0.22, 0.20, mane, 8, 6);
            dewlap.position.set(0, 0.26, -0.36);
            np.add(dewlap);
        },
        skullR: [0.16, 0.16, 0.23],
        muzzleLen: 0.28, muzzleR0: 0.115, muzzleR1: 0.088, muzzleDrop: -0.04,
        noseMat: hoof,
        earPos: [0.14, 0.11, 0.06], earR: [0.05, 0.11, 0.07], earOffset: [0.06, 0.05, 0.03], earRot: [0.3, 0.4, -0.9],
        extraHead: (T, hp) => addAntlers(T, hp, { mat: antler, baseY: 0.12, baseZ: 0.04, spread: 0.09, height: 0.72, width: 0.56, palmate: true }),
        tailBase: [0.10, 0.86],
        buildTail: (T, tp) => {
            const tail = makeEllipsoid(T, 0.09, 0.14, 0.09, mane, 8, 6);
            tail.position.set(0, -0.05, 0.08);
            tp.add(tail);
        },
        frontLeg: { x: 0.23, y: 0.88, z: -0.50, upperLen: 0.45, lowerLen: 0.43, upperR: 0.11, lowerR: 0.072, upperMat: coat, lowerMat: legDark, hoofMat: hoof },
        rearLeg: { x: 0.23, y: 0.90, z: 0.50, upperLen: 0.47, lowerLen: 0.43, upperR: 0.135, lowerR: 0.072, upperMat: coat, lowerMat: legDark, hoofMat: hoof },
        grazeNeckRotX: -1.55, grazeHeadRotX: 0.62, fallSideY: 0.40, fallCenterZ: 0.45
    });
}

function buildSheep(THREE) {
    const fleece = createWoolMaterial(THREE, "#ECE8DB", 401);
    const face = createHideMaterial(THREE, "#383430", { seed: 402, variation: 12 });
    const hoof = createKeratinMaterial(THREE, "#1C1A18", 0.6);

    return buildQuadruped(THREE, {
        hipY: 0.74,
        chestR: [0.38, 0.36, 0.38], chestPos: [0.02, -0.26],
        barrelR: [0.42, 0.38, 0.44], barrelPos: [0.02, 0.04],
        rumpR: [0.40, 0.36, 0.36], rumpPos: [0.0, 0.32],
        bodyMat: fleece,
        extraBody: (T, bp) => {
            // Sculpted wool puffs for unmistakable fluffy sheep silhouette
            const puffs = [
                [0.24, 0.18, -0.18, 0.24], [-0.24, 0.18, -0.18, 0.24],
                [0.28, 0.12, 0.16, 0.26], [-0.28, 0.12, 0.16, 0.26],
                [0, 0.26, 0.0, 0.28], [0, 0.22, -0.30, 0.24], [0, 0.22, 0.28, 0.24]
            ];
            for (const [x, y, z, r] of puffs) {
                const p = makeEllipsoid(T, r, r * 0.85, r, fleece, 10, 8);
                p.position.set(x, y, z);
                bp.add(p);
            }
        },
        neckBase: [0.08, -0.52],
        neckPts: [[0, 0, 0], [0, 0.16, -0.18], [0, 0.30, -0.30]],
        neckRadiusFn: (t) => 0.22 * (1 - 0.30 * t),
        neckMat: fleece,
        skullR: [0.16, 0.15, 0.20], headMat: face,
        muzzleLen: 0.20, muzzleR0: 0.11, muzzleR1: 0.08, muzzleDrop: -0.04,
        muzzleMat: face, noseMat: hoof,
        earPos: [0.15, 0.05, 0.02], earR: [0.11, 0.05, 0.06], earOffset: [0.08, -0.02, 0.02], earRot: [0.1, 0.2, 0.35],
        earMat: face,
        extraHead: (T, hp) => {
            const cap = makeEllipsoid(T, 0.16, 0.10, 0.16, fleece, 8, 6);
            cap.position.set(0, 0.14, 0.02);
            hp.add(cap);
        },
        tailBase: [0.02, 0.62],
        buildTail: (T, tp) => {
            const tail = makeEllipsoid(T, 0.11, 0.17, 0.10, fleece, 8, 6);
            tail.position.set(0, -0.10, 0.05);
            tp.add(tail);
        },
        frontLeg: { x: 0.20, y: 0.56, z: -0.34, upperLen: 0.29, lowerLen: 0.27, upperR: 0.085, lowerR: 0.058, upperMat: face, lowerMat: face, hoofMat: hoof },
        rearLeg: { x: 0.21, y: 0.56, z: 0.36, upperLen: 0.29, lowerLen: 0.27, upperR: 0.095, lowerR: 0.058, upperMat: face, lowerMat: face, hoofMat: hoof },
        grazeNeckRotX: -1.42, grazeHeadRotX: 0.58, fallSideY: 0.38
    });
}

function buildPig(THREE) {
    const skin = createHideMaterial(THREE, "#E6A0A6", { seed: 501, streakColor: "#D48890", variation: 16, grainCount: 500 });
    const snoutMat = createHideMaterial(THREE, "#F1B7BD", { seed: 502, variation: 8, grainCount: 200 });
    const hoof = createKeratinMaterial(THREE, "#4D3D38", 0.65);

    return buildQuadruped(THREE, {
        hipY: 0.58,
        chestR: [0.38, 0.34, 0.42], chestPos: [-0.02, -0.28],
        barrelR: [0.41, 0.37, 0.52], barrelPos: [0.0, 0.0],
        rumpR: [0.40, 0.36, 0.42], rumpPos: [0.02, 0.34],
        bodyMat: skin,
        neckBase: [0.02, -0.56],
        neckPts: [[0, 0, 0], [0, 0.06, -0.18], [0, 0.10, -0.30]],
        neckRadiusFn: (t) => 0.28 * (1 - 0.20 * t),
        skullR: [0.22, 0.21, 0.22],
        muzzleLen: 0.24, muzzleR0: 0.15, muzzleR1: 0.11, muzzleDrop: -0.04,
        muzzleMat: snoutMat, noseMat: snoutMat,
        eyeR: 0.032,
        earPos: [0.16, 0.14, 0.02], earR: [0.06, 0.13, 0.10], earOffset: [0.06, 0.04, -0.08], earRot: [-0.85, 0.35, -0.45],
        extraHead: (T, hp) => {
            // Flat disc pig snout with nostrils
            const disc = new THREE.Mesh(new T.CylinderGeometry(0.115, 0.115, 0.055, 12), snoutMat);
            disc.rotation.x = Math.PI / 2;
            disc.position.set(0, -0.04, -0.38);
            hp.add(disc);
            const holeMat = createKeratinMaterial(T, "#7A4548", 0.7);
            for (const sx of [-0.04, 0.04]) {
                const hole = new THREE.Mesh(new T.SphereGeometry(0.022, 6, 5), holeMat);
                hole.position.set(sx, -0.04, -0.405);
                hp.add(hole);
            }
        },
        tailBase: [0.10, 0.70],
        buildTail: (T, tp) => {
            const curl = makeTube(T, [
                [0, 0, 0], [0.08, 0.06, 0.09], [0, 0.14, 0.14], [-0.08, 0.08, 0.16], [0, 0.02, 0.19]
            ], () => 0.028, snoutMat, 14, 6);
            tp.add(curl);
        },
        frontLeg: { x: 0.22, y: 0.42, z: -0.38, upperLen: 0.21, lowerLen: 0.21, upperR: 0.105, lowerR: 0.072, upperMat: skin, lowerMat: skin, hoofMat: hoof },
        rearLeg: { x: 0.23, y: 0.44, z: 0.42, upperLen: 0.22, lowerLen: 0.22, upperR: 0.125, lowerR: 0.074, upperMat: skin, lowerMat: skin, hoofMat: hoof },
        grazeNeckRotX: -1.05, grazeHeadRotX: 0.35, fallSideY: 0.36
    });
}

function buildGoat(THREE) {
    const pied = createHideMaterial(THREE, "#D9CEB8", {
        seed: 601, streakColor: "#BBA98F", variation: 16,
        patches: { color: "#6E5238", items: [[0.30, 0.50, 0.42, 0.22, 0.1], [0.80, 0.52, 0.36, 0.20, -0.1]] }
    });
    const trim = createHideMaterial(THREE, "#5B432F", { seed: 602, variation: 12 });
    const beardMat = createWoolMaterial(THREE, "#E6DFD2", 603);
    const horn = createKeratinMaterial(THREE, "#4D4135", 0.58);
    const hoof = createKeratinMaterial(THREE, "#221E1A", 0.55);

    return buildQuadruped(THREE, {
        hipY: 0.80,
        chestR: [0.27, 0.30, 0.36], chestPos: [0.02, -0.30],
        barrelR: [0.26, 0.29, 0.42], barrelPos: [0.0, 0.0],
        rumpR: [0.27, 0.30, 0.34], rumpPos: [0.02, 0.32],
        bodyMat: pied,
        neckBase: [0.10, -0.50],
        neckPts: [[0, 0, 0], [0, 0.30, -0.18], [0, 0.58, -0.28]],
        neckRadiusFn: (t) => 0.16 * (1 - 0.30 * t),
        neckMat: pied,
        skullR: [0.13, 0.13, 0.18], headMat: pied,
        muzzleLen: 0.22, muzzleR0: 0.09, muzzleR1: 0.06, muzzleDrop: -0.05,
        noseMat: hoof,
        earPos: [0.12, 0.08, 0.02], earR: [0.045, 0.12, 0.06], earOffset: [0.08, 0.02, 0.03], earRot: [0.2, 0.35, -1.05],
        earMat: trim,
        extraHead: (T, hp) => {
            // Goatee beard
            const beard = makeTube(T, [[0, -0.10, -0.22], [0, -0.26, -0.20]], (t) => 0.055 * (1 - 0.7 * t), beardMat, 6, 5);
            hp.add(beard);
            // Swept scimitar horns
            for (const side of [-1, 1]) {
                const h = makeTube(T, [
                    [side * 0.06, 0.11, 0.02],
                    [side * 0.12, 0.28, 0.16],
                    [side * 0.14, 0.36, 0.36]
                ], (t) => 0.038 * (1 - 0.65 * t), horn, 8, 6);
                hp.add(h);
            }
        },
        tailBase: [0.14, 0.62],
        buildTail: (T, tp) => {
            const tail = makeEllipsoid(T, 0.065, 0.15, 0.065, trim, 8, 6);
            tail.position.set(0, 0.10, 0.05);
            tail.rotation.x = 0.55;
            tp.add(tail);
        },
        frontLeg: { x: 0.16, y: 0.64, z: -0.34, upperLen: 0.33, lowerLen: 0.31, upperR: 0.075, lowerR: 0.050, upperMat: pied, lowerMat: trim, hoofMat: hoof },
        rearLeg: { x: 0.17, y: 0.66, z: 0.36, upperLen: 0.34, lowerLen: 0.32, upperR: 0.095, lowerR: 0.050, upperMat: pied, lowerMat: trim, hoofMat: hoof },
        grazeNeckRotX: -1.55, grazeHeadRotX: 0.62, fallSideY: 0.28
    });
}

function buildCow(THREE) {
    const hide = createHideMaterial(THREE, "#EFEBE1", {
        seed: 701, streakColor: "#DAD3C4", variation: 14,
        patches: {
            color: "#26252A",
            items: [
                [0.22, 0.34, 0.13, 0.24, 0.35],
                [0.31, 0.46, 0.10, 0.18, -0.2],
                [0.72, 0.54, 0.14, 0.25, -0.3],
                [0.63, 0.44, 0.09, 0.17, 0.25],
                [0.48, 0.74, 0.12, 0.20, 0.15]
            ]
        }
    });
    const muzzleMat = createHideMaterial(THREE, "#D6A7A5", { seed: 702, variation: 10, grainCount: 150 });
    const horn = createKeratinMaterial(THREE, "#DDD4BC", 0.58);
    const hoof = createKeratinMaterial(THREE, "#242222", 0.6);

    return buildQuadruped(THREE, {
        hipY: 1.04,
        chestR: [0.50, 0.50, 0.56], chestPos: [0.06, -0.52],
        barrelR: [0.54, 0.52, 0.68], barrelPos: [0.0, 0.0],
        rumpR: [0.50, 0.48, 0.52], rumpPos: [0.04, 0.56],
        bodyMat: hide,
        extraBody: (T, bp) => {
            // Subtle dairy cow udder + shoulder withers
            const withers = makeEllipsoid(T, 0.34, 0.22, 0.32, hide, 10, 8);
            withers.position.set(0, 0.40, -0.54);
            bp.add(withers);
            const udder = makeEllipsoid(T, 0.20, 0.16, 0.22, muzzleMat, 8, 6);
            udder.position.set(0, -0.44, 0.44);
            bp.add(udder);
        },
        neckBase: [0.06, -0.88],
        neckPts: [[0, 0, 0], [0, 0.18, -0.32], [0, 0.34, -0.52]],
        neckRadiusFn: (t) => 0.34 * (1 - 0.26 * t),
        extraNeck: (T, np) => {
            const dewlap = makeEllipsoid(T, 0.14, 0.24, 0.28, hide, 8, 6);
            dewlap.position.set(0, -0.06, -0.26);
            np.add(dewlap);
        },
        skullR: [0.22, 0.21, 0.26],
        muzzleLen: 0.28, muzzleR0: 0.15, muzzleR1: 0.14, muzzleDrop: -0.08,
        muzzleMat: hide, noseMat: muzzleMat,
        eyeR: 0.042,
        earPos: [0.20, 0.08, 0.02], earR: [0.14, 0.055, 0.08], earOffset: [0.10, -0.01, 0.02], earRot: [0.0, 0.1, 0.18],
        extraHead: (T, hp) => {
            for (const side of [-1, 1]) {
                const h = makeTube(T, [
                    [side * 0.15, 0.17, 0.02],
                    [side * 0.28, 0.28, -0.02],
                    [side * 0.30, 0.40, -0.10]
                ], (t) => 0.044 * (1 - 0.65 * t), horn, 8, 6);
                hp.add(h);
            }
        },
        tailBase: [0.18, 1.02],
        buildTail: (T, tp) => {
            const cord = makeTube(T, [[0, 0, 0], [0, -0.38, 0.10], [0, -0.74, 0.06]], () => 0.036, hide, 8, 5);
            tp.add(cord);
            const tuft = makeEllipsoid(T, 0.075, 0.14, 0.075, hoof, 8, 6);
            tuft.position.set(0, -0.82, 0.06);
            tp.add(tuft);
        },
        frontLeg: { x: 0.30, y: 0.78, z: -0.62, upperLen: 0.40, lowerLen: 0.38, upperR: 0.13, lowerR: 0.085, upperMat: hide, lowerMat: hide, hoofMat: hoof },
        rearLeg: { x: 0.31, y: 0.80, z: 0.62, upperLen: 0.42, lowerLen: 0.38, upperR: 0.155, lowerR: 0.088, upperMat: hide, lowerMat: hide, hoofMat: hoof },
        grazeNeckRotX: -1.32, grazeHeadRotX: 0.50, fallSideY: 0.46
    });
}

function buildHorse(THREE) {
    const bay = createHideMaterial(THREE, "#7B4526", { seed: 801, streakColor: "#5E3119", variation: 18 });
    const stockings = createHideMaterial(THREE, "#2B221D", { seed: 802, variation: 10 });
    const maneMat = createHideMaterial(THREE, "#1E1916", { seed: 803, variation: 12, grainCount: 1600 });
    const blazeMat = createKeratinMaterial(THREE, "#EFECE4", 0.85);
    const hoof = createKeratinMaterial(THREE, "#181513", 0.48);

    return buildQuadruped(THREE, {
        hipY: 1.24,
        chestR: [0.42, 0.46, 0.50], chestPos: [0.06, -0.52],
        barrelR: [0.40, 0.42, 0.62], barrelPos: [0.0, 0.0],
        rumpR: [0.43, 0.46, 0.50], rumpPos: [0.08, 0.54],
        bodyMat: bay,
        neckBase: [0.16, -0.78],
        neckPts: [[0, 0, 0], [0, 0.44, -0.30], [0, 0.88, -0.46]],
        neckRadiusFn: (t) => 0.29 * (1 - 0.34 * t),
        extraNeck: (T, np) => {
            // Proud arched dark crest mane
            const mane = makeTube(T, [[0, 0.12, 0.14], [0, 0.56, -0.14], [0, 0.96, -0.36]], (t) => 0.085 + 0.025 * Math.sin(t * Math.PI), maneMat, 10, 6);
            np.add(mane);
        },
        skullR: [0.17, 0.18, 0.23],
        muzzleLen: 0.38, muzzleR0: 0.135, muzzleR1: 0.095, muzzleDrop: -0.10,
        noseMat: stockings,
        earPos: [0.11, 0.18, 0.02], earR: [0.04, 0.14, 0.055], earOffset: [0.03, 0.09, 0.0], earRot: [0.12, 0.15, -0.18],
        extraHead: (T, hp) => {
            const blaze = makeEllipsoid(T, 0.042, 0.05, 0.20, blazeMat, 6, 5);
            blaze.position.set(0, 0.06, -0.32);
            blaze.rotation.x = -0.24;
            hp.add(blaze);
            const forelock = makeEllipsoid(T, 0.07, 0.11, 0.08, maneMat, 6, 5);
            forelock.position.set(0, 0.18, -0.06);
            hp.add(forelock);
        },
        tailBase: [0.22, 0.96],
        buildTail: (T, tp) => {
            const tail = makeTube(T, [[0, 0, 0], [0, -0.22, 0.24], [0, -0.68, 0.28], [0, -1.04, 0.22]], (t) => 0.095 * (1 - 0.35 * t) + 0.02, maneMat, 12, 8);
            tp.add(tail);
        },
        frontLeg: { x: 0.24, y: 1.00, z: -0.60, upperLen: 0.52, lowerLen: 0.48, upperR: 0.12, lowerR: 0.070, upperMat: bay, lowerMat: stockings, hoofMat: hoof },
        rearLeg: { x: 0.25, y: 1.04, z: 0.60, upperLen: 0.55, lowerLen: 0.49, upperR: 0.15, lowerR: 0.072, upperMat: bay, lowerMat: stockings, hoofMat: hoof },
        grazeNeckRotX: -1.85, grazeHeadRotX: 0.75, fallSideY: 0.40
    });
}

function buildCamel(THREE) {
    const sand = createHideMaterial(THREE, "#CEAA74", { seed: 901, streakColor: "#A98450", variation: 20 });
    const dark = createHideMaterial(THREE, "#8B693F", { seed: 902, variation: 14 });
    const pad = createKeratinMaterial(THREE, "#4B3B2B", 0.72);

    return buildQuadruped(THREE, {
        hipY: 1.38,
        chestR: [0.40, 0.44, 0.46], chestPos: [0.0, -0.46],
        barrelR: [0.42, 0.44, 0.56], barrelPos: [0.0, 0.0],
        rumpR: [0.38, 0.40, 0.42], rumpPos: [-0.02, 0.46],
        bodyMat: sand,
        extraBody: (T, bp) => {
            // Iconic single dromedary hump
            const hump = makeEllipsoid(T, 0.34, 0.58, 0.44, sand, 14, 10);
            hump.position.set(0, 0.56, 0.0);
            bp.add(hump);
            const crest = makeEllipsoid(T, 0.18, 0.18, 0.24, dark, 10, 8);
            crest.position.set(0, 1.02, -0.02);
            bp.add(crest);
        },
        neckBase: [-0.08, -0.78],
        neckPts: [[0, 0, 0], [0, -0.14, -0.34], [0, 0.34, -0.58], [0, 0.96, -0.66], [0, 1.18, -0.74]],
        neckRadiusFn: (t) => 0.24 * (1 - 0.36 * t),
        skullR: [0.16, 0.16, 0.22],
        muzzleLen: 0.34, muzzleR0: 0.125, muzzleR1: 0.095, muzzleDrop: -0.04,
        noseMat: dark,
        earPos: [0.14, 0.11, 0.06], earR: [0.05, 0.075, 0.05], earOffset: [0.04, 0.03, 0.0], earRot: [0.0, 0.2, -0.4],
        tailBase: [0.02, 0.84],
        buildTail: (T, tp) => {
            const stem = makeTube(T, [[0, 0, 0], [0, -0.34, 0.08], [0, -0.62, 0.05]], () => 0.038, sand, 8, 5);
            tp.add(stem);
            const tuft = makeEllipsoid(T, 0.08, 0.14, 0.08, dark, 8, 6);
            tuft.position.set(0, -0.66, 0.05);
            tp.add(tuft);
        },
        frontLeg: { x: 0.24, y: 1.16, z: -0.52, upperLen: 0.60, lowerLen: 0.56, upperR: 0.105, lowerR: 0.064, upperMat: sand, lowerMat: sand, hoofMat: pad, paw: true },
        rearLeg: { x: 0.25, y: 1.18, z: 0.50, upperLen: 0.62, lowerLen: 0.56, upperR: 0.125, lowerR: 0.064, upperMat: sand, lowerMat: sand, hoofMat: pad, paw: true },
        grazeNeckRotX: -1.72, grazeHeadRotX: 0.72, fallSideY: 0.42
    });
}

function buildDog(THREE) {
    const coat = createHideMaterial(THREE, "#C79659", {
        seed: 1001, streakColor: "#9B6D38", variation: 16,
        patches: { color: "#312922", items: [[0.5, 0.45, 0.34, 0.28, 0]] }
    });
    const chestMat = createHideMaterial(THREE, "#E2C89E", { seed: 1002, variation: 10 });
    const dark = createHideMaterial(THREE, "#2A231E", { seed: 1003, variation: 10 });
    const nose = createKeratinMaterial(THREE, "#181513", 0.3);

    return buildQuadruped(THREE, {
        hipY: 0.72,
        chestR: [0.27, 0.31, 0.34], chestPos: [0.02, -0.34],
        barrelR: [0.23, 0.25, 0.38], barrelPos: [0.02, 0.02],
        rumpR: [0.25, 0.27, 0.32], rumpPos: [0.0, 0.34],
        bodyMat: coat, bellyMat: chestMat,
        neckBase: [0.10, -0.52],
        neckPts: [[0, 0, 0], [0, 0.24, -0.18], [0, 0.42, -0.26]],
        neckRadiusFn: (t) => 0.19 * (1 - 0.25 * t),
        skullR: [0.16, 0.15, 0.19], headMat: coat,
        muzzleLen: 0.25, muzzleR0: 0.10, muzzleR1: 0.068, muzzleDrop: -0.04,
        muzzleMat: dark, noseMat: nose,
        earPos: [0.12, 0.13, 0.02], earR: [0.045, 0.13, 0.055], earOffset: [0.03, 0.09, -0.01], earRot: [0.12, 0.18, -0.16],
        earMat: dark,
        tailBase: [0.10, 0.62],
        buildTail: (T, tp) => {
            const tail = makeTube(T, [[0, 0, 0], [0, 0.14, 0.22], [0, 0.36, 0.32], [0, 0.48, 0.24]], (t) => 0.072 * (1 - 0.45 * t), dark, 10, 6);
            tp.add(tail);
        },
        frontLeg: { x: 0.17, y: 0.56, z: -0.40, upperLen: 0.29, lowerLen: 0.27, upperR: 0.078, lowerR: 0.052, upperMat: coat, lowerMat: chestMat, hoofMat: dark, paw: true },
        rearLeg: { x: 0.18, y: 0.58, z: 0.38, upperLen: 0.30, lowerLen: 0.28, upperR: 0.098, lowerR: 0.054, upperMat: coat, lowerMat: chestMat, hoofMat: dark, paw: true },
        grazeNeckRotX: -1.42, grazeHeadRotX: 0.54, fallSideY: 0.26
    });
}

function buildHen(THREE) {
    const feathers = createFeatherMaterial(THREE, "#C58D56", "#EFE4CC", 1101);
    const wingMat = createFeatherMaterial(THREE, "#A86C3D", "#E2C398", 1102);
    const combMat = createKeratinMaterial(THREE, "#C92D26", 0.52);
    const beakMat = createKeratinMaterial(THREE, "#E3A638", 0.48);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.66, 0);
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.36, 0.32, 0.44, feathers, 14, 10);
    torso.rotation.x = 0.18;
    bodyPivot.add(torso);

    const breast = makeEllipsoid(THREE, 0.30, 0.27, 0.24, feathers, 12, 8);
    breast.position.set(0, -0.02, -0.32);
    bodyPivot.add(breast);

    const wings = [];
    for (const side of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.28, 0.06, -0.02);
        const wing = makeEllipsoid(THREE, 0.10, 0.22, 0.32, wingMat, 10, 8);
        wing.position.set(side * 0.06, -0.04, 0.04);
        wing.rotation.set(0.18, 0, side * -0.16);
        wingPivot.add(wing);
        bodyPivot.add(wingPivot);
        wings.push(wingPivot);
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.16, 0.38);
    for (let i = -2; i <= 2; i++) {
        const plume = makeEllipsoid(THREE, 0.055, 0.22, 0.09, wingMat, 8, 6);
        plume.position.set(i * 0.055, 0.16 - Math.abs(i) * 0.02, 0.08 + Math.abs(i) * 0.015);
        plume.rotation.set(0.45, i * 0.12, i * -0.14);
        tailPivot.add(plume);
    }
    bodyPivot.add(tailPivot);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.16, -0.32);
    bodyPivot.add(neckPivot);

    const neck = makeTube(THREE, [[0, 0, 0], [0, 0.24, -0.10], [0, 0.42, -0.14]], (t) => 0.16 * (1 - 0.25 * t), feathers, 8, 8);
    neckPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.44, -0.14);
    neckPivot.add(headPivot);

    const head = makeEllipsoid(THREE, 0.14, 0.135, 0.155, feathers, 10, 8);
    headPivot.add(head);
    addEyes(THREE, headPivot, 0.115, 0.03, -0.08, 0.028);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.15, 7), beakMat);
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, -0.01, -0.20);
    headPivot.add(beak);

    // 3-lobed red serrated comb + hanging wattle
    for (const [z, h, r] of [[-0.06, 0.14, 0.048], [0.01, 0.16, 0.052], [0.08, 0.13, 0.044]]) {
        const lobe = makeEllipsoid(THREE, 0.032, r * 1.45, r, combMat, 6, 5);
        lobe.position.set(0, h, z);
        headPivot.add(lobe);
    }
    const wattle = makeEllipsoid(THREE, 0.04, 0.075, 0.045, combMat, 6, 5);
    wattle.position.set(0, -0.10, -0.13);
    headPivot.add(wattle);

    // 2 articulated amber chicken legs
    const legs = [];
    for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.16, 0.44, 0.02);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.036, 0.18, 7), feathers);
        drum.position.set(0, -0.08, 0);
        hip.add(drum);
        const knee = new THREE.Group();
        knee.position.set(0, -0.16, 0);
        hip.add(knee);
        const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.28, 6), beakMat);
        shank.position.set(0, -0.14, 0);
        knee.add(shank);
        for (const angle of [-0.42, 0, 0.42]) {
            const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.11, 3, 5), beakMat);
            toe.rotation.set(Math.PI / 2, 0, angle);
            toe.position.set(Math.sin(angle) * 0.06, -0.27, -0.07 * Math.cos(angle));
            knee.add(toe);
        }
        root.add(hip);
        legs.push({ hip, knee });
    }

    return {
        kind: "hen",
        root,
        bodyPivot,
        neckPivot,
        headPivot,
        tailPivot,
        wings,
        legs,
        restHipY: 0.66,
        fallSideY: 0.24
    };
}

function buildKangaroo(THREE) {
    const ochre = createHideMaterial(THREE, "#B8663B", { seed: 1201, streakColor: "#8F4A28", variation: 18 });
    const pale = createHideMaterial(THREE, "#E6D2B2", { seed: 1202, variation: 12 });
    const dark = createKeratinMaterial(THREE, "#3E261A", 0.62);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 1.08, 0);
    root.add(bodyPivot);

    // Inclined pear-shaped marsupial torso
    const hipsBody = makeEllipsoid(THREE, 0.40, 0.44, 0.44, ochre, 14, 10);
    hipsBody.position.set(0, 0.02, 0.14);
    bodyPivot.add(hipsBody);

    const chest = makeEllipsoid(THREE, 0.29, 0.48, 0.30, ochre, 12, 10);
    chest.position.set(0, 0.46, -0.14);
    chest.rotation.x = 0.36;
    bodyPivot.add(chest);

    const belly = makeEllipsoid(THREE, 0.26, 0.48, 0.20, pale, 10, 8);
    belly.position.set(0, 0.30, -0.22);
    belly.rotation.x = 0.34;
    bodyPivot.add(belly);

    // Long thick muscular counterbalance tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.12, 0.42);
    const tail = makeTube(THREE, [
        [0, 0, 0], [0, -0.28, 0.46], [0, -0.58, 0.94], [0, -0.68, 1.24]
    ], (t) => 0.20 * (1 - 0.72 * t) + 0.025, ochre, 14, 8);
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    // Short forepaws
    const arms = [];
    for (const side of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(side * 0.24, 0.54, -0.24);
        const upper = makeTube(THREE, [[0, 0, 0], [0, -0.22, -0.16], [0, -0.28, -0.34]], (t) => 0.072 * (1 - 0.32 * t), ochre, 6, 6);
        arm.add(upper);
        const paw = makeEllipsoid(THREE, 0.055, 0.048, 0.07, dark, 6, 5);
        paw.position.set(0, -0.29, -0.36);
        arm.add(paw);
        bodyPivot.add(arm);
        arms.push(arm);
    }

    // Neck + head + tall oval ears
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.80, -0.28);
    bodyPivot.add(neckPivot);

    const neck = makeTube(THREE, [[0, 0, 0], [0, 0.26, -0.14], [0, 0.48, -0.20]], (t) => 0.16 * (1 - 0.28 * t), ochre, 8, 8);
    neckPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.50, -0.20);
    neckPivot.add(headPivot);

    const skull = makeEllipsoid(THREE, 0.14, 0.14, 0.19, ochre, 10, 8);
    headPivot.add(skull);
    const muzzle = makeTube(THREE, [[0, -0.02, -0.10], [0, -0.06, -0.34]], (t) => 0.095 * (1 - 0.38 * t), pale, 6, 8);
    headPivot.add(muzzle);
    const nose = makeEllipsoid(THREE, 0.052, 0.042, 0.045, dark, 6, 5);
    nose.position.set(0, -0.06, -0.36);
    headPivot.add(nose);
    addEyes(THREE, headPivot, 0.115, 0.05, -0.10, 0.032);

    const ears = [];
    for (const side of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(side * 0.08, 0.11, 0.04);
        const ear = makeEllipsoid(THREE, 0.048, 0.18, 0.072, ochre, 8, 6);
        ear.position.set(side * 0.04, 0.14, 0.02);
        ear.rotation.set(0.18, side * 0.2, side * -0.24);
        earPivot.add(ear);
        headPivot.add(earPivot);
        ears.push(earPivot);
    }

    // Powerful hind legs with long flat feet on y = 0
    const legs = [];
    for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.34, 0.96, 0.18);
        const thigh = makeEllipsoid(THREE, 0.16, 0.34, 0.28, ochre, 10, 8);
        thigh.position.set(0, -0.18, -0.06);
        thigh.rotation.x = 0.28;
        hip.add(thigh);
        const knee = new THREE.Group();
        knee.position.set(0, -0.44, -0.14);
        hip.add(knee);
        const shin = makeTube(THREE, [[0, 0, 0], [0, -0.44, 0.20]], (t) => 0.082 * (1 - 0.32 * t), pale, 6, 6);
        knee.add(shin);
        const foot = makeEllipsoid(THREE, 0.075, 0.055, 0.30, dark, 8, 6);
        foot.position.set(0, -0.46, -0.06);
        knee.add(foot);
        root.add(hip);
        legs.push({ hip, knee });
    }

    return {
        kind: "kangaroo",
        root,
        bodyPivot,
        neckPivot,
        headPivot,
        tailPivot,
        ears,
        arms,
        legs,
        restHipY: 1.08,
        fallSideY: 0.36
    };
}

export function buildAnimal(THREE, species) {
    switch (species) {
    case "deer": return buildDeer(THREE);
    case "gazelle": return buildGazelle(THREE);
    case "reindeer": return buildReindeer(THREE);
    case "kangaroo": return buildKangaroo(THREE);
    case "sheep": return buildSheep(THREE);
    case "pig": return buildPig(THREE);
    case "hen": return buildHen(THREE);
    case "goat": return buildGoat(THREE);
    case "cow": return buildCow(THREE);
    case "horse": return buildHorse(THREE);
    case "camel": return buildCamel(THREE);
    case "dog": return buildDog(THREE);
    default: throw new Error(`Unknown animal species: ${species}`);
    }
}

// ---------------------------------------------------------------------------
// Pose & Gait Animation
// ---------------------------------------------------------------------------

function resetRig(rig) {
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    rig.bodyPivot.position.y = rig.restHipY;
    rig.bodyPivot.rotation.set(0, 0, 0);
    rig.neckPivot.rotation.set(rig.restNeckRotX ?? 0, 0, 0);
    rig.headPivot.rotation.set(rig.restHeadRotX ?? 0, 0, 0);
    rig.tailPivot.rotation.set(0, 0, 0);
    if (rig.ears) for (const e of rig.ears) e.rotation.set(0, 0, 0);
    if (rig.wings) for (const w of rig.wings) w.rotation.set(0, 0, 0);
    if (rig.arms) for (const a of rig.arms) a.rotation.set(0, 0, 0);
    for (const leg of rig.legs) {
        leg.hip.rotation.set(0, 0, 0);
        leg.knee.rotation.set(0, 0, 0);
    }
}

export function applyAnimalPose(rig, species, anim, frameIdx, totalFrames) {
    resetRig(rig);
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const angle = t * Math.PI * 2;

    if (rig.kind === "hen") {
        if (anim === "graze") {
            const peck = frameIdx === 1 || frameIdx === 3;
            rig.bodyPivot.rotation.x = peck ? -0.56 : -0.14;
            rig.neckPivot.rotation.x = peck ? -0.90 : -0.10;
            rig.headPivot.rotation.x = peck ? -0.25 : 0.10;
            rig.tailPivot.rotation.x = peck ? 0.25 : -0.05;
        } else if (anim === "idle") {
            rig.bodyPivot.position.y = rig.restHipY + Math.sin(angle) * 0.015;
            rig.headPivot.rotation.y = frameIdx === 0 ? -0.22 : 0.22;
        } else if (anim === "walk" || anim === "run") {
            const amp = anim === "run" ? 0.58 : 0.34;
            const s0 = Math.sin(angle);
            const s1 = -s0;
            rig.legs[0].hip.rotation.x = s0 * amp;
            rig.legs[0].knee.rotation.x = -Math.max(0, s0) * amp * 0.9;
            rig.legs[1].hip.rotation.x = s1 * amp;
            rig.legs[1].knee.rotation.x = -Math.max(0, s1) * amp * 0.9;
            rig.bodyPivot.position.y = rig.restHipY + Math.abs(Math.cos(angle)) * (anim === "run" ? 0.09 : 0.04);
            rig.headPivot.rotation.x = Math.sin(angle * 2) * (anim === "run" ? 0.14 : 0.10);
            rig.bodyPivot.rotation.x = anim === "run" ? -0.24 : -0.05;
            if (anim === "run") {
                rig.wings[0].rotation.z = -0.35 - Math.abs(s0) * 0.45;
                rig.wings[1].rotation.z = 0.35 + Math.abs(s0) * 0.45;
            }
        } else if (anim === "death") {
            const k = (frameIdx + 1) / totalFrames;
            rig.root.rotation.z = k * (Math.PI / 2);
            rig.root.position.set(k * rig.restHipY * 0.85, k * rig.fallSideY, 0);
            rig.wings[0].rotation.z = -0.2 * k;
            rig.wings[1].rotation.z = 0.2 * k;
        }
        return;
    }

    if (rig.kind === "kangaroo") {
        if (anim === "graze") {
            const dip = 0.85 + 0.12 * Math.sin(angle);
            rig.bodyPivot.rotation.x = -0.58 * dip;
            rig.bodyPivot.position.y = rig.restHipY - 0.18;
            rig.neckPivot.rotation.x = -0.48 * dip;
            rig.headPivot.rotation.x = 0.20;
            rig.tailPivot.rotation.x = 0.32;
            rig.arms[0].rotation.x = -0.45;
            rig.arms[1].rotation.x = -0.45;
        } else if (anim === "idle") {
            rig.bodyPivot.position.y = rig.restHipY + Math.sin(angle) * 0.025;
            rig.ears[0].rotation.x = frameIdx === 0 ? 0.08 : -0.10;
            rig.ears[1].rotation.x = frameIdx === 0 ? -0.10 : 0.08;
        } else if (anim === "walk") {
            // Low short pentapedal hop forward
            const lift = Math.max(0, Math.sin(angle));
            rig.bodyPivot.position.y = rig.restHipY + lift * 0.22;
            rig.bodyPivot.rotation.x = -0.22 - Math.cos(angle) * 0.14;
            rig.legs[0].hip.rotation.x = Math.sin(angle) * 0.36;
            rig.legs[1].hip.rotation.x = Math.sin(angle) * 0.36;
            rig.legs[0].knee.rotation.x = -lift * 0.32;
            rig.legs[1].knee.rotation.x = -lift * 0.32;
            rig.tailPivot.rotation.x = -0.10 + Math.cos(angle) * 0.14;
        } else if (anim === "run") {
            // Full bounding marsupial hop arc
            const lift = Math.max(0, Math.sin(angle));
            rig.bodyPivot.position.y = rig.restHipY + lift * 0.52;
            rig.bodyPivot.rotation.x = -0.34 - Math.cos(angle) * 0.24;
            rig.legs[0].hip.rotation.x = 0.45 - Math.cos(angle) * 0.55;
            rig.legs[1].hip.rotation.x = 0.45 - Math.cos(angle) * 0.55;
            rig.legs[0].knee.rotation.x = -lift * 0.58;
            rig.legs[1].knee.rotation.x = -lift * 0.58;
            rig.tailPivot.rotation.x = -0.25 - lift * 0.18;
            rig.arms[0].rotation.x = 0.25;
            rig.arms[1].rotation.x = 0.25;
        } else if (anim === "death") {
            const k = (frameIdx + 1) / totalFrames;
            rig.root.rotation.z = k * (Math.PI / 2);
            rig.root.position.set(k * rig.restHipY * 0.90, k * rig.fallSideY, 0);
            rig.tailPivot.rotation.x = 0.25 * k;
        }
        return;
    }

    // Standard quadruped animations
    if (anim === "graze") {
        const chew = Math.sin(angle);
        rig.neckPivot.rotation.x = rig.grazeNeckRotX - chew * 0.08;
        rig.headPivot.rotation.x = rig.grazeHeadRotX + chew * 0.10;
        rig.headPivot.rotation.y = Math.cos(angle) * 0.14;
        rig.tailPivot.rotation.z = Math.sin(angle * 2) * 0.18;
        rig.ears[0].rotation.z = frameIdx === 1 ? -0.18 : 0;
        rig.ears[1].rotation.z = frameIdx === 3 ? 0.18 : 0;
    } else if (anim === "idle") {
        rig.bodyPivot.position.y = rig.restHipY + (frameIdx === 1 ? 0.022 : 0);
        rig.headPivot.rotation.y = frameIdx === 0 ? -0.14 : 0.12;
        rig.tailPivot.rotation.z = frameIdx === 0 ? -0.16 : 0.16;
        rig.ears[0].rotation.x = frameIdx === 1 ? -0.14 : 0;
    } else if (anim === "walk") {
        // 4-beat lateral quadruped walk: FL, FR, RL, RR
        const phases = [0, 0.5, 0.25, 0.75];
        const amp = species === "camel" ? 0.24 : species === "pig" ? 0.28 : 0.34;
        for (let i = 0; i < 4; i++) {
            const p = (t + phases[i]) * Math.PI * 2;
            const swing = Math.sin(p);
            const lift = Math.max(0, Math.cos(p));
            rig.legs[i].hip.rotation.x = swing * amp;
            // Flex knee/hock backward (-X) on swing lift so hooves clear y = 0
            rig.legs[i].knee.rotation.x = -lift * (i < 2 ? amp * 1.15 : amp * 0.90);
        }
        rig.bodyPivot.position.y = rig.restHipY + Math.sin(angle * 2) * 0.025;
        rig.neckPivot.rotation.x = -Math.sin(angle * 2) * 0.05;
        rig.tailPivot.rotation.z = Math.sin(angle) * 0.22;
    } else if (anim === "run") {
        // Rotary gallop / bound
        const frontPhase = angle;
        const rearPhase = angle + Math.PI * 0.85;
        const amp = species === "pig" ? 0.42 : 0.54;
        for (let i = 0; i < 2; i++) {
            const p = frontPhase + i * 0.45;
            rig.legs[i].hip.rotation.x = Math.sin(p) * amp;
            rig.legs[i].knee.rotation.x = -Math.max(0, Math.cos(p)) * amp * 1.1;
        }
        for (let i = 2; i < 4; i++) {
            const p = rearPhase + (i - 2) * 0.45;
            rig.legs[i].hip.rotation.x = Math.sin(p) * amp;
            rig.legs[i].knee.rotation.x = -Math.max(0, Math.cos(p)) * amp * 0.95;
        }
        rig.bodyPivot.position.y = rig.restHipY + Math.max(0, Math.sin(angle)) * 0.14;
        rig.bodyPivot.rotation.x = -Math.cos(angle) * 0.11;
        rig.neckPivot.rotation.x = -0.24 - Math.cos(angle) * 0.10;
        rig.headPivot.rotation.x = 0.18;
        rig.tailPivot.rotation.x = -0.48 - Math.sin(angle) * 0.15;
    } else if (anim === "death") {
        // Non-graphic buckle and settle onto side, centered in frame
        const k = (frameIdx + 1) / totalFrames;
        if (frameIdx === 0) {
            for (const leg of rig.legs) {
                leg.hip.rotation.x = 0.25;
                leg.knee.rotation.x = -0.55;
            }
            rig.bodyPivot.position.y = rig.restHipY - 0.14;
            rig.neckPivot.rotation.x = -0.35;
        } else {
            const s = (k - 0.25) / 0.75;
            rig.root.rotation.z = s * (Math.PI / 2);
            rig.root.position.set(s * rig.restHipY * 0.90, s * rig.fallSideY, s * (rig.fallCenterZ ?? 0));
            rig.neckPivot.rotation.x = -0.25 * (1 - s * 0.6);
            for (const leg of rig.legs) {
                leg.hip.rotation.x = -0.18 * (1 - s);
                leg.knee.rotation.x = -0.35 * s;
            }
        }
    }
}
