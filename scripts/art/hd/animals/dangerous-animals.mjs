/**
 * GV25 — 3D HD PBR dangerous-animal catalog, procedural organic materials,
 * articulated rigs, and pose/gait animator (36 sprites under `art/shared/n-beast-*`).
 *
 * Facing convention matches render-animals.mjs:
 *   North = -Z, Up = +Y, East = +X, feet/belly grounded on y = 0.
 * Zero team colour, zero blood, zero real-world emblems.
 * Pure ESM (no DOM imports at module evaluation time).
 */

export const BEAST_DENSITY = 2;
export const BEAST_DISPLAY_SCALE = 0.5;
export const BEAST_PIXELS_PER_METER = 17.6;

export const CREATURE_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    run: Object.freeze({ frames: 4, fps: 13, loop: true }),
    creep: Object.freeze({ frames: 3, fps: 5, loop: true }),
    eat: Object.freeze({ frames: 2, fps: 2.4, loop: true }),
    sleep: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    threaten: Object.freeze({ frames: 3, fps: 5, loop: true }),
    attack: Object.freeze({ frames: 3, fps: 10, loop: false }),
    flee: Object.freeze({ frames: 3, fps: 15, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 8, loop: false })
});

export const AQUATIC_CREATURE_ANIMS = Object.freeze({
    ...CREATURE_ANIMS,
    water: Object.freeze({ frames: 2, fps: 1.8, loop: true })
});

const DEN_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    occupied: Object.freeze({ frames: 2, fps: 1.4, loop: true })
});

const TRACK_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    paw: Object.freeze({ frames: 2, fps: 1, loop: true }),
    bear: Object.freeze({ frames: 2, fps: 1, loop: true }),
    reptile: Object.freeze({ frames: 2, fps: 1, loop: true }),
    hoof: Object.freeze({ frames: 2, fps: 1, loop: true })
});

const BONE_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    ribcage: Object.freeze({ frames: 1, fps: 1, loop: true }),
    skull: Object.freeze({ frames: 1, fps: 1, loop: true }),
    scattered: Object.freeze({ frames: 1, fps: 1, loop: true })
});

function spec(id, size, region, { anchor = [0.5, 0.64], facings = 16, aquatic = false, anims = null, castShadow = true, contourWidth = 2, kind = "creature" } = {}) {
    return Object.freeze({
        id,
        region,
        kind,
        aquatic,
        castShadow,
        contourWidth,
        team: false,
        size: Object.freeze(size),
        anchor: Object.freeze(anchor),
        facings,
        animations: anims || (aquatic ? AQUATIC_CREATURE_ANIMS : CREATURE_ANIMS)
    });
}

/** Ordered per docs/gameplay/dangerous-animals.md: Markus's six first, then regions, young, and signs. */
export const DANGEROUS_ANIMAL_SPECS = Object.freeze([
    // Headline species named by Markus
    spec("n-beast-wolf", [80, 80], "temperate"),
    spec("n-beast-white-wolf", [80, 80], "winter"),
    spec("n-beast-alligator", [104, 104], "wetland", { anchor: [0.5, 0.60], aquatic: true }),
    spec("n-beast-crocodile", [108, 108], "desert", { anchor: [0.5, 0.60], aquatic: true }),
    spec("n-beast-black-panther", [84, 84], "wetland"),
    spec("n-beast-brown-bear", [96, 96], "temperate"),
    spec("n-beast-polar-bear", [100, 100], "winter", { aquatic: true }),
    // Remaining regional species
    spec("n-beast-wild-boar", [76, 76], "temperate"),
    spec("n-beast-lynx", [72, 72], "temperate"),
    spec("n-beast-adder", [64, 64], "temperate", { anchor: [0.5, 0.56] }),
    spec("n-beast-hyena", [76, 76], "desert"),
    spec("n-beast-leopard", [84, 84], "desert"),
    spec("n-beast-cobra", [64, 64], "desert", { anchor: [0.5, 0.58] }),
    spec("n-beast-scorpion", [48, 48], "desert", { anchor: [0.5, 0.56] }),
    spec("n-beast-wolverine", [72, 72], "winter"),
    spec("n-beast-walrus", [104, 104], "winter", { anchor: [0.5, 0.60], aquatic: true }),
    spec("n-beast-hippo", [108, 108], "wetland", { anchor: [0.5, 0.60], aquatic: true }),
    spec("n-beast-tiger", [88, 88], "wetland"),
    spec("n-beast-elephant", [168, 168], "wetland", { anchor: [0.5, 0.62] }),
    spec("n-beast-giant-snake", [116, 116], "wetland", { anchor: [0.5, 0.52], aquatic: true }),
    spec("n-beast-mosquito-swarm", [56, 56], "wetland", { anchor: [0.5, 0.58], facings: 8, castShadow: false, contourWidth: 0 }),
    spec("n-beast-cougar", [84, 84], "mountain"),
    spec("n-beast-snow-leopard", [84, 84], "mountain"),
    spec("n-beast-eagle", [84, 84], "mountain"),
    spec("n-beast-dingo", [72, 72], "australia"),
    spec("n-beast-brown-snake", [64, 64], "australia", { anchor: [0.5, 0.56] }),
    spec("n-beast-cassowary", [76, 76], "australia"),
    // Young ones
    spec("n-beast-wolf-pup", [56, 56], "temperate"),
    spec("n-beast-bear-cub", [60, 60], "temperate"),
    spec("n-beast-polar-bear-cub", [60, 60], "winter"),
    spec("n-beast-hippo-calf", [72, 72], "wetland", { anchor: [0.5, 0.60], aquatic: true }),
    spec("n-beast-boar-piglet", [52, 52], "temperate"),
    // Dens, tracks and bones (zero blood)
    spec("n-beast-den-cave", [112, 112], "all", { anchor: [0.5, 0.58], facings: 4, anims: DEN_ANIMS, kind: "sign" }),
    spec("n-beast-den-burrow", [88, 88], "all", { anchor: [0.5, 0.58], facings: 4, anims: DEN_ANIMS, kind: "sign" }),
    spec("n-beast-tracks", [64, 64], "all", { anchor: [0.5, 0.50], facings: 8, anims: TRACK_ANIMS, castShadow: false, contourWidth: 0, kind: "sign" }),
    spec("n-beast-bones", [72, 72], "all", { anchor: [0.5, 0.56], facings: 4, anims: BONE_ANIMS, kind: "sign" })
]);

const SPEC_BY_ID = new Map(DANGEROUS_ANIMAL_SPECS.map((s) => [s.id, s]));

export function spriteJsonForBeast(id) {
    const s = SPEC_BY_ID.get(id);
    if (!s) throw new Error(`Unknown dangerous animal sprite id: ${id}`);
    return {
        size: [...s.size],
        anchor: [...s.anchor],
        facings: s.facings,
        team: false,
        density: BEAST_DENSITY,
        displayScale: BEAST_DISPLAY_SCALE,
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

function finishMaterial(THREE, colorCanvas, bumpCanvas, { roughness = 0.88, bumpScale = 0.035, metalness = 0.0 } = {}) {
    const map = new THREE.CanvasTexture(colorCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, metalness });
}

function createHideMat(THREE, baseHex, {
    seed = 1,
    streakColor = null,
    stripes = null,
    rosettes = null,
    spots = null,
    roughness = 0.88,
    bumpScale = 0.035,
    grainCount = 1200,
    variation = 18
} = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    cctx.fillStyle = `rgb(${br},${bg},${bb})`;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 80; i++) {
        const d = (rng() - 0.5) * variation * 1.4;
        cctx.fillStyle = `rgba(${clampByte(br + d)},${clampByte(bg + d)},${clampByte(bb + d)},0.24)`;
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 12 + rng() * 30, 8 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
    }

    if (stripes) {
        cctx.fillStyle = stripes.color;
        for (let i = 0; i < stripes.count; i++) {
            const y = ((i + 0.5) / stripes.count) * size + (rng() - 0.5) * 6;
            cctx.beginPath();
            cctx.ellipse(size * 0.5 + (rng() - 0.5) * 40, y, size * (stripes.len ?? 0.52), stripes.width ?? 6.5, (rng() - 0.5) * 0.18, 0, Math.PI * 2);
            cctx.fill();
        }
    }

    if (rosettes) {
        const ringCol = rosettes.color;
        const innerCol = rosettes.inner || baseHex;
        for (let i = 0; i < rosettes.count; i++) {
            const x = rng() * size;
            const y = rng() * size;
            const r = (rosettes.radius ?? 8) + rng() * 5;
            cctx.fillStyle = ringCol;
            cctx.beginPath();
            cctx.ellipse(x, y, r, r * (0.72 + rng() * 0.4), rng() * Math.PI, 0, Math.PI * 2);
            cctx.fill();
            cctx.fillStyle = innerCol;
            cctx.beginPath();
            cctx.ellipse(x, y, r * 0.52, r * 0.42, rng() * Math.PI, 0, Math.PI * 2);
            cctx.fill();
        }
    }

    if (spots) {
        cctx.fillStyle = spots.color;
        for (let i = 0; i < spots.count; i++) {
            const r = (spots.radius ?? 5) + rng() * 5;
            cctx.beginPath();
            cctx.ellipse(rng() * size, rng() * size, r, r * (0.7 + rng() * 0.4), rng() * Math.PI, 0, Math.PI * 2);
            cctx.fill();
        }
    }

    const [sr, sg, sb] = streakColor ? hexToRgb(streakColor) : [br, bg, bb];
    for (let i = 0; i < grainCount; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 4 + rng() * 10;
        const d = (rng() - 0.5) * variation * 1.6;
        cctx.strokeStyle = `rgba(${clampByte(sr + d)},${clampByte(sg + d)},${clampByte(sb + d)},0.30)`;
        cctx.lineWidth = 0.8 + rng() * 1.0;
        cctx.beginPath();
        cctx.moveTo(x, y);
        cctx.lineTo(x + (rng() - 0.5) * 2.5, y + len);
        cctx.stroke();

        const bv = clampByte(128 + d * 2.2);
        bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.34)`;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x, y + len);
        bctx.stroke();
    }
    return finishMaterial(THREE, color, bump, { roughness, bumpScale });
}

function createScaleMat(THREE, baseHex, bandHex, { seed = 9, roughness = 0.68, bumpScale = 0.055, scaleSize = 14 } = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    const [ar, ag, ab] = hexToRgb(bandHex);
    cctx.fillStyle = baseHex;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(100,100,100)";
    bctx.fillRect(0, 0, size, size);

    for (let row = 0; row * scaleSize < size + scaleSize; row++) {
        const y = row * scaleSize;
        const band = row % 4 === 1;
        for (let col = 0; col * scaleSize < size + scaleSize; col++) {
            const x = col * scaleSize + (row % 2) * (scaleSize * 0.5);
            const d = (rng() - 0.5) * 22;
            const [r, g, b] = band ? [ar, ag, ab] : [br, bg, bb];
            cctx.fillStyle = `rgb(${clampByte(r + d)},${clampByte(g + d)},${clampByte(b + d)})`;
            cctx.beginPath();
            cctx.ellipse(x, y, scaleSize * 0.48, scaleSize * 0.42, 0, 0, Math.PI * 2);
            cctx.fill();
            bctx.fillStyle = `rgb(${clampByte(178 + d)},${clampByte(178 + d)},${clampByte(178 + d)})`;
            bctx.beginPath();
            bctx.ellipse(x, y, scaleSize * 0.42, scaleSize * 0.36, 0, 0, Math.PI * 2);
            bctx.fill();
        }
    }
    return finishMaterial(THREE, color, bump, { roughness, bumpScale });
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
            const [r, g, b] = rng() > 0.62 ? [ar, ag, ab] : [br, bg, bb];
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
    return finishMaterial(THREE, color, bump, { roughness: 0.85, bumpScale: 0.05 });
}

function createRockMat(THREE, baseHex, seed = 31) {
    return createHideMat(THREE, baseHex, { seed, roughness: 0.96, bumpScale: 0.075, grainCount: 500, variation: 32 });
}

function createSolidMat(THREE, hex, roughness = 0.62, metalness = 0.04) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
}

function createWaterRippleMat(THREE, tintHex = "#D8EFF5") {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    const [r, g, b] = hexToRgb(tintHex);
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(${r},${g},${b},0.75)`;
    ctx.lineWidth = 6;
    for (const [rx, ry, a0, a1] of [
        [62, 86, 0.25, 1.75],
        [66, 90, 2.25, 3.65],
        [60, 84, 4.15, 5.7],
        [88, 110, 0.85, 2.15],
        [86, 108, 3.75, 5.15]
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

function makeEllipsoid(THREE, rx, ry, rz, mat, segW = 14, segH = 10) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segW, segH), mat);
    mesh.scale.set(rx, ry, rz);
    return mesh;
}

function makeTube(THREE, pts, radiusFn, mat, tubularSegs = 12, radialSegs = 8) {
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

function addEyes(THREE, parent, x, y, z, radius = 0.036, hex = "#141418") {
    const mat = createSolidMat(THREE, hex, 0.2, 0.12);
    for (const side of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), mat);
        e.position.set(side * x, y, z);
        parent.add(e);
    }
}

function addWaterDisc(THREE, root, rx, rz, tintHex = "#D8EFF5") {
    const geo = new THREE.PlaneGeometry(rx * 2, rz * 2);
    geo.rotateX(-Math.PI / 2);
    const disc = new THREE.Mesh(geo, createWaterRippleMat(THREE, tintHex));
    disc.position.y = 0.025;
    disc.visible = false;
    disc.userData.noShadow = true;
    root.add(disc);
    return disc;
}

function makeLeg(THREE, { side, x, y, z, upperLen, lowerLen, upperR, lowerR, upperMat, lowerMat, pawMat, pawScale = [1.05, 0.55, 1.35] }) {
    const hip = new THREE.Group();
    hip.position.set(side * x, y, z);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(upperR, Math.max(0.02, upperLen - upperR * 1.4), 5, 8), upperMat);
    upper.position.y = -upperLen * 0.5;
    hip.add(upper);

    const knee = new THREE.Group();
    knee.position.set(0, -upperLen, 0);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(lowerR, Math.max(0.02, lowerLen - lowerR * 1.2), 5, 8), lowerMat);
    lower.position.y = -lowerLen * 0.5;
    knee.add(lower);

    const paw = makeEllipsoid(THREE, lowerR * pawScale[0], lowerR * pawScale[1], lowerR * pawScale[2], pawMat, 8, 6);
    paw.position.set(0, -lowerLen + lowerR * 0.2, -lowerR * 0.3);
    knee.add(paw);

    hip.add(knee);
    return { hip, knee };
}

// ---------------------------------------------------------------------------
// Generic Articulated Quadruped Builder (wolves, bears, cats, boar, hippo, elephant)
// ---------------------------------------------------------------------------

function buildQuad(THREE, cfg) {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = cfg.hipY;
    root.add(bodyPivot);

    const chest = makeEllipsoid(THREE, ...cfg.chestR, cfg.bodyMat, 14, 10);
    chest.position.set(0, cfg.chestPos[0], cfg.chestPos[1]);
    bodyPivot.add(chest);

    const barrel = makeEllipsoid(THREE, ...cfg.barrelR, cfg.bodyMat, 14, 10);
    barrel.position.set(0, cfg.barrelPos[0], cfg.barrelPos[1]);
    bodyPivot.add(barrel);

    const rump = makeEllipsoid(THREE, ...cfg.rumpR, cfg.bodyMat, 12, 10);
    rump.position.set(0, cfg.rumpPos[0], cfg.rumpPos[1]);
    bodyPivot.add(rump);

    if (cfg.bellyMat) {
        const belly = makeEllipsoid(THREE, cfg.barrelR[0] * 0.80, cfg.barrelR[1] * 0.58, cfg.barrelR[2] * 1.05, cfg.bellyMat, 10, 8);
        belly.position.set(0, -cfg.barrelR[1] * 0.36, 0.0);
        bodyPivot.add(belly);
    }

    if (cfg.extraBody) cfg.extraBody(THREE, bodyPivot);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, cfg.neckBase[0], cfg.neckBase[1]);
    bodyPivot.add(neckPivot);
    const neckPts = cfg.neckPts;
    const neck = makeTube(THREE, neckPts, cfg.neckRadiusFn, cfg.neckMat || cfg.bodyMat, 10, 8);
    neckPivot.add(neck);
    if (cfg.extraNeck) cfg.extraNeck(THREE, neckPivot);

    const headPivot = new THREE.Group();
    const tip = neckPts[neckPts.length - 1];
    headPivot.position.set(tip[0], tip[1], tip[2]);
    neckPivot.add(headPivot);

    const skull = makeEllipsoid(THREE, ...cfg.skullR, cfg.headMat || cfg.bodyMat, 12, 10);
    headPivot.add(skull);

    const muzzleMat = cfg.muzzleMat || cfg.headMat || cfg.bodyMat;
    const muzzle = makeTube(THREE, [
        [0, cfg.muzzleY ?? -0.02, -cfg.skullR[2] * 0.32],
        [0, (cfg.muzzleY ?? -0.02) + (cfg.muzzleDrop ?? -0.03), -cfg.skullR[2] * 0.32 - cfg.muzzleLen]
    ], (t) => cfg.muzzleR0 * (1 - t) + cfg.muzzleR1 * t, muzzleMat, 8, 8);
    headPivot.add(muzzle);

    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -cfg.skullR[1] * 0.42, -cfg.skullR[2] * 0.25);
    const jaw = makeEllipsoid(THREE, cfg.muzzleR0 * 0.72, cfg.muzzleR1 * 0.42, cfg.muzzleLen * 0.68, cfg.muzzleMat || cfg.bodyMat, 8, 6);
    jaw.position.set(0, 0, -cfg.muzzleLen * 0.42);
    jawPivot.add(jaw);
    if (cfg.fangs) {
        const toothMat = createSolidMat(THREE, "#F4F0E6", 0.35);
        for (const side of [-1, 1]) {
            const uf = new THREE.Mesh(new THREE.ConeGeometry(0.022 * cfg.fangs, 0.08 * cfg.fangs, 6), toothMat);
            uf.position.set(side * cfg.muzzleR1 * 0.65, -0.045, -cfg.skullR[2] * 0.3 - cfg.muzzleLen * 0.72);
            uf.rotation.x = Math.PI;
            headPivot.add(uf);
        }
    }
    headPivot.add(jawPivot);

    const nose = makeEllipsoid(THREE, cfg.muzzleR1 * 0.70, cfg.muzzleR1 * 0.56, cfg.muzzleR1 * 0.52, cfg.noseMat || createSolidMat(THREE, "#181718", 0.35), 8, 6);
    nose.position.set(0, (cfg.muzzleY ?? -0.02) + (cfg.muzzleDrop ?? -0.03), -cfg.skullR[2] * 0.32 - cfg.muzzleLen - cfg.muzzleR1 * 0.22);
    headPivot.add(nose);

    addEyes(THREE, headPivot, cfg.skullR[0] * 0.78, 0.05, -cfg.skullR[2] * 0.62, cfg.eyeR || 0.034, cfg.eyeHex || "#141418");

    const ears = [];
    for (const side of [-1, 1]) {
        const ep = new THREE.Group();
        ep.position.set(side * cfg.earPos[0], cfg.earPos[1], cfg.earPos[2]);
        const ear = makeEllipsoid(THREE, ...cfg.earR, cfg.earMat || cfg.headMat || cfg.bodyMat, 8, 6);
        ear.position.set(side * cfg.earOffset[0], cfg.earOffset[1], cfg.earOffset[2]);
        ear.rotation.set(cfg.earRot[0], side * cfg.earRot[1], side * cfg.earRot[2]);
        ep.add(ear);
        headPivot.add(ep);
        ears.push(ep);
    }

    let trunkPivot = null;
    if (cfg.extraHead) {
        const res = cfg.extraHead(THREE, headPivot);
        if (res?.trunkPivot) trunkPivot = res.trunkPivot;
    }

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
    for (const leg of legs) {
        leg.hip.userData.submergedHide = true;
        root.add(leg.hip);
    }

    const waterDisc = cfg.aquatic ? addWaterDisc(THREE, root, cfg.waterR?.[0] ?? 1.25, cfg.waterR?.[1] ?? 1.45, cfg.waterTint || "#2A586B") : null;

    return {
        kind: "quad",
        root,
        bodyPivot,
        neckPivot,
        headPivot,
        jawPivot,
        tailPivot,
        ears,
        trunkPivot,
        legs,
        waterDisc,
        rearUpOnThreaten: Boolean(cfg.rearUpOnThreaten),
        restHipY: cfg.hipY,
        fallSideY: cfg.fallSideY ?? 0.34,
        fallCenterZ: cfg.fallCenterZ ?? 0.08,
        waterY: cfg.waterY ?? 0.16,
        waterNeckRotX: cfg.waterNeckRotX ?? 0.12
    };
}

// ---------------------------------------------------------------------------
// Specialized Family Builders
// ---------------------------------------------------------------------------

function buildCrocodilian(THREE, isCroc) {
    const baseHex = isCroc ? "#7A714F" : "#444D3D";
    const bandHex = isCroc ? "#4E4932" : "#2D342A";
    const scaleMat = createScaleMat(THREE, baseHex, bandHex, { seed: isCroc ? 401 : 301, scaleSize: 16 });
    const bellyMat = createHideMat(THREE, isCroc ? "#C9BE96" : "#8F9278", { seed: isCroc ? 402 : 302, variation: 12 });
    const ridgeMat = createSolidMat(THREE, isCroc ? "#3A3625" : "#22261F", 0.72);
    const toothMat = createSolidMat(THREE, "#ECE6D4", 0.35);
    const mouthMat = createSolidMat(THREE, isCroc ? "#D2B870" : "#C4B49A", 0.65);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.30;
    root.add(bodyPivot);

    const trunkLen = isCroc ? 1.05 : 0.96;
    const body = makeEllipsoid(THREE, isCroc ? 0.34 : 0.37, 0.21, trunkLen, scaleMat, 14, 10);
    bodyPivot.add(body);
    const belly = makeEllipsoid(THREE, isCroc ? 0.30 : 0.33, 0.11, trunkLen * 0.92, bellyMat, 10, 8);
    belly.position.y = -0.10;
    bodyPivot.add(belly);

    // Armored dorsal osteoderm scutes
    for (let i = 0; i < 6; i++) {
        const z = -0.62 + i * 0.25;
        for (const side of [-1, 0, 1]) {
            const scute = makeEllipsoid(THREE, 0.06, 0.075, 0.11, ridgeMat, 6, 5);
            scute.position.set(side * 0.14, 0.18, z);
            bodyPivot.add(scute);
        }
    }

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.04, -trunkLen * 0.88);
    bodyPivot.add(headPivot);
    const cranium = makeEllipsoid(THREE, isCroc ? 0.22 : 0.25, 0.13, 0.28, scaleMat, 10, 8);
    headPivot.add(cranium);

    const snoutLen = isCroc ? 0.88 : 0.70;
    const upperJaw = new THREE.Group();
    const snout = makeTube(THREE, [[0, 0.01, -0.18], [0, -0.02, -0.18 - snoutLen]], (t) => (isCroc ? 0.19 * (1 - 0.54 * t) : 0.22 * (1 - 0.32 * t)), scaleMat, 10, 8);
    snout.scale.y = 0.58;
    upperJaw.add(snout);
    // Raised eye ridges (visible above water!)
    for (const side of [-1, 1]) {
        const ridge = makeEllipsoid(THREE, 0.06, 0.07, 0.09, scaleMat, 8, 6);
        ridge.position.set(side * 0.13, 0.12, -0.08);
        upperJaw.add(ridge);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), createSolidMat(THREE, "#E0B93A", 0.2));
        eye.position.set(side * 0.14, 0.13, -0.12);
        upperJaw.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), createSolidMat(THREE, "#111111", 0.2));
        pupil.position.set(side * 0.155, 0.135, -0.135);
        upperJaw.add(pupil);
        const nostril = makeEllipsoid(THREE, 0.036, 0.035, 0.04, ridgeMat, 6, 5);
        nostril.position.set(side * 0.055, 0.06, -0.16 - snoutLen * 0.90);
        upperJaw.add(nostril);
    }
    // Teeth lining upper jaw
    for (let i = 0; i < (isCroc ? 5 : 3); i++) {
        for (const side of [-1, 1]) {
            const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.058, 5), toothMat);
            tooth.position.set(side * (0.12 - i * 0.012), -0.045, -0.28 - i * 0.13);
            tooth.rotation.x = Math.PI;
            upperJaw.add(tooth);
        }
    }
    headPivot.add(upperJaw);

    const lowerJaw = new THREE.Group();
    const ljMesh = makeTube(THREE, [[0, -0.05, -0.16], [0, -0.07, -0.16 - snoutLen * 0.92]], (t) => (isCroc ? 0.16 * (1 - 0.52 * t) : 0.19 * (1 - 0.30 * t)), bellyMat, 8, 8);
    ljMesh.scale.y = 0.42;
    lowerJaw.add(ljMesh);
    const tongue = makeEllipsoid(THREE, 0.09, 0.03, snoutLen * 0.38, mouthMat, 8, 5);
    tongue.position.set(0, -0.02, -0.20 - snoutLen * 0.36);
    lowerJaw.add(tongue);
    headPivot.add(lowerJaw);

    // Segmented tail with dorsal crest
    const tailSegs = [];
    let parent = bodyPivot;
    const segLens = [0.46, 0.44, 0.42];
    for (let i = 0; i < segLens.length; i++) {
        const tp = new THREE.Group();
        tp.position.set(0, i === 0 ? -0.01 : 0, i === 0 ? trunkLen * 0.86 : segLens[i - 1] * 0.88);
        const r = 0.21 * (1 - i * 0.28);
        const seg = makeTube(THREE, [[0, 0, 0], [0, -0.02, segLens[i]]], (t) => r * (1 - t * 0.36), scaleMat, 6, 7);
        seg.scale.y = 0.72;
        tp.add(seg);
        const crest = makeEllipsoid(THREE, 0.035, 0.08 * (1 - i * 0.2), segLens[i] * 0.44, ridgeMat, 6, 5);
        crest.position.set(0, r * 0.62, segLens[i] * 0.46);
        tp.add(crest);
        parent.add(tp);
        tailSegs.push(tp);
        parent = tp;
    }

    // Splayed reptile legs
    const legs = [];
    for (const [x, z] of [[-0.36, -0.48], [0.36, -0.48], [-0.38, 0.50], [0.38, 0.50]]) {
        const side = Math.sign(x);
        const lp = new THREE.Group();
        lp.position.set(x, 0.24, z);
        lp.userData.submergedHide = true;
        const limb = makeTube(THREE, [[0, 0, 0], [side * 0.22, -0.10, -0.02], [side * 0.26, -0.22, -0.12]], (t) => 0.11 * (1 - t * 0.28), scaleMat, 6, 6);
        lp.add(limb);
        const foot = makeEllipsoid(THREE, 0.10, 0.04, 0.14, ridgeMat, 7, 5);
        foot.position.set(side * 0.26, -0.22, -0.18);
        lp.add(foot);
        root.add(lp);
        legs.push(lp);
    }

    const waterDisc = addWaterDisc(THREE, root, 0.95, 2.05, isCroc ? "#356168" : "#26473D");
    return { kind: "croc", root, bodyPivot, headPivot, upperJaw, lowerJaw, tailSegs, legs, waterDisc, restHipY: 0.30 };
}

function buildWalrus(THREE) {
    const hide = createHideMat(THREE, "#8B5E47", { seed: 501, streakColor: "#6B4533", roughness: 0.72, variation: 22 });
    const dark = createHideMat(THREE, "#5A3C2E", { seed: 502, roughness: 0.78 });
    const tuskMat = createSolidMat(THREE, "#F2EDE0", 0.34);
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.52;
    root.add(bodyPivot);

    const chest = makeEllipsoid(THREE, 0.62, 0.50, 0.78, hide, 14, 10);
    chest.position.set(0, 0.04, -0.35);
    bodyPivot.add(chest);
    const rear = makeEllipsoid(THREE, 0.52, 0.42, 0.78, hide, 14, 10);
    rear.position.set(0, -0.04, 0.45);
    bodyPivot.add(rear);
    const neckRoll = makeEllipsoid(THREE, 0.52, 0.44, 0.36, dark, 12, 8);
    neckRoll.position.set(0, 0.14, -0.78);
    bodyPivot.add(neckRoll);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.22, -1.04);
    bodyPivot.add(headPivot);
    headPivot.add(makeEllipsoid(THREE, 0.32, 0.28, 0.34, hide, 12, 8));
    for (const side of [-1, 1]) {
        const whisk = makeEllipsoid(THREE, 0.16, 0.13, 0.14, createHideMat(THREE, "#C2A68C", { seed: 505 + side }), 8, 6);
        whisk.position.set(side * 0.12, -0.05, -0.26);
        headPivot.add(whisk);
        const tusk = makeTube(THREE, [[side * 0.13, -0.08, -0.24], [side * 0.15, -0.36, -0.28], [side * 0.14, -0.64, -0.22]], (t) => 0.052 * (1 - 0.66 * t), tuskMat, 8, 6);
        headPivot.add(tusk);
    }
    addEyes(THREE, headPivot, 0.22, 0.08, -0.20, 0.036);

    const flippers = [];
    for (const side of [-1, 1]) {
        const fl = new THREE.Group();
        fl.position.set(side * 0.54, -0.18, -0.45);
        const m = makeEllipsoid(THREE, 0.34, 0.07, 0.22, dark, 8, 6);
        m.position.set(side * 0.22, -0.08, 0);
        m.rotation.z = side * -0.35;
        fl.add(m);
        fl.userData.submergedHide = true;
        bodyPivot.add(fl);
        flippers.push(fl);
    }
    const tailFlip = makeEllipsoid(THREE, 0.42, 0.08, 0.26, dark, 8, 6);
    tailFlip.position.set(0, -0.24, 1.16);
    tailFlip.userData.submergedHide = true;
    bodyPivot.add(tailFlip);

    const waterDisc = addWaterDisc(THREE, root, 1.25, 1.65, "#2C4D63");
    return { kind: "walrus", root, bodyPivot, headPivot, flippers, waterDisc, restHipY: 0.52 };
}

function buildSnake(THREE, { baseHex, bandHex, radius, segLen, segCount, hood = false, aquatic = false, seed = 601 }) {
    const scaleMat = createScaleMat(THREE, baseHex, bandHex, { seed, scaleSize: 18, roughness: 0.52 });
    const hoodMat = hood ? createScaleMat(THREE, "#C7A670", "#4A3A28", { seed: seed + 5, scaleSize: 20, roughness: 0.58 }) : null;
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const segs = [];
    let parent = bodyPivot;
    for (let i = 0; i < segCount; i++) {
        const gp = new THREE.Group();
        gp.position.set(0, i === 0 ? radius : 0, i === 0 ? -0.32 : segLen);
        const r = radius * (i === 0 ? 1.15 : 1 - 0.62 * (i / segCount));
        const mesh = makeEllipsoid(THREE, r, r * 0.85, i === 0 ? r * 1.45 : segLen * 0.72, scaleMat, 10, 7);
        if (i > 0) mesh.position.z = segLen * 0.45;
        gp.add(mesh);
        if (i === 0) {
            addEyes(THREE, gp, r * 0.72, r * 0.35, -r * 0.7, r * 0.24, "#E2C044");
        }
        parent.add(gp);
        segs.push(gp);
        parent = gp;
    }

    let hoodGroup = null;
    if (hood) {
        hoodGroup = new THREE.Group();
        hoodGroup.position.set(0, -radius * 0.2, segLen * 0.55);
        for (const side of [-1, 1]) {
            const lobe = makeEllipsoid(THREE, 0.28, 0.055, 0.26, hoodMat, 8, 6);
            lobe.position.set(side * 0.16, 0, 0);
            lobe.rotation.x = Math.PI * 0.44;
            hoodGroup.add(lobe);
        }
        hoodGroup.visible = false;
        segs[0].add(hoodGroup);
    }

    const waterDisc = aquatic ? addWaterDisc(THREE, root, 0.95, 1.35, "#24473A") : null;
    return { kind: "snake", root, bodyPivot, segs, hoodGroup, waterDisc, radius, segLen };
}

function buildScorpion(THREE) {
    const chitin = createHideMat(THREE, "#C29552", { seed: 701, streakColor: "#8E642C", roughness: 0.46, bumpScale: 0.04, grainCount: 300 });
    const dark = createSolidMat(THREE, "#6D461E", 0.42, 0.08);
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.22;
    root.add(bodyPivot);

    bodyPivot.add(makeEllipsoid(THREE, 0.26, 0.14, 0.44, chitin, 10, 8));
    const head = makeEllipsoid(THREE, 0.20, 0.12, 0.20, dark, 8, 6);
    head.position.set(0, 0.01, -0.34);
    bodyPivot.add(head);
    addEyes(THREE, bodyPivot, 0.08, 0.08, -0.45, 0.025);

    // Pincers
    const pincers = [];
    for (const side of [-1, 1]) {
        const p = new THREE.Group();
        p.position.set(side * 0.22, 0.02, -0.36);
        const arm = makeTube(THREE, [[0, 0, 0], [side * 0.26, 0.02, -0.22], [side * 0.22, 0.0, -0.44]], () => 0.055, chitin, 6, 6);
        p.add(arm);
        const claw = makeEllipsoid(THREE, 0.095, 0.075, 0.16, dark, 8, 6);
        claw.position.set(side * 0.20, 0, -0.52);
        p.add(claw);
        bodyPivot.add(p);
        pincers.push(p);
    }

    // 8 jointed legs
    const legs = [];
    for (let i = 0; i < 4; i++) {
        for (const side of [-1, 1]) {
            const lp = new THREE.Group();
            lp.position.set(side * 0.22, -0.02, -0.20 + i * 0.16);
            lp.add(makeTube(THREE, [[0, 0, 0], [side * 0.24, 0.06, (i - 1.5) * 0.04], [side * 0.36, -0.20, (i - 1.5) * 0.08]], () => 0.030, dark, 5, 5));
            bodyPivot.add(lp);
            legs.push(lp);
        }
    }

    // Arched metasoma tail + stinger
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.06, 0.38);
    bodyPivot.add(tailPivot);
    const tail = makeTube(THREE, [[0, 0, 0], [0, 0.18, 0.34], [0, 0.56, 0.34], [0, 0.78, 0.08]], (t) => 0.085 * (1 - 0.36 * t), chitin, 10, 7);
    tailPivot.add(tail);
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.18, 6), createSolidMat(THREE, "#321E10", 0.32));
    stinger.position.set(0, 0.76, -0.04);
    stinger.rotation.x = -Math.PI * 0.62;
    tailPivot.add(stinger);

    root.scale.setScalar(0.68);
    return { kind: "scorpion", root, bodyPivot, pincers, legs, tailPivot, restHipY: 0.22 };
}

function buildMosquitoSwarm(THREE) {
    const bodyMat = createSolidMat(THREE, "#2B2D2A", 0.65);
    const wingMat = new THREE.MeshBasicMaterial({ color: "#D4DFDC", transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.72;
    root.add(bodyPivot);
    const rng = makeRng(808);
    const bugs = [];
    for (let i = 0; i < 18; i++) {
        const g = new THREE.Group();
        const bx = (rng() - 0.5) * 1.15;
        const by = (rng() - 0.5) * 0.85;
        const bz = (rng() - 0.5) * 1.15;
        g.position.set(bx, by, bz);
        g.userData.base = [bx, by, bz];
        g.userData.phase = rng() * Math.PI * 2;
        const core = makeEllipsoid(THREE, 0.030, 0.026, 0.075, bodyMat, 6, 5);
        core.userData.noShadow = true;
        g.add(core);
        for (const side of [-1, 1]) {
            const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.055), wingMat);
            wing.position.set(side * 0.055, 0.028, 0);
            wing.rotation.x = -Math.PI / 2;
            wing.userData.noShadow = true;
            g.add(wing);
        }
        bodyPivot.add(g);
        bugs.push(g);
    }
    return { kind: "swarm", root, bodyPivot, bugs };
}

function buildEagle(THREE) {
    const plumage = createFeatherMat(THREE, "#473323", "#6B4E35", 901);
    const nape = createFeatherMat(THREE, "#C79C4A", "#9E7630", 902);
    const beakMat = createSolidMat(THREE, "#E0B435", 0.36);
    const dark = createSolidMat(THREE, "#1E1915", 0.5);
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.62;
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.25, 0.28, 0.42, plumage, 12, 9);
    torso.rotation.x = 0.48;
    bodyPivot.add(torso);
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.30, -0.26);
    headPivot.add(makeEllipsoid(THREE, 0.14, 0.14, 0.17, nape, 10, 8));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.20, 6), beakMat);
    beak.position.set(0, -0.02, -0.20);
    beak.rotation.x = -Math.PI * 0.58;
    headPivot.add(beak);
    addEyes(THREE, headPivot, 0.10, 0.04, -0.10, 0.028, "#D49B24");
    bodyPivot.add(headPivot);

    const tail = makeEllipsoid(THREE, 0.24, 0.05, 0.36, dark, 8, 5);
    tail.position.set(0, -0.14, 0.44);
    tail.rotation.x = -0.35;
    bodyPivot.add(tail);

    const wings = [];
    for (const side of [-1, 1]) {
        const wp = new THREE.Group();
        wp.position.set(side * 0.20, 0.12, -0.04);
        const w = makeEllipsoid(THREE, 0.58, 0.055, 0.28, plumage, 10, 6);
        w.position.set(side * 0.48, 0, 0.06);
        wp.add(w);
        const tip = makeEllipsoid(THREE, 0.26, 0.035, 0.16, dark, 8, 5);
        tip.position.set(side * 0.96, 0, 0.12);
        wp.add(tip);
        bodyPivot.add(wp);
        wings.push(wp);
    }

    const legs = [];
    for (const side of [-1, 1]) {
        const lp = new THREE.Group();
        lp.position.set(side * 0.11, -0.22, 0.02);
        lp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.34, 6), beakMat));
        const talon = makeEllipsoid(THREE, 0.065, 0.035, 0.10, dark, 6, 5);
        talon.position.set(0, -0.17, -0.03);
        lp.add(talon);
        bodyPivot.add(lp);
        legs.push(lp);
    }
    return { kind: "eagle", root, bodyPivot, headPivot, wings, legs, restHipY: 0.62 };
}

function buildCassowary(THREE) {
    const black = createFeatherMat(THREE, "#1E1F24", "#2E3038", 951);
    const blue = createSolidMat(THREE, "#1F6EB5", 0.55);
    const red = createSolidMat(THREE, "#B83028", 0.58);
    const casqueMat = createSolidMat(THREE, "#5A442E", 0.48);
    const legMat = createSolidMat(THREE, "#6E655A", 0.72);
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.92;
    root.add(bodyPivot);

    bodyPivot.add(makeEllipsoid(THREE, 0.34, 0.36, 0.50, black, 12, 10));
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.16, -0.34);
    neckPivot.add(makeTube(THREE, [[0, 0, 0], [0, 0.42, -0.14], [0, 0.68, -0.16]], (t) => 0.12 - 0.025 * t, blue, 8, 8));
    for (const side of [-1, 1]) {
        const wattle = makeEllipsoid(THREE, 0.035, 0.11, 0.035, red, 6, 5);
        wattle.position.set(side * 0.045, 0.44, -0.24);
        neckPivot.add(wattle);
    }
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.68, -0.16);
    headPivot.add(makeEllipsoid(THREE, 0.11, 0.11, 0.13, blue, 8, 6));
    const casque = makeEllipsoid(THREE, 0.06, 0.18, 0.14, casqueMat, 8, 6);
    casque.position.set(0, 0.17, 0.01);
    headPivot.add(casque);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 6), createSolidMat(THREE, "#2B2825", 0.45));
    beak.position.set(0, -0.02, -0.20);
    beak.rotation.x = -Math.PI / 2;
    headPivot.add(beak);
    addEyes(THREE, headPivot, 0.09, 0.04, -0.08, 0.025);
    neckPivot.add(headPivot);
    bodyPivot.add(neckPivot);

    const legs = [
        makeLeg(THREE, { side: -1, x: 0.17, y: 0.80, z: 0.02, upperLen: 0.40, lowerLen: 0.40, upperR: 0.08, lowerR: 0.048, upperMat: black, lowerMat: legMat, pawMat: legMat, pawScale: [1.4, 0.5, 2.0] }),
        makeLeg(THREE, { side: 1, x: 0.17, y: 0.80, z: 0.02, upperLen: 0.40, lowerLen: 0.40, upperR: 0.08, lowerR: 0.048, upperMat: black, lowerMat: legMat, pawMat: legMat, pawScale: [1.4, 0.5, 2.0] })
    ];
    for (const l of legs) root.add(l.hip);
    return { kind: "cassowary", root, bodyPivot, neckPivot, headPivot, legs, restHipY: 0.92 };
}

function buildSignProp(THREE, id) {
    const root = new THREE.Group();
    if (id === "n-beast-den-cave") {
        const rock = createRockMat(THREE, "#6E6A63", 1101);
        const darkRock = createRockMat(THREE, "#4B4843", 1102);
        const caveVoid = new THREE.MeshBasicMaterial({ color: "#121215" });
        const main = makeEllipsoid(THREE, 1.55, 1.05, 1.25, rock, 12, 9);
        main.position.set(0, 0.72, 0.12);
        root.add(main);
        for (const [x, y, z, rx, ry, rz] of [[-1.0, 0.55, -0.25, 0.72, 0.62, 0.78], [1.02, 0.52, -0.22, 0.68, 0.58, 0.75], [0, 1.32, 0.18, 0.95, 0.48, 0.72]]) {
            const b = makeEllipsoid(THREE, rx, ry, rz, darkRock, 9, 7);
            b.position.set(x, y, z);
            root.add(b);
        }
        const mouth = makeEllipsoid(THREE, 0.66, 0.56, 0.42, caveVoid, 10, 8);
        mouth.position.set(0, 0.42, 0.86);
        root.add(mouth);
        const eyeMat = new THREE.MeshBasicMaterial({ color: "#E6C24A" });
        const eyes = new THREE.Group();
        for (const side of [-1, 1]) {
            const e = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 5), eyeMat);
            e.position.set(side * 0.18, 0.40, 1.24);
            eyes.add(e);
        }
        eyes.visible = false;
        root.add(eyes);
        return { kind: "den", root, eyes };
    }
    if (id === "n-beast-den-burrow") {
        const dirt = createRockMat(THREE, "#6D543B", 1201);
        const rootMat = createRockMat(THREE, "#4D3A27", 1202);
        const voidMat = new THREE.MeshBasicMaterial({ color: "#12100E" });
        const mound = makeEllipsoid(THREE, 1.15, 0.56, 0.95, dirt, 12, 8);
        mound.position.set(0, 0.34, -0.18);
        root.add(mound);
        const hole = makeEllipsoid(THREE, 0.48, 0.36, 0.34, voidMat, 10, 7);
        hole.position.set(0, 0.24, 0.62);
        root.add(hole);
        for (const side of [-1, 1]) {
            root.add(makeTube(THREE, [[side * 0.32, 0.58, 0.25], [side * 0.52, 0.34, 0.58], [side * 0.65, 0.08, 0.82]], (t) => 0.09 * (1 - 0.5 * t), rootMat, 6, 6));
        }
        const eyes = new THREE.Group();
        const eyeMat = new THREE.MeshBasicMaterial({ color: "#E6C24A" });
        for (const side of [-1, 1]) {
            const e = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), eyeMat);
            e.position.set(side * 0.14, 0.24, 0.92);
            eyes.add(e);
        }
        eyes.visible = false;
        root.add(eyes);
        return { kind: "den", root, eyes };
    }
    if (id === "n-beast-tracks") {
        const groups = {};
        const makeCanvasTrack = (drawer) => {
            const c = document.createElement("canvas");
            c.width = 128;
            c.height = 128;
            const ctx = c.getContext("2d");
            drawer(ctx);
            const map = new THREE.CanvasTexture(c);
            if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
            const m = new THREE.Mesh(
                new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2),
                new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
            );
            m.position.y = 0.02;
            return m;
        };
        const print = (ctx, x, y, r, a = 0.72) => {
            ctx.fillStyle = `rgba(38,29,20,${a})`;
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * 1.15, 0, 0, Math.PI * 2);
            ctx.fill();
        };
        groups.paw = makeCanvasTrack((ctx) => {
            for (const [x, y] of [[50, 96], [76, 72], [50, 48], [76, 24]]) {
                print(ctx, x, y, 7, 0.76);
                for (const dx of [-8, -3, 3, 8]) print(ctx, x + dx, y - 10, 3.2, 0.65);
            }
        });
        groups.bear = makeCanvasTrack((ctx) => {
            for (const [x, y] of [[44, 92], [82, 58], [46, 28]]) {
                print(ctx, x, y, 11, 0.80);
                for (const dx of [-11, -5, 1, 7, 12]) print(ctx, x + dx, y - 14, 3.6, 0.68);
            }
        });
        groups.reptile = makeCanvasTrack((ctx) => {
            ctx.strokeStyle = "rgba(42,35,24,0.52)";
            ctx.lineWidth = 10;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(64, 112);
            ctx.bezierCurveTo(44, 82, 84, 52, 64, 16);
            ctx.stroke();
            for (const [x, y] of [[38, 92], [90, 74], [38, 48], [90, 30]]) print(ctx, x, y, 6.5, 0.72);
        });
        groups.hoof = makeCanvasTrack((ctx) => {
            for (const [x, y] of [[50, 96], [76, 70], [50, 44], [76, 20]]) {
                print(ctx, x - 4, y, 4.5, 0.78);
                print(ctx, x + 4, y, 4.5, 0.78);
            }
        });
        for (const m of Object.values(groups)) {
            m.visible = false;
            root.add(m);
        }
        groups.paw.visible = true;
        return { kind: "tracks", root, groups };
    }
    // n-beast-bones — strictly sun-bleached dry ivory on grey-tan pebbles, ZERO blood
    const boneMat = createSolidMat(THREE, "#E6DEC8", 0.72, 0.02);
    const pebbleMat = createRockMat(THREE, "#8B8478", 1301);
    const ribGroup = new THREE.Group();
    ribGroup.add(makeTube(THREE, [[0, 0.14, -0.58], [0.06, 0.17, 0.0], [-0.04, 0.11, 0.58]], (t) => 0.065 * (1 - 0.18 * t), boneMat, 8, 6));
    const ribLens = [0.34, 0.44, 0.40, 0.29];
    for (let i = 0; i < 4; i++) {
        const z = -0.36 + i * 0.24;
        const w = ribLens[i];
        for (const side of [-1, 1]) {
            const asym = side === 1 ? 1.0 : 0.86;
            const zJ = (i % 2 === 0 ? 1 : -1) * side * 0.03;
            ribGroup.add(makeTube(THREE, [
                [0, 0.14, z],
                [side * w * 0.78 * asym, 0.28 + (i % 2) * 0.03, z + zJ],
                [side * w * asym, 0.05, z + zJ * 1.6]
            ], (t) => 0.038 * (1 - 0.35 * t), boneMat, 6, 5));
        }
    }
    const jawFrag = makeTube(THREE, [[0.38, 0.05, -0.44], [0.56, 0.08, -0.22], [0.52, 0.05, 0.06]], (t) => 0.042 * (1 - 0.3 * t), boneMat, 6, 5);
    ribGroup.add(jawFrag);
    for (const [px, pz, pr] of [[-0.48, 0.22, 0.12], [0.48, -0.46, 0.09], [0.22, 0.48, 0.10]]) {
        const peb = makeEllipsoid(THREE, pr, pr * 0.52, pr * 0.86, pebbleMat, 6, 5);
        peb.position.set(px, 0.04, pz);
        ribGroup.add(peb);
    }
    ribGroup.rotation.set(0.14, 0.36, 0.52);
    ribGroup.position.set(0, 0.08, 0);
    root.add(ribGroup);

    const skullGroup = new THREE.Group();
    skullGroup.add(makeEllipsoid(THREE, 0.24, 0.20, 0.30, boneMat, 10, 8));
    const snout = makeEllipsoid(THREE, 0.12, 0.11, 0.24, boneMat, 8, 6);
    snout.position.set(0, -0.05, -0.32);
    skullGroup.add(snout);
    for (const side of [-1, 1]) {
        skullGroup.add(makeTube(THREE, [[side * 0.16, 0.14, 0.08], [side * 0.46, 0.24, 0.12], [side * 0.62, 0.18, -0.04]], (t) => 0.055 * (1 - 0.6 * t), boneMat, 6, 6));
    }
    skullGroup.position.y = 0.18;
    root.add(skullGroup);

    const scatteredGroup = new THREE.Group();
    for (const [x, z, ry] of [[-0.45, -0.2, 0.5], [0.35, 0.28, -0.7], [-0.12, 0.42, 1.1], [0.48, -0.35, 0.2]]) {
        const b = makeTube(THREE, [[-0.26, 0.05, 0], [0.26, 0.05, 0]], (t) => 0.032 + 0.025 * Math.pow(Math.abs(t - 0.5) * 2, 2), boneMat, 6, 5);
        b.position.set(x, 0, z);
        b.rotation.y = ry;
        scatteredGroup.add(b);
    }
    for (const [x, z] of [[-0.6, 0.3], [0.6, -0.1], [0.1, -0.5]]) {
        const p = makeEllipsoid(THREE, 0.14, 0.07, 0.12, pebbleMat, 6, 5);
        p.position.set(x, 0.05, z);
        scatteredGroup.add(p);
    }
    root.add(scatteredGroup);
    return { kind: "bones", root, ribGroup, skullGroup, scatteredGroup };
}

// ---------------------------------------------------------------------------
// Species Builder Dispatch (all 36 GV25 ids)
// ---------------------------------------------------------------------------

function makeCanine(THREE, { coatHex, streakHex, bellyHex, scale = 1.0, seed = 100, eyeHex = "#E0B43E", lean = false }) {
    const coat = createHideMat(THREE, coatHex, { seed, streakColor: streakHex, variation: 22 });
    const belly = createHideMat(THREE, bellyHex, { seed: seed + 1, variation: 12 });
    const dark = createHideMat(THREE, streakHex, { seed: seed + 2, variation: 14 });
    const rig = buildQuad(THREE, {
        hipY: 0.80,
        chestR: [lean ? 0.25 : 0.30, 0.31, 0.37], chestPos: [0.02, -0.34],
        barrelR: [lean ? 0.22 : 0.26, 0.26, 0.42], barrelPos: [0.0, 0.02],
        rumpR: [lean ? 0.24 : 0.27, 0.28, 0.34], rumpPos: [0.02, 0.34],
        bodyMat: coat, bellyMat: belly,
        neckBase: [0.12, -0.50],
        neckPts: [[0, 0, 0], [0, 0.22, -0.22], [0, 0.38, -0.34]],
        neckRadiusFn: (t) => 0.19 * (1 - 0.28 * t),
        extraNeck: (T, np) => {
            const ruff = makeEllipsoid(T, 0.23, 0.22, 0.22, belly, 10, 8);
            ruff.position.set(0, 0.12, -0.14);
            np.add(ruff);
        },
        skullR: [0.16, 0.15, 0.20], muzzleLen: 0.24, muzzleR0: 0.10, muzzleR1: 0.056, fangs: 1.0,
        earPos: [0.12, 0.12, 0.04], earR: [0.048, 0.14, 0.06], earOffset: [0.04, 0.09, 0], earRot: [0.15, 0.2, -0.24],
        eyeHex, eyeR: 0.030,
        tailBase: [0.05, 0.62],
        buildTail: (T, tp) => tp.add(makeTube(T, [[0, 0, 0], [0, -0.18, 0.28], [0, -0.36, 0.46]], (t) => 0.095 * (1 - 0.38 * t), dark, 8, 6)),
        frontLeg: { x: 0.17, y: 0.68, z: -0.34, upperLen: 0.35, lowerLen: 0.33, upperR: 0.078, lowerR: 0.046, upperMat: coat, lowerMat: belly, pawMat: dark },
        rearLeg: { x: 0.17, y: 0.68, z: 0.34, upperLen: 0.35, lowerLen: 0.33, upperR: 0.095, lowerR: 0.048, upperMat: coat, lowerMat: belly, pawMat: dark },
        fallSideY: 0.28
    });
    if (scale !== 1.0) rig.root.scale.setScalar(scale);
    return rig;
}

function makeBear(THREE, { coatHex, streakHex, muzzleHex, scale = 1.0, aquatic = false, seed = 200, polar = false }) {
    const coat = createHideMat(THREE, coatHex, { seed, streakColor: streakHex, roughness: 0.94, bumpScale: 0.05, variation: 24 });
    const muzzleMat = createHideMat(THREE, muzzleHex, { seed: seed + 1, variation: 12 });
    const claw = createSolidMat(THREE, "#CFC6B2", 0.55);
    const rig = buildQuad(THREE, {
        hipY: 0.92,
        chestR: [polar ? 0.44 : 0.48, polar ? 0.46 : 0.52, 0.52], chestPos: [polar ? 0.06 : 0.12, -0.44],
        barrelR: [0.46, 0.45, 0.58], barrelPos: [0.02, 0.04],
        rumpR: [0.45, 0.44, 0.46], rumpPos: [0.02, 0.48],
        bodyMat: coat,
        extraBody: (T, bp) => {
            if (!polar) {
                const hump = makeEllipsoid(T, 0.34, 0.26, 0.32, coat, 10, 8);
                hump.position.set(0, 0.44, -0.40);
                bp.add(hump);
            }
        },
        neckBase: [0.16, -0.70],
        neckPts: [[0, 0, 0], [0, 0.14, polar ? -0.32 : -0.22], [0, 0.22, polar ? -0.56 : -0.38]],
        neckRadiusFn: (t) => 0.28 * (1 - 0.18 * t),
        skullR: [polar ? 0.21 : 0.24, polar ? 0.20 : 0.23, 0.26],
        muzzleLen: polar ? 0.28 : 0.22, muzzleR0: 0.14, muzzleR1: 0.095, muzzleMat, fangs: 1.25,
        earPos: [0.17, 0.18, 0.04], earR: [0.075, 0.075, 0.055], earOffset: [0.02, 0.04, 0], earRot: [0, 0, -0.2],
        tailBase: [0.06, 0.88],
        buildTail: (T, tp) => {
            const st = makeEllipsoid(T, 0.09, 0.09, 0.11, coat, 8, 6);
            st.position.set(0, -0.04, 0.05);
            tp.add(st);
        },
        frontLeg: { x: 0.28, y: 0.78, z: -0.46, upperLen: 0.40, lowerLen: 0.38, upperR: 0.16, lowerR: 0.11, upperMat: coat, lowerMat: coat, pawMat: claw, pawScale: [1.1, 0.55, 1.35] },
        rearLeg: { x: 0.28, y: 0.78, z: 0.48, upperLen: 0.40, lowerLen: 0.38, upperR: 0.18, lowerR: 0.115, upperMat: coat, lowerMat: coat, pawMat: claw, pawScale: [1.1, 0.55, 1.4] },
        rearUpOnThreaten: true,
        aquatic,
        waterY: 0.14,
        waterR: [1.35, 1.75],
        waterTint: "#284B62",
        fallSideY: 0.40
    });
    if (scale !== 1.0) rig.root.scale.setScalar(scale);
    return rig;
}

function makeBigCat(THREE, { coatHex, streakHex, rosettes = null, stripes = null, scale = 1.0, bobtail = false, earTufts = false, eyeHex = "#E4C645", seed = 300 }) {
    const coat = createHideMat(THREE, coatHex, { seed, streakColor: streakHex, rosettes, stripes, roughness: 0.78, variation: 16 });
    const belly = createHideMat(THREE, coatHex === "#24262C" ? "#30333B" : "#EFE6D0", { seed: seed + 1, variation: 10 });
    const rig = buildQuad(THREE, {
        hipY: 0.78,
        chestR: [0.27, 0.30, 0.42], chestPos: [0.02, -0.40],
        barrelR: [0.25, 0.26, 0.48], barrelPos: [0.0, 0.0],
        rumpR: [0.28, 0.30, 0.38], rumpPos: [0.02, 0.40],
        bodyMat: coat, bellyMat: belly,
        neckBase: [0.10, -0.60],
        neckPts: [[0, 0, 0], [0, 0.14, -0.22], [0, 0.22, -0.36]],
        neckRadiusFn: (t) => 0.19 * (1 - 0.18 * t),
        skullR: [0.18, 0.16, 0.20], muzzleLen: 0.16, muzzleR0: 0.10, muzzleR1: 0.072, fangs: 1.05,
        earPos: [0.13, 0.14, 0.02], earR: [0.055, earTufts ? 0.11 : 0.072, 0.045], earOffset: [0.03, 0.05, 0], earRot: [0.1, 0.2, -0.3],
        eyeHex, eyeR: 0.034,
        tailBase: [0.05, 0.72],
        buildTail: (T, tp) => {
            if (bobtail) {
                const t = makeEllipsoid(T, 0.065, 0.065, 0.16, createSolidMat(T, "#22201E", 0.8), 8, 6);
                t.position.set(0, -0.02, 0.14);
                tp.add(t);
            } else {
                tp.add(makeTube(T, [[0, 0, 0], [0, -0.14, 0.34], [0, -0.08, 0.72], [0, 0.08, 0.96]], (t) => 0.065 * (1 - 0.25 * t), coat, 10, 6));
            }
        },
        frontLeg: { x: 0.17, y: 0.68, z: -0.40, upperLen: 0.36, lowerLen: 0.32, upperR: 0.095, lowerR: 0.062, upperMat: coat, lowerMat: coat, pawMat: belly },
        rearLeg: { x: 0.18, y: 0.68, z: 0.40, upperLen: 0.36, lowerLen: 0.32, upperR: 0.11, lowerR: 0.064, upperMat: coat, lowerMat: coat, pawMat: belly },
        fallSideY: 0.28
    });
    if (scale !== 1.0) rig.root.scale.setScalar(scale);
    return rig;
}

export function buildBeast(THREE, id) {
    switch (id) {
        case "n-beast-wolf":
            return makeCanine(THREE, { coatHex: "#7A746C", streakHex: "#47433D", bellyHex: "#D4CEC2", seed: 101 });
        case "n-beast-white-wolf":
            return makeCanine(THREE, { coatHex: "#E8E6DF", streakHex: "#B5B9BF", bellyHex: "#F5F4F0", eyeHex: "#D9B84A", seed: 105 });
        case "n-beast-wolf-pup":
            return makeCanine(THREE, { coatHex: "#8C847A", streakHex: "#554F47", bellyHex: "#D6CEC0", scale: 0.58, seed: 109 });
        case "n-beast-dingo":
            return makeCanine(THREE, { coatHex: "#C98B4B", streakHex: "#9A6230", bellyHex: "#F0E6D2", lean: true, scale: 0.90, seed: 113 });
        case "n-beast-alligator":
            return buildCrocodilian(THREE, false);
        case "n-beast-crocodile":
            return buildCrocodilian(THREE, true);
        case "n-beast-black-panther":
            return makeBigCat(THREE, { coatHex: "#24262C", streakHex: "#16181C", rosettes: { color: "#121317", inner: "#2A2D35", count: 28, radius: 10 }, eyeHex: "#A8E04A", seed: 301 });
        case "n-beast-brown-bear":
            return makeBear(THREE, { coatHex: "#6B4A31", streakHex: "#442C1B", muzzleHex: "#8E6A49", seed: 201 });
        case "n-beast-bear-cub":
            return makeBear(THREE, { coatHex: "#785337", streakHex: "#4D331E", muzzleHex: "#9A7452", scale: 0.56, seed: 205 });
        case "n-beast-polar-bear":
            return makeBear(THREE, { coatHex: "#EDEBE2", streakHex: "#C7C9C4", muzzleHex: "#E2DFD3", polar: true, aquatic: true, scale: 1.04, seed: 211 });
        case "n-beast-polar-bear-cub":
            return makeBear(THREE, { coatHex: "#F0EEE6", streakHex: "#CCCECA", muzzleHex: "#E6E3D8", polar: true, scale: 0.56, seed: 215 });
        case "n-beast-wild-boar":
        case "n-beast-boar-piglet": {
            const piglet = id === "n-beast-boar-piglet";
            const coat = createHideMat(THREE, piglet ? "#8C6546" : "#443A34", {
                seed: piglet ? 415 : 411,
                streakColor: "#26201C",
                stripes: piglet ? { color: "#DFC8A2", count: 6, width: 6, len: 0.6 } : null,
                roughness: 0.94, bumpScale: 0.05
            });
            const tusk = createSolidMat(THREE, "#F0EBDD", 0.35);
            const rig = buildQuad(THREE, {
                hipY: 0.62,
                chestR: [0.34, 0.34, 0.36], chestPos: [0.06, -0.32],
                barrelR: [0.32, 0.32, 0.42], barrelPos: [0.02, 0.04],
                rumpR: [0.30, 0.30, 0.32], rumpPos: [-0.02, 0.36],
                bodyMat: coat,
                neckBase: [0.08, -0.52],
                neckPts: [[0, 0, 0], [0, 0.02, -0.18], [0, 0.0, -0.28]],
                neckRadiusFn: (t) => 0.22 * (1 - 0.16 * t),
                skullR: [0.19, 0.18, 0.22], muzzleLen: 0.24, muzzleR0: 0.12, muzzleR1: 0.095,
                noseMat: createSolidMat(THREE, "#6E5A52", 0.6),
                earPos: [0.15, 0.15, 0.05], earR: [0.05, 0.09, 0.05], earOffset: [0.04, 0.05, 0], earRot: [0, 0, -0.45],
                extraHead: piglet ? null : (T, hp) => {
                    for (const side of [-1, 1]) {
                        hp.add(makeTube(T, [[side * 0.09, -0.08, -0.36], [side * 0.18, -0.02, -0.42], [side * 0.20, 0.10, -0.38]], (t) => 0.028 * (1 - 0.55 * t), tusk, 6, 5));
                    }
                },
                tailBase: [0.02, 0.62],
                buildTail: (T, tp) => tp.add(makeTube(T, [[0, 0, 0], [0, -0.18, 0.14], [0, -0.26, 0.08]], () => 0.032, coat, 6, 5)),
                frontLeg: { x: 0.19, y: 0.50, z: -0.32, upperLen: 0.26, lowerLen: 0.24, upperR: 0.09, lowerR: 0.055, upperMat: coat, lowerMat: coat, pawMat: createSolidMat(THREE, "#221E1B", 0.6) },
                rearLeg: { x: 0.19, y: 0.50, z: 0.32, upperLen: 0.26, lowerLen: 0.24, upperR: 0.10, lowerR: 0.055, upperMat: coat, lowerMat: coat, pawMat: createSolidMat(THREE, "#221E1B", 0.6) },
                fallSideY: 0.28
            });
            if (piglet) rig.root.scale.setScalar(0.56);
            return rig;
        }
        case "n-beast-lynx":
            return makeBigCat(THREE, { coatHex: "#BC9870", streakHex: "#7A5D40", spots: { color: "#523D2B", count: 32, radius: 5 }, earTufts: true, bobtail: true, scale: 0.78, seed: 309 });
        case "n-beast-leopard":
            return makeBigCat(THREE, { coatHex: "#D4A34F", streakHex: "#8F6A2B", rosettes: { color: "#2A2218", inner: "#B98639", count: 42, radius: 8 }, seed: 313 });
        case "n-beast-tiger":
            return makeBigCat(THREE, { coatHex: "#D46E2B", streakHex: "#9C4618", stripes: { color: "#1C1814", count: 10, width: 7.5, len: 0.52 }, scale: 1.06, seed: 317 });
        case "n-beast-cougar":
            return makeBigCat(THREE, { coatHex: "#BA8E5E", streakHex: "#8A623B", eyeHex: "#D9B94E", seed: 321 });
        case "n-beast-snow-leopard":
            return makeBigCat(THREE, { coatHex: "#CFCFC9", streakHex: "#8F9296", rosettes: { color: "#36383C", inner: "#B9BAB5", count: 38, radius: 9 }, eyeHex: "#8DA8B8", seed: 325 });
        case "n-beast-hyena": {
            const coat = createHideMat(THREE, "#9E8D70", { seed: 421, stripes: { color: "#43382C", count: 8, width: 7, len: 0.45 }, variation: 20 });
            const dark = createHideMat(THREE, "#3E342A", { seed: 422 });
            return buildQuad(THREE, {
                hipY: 0.78,
                chestR: [0.30, 0.34, 0.36], chestPos: [0.10, -0.34],
                barrelR: [0.26, 0.28, 0.38], barrelPos: [0.02, 0.02],
                rumpR: [0.25, 0.25, 0.30], rumpPos: [-0.08, 0.32],
                bodyMat: coat, muzzleMat: dark,
                extraBody: (T, bp) => {
                    const mane = makeEllipsoid(T, 0.07, 0.14, 0.38, dark, 8, 6);
                    mane.position.set(0, 0.34, -0.18);
                    bp.add(mane);
                },
                neckBase: [0.18, -0.48],
                neckPts: [[0, 0, 0], [0, 0.18, -0.22], [0, 0.28, -0.36]],
                neckRadiusFn: (t) => 0.20 * (1 - 0.2 * t),
                skullR: [0.17, 0.16, 0.20], muzzleLen: 0.19, muzzleR0: 0.11, muzzleR1: 0.075, fangs: 1.1,
                earPos: [0.13, 0.13, 0.03], earR: [0.065, 0.095, 0.04], earOffset: [0.03, 0.05, 0], earRot: [0, 0, -0.25],
                tailBase: [-0.08, 0.56],
                buildTail: (T, tp) => tp.add(makeTube(T, [[0, 0, 0], [0, -0.22, 0.20], [0, -0.36, 0.26]], () => 0.075, dark, 6, 5)),
                frontLeg: { x: 0.17, y: 0.72, z: -0.32, upperLen: 0.38, lowerLen: 0.34, upperR: 0.088, lowerR: 0.055, upperMat: coat, lowerMat: dark, pawMat: dark },
                rearLeg: { x: 0.17, y: 0.58, z: 0.32, upperLen: 0.30, lowerLen: 0.28, upperR: 0.095, lowerR: 0.052, upperMat: coat, lowerMat: dark, pawMat: dark },
                fallSideY: 0.28
            });
        }
        case "n-beast-wolverine": {
            const coat = createHideMat(THREE, "#3E2C20", { seed: 431, streakColor: "#261A12", variation: 18 });
            const band = createHideMat(THREE, "#C29C58", { seed: 432, variation: 12 });
            return buildQuad(THREE, {
                hipY: 0.56,
                chestR: [0.30, 0.28, 0.34], chestPos: [0.02, -0.28],
                barrelR: [0.31, 0.28, 0.40], barrelPos: [0.0, 0.02],
                rumpR: [0.30, 0.28, 0.32], rumpPos: [0.02, 0.32],
                bodyMat: coat,
                extraBody: (T, bp) => {
                    for (const side of [-1, 1]) {
                        const stripe = makeEllipsoid(T, 0.075, 0.075, 0.54, band, 8, 6);
                        stripe.position.set(side * 0.25, 0.08, 0.02);
                        bp.add(stripe);
                    }
                },
                neckBase: [0.06, -0.44],
                neckPts: [[0, 0, 0], [0, 0.04, -0.18], [0, 0.05, -0.28]],
                neckRadiusFn: (t) => 0.19 * (1 - 0.15 * t),
                skullR: [0.16, 0.14, 0.18], muzzleLen: 0.14, muzzleR0: 0.09, muzzleR1: 0.062, muzzleMat: band, fangs: 0.9,
                earPos: [0.13, 0.12, 0.02], earR: [0.048, 0.052, 0.036], earOffset: [0.02, 0.02, 0], earRot: [0, 0, -0.2],
                tailBase: [0.02, 0.58],
                buildTail: (T, tp) => tp.add(makeTube(T, [[0, 0, 0], [0, -0.12, 0.26], [0, -0.18, 0.42]], (t) => 0.10 * (1 - 0.3 * t), coat, 6, 6)),
                frontLeg: { x: 0.20, y: 0.44, z: -0.26, upperLen: 0.22, lowerLen: 0.22, upperR: 0.095, lowerR: 0.068, upperMat: coat, lowerMat: coat, pawMat: createSolidMat(THREE, "#1A1715", 0.5) },
                rearLeg: { x: 0.20, y: 0.44, z: 0.28, upperLen: 0.22, lowerLen: 0.22, upperR: 0.10, lowerR: 0.068, upperMat: coat, lowerMat: coat, pawMat: createSolidMat(THREE, "#1A1715", 0.5) },
                fallSideY: 0.26
            });
        }
        case "n-beast-hippo":
        case "n-beast-hippo-calf": {
            const calf = id === "n-beast-hippo-calf";
            const hide = createHideMat(THREE, calf ? "#7E727C" : "#6A5E6A", { seed: calf ? 445 : 441, streakColor: "#4F454F", roughness: 0.62, variation: 18 });
            const pink = createHideMat(THREE, "#A87C82", { seed: 442, roughness: 0.65 });
            const rig = buildQuad(THREE, {
                hipY: 0.84,
                chestR: [0.56, 0.48, 0.56], chestPos: [0.0, -0.44],
                barrelR: [0.60, 0.52, 0.66], barrelPos: [0.0, 0.02],
                rumpR: [0.56, 0.48, 0.52], rumpPos: [0.0, 0.48],
                bodyMat: hide, bellyMat: pink,
                neckBase: [0.04, -0.78],
                neckPts: [[0, 0, 0], [0, 0.04, -0.22], [0, 0.06, -0.34]],
                neckRadiusFn: () => 0.36,
                skullR: [0.32, 0.26, 0.28], muzzleLen: 0.36, muzzleR0: 0.28, muzzleR1: 0.25, muzzleDrop: -0.02, muzzleMat: pink, fangs: 1.5,
                earPos: [0.22, 0.24, 0.08], earR: [0.06, 0.085, 0.045], earOffset: [0.02, 0.05, 0], earRot: [0, 0, -0.2],
                tailBase: [0.02, 0.92],
                buildTail: (T, tp) => tp.add(makeEllipsoid(T, 0.06, 0.14, 0.06, hide, 6, 5)),
                frontLeg: { x: 0.34, y: 0.62, z: -0.46, upperLen: 0.32, lowerLen: 0.30, upperR: 0.18, lowerR: 0.15, upperMat: hide, lowerMat: hide, pawMat: hide, pawScale: [1.05, 0.55, 1.05] },
                rearLeg: { x: 0.34, y: 0.62, z: 0.46, upperLen: 0.32, lowerLen: 0.30, upperR: 0.19, lowerR: 0.15, upperMat: hide, lowerMat: hide, pawMat: hide, pawScale: [1.05, 0.55, 1.05] },
                aquatic: true, waterY: -0.10, waterR: [1.55, 1.95], waterTint: "#38524A", fallSideY: 0.42
            });
            if (calf) rig.root.scale.setScalar(0.56);
            return rig;
        }
        case "n-beast-elephant": {
            const hide = createHideMat(THREE, "#7D7B78", { seed: 451, streakColor: "#5C5A56", roughness: 0.92, bumpScale: 0.06, variation: 22 });
            const ivory = createSolidMat(THREE, "#F0EBDD", 0.34);
            const rig = buildQuad(THREE, {
                hipY: 1.48,
                chestR: [0.68, 0.66, 0.62], chestPos: [0.08, -0.50],
                barrelR: [0.70, 0.64, 0.72], barrelPos: [0.04, 0.02],
                rumpR: [0.62, 0.58, 0.56], rumpPos: [-0.02, 0.54],
                bodyMat: hide,
                neckBase: [0.16, -0.86],
                neckPts: [[0, 0, 0], [0, 0.06, -0.22], [0, 0.10, -0.34]],
                neckRadiusFn: () => 0.40,
                skullR: [0.40, 0.42, 0.36], muzzleLen: 0.10, muzzleR0: 0.22, muzzleR1: 0.14,
                earPos: [0.34, 0.12, 0.14], earR: [0.10, 0.48, 0.42], earOffset: [0.18, -0.02, 0.12], earRot: [0.1, 0.48, -0.25],
                extraHead: (T, hp) => {
                    for (const side of [-1, 1]) {
                        hp.add(makeTube(T, [[side * 0.20, -0.14, -0.28], [side * 0.24, -0.32, -0.68], [side * 0.20, -0.22, -1.04]], (t) => 0.068 * (1 - 0.68 * t), ivory, 8, 6));
                    }
                    const trunkPivot = new THREE.Group();
                    trunkPivot.position.set(0, -0.06, -0.30);
                    trunkPivot.add(makeTube(T, [[0, 0, 0], [0, -0.45, -0.20], [0, -0.92, -0.26], [0, -1.18, -0.10]], (t) => 0.16 * (1 - 0.52 * t), hide, 10, 8));
                    hp.add(trunkPivot);
                    return { trunkPivot };
                },
                tailBase: [-0.04, 0.98],
                buildTail: (T, tp) => tp.add(makeTube(T, [[0, 0, 0], [0, -0.38, 0.12], [0, -0.78, 0.14]], (t) => 0.045 + 0.02 * (t > 0.8 ? 1 : 0), hide, 6, 5)),
                frontLeg: { x: 0.36, y: 1.18, z: -0.52, upperLen: 0.60, lowerLen: 0.58, upperR: 0.22, lowerR: 0.19, upperMat: hide, lowerMat: hide, pawMat: ivory, pawScale: [1.0, 0.35, 1.0] },
                rearLeg: { x: 0.34, y: 1.16, z: 0.52, upperLen: 0.58, lowerLen: 0.58, upperR: 0.23, lowerR: 0.19, upperMat: hide, lowerMat: hide, pawMat: ivory, pawScale: [1.0, 0.35, 1.0] },
                fallSideY: 0.52, fallCenterZ: 0.18
            });
            rig.root.scale.setScalar(1.36);
            return rig;
        }
        case "n-beast-walrus":
            return buildWalrus(THREE);
        case "n-beast-adder":
            return buildSnake(THREE, { baseHex: "#6F6A4A", bandHex: "#302D1E", radius: 0.13, segLen: 0.28, segCount: 6, seed: 601 });
        case "n-beast-cobra":
            return buildSnake(THREE, { baseHex: "#B59763", bandHex: "#5E492B", radius: 0.13, segLen: 0.28, segCount: 6, hood: true, seed: 611 });
        case "n-beast-giant-snake":
            return buildSnake(THREE, { baseHex: "#4B5E38", bandHex: "#242B1E", radius: 0.22, segLen: 0.42, segCount: 7, aquatic: true, seed: 621 });
        case "n-beast-brown-snake":
            return buildSnake(THREE, { baseHex: "#8C623D", bandHex: "#5C3D22", radius: 0.11, segLen: 0.28, segCount: 6, seed: 631 });
        case "n-beast-scorpion":
            return buildScorpion(THREE);
        case "n-beast-mosquito-swarm":
            return buildMosquitoSwarm(THREE);
        case "n-beast-eagle":
            return buildEagle(THREE);
        case "n-beast-cassowary":
            return buildCassowary(THREE);
        default:
            return buildSignProp(THREE, id);
    }
}

// ---------------------------------------------------------------------------
// Pose & Gait Animator
// ---------------------------------------------------------------------------

function setSubmerged(rig, hidden) {
    rig.root.traverse((o) => {
        if (o.userData?.submergedHide) o.visible = !hidden;
    });
    if (rig.waterDisc) rig.waterDisc.visible = hidden;
}

function resetRig(rig) {
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    setSubmerged(rig, false);
    if (rig.bodyPivot) {
        rig.bodyPivot.position.set(0, rig.restHipY ?? 0, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
    }
    if (rig.neckPivot) rig.neckPivot.rotation.set(0, 0, 0);
    if (rig.headPivot) rig.headPivot.rotation.set(0, 0, 0);
    if (rig.jawPivot) rig.jawPivot.rotation.set(0, 0, 0);
    if (rig.trunkPivot) rig.trunkPivot.rotation.set(0, 0, 0);
    if (rig.tailPivot) rig.tailPivot.rotation.set(0, 0, 0);
    if (rig.ears) for (const e of rig.ears) e.rotation.set(0, 0, 0);
    if (rig.wings) for (const w of rig.wings) w.rotation.set(0, 0, 0);
    if (rig.legs) {
        for (const leg of rig.legs) {
            if (leg.hip) {
                leg.hip.rotation.set(0, 0, 0);
                leg.knee.rotation.set(0, 0, 0);
            } else {
                leg.rotation.set(0, 0, 0);
            }
        }
    }
}

export function applyBeastPose(rig, id, anim, frameIdx, totalFrames) {
    resetRig(rig);
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const angle = t * Math.PI * 2;
    const wave = totalFrames === 2 ? Math.cos(angle) : Math.sin(angle);

    if (rig.kind === "den") {
        rig.eyes.visible = anim === "occupied" && frameIdx === 1;
        return;
    }
    if (rig.kind === "tracks") {
        for (const [k, m] of Object.entries(rig.groups)) {
            const on = k === (anim === "idle" ? "paw" : anim);
            m.visible = on;
            if (on) {
                const s = totalFrames > 1 && frameIdx === 1 ? 1.04 : 1.0;
                m.scale.set(s, 1, s);
                m.rotation.y = totalFrames > 1 && frameIdx === 1 ? 0.08 : 0;
                m.material.opacity = totalFrames > 1 && frameIdx === 1 ? 0.78 : 1.0;
            }
        }
        return;
    }
    if (rig.kind === "bones") {
        rig.ribGroup.visible = anim === "idle" || anim === "ribcage";
        rig.skullGroup.visible = anim === "skull";
        rig.scatteredGroup.visible = anim === "scattered";
        return;
    }
    if (rig.kind === "swarm") {
        const tight = anim === "threaten" || anim === "attack";
        const low = anim === "sleep" || anim === "fall";
        rig.bodyPivot.position.y = low ? 0.25 + wave * 0.03 : anim === "eat" ? 0.45 + wave * 0.04 : 0.78 + wave * 0.08;
        for (const b of rig.bugs) {
            const [bx, by, bz] = b.userData.base;
            const p = b.userData.phase + angle;
            const sc = tight ? 0.65 : low ? 0.85 : 1.0;
            b.position.set(bx * sc + Math.cos(p) * 0.14, by * (low ? 0.35 : sc) + Math.sin(p * 2) * 0.08, bz * sc + Math.sin(p) * 0.14);
            b.rotation.y = p;
        }
        return;
    }
    if (rig.kind === "croc") {
        rig.upperJaw.rotation.x = 0;
        rig.lowerJaw.rotation.x = 0;
        rig.tailSegs.forEach((s) => s.rotation.set(0, 0, 0));
        if (anim === "water") {
            setSubmerged(rig, true);
            rig.bodyPivot.position.y = -0.14 + wave * 0.02;
            rig.tailSegs[0].rotation.y = wave * 0.18;
            rig.tailSegs[1].rotation.y = -wave * 0.18;
            if (rig.waterDisc) rig.waterDisc.scale.setScalar(0.95 + wave * 0.07);
        } else if (anim === "walk" || anim === "creep" || anim === "run" || anim === "flee") {
            const amp = anim === "run" || anim === "flee" ? 0.32 : anim === "creep" ? 0.14 : 0.22;
            rig.legs.forEach((l, i) => { l.rotation.y = Math.sin(angle + (i % 2) * Math.PI) * amp; });
            rig.tailSegs.forEach((s, i) => { s.rotation.y = Math.sin(angle - i * 0.8) * amp * 0.85; });
            rig.bodyPivot.position.y = rig.restHipY - (anim === "creep" ? 0.08 : 0);
        } else if (anim === "threaten" || anim === "attack") {
            const pulse = frameIdx === 1 ? 0.14 : frameIdx === 2 ? -0.04 : 0;
            const open = (anim === "attack" ? 0.48 : 0.38) + pulse;
            rig.upperJaw.rotation.x = open;
            rig.lowerJaw.rotation.x = -open * 0.55;
            rig.tailSegs[0].rotation.y = (frameIdx % 2 === 0 ? -1 : 1) * 0.20;
            rig.tailSegs[1].rotation.y = (frameIdx % 2 === 0 ? 1 : -1) * 0.24;
            rig.bodyPivot.position.y = rig.restHipY + (anim === "attack" ? 0.06 : 0.02 + pulse * 0.2);
            rig.bodyPivot.position.z = anim === "attack" ? -0.18 * (frameIdx / Math.max(1, totalFrames - 1)) : 0;
        } else if (anim === "eat") {
            rig.headPivot.rotation.x = -0.16;
            rig.lowerJaw.rotation.x = frameIdx === 1 ? -0.22 : -0.04;
        } else if (anim === "sleep") {
            rig.bodyPivot.position.y = 0.20 + wave * 0.018;
            rig.tailSegs[0].rotation.y = 0.25 + wave * 0.06;
            rig.tailSegs[1].rotation.y = 0.22 + wave * 0.05;
        } else if (anim === "fall") {
            const k = (frameIdx + 1) / totalFrames;
            rig.root.rotation.z = k * (Math.PI * 0.88);
            rig.root.position.y = k * 0.36;
        } else {
            rig.headPivot.rotation.y = wave * 0.10;
            rig.lowerJaw.rotation.x = wave > 0 ? -0.06 : 0;
            rig.tailSegs[0].rotation.y = wave * 0.12;
        }
        return;
    }
    if (rig.kind === "walrus") {
        if (anim === "water") {
            setSubmerged(rig, true);
            rig.bodyPivot.position.y = -0.10 + wave * 0.03;
            rig.headPivot.rotation.set(0.16 + wave * 0.08, wave * 0.14, 0);
            if (rig.waterDisc) rig.waterDisc.scale.setScalar(0.95 + wave * 0.07);
        } else if (anim === "walk" || anim === "run" || anim === "creep" || anim === "flee") {
            const amp = anim === "run" || anim === "flee" ? 0.34 : 0.22;
            rig.flippers[0].rotation.y = Math.sin(angle) * amp;
            rig.flippers[1].rotation.y = -Math.sin(angle) * amp;
            rig.bodyPivot.position.y = rig.restHipY + Math.abs(Math.sin(angle)) * 0.06;
        } else if (anim === "threaten" || anim === "attack") {
            const l = frameIdx / Math.max(1, totalFrames - 1);
            rig.headPivot.rotation.x = anim === "threaten" ? 0.28 + (frameIdx === 1 ? 0.18 : -0.06) : -0.16 - l * 0.26;
            rig.bodyPivot.rotation.x = anim === "threaten" ? 0.16 + (frameIdx === 1 ? 0.08 : 0) : -0.10 - l * 0.14;
            rig.bodyPivot.position.z = anim === "attack" ? -0.22 * l : 0;
            rig.flippers[0].rotation.y = (frameIdx % 2 === 0 ? -1 : 1) * 0.18;
        } else if (anim === "eat") {
            rig.headPivot.rotation.x = -0.28 + wave * 0.14;
            rig.bodyPivot.position.y = rig.restHipY + wave * 0.02;
        } else if (anim === "sleep") {
            rig.bodyPivot.position.y = 0.42 + wave * 0.026;
            rig.headPivot.rotation.y = 0.35 + wave * 0.08;
        } else if (anim === "fall") {
            const k = (frameIdx + 1) / totalFrames;
            rig.root.rotation.z = k * (Math.PI * 0.5);
            rig.root.position.set(k * 0.32, k * 0.44, 0);
        } else {
            rig.bodyPivot.position.y = rig.restHipY + wave * 0.025;
            rig.headPivot.rotation.y = wave * 0.18;
        }
        return;
    }
    if (rig.kind === "snake") {
        if (rig.hoodGroup) rig.hoodGroup.visible = anim === "threaten" || anim === "attack";
        const coiled = anim === "idle" || anim === "sleep";
        if (anim === "water") {
            setSubmerged(rig, true);
            rig.bodyPivot.position.set(0, -0.08, -0.75);
            rig.segs.forEach((s, i) => {
                s.rotation.set(i === 0 ? 0.28 : 0, (totalFrames === 2 ? Math.cos(angle + i * 1.1) : Math.sin(angle + i * 1.1)) * 0.48, 0);
            });
            return;
        }
        if (coiled) {
            // Broader alert S-curve coil (readable silhouette at 1x zoom)
            const sYaws = [0.45, -0.78, 0.85, -0.72, 0.58, -0.45, 0.38];
            rig.bodyPivot.position.set(0, anim === "sleep" ? -0.02 + wave * 0.015 : wave * 0.012, -0.36);
            rig.segs.forEach((s, i) => {
                const baseYaw = sYaws[i] ?? (i % 2 === 0 ? 0.45 : -0.45);
                const sway = i === 0 ? wave * 0.22 : (i === 1 ? -wave * 0.10 : (anim === "sleep" ? wave * 0.05 : 0));
                const pitch = i === 0 && anim === "idle" ? 0.24 + wave * 0.06 : 0;
                s.rotation.set(pitch, baseYaw + sway, 0);
            });
        } else if (anim === "threaten" || anim === "attack") {
            const sway = frameIdx === 1 ? 0.24 : frameIdx === 2 ? -0.22 : 0;
            rig.segs[0].rotation.set(anim === "attack" ? -0.35 : 0.85, sway, 0);
            rig.segs[1].rotation.set(anim === "attack" ? -0.22 : -0.42, 0.45 - sway * 0.6, 0);
            rig.segs[2].rotation.set(0, -0.55 + sway * 0.5, 0);
            rig.bodyPivot.position.set(0, anim === "attack" ? 0.14 : 0.32 + (frameIdx === 1 ? 0.04 : 0), anim === "attack" ? -0.22 * (frameIdx / Math.max(1, totalFrames - 1)) : -0.55);
        } else if (anim === "eat") {
            rig.bodyPivot.position.z = -0.45;
            rig.segs.forEach((s, i) => s.rotation.set(i === 0 ? -0.18 + wave * 0.14 : 0, (i === 1 ? 0.55 : -0.42) + wave * 0.08, 0));
        } else if (anim === "fall") {
            const k = (frameIdx + 1) / totalFrames;
            rig.bodyPivot.position.z = -0.78;
            rig.segs.forEach((s, i) => s.rotation.set(0, (i % 2 === 0 ? 0.45 : -0.45) * k, k * 0.6));
        } else {
            const amp = anim === "run" || anim === "flee" ? 0.65 : anim === "creep" ? 0.32 : 0.48;
            rig.bodyPivot.position.z = -0.75;
            rig.segs.forEach((s, i) => s.rotation.set(0, Math.sin(angle - i * 0.9) * amp, 0));
        }
        return;
    }
    if (rig.kind === "scorpion") {
        if (anim === "threaten" || anim === "attack") {
            const p = frameIdx / Math.max(1, totalFrames - 1);
            rig.pincers[0].rotation.y = -0.38 - (frameIdx === 1 ? 0.22 : 0);
            rig.pincers[1].rotation.y = 0.38 + (frameIdx === 1 ? 0.22 : 0);
            rig.tailPivot.rotation.x = anim === "attack" ? -0.10 - p * 0.68 : -0.18 - (frameIdx === 1 ? 0.24 : 0);
        } else if (anim === "walk" || anim === "run" || anim === "creep" || anim === "flee") {
            const amp = anim === "run" || anim === "flee" ? 0.35 : 0.22;
            rig.legs.forEach((l, i) => { l.rotation.y = Math.sin(angle + i * 1.1) * amp; });
        } else if (anim === "sleep") {
            rig.bodyPivot.position.y = 0.12 + wave * 0.022;
            rig.tailPivot.rotation.x = 0.48 + wave * 0.10;
        } else if (anim === "fall") {
            const k = (frameIdx + 1) / totalFrames;
            rig.bodyPivot.position.y = 0.22 - k * 0.10;
            rig.root.rotation.z = k * (Math.PI * 0.72);
            rig.tailPivot.rotation.x = 0.48 * k;
        } else if (anim === "eat") {
            rig.pincers[0].rotation.y = 0.22 + wave * 0.22;
            rig.pincers[1].rotation.y = -0.22 - wave * 0.22;
        } else {
            rig.tailPivot.rotation.x = wave * 0.16;
            rig.pincers[0].rotation.y = wave * 0.16;
            rig.pincers[1].rotation.y = -wave * 0.16;
        }
        return;
    }
    if (rig.kind === "eagle") {
        const airborne = anim === "run" || anim === "flee" || anim === "attack";
        const mantle = anim === "threaten" ? -0.45 - (frameIdx === 1 ? 0.24 : frameIdx === 2 ? -0.12 : 0) : 1.05;
        rig.wings[0].rotation.z = airborne ? 0.18 + Math.sin(angle) * 0.48 : mantle;
        rig.wings[1].rotation.z = airborne ? -(0.18 + Math.sin(angle) * 0.48) : -mantle;
        if (airborne) {
            rig.bodyPivot.position.y = 1.05 + Math.sin(angle) * 0.12;
            rig.bodyPivot.rotation.x = anim === "attack" ? -0.48 : -0.18;
        } else if (anim === "walk" || anim === "creep") {
            const hop = Math.abs(Math.sin(angle));
            rig.bodyPivot.position.y = 0.62 + hop * (anim === "creep" ? 0.06 : 0.14);
            rig.bodyPivot.rotation.x = anim === "creep" ? -0.20 : 0.08 * Math.cos(angle);
            rig.headPivot.rotation.y = Math.sin(angle) * 0.24;
        } else if (anim === "eat") {
            rig.headPivot.rotation.x = -0.45 + wave * 0.20;
            rig.bodyPivot.position.y = 0.62 + wave * 0.02;
        } else if (anim === "threaten") {
            rig.bodyPivot.position.y = 0.62 + (frameIdx === 1 ? 0.08 : 0);
            rig.headPivot.rotation.x = 0.16 + (frameIdx === 1 ? 0.14 : 0);
        } else if (anim === "sleep") {
            rig.headPivot.rotation.y = 0.9 + wave * 0.10;
            rig.bodyPivot.position.y = 0.50 + wave * 0.024;
        } else if (anim === "fall") {
            const k = (frameIdx + 1) / totalFrames;
            rig.root.rotation.z = k * (Math.PI / 2);
            rig.root.position.set(k * 0.42, k * 0.22, 0);
        } else {
            rig.headPivot.rotation.y = wave * 0.26;
            rig.bodyPivot.position.y = 0.62 + wave * 0.02;
        }
        return;
    }
    if (rig.kind === "cassowary") {
        if (anim === "walk" || anim === "run" || anim === "creep" || anim === "flee") {
            const amp = anim === "run" || anim === "flee" ? 0.52 : 0.30;
            rig.legs[0].hip.rotation.x = Math.sin(angle) * amp;
            rig.legs[1].hip.rotation.x = -Math.sin(angle) * amp;
            rig.bodyPivot.position.y = rig.restHipY + Math.abs(Math.cos(angle)) * 0.05;
        } else if (anim === "attack") {
            const k = frameIdx === 1 ? 1.0 : frameIdx === 2 ? 0.45 : 0.2;
            rig.legs[0].hip.rotation.x = 0.95 * k;
            rig.bodyPivot.position.y = rig.restHipY + 0.24 * k;
            rig.bodyPivot.rotation.x = 0.22 * k;
        } else if (anim === "threaten") {
            const dip = frameIdx === 1 ? -0.58 : frameIdx === 2 ? -0.22 : -0.35;
            rig.neckPivot.rotation.x = dip;
            rig.bodyPivot.position.y = rig.restHipY + (frameIdx === 1 ? 0.06 : 0);
        } else if (anim === "eat") {
            rig.neckPivot.rotation.x = -0.85 + wave * 0.24;
            rig.bodyPivot.position.y = rig.restHipY + wave * 0.02;
        } else if (anim === "sleep") {
            rig.bodyPivot.position.y = 0.48 + wave * 0.024;
            rig.neckPivot.rotation.x = -0.55 + wave * 0.08;
        } else if (anim === "fall") {
            const k = (frameIdx + 1) / totalFrames;
            rig.root.rotation.z = k * (Math.PI / 2);
            rig.root.position.set(k * 0.65, k * 0.28, 0);
        } else {
            rig.bodyPivot.position.y = rig.restHipY + wave * 0.022;
            rig.neckPivot.rotation.y = wave * 0.16;
        }
        return;
    }

    // Standard articulated quadruped animations (wolves, bears, cats, boar, hyena, wolverine, hippo, elephant)
    if (anim === "water") {
        setSubmerged(rig, true);
        rig.bodyPivot.position.y = rig.waterY + wave * 0.03;
        rig.neckPivot.rotation.set(rig.waterNeckRotX + wave * 0.06, wave * 0.10, 0);
        if (rig.waterDisc) rig.waterDisc.scale.setScalar(0.95 + wave * 0.07);
    } else if (anim === "idle") {
        rig.bodyPivot.position.y = rig.restHipY + (frameIdx === 1 ? 0.018 : 0);
        rig.headPivot.rotation.y = frameIdx === 0 ? -0.14 : 0.14;
        rig.tailPivot.rotation.z = frameIdx === 0 ? -0.15 : 0.15;
    } else if (anim === "creep") {
        rig.bodyPivot.position.y = rig.restHipY - 0.16;
        rig.neckPivot.rotation.x = -0.26;
        rig.headPivot.rotation.x = 0.18;
        for (let i = 0; i < 4; i++) {
            const p = angle + i * (Math.PI * 0.5);
            rig.legs[i].hip.rotation.x = Math.sin(p) * 0.22;
            rig.legs[i].knee.rotation.x = -Math.max(0, Math.cos(p)) * 0.30;
        }
    } else if (anim === "eat") {
        rig.neckPivot.rotation.x = -0.78 - frameIdx * 0.10;
        rig.headPivot.rotation.x = 0.28;
        rig.jawPivot.rotation.x = frameIdx === 1 ? -0.22 : -0.04;
    } else if (anim === "sleep") {
        rig.bodyPivot.position.y = rig.restHipY * 0.42 + wave * 0.03;
        rig.neckPivot.rotation.x = -0.35 + wave * 0.04;
        rig.headPivot.rotation.y = 0.42 + wave * 0.06;
        rig.tailPivot.rotation.z = wave * 0.08;
        for (const leg of rig.legs) {
            leg.hip.rotation.x = -0.65;
            leg.knee.rotation.x = 0.95;
        }
    } else if (anim === "threaten") {
        const pulse = frameIdx === 1 ? 1.0 : frameIdx === 2 ? 0.35 : 0.0;
        if (rig.rearUpOnThreaten) {
            rig.bodyPivot.rotation.x = 0.62 + pulse * 0.16;
            rig.bodyPivot.position.y = rig.restHipY + 0.26 + pulse * 0.10;
            rig.legs[0].hip.rotation.x = 0.78 + pulse * 0.22;
            rig.legs[1].hip.rotation.x = 0.92 - pulse * 0.20;
            rig.legs[0].knee.rotation.x = -0.55;
            rig.legs[1].knee.rotation.x = -0.55;
            rig.jawPivot.rotation.x = -0.36 - pulse * 0.18;
        } else {
            rig.neckPivot.rotation.x = -0.24 - pulse * 0.12;
            rig.headPivot.rotation.set(0.18, (frameIdx % 2 === 0 ? -1 : 1) * 0.10, 0);
            rig.jawPivot.rotation.x = -0.34 - pulse * 0.18;
            rig.bodyPivot.position.z = -0.06 * pulse;
            if (rig.trunkPivot) rig.trunkPivot.rotation.x = 0.95 + pulse * 0.35;
            if (rig.ears) for (const e of rig.ears) e.rotation.z = e === rig.ears[0] ? -0.35 - pulse * 0.18 : 0.35 + pulse * 0.18;
        }
    } else if (anim === "attack") {
        const l = frameIdx / Math.max(1, totalFrames - 1);
        rig.bodyPivot.position.set(0, rig.restHipY + (frameIdx === 1 ? 0.14 : 0), -0.18 * l);
        rig.bodyPivot.rotation.x = -0.18 * l;
        rig.jawPivot.rotation.x = -0.55;
        if (rig.trunkPivot) rig.trunkPivot.rotation.x = -0.45 + l * 0.95;
        rig.legs[0].hip.rotation.x = 0.48 * l;
        rig.legs[1].hip.rotation.x = 0.48 * l;
    } else if (anim === "walk" || anim === "run" || anim === "flee") {
        const fast = anim === "run" || anim === "flee";
        const amp = fast ? 0.48 : 0.30;
        const phases = fast ? [0, 0.15, 0.5, 0.65] : [0, 0.5, 0.25, 0.75];
        for (let i = 0; i < 4; i++) {
            const p = (t + phases[i]) * Math.PI * 2;
            rig.legs[i].hip.rotation.x = Math.sin(p) * amp;
            rig.legs[i].knee.rotation.x = -Math.max(0, Math.cos(p)) * amp * 0.95;
        }
        rig.bodyPivot.position.y = rig.restHipY + (fast ? Math.max(0, Math.sin(angle)) * 0.10 : Math.sin(angle * 2) * 0.02);
        if (anim === "flee") rig.tailPivot.rotation.x = 0.35;
        else rig.tailPivot.rotation.z = Math.sin(angle) * 0.20;
    } else if (anim === "fall") {
        const k = (frameIdx + 1) / totalFrames;
        rig.root.rotation.z = k * (Math.PI / 2);
        rig.root.position.set(k * rig.restHipY * 0.85, k * rig.fallSideY, k * rig.fallCenterZ);
        for (const leg of rig.legs) leg.knee.rotation.x = -0.32 * k;
    }
}
