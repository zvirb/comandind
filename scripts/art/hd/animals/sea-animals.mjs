/**
 * GV64 — 3D HD PBR catalog, procedural marine/coastal materials, articulated rigs,
 * and pose/swim/splash animator for sharks, dolphins, killer whales and seals
 * (`art/shared/n-sea-<slug>/`).
 *
 * Facing convention matches render-animals.mjs:
 *   North = -Z, Up = +Y, East = +X, waterline at y = 0.
 * Zero team colour, zero blood, zero real-world emblems.
 * Note (M48 naming rule): the black-and-white cetacean is named `killer-whale`
 * throughout so it never collides with the 2050 aircraft name.
 * Pure ESM (no DOM imports at module evaluation time).
 */

export const SEA_DENSITY = 2;
export const SEA_DISPLAY_SCALE = 0.5;
export const SEA_PIXELS_PER_METER = 17.6;

export const SHARK_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    fin: Object.freeze({ frames: 4, fps: 6, loop: true }),
    shadow: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    rush: Object.freeze({ frames: 4, fps: 12, loop: true }),
    splash: Object.freeze({ frames: 4, fps: 10, loop: false }),
    turn: Object.freeze({ frames: 4, fps: 8, loop: true }),
    water: Object.freeze({ frames: 2, fps: 2.2, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 6, loop: false })
});

export const SHADOW_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    swim: Object.freeze({ frames: 4, fps: 6, loop: true }),
    rush: Object.freeze({ frames: 4, fps: 12, loop: true }),
    turn: Object.freeze({ frames: 4, fps: 8, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 5, loop: false })
});

export const DOLPHIN_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    swim: Object.freeze({ frames: 4, fps: 8, loop: true }),
    leap: Object.freeze({ frames: 4, fps: 10, loop: false }),
    circle: Object.freeze({ frames: 4, fps: 9, loop: true }),
    tow: Object.freeze({ frames: 4, fps: 8, loop: true }),
    splash: Object.freeze({ frames: 4, fps: 10, loop: false }),
    fall: Object.freeze({ frames: 3, fps: 6, loop: false })
});

export const DOLPHIN_PAIR_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    swim: Object.freeze({ frames: 4, fps: 8, loop: true }),
    leap: Object.freeze({ frames: 4, fps: 10, loop: false }),
    circle: Object.freeze({ frames: 4, fps: 9, loop: true }),
    splash: Object.freeze({ frames: 4, fps: 10, loop: false }),
    fall: Object.freeze({ frames: 3, fps: 6, loop: false })
});

export const KILLER_WHALE_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    fin: Object.freeze({ frames: 4, fps: 6, loop: true }),
    breathe: Object.freeze({ frames: 4, fps: 6, loop: false }),
    rush: Object.freeze({ frames: 4, fps: 11, loop: true }),
    beach: Object.freeze({ frames: 5, fps: 7, loop: false }),
    splash: Object.freeze({ frames: 4, fps: 10, loop: false }),
    water: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 5, loop: false })
});

export const SEAL_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    bark: Object.freeze({ frames: 3, fps: 6, loop: true }),
    look: Object.freeze({ frames: 3, fps: 3.5, loop: true }),
    slide: Object.freeze({ frames: 4, fps: 8, loop: false }),
    water: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    fall: Object.freeze({ frames: 3, fps: 6, loop: false })
});

export const SEAL_ROCK_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.5, loop: true }),
    rest: Object.freeze({ frames: 2, fps: 1.0, loop: true }),
    bark: Object.freeze({ frames: 3, fps: 6, loop: true }),
    scatter: Object.freeze({ frames: 4, fps: 9, loop: false })
});

export const SPLASH_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    small: Object.freeze({ frames: 4, fps: 9, loop: false }),
    big: Object.freeze({ frames: 4, fps: 10, loop: false }),
    ring: Object.freeze({ frames: 4, fps: 7, loop: false }),
    mist: Object.freeze({ frames: 4, fps: 6, loop: false }),
    wave: Object.freeze({ frames: 4, fps: 8, loop: false })
});

function spec(id, size, anims, {
    anchor = [0.5, 0.5],
    facings = 16,
    castShadow = false,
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

export const SEA_ANIMAL_SPECS = Object.freeze([
    spec("n-sea-shark", [96, 96], SHARK_ANIMS),
    spec("n-sea-shark-shadow", [92, 92], SHADOW_ANIMS, { contourWidth: 0 }),
    spec("n-sea-dolphin", [88, 88], DOLPHIN_ANIMS),
    spec("n-sea-dolphin-pair", [108, 108], DOLPHIN_PAIR_ANIMS),
    spec("n-sea-killer-whale", [164, 164], KILLER_WHALE_ANIMS),
    spec("n-sea-seal", [80, 80], SEAL_ANIMS, {
        anchor: [0.5, 0.56],
        castShadow: true,
        shadowAnims: ["idle", "rest", "bark", "look", "fall"]
    }),
    spec("n-sea-seal-rock", [108, 108], SEAL_ROCK_ANIMS, {
        anchor: [0.5, 0.56],
        castShadow: true,
        shadowAnims: ["idle", "rest", "bark"]
    }),
    spec("n-sea-splash", [88, 88], SPLASH_ANIMS, {
        facings: 1,
        contourWidth: 0
    })
]);

const SPEC_BY_ID = new Map(SEA_ANIMAL_SPECS.map((s) => [s.id, s]));

export function spriteJsonForSea(id) {
    const s = SPEC_BY_ID.get(id);
    if (!s) throw new Error(`Unknown sea animal sprite id: ${id}`);
    return {
        size: [...s.size],
        anchor: [...s.anchor],
        facings: s.facings,
        team: false,
        density: SEA_DENSITY,
        displayScale: SEA_DISPLAY_SCALE,
        animations: Object.fromEntries(
            Object.entries(s.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

// ---------------------------------------------------------------------------
// Deterministic RNG & Procedural Marine PBR Materials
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

function finishMat(THREE, colorCanvas, bumpCanvas, { roughness = 0.35, bumpScale = 0.02, metalness = 0.0 } = {}) {
    const map = new THREE.CanvasTexture(colorCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, metalness });
}

function createSkinMat(THREE, baseHex, {
    seed = 1,
    roughness = 0.28,
    bumpScale = 0.022,
    variation = 14,
    spots = null,
    mottleColor = null
} = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    cctx.fillStyle = baseHex;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 90; i++) {
        const d = (rng() - 0.5) * variation * 1.4;
        cctx.fillStyle = `rgba(${clampByte(br + d)},${clampByte(bg + d)},${clampByte(bb + d)},0.22)`;
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 10 + rng() * 26, 6 + rng() * 18, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
    }
    if (mottleColor) {
        cctx.fillStyle = mottleColor;
        for (let i = 0; i < 50; i++) {
            cctx.globalAlpha = 0.16 + rng() * 0.22;
            cctx.beginPath();
            cctx.ellipse(rng() * size, rng() * size, 8 + rng() * 22, 6 + rng() * 16, rng() * Math.PI, 0, Math.PI * 2);
            cctx.fill();
        }
        cctx.globalAlpha = 1;
    }
    if (spots) {
        cctx.fillStyle = spots.color;
        for (let i = 0; i < (spots.count || 65); i++) {
            const x = rng() * size;
            const y = rng() * size;
            const r = spots.minR + rng() * (spots.maxR - spots.minR);
            cctx.globalAlpha = spots.alpha ?? 0.6;
            cctx.beginPath();
            cctx.ellipse(x, y, r, r * (0.7 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
            cctx.fill();
        }
        cctx.globalAlpha = 1;
    }
    for (let i = 0; i < 700; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const b = 112 + Math.round(rng() * 32);
        bctx.fillStyle = `rgba(${b},${b},${b},0.32)`;
        bctx.fillRect(x, y, 2, 2);
    }
    return finishMat(THREE, color, bump, { roughness, bumpScale });
}

function createRockMat(THREE, seed = 701) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    cctx.fillStyle = "#766654";
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 160; i++) {
        const d = Math.round((rng() - 0.42) * 52);
        const r = clampByte(118 + d);
        const g = clampByte(102 + d);
        const b = clampByte(84 + d * 0.9);
        cctx.fillStyle = `rgba(${r},${g},${b},0.36)`;
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 8 + rng() * 28, 5 + rng() * 18, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
        const bv = 82 + Math.round(rng() * 96);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.4)`;
        bctx.beginPath();
        bctx.ellipse(rng() * size, rng() * size, 6 + rng() * 20, 4 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
        bctx.fill();
    }
    // Dry warm tan highlights + sparse olive kelp flecks
    for (let i = 0; i < 55; i++) {
        cctx.fillStyle = rng() < 0.72 ? "rgba(150,134,114,0.34)" : "rgba(62,74,48,0.35)";
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 4 + rng() * 12, 3 + rng() * 8, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
    }
    return finishMat(THREE, color, bump, { roughness: 0.62, bumpScale: 0.08 });
}

function makeFoamMat(THREE, opacity = 0.32, color = 0xf2f7fb) {
    return new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide
    });
}

function makeWaterTintMat(THREE, color = 0x1a485e, opacity = 0.30) {
    return new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide
    });
}

function makeEllipsoid(THREE, rx, ry, rz, mat, segW = 14, segH = 10) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segW, segH), mat);
    mesh.scale.set(rx, ry, rz);
    return mesh;
}

function makeTube(THREE, points, radiusFn, mat, tubular = 14, radial = 8) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geo = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
    const pos = geo.attributes.position;
    const frames = curve.computeFrenetFrames(tubular, false);
    const ring = radial + 1;
    const v = new THREE.Vector3();
    for (let i = 0; i <= tubular; i++) {
        const t = i / tubular;
        const p = curve.getPointAt(t);
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const r = Math.max(0.008, typeof radiusFn === "function" ? radiusFn(t) : radiusFn);
        for (let j = 0; j < ring; j++) {
            const idx = i * ring + j;
            const theta = (j / radial) * Math.PI * 2;
            const cos = Math.cos(theta);
            const sin = Math.sin(theta);
            v.copy(p).addScaledVector(N, r * cos).addScaledVector(B, r * sin);
            pos.setXYZ(idx, v.x, v.y, v.z);
        }
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}

function makeFinShape(THREE, pts, depth, mat) {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: depth * 0.42,
        bevelSize: depth * 0.25,
        bevelSegments: 2
    });
    geo.translate(0, 0, -depth / 2);
    // Rotate so shape +X goes along +Z (backward) and +Y goes +Y (up)
    geo.rotateY(-Math.PI / 2);
    return new THREE.Mesh(geo, mat);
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

function makeRippleGroup(THREE, radiusX, radiusZ, color = 0xdff2fa, opacity = 0.30) {
    const op = Math.min(opacity, 0.33);
    const grp = new THREE.Group();
    grp.userData.noShadow = true;
    const outerMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: op * 0.72, depthWrite: false, side: THREE.DoubleSide });
    const arcs = [
        { ir: 0.76, or: 0.96, start: 0.18, len: 1.38, mat: outerMat, sx: 1.0, sz: 1.0, y: 0.0 },
        { ir: 0.78, or: 0.98, start: 1.92, len: 1.48, mat: outerMat, sx: 1.0, sz: 1.0, y: 0.0 },
        { ir: 0.75, or: 0.95, start: 3.74, len: 1.24, mat: outerMat, sx: 1.0, sz: 1.0, y: 0.0 },
        { ir: 0.46, or: 0.58, start: 5.20, len: 1.18, mat: innerMat, sx: 0.86, sz: 0.86, y: 0.01 }
    ];
    arcs.forEach((a, idx) => {
        const geo = perturbArc(new THREE.RingGeometry(a.ir, a.or, 14, 1, a.start, a.len), idx * 1.3);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, a.mat);
        mesh.scale.set(radiusX * a.sx, 1, radiusZ * a.sz);
        mesh.position.y = a.y;
        mesh.userData.noShadow = true;
        grp.add(mesh);
    });
    return grp;
}

function makeVWake(THREE, length = 1.12, spread = 0.66, opacity = 0.32) {
    const grp = new THREE.Group();
    grp.userData.noShadow = true;
    const mat = makeFoamMat(THREE, Math.min(opacity, 0.33), 0xeef8fc);
    for (const side of [-1, 1]) {
        const arm = makeTube(
            THREE,
            [
                [0, 0.02, -0.08],
                [side * spread * 0.36, 0.02, length * 0.44],
                [side * spread * 0.86, 0.02, length]
            ],
            (t) => 0.095 * (1 - 0.62 * t) + 0.02,
            mat,
            10,
            6
        );
        arm.scale.y = 0.22;
        arm.userData.noShadow = true;
        grp.add(arm);
    }
    return grp;
}

function makeSplashCrown(THREE, radius = 0.7, height = 0.65, dropletCount = 10, { maxOpacity = 0.32 } = {}) {
    const grp = new THREE.Group();
    grp.userData.noShadow = true;
    const foamMat = makeFoamMat(THREE, maxOpacity, 0xf2f8fc);
    const softOp = maxOpacity <= 0.35 ? Math.min(maxOpacity * 0.55, 0.18) : Math.min(maxOpacity * 0.82, 0.68);
    const softMat = makeFoamMat(THREE, softOp, 0xd8eef7);

    const baseRing = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.45, radius * 1.12, 26).rotateX(-Math.PI / 2),
        softMat
    );
    baseRing.position.y = 0.03;
    baseRing.userData.noShadow = true;
    grp.add(baseRing);

    const jets = [];
    for (let i = 0; i < dropletCount; i++) {
        const ang = (i / dropletCount) * Math.PI * 2 + (i % 2) * 0.18;
        const h = height * (0.55 + (i % 3) * 0.24);
        const drop = makeEllipsoid(THREE, 0.075, 0.125, 0.075, foamMat, 10, 8);
        drop.position.set(Math.cos(ang) * radius * 0.72, h * 0.6, Math.sin(ang) * radius * 0.72);
        drop.rotation.set(Math.sin(ang) * 0.35, 0, -Math.cos(ang) * 0.35);
        drop.userData.noShadow = true;
        grp.add(drop);
        jets.push({ mesh: drop, ang, baseH: h, baseR: radius * 0.72 });
    }
    grp.userData.jets = jets;
    return grp;
}

function makeMistPlume(THREE, { maxOpacity = 0.32 } = {}) {
    const grp = new THREE.Group();
    grp.userData.noShadow = true;
    const puffs = [];
    for (let i = 0; i < 6; i++) {
        const rx = 0.12 + i * 0.034;
        const ry = 0.14 + i * 0.038;
        const rz = 0.12 + i * 0.034;
        const op = Math.min(maxOpacity, Math.max(0.14, maxOpacity - i * 0.03));
        const puff = makeEllipsoid(
            THREE,
            rx, ry, rz,
            makeFoamMat(THREE, op, 0xf2f9fc),
            12,
            10
        );
        puff.position.set((i % 2 === 0 ? -1 : 1) * i * 0.03, 0.16 + i * 0.16, i * 0.04);
        puff.userData.noShadow = true;
        grp.add(puff);
        puffs.push({ mesh: puff, rx, ry, rz });
    }
    // Fine crisp white spray droplets inside plume
    const dropMat = makeFoamMat(THREE, Math.min(maxOpacity, 0.34), 0xffffff);
    const drops = [];
    for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.4;
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), dropMat);
        d.position.set(Math.cos(ang) * 0.10, 0.25 + i * 0.14, Math.sin(ang) * 0.09);
        d.userData.noShadow = true;
        grp.add(d);
        drops.push({ mesh: d, ang, idx: i });
    }
    grp.userData.puffs = puffs;
    grp.userData.drops = drops;
    return grp;
}

function addEyes(THREE, parent, x, y, z, r = 0.036, color = 0x101318) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.18 });
    for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 6), mat);
        eye.position.set(side * x, y, z);
        parent.add(eye);
    }
}

function makeLifebuoy(THREE) {
    const grp = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2eb, roughness: 0.65 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe2622c, roughness: 0.56 });
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xf06d24, roughness: 0.62 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9ae8e, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x2c241f, roughness: 0.72 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb99d6a, roughness: 0.88 });

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.072, 8, 18).rotateX(Math.PI / 2), whiteMat);
    ring.position.y = 0.05;
    grp.add(ring);
    for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.284, 0.078, 6, 6, 0.55).rotateX(Math.PI / 2), orangeMat);
        band.position.y = 0.05;
        band.rotation.z = ang - 0.275;
        grp.add(band);
    }

    // Swimmer in bright orange cork life-vest holding the tow ring (waist clips cleanly at y=0)
    const torso = makeEllipsoid(THREE, 0.17, 0.24, 0.13, vestMat, 10, 8);
    torso.position.set(0, 0.06, 0.04);
    grp.add(torso);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.038, 6, 12).rotateX(Math.PI / 2), vestMat);
    collar.position.set(0, 0.22, 0.03);
    grp.add(collar);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), skinMat);
    head.position.set(0, 0.34, 0.02);
    grp.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    cap.position.set(0, 0.355, 0.03);
    grp.add(cap);
    for (const side of [-1, 1]) {
        const arm = makeTube(
            THREE,
            [[side * 0.16, 0.16, 0.02], [side * 0.18, 0.10, -0.18], [side * 0.08, 0.09, -0.34]],
            0.046,
            skinMat,
            6,
            6
        );
        grp.add(arm);
    }

    const line = makeTube(THREE, [[0, 0.07, -0.26], [0, 0.06, -0.58], [0, 0.04, -0.94]], 0.026, ropeMat, 8, 5);
    grp.add(line);
    const floatRing = makeRippleGroup(THREE, 0.52, 0.52, 0xd8eef7, 0.30);
    floatRing.position.y = 0.01;
    grp.add(floatRing);
    return grp;
}

// ---------------------------------------------------------------------------
// 1. Shark + Shark Shadow
// ---------------------------------------------------------------------------

function buildShark(THREE, { shadowOnly = false } = {}) {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const dorsalMat = shadowOnly
        ? makeWaterTintMat(THREE, 0x0c212c, 0.32)
        : createSkinMat(THREE, "#5B6872", { seed: 601, roughness: 0.34, mottleColor: "#465159" });
    const bellyMat = shadowOnly
        ? makeWaterTintMat(THREE, 0x0c212c, 0.24)
        : createSkinMat(THREE, "#DCE1E5", { seed: 602, roughness: 0.36 });
    const darkFinMat = shadowOnly
        ? makeWaterTintMat(THREE, 0x0c212c, 0.32)
        : createSkinMat(THREE, "#3F4B54", { seed: 603, roughness: 0.32 });

    // Streamlined torpedo fuselage facing -Z
    const body = makeTube(
        THREE,
        [[0, 0, -1.42], [0, 0.04, -0.78], [0, 0.06, -0.1], [0, 0.02, 0.65], [0, 0, 1.24]],
        (t) => {
            if (t < 0.25) return 0.12 + 0.26 * (t / 0.25);
            if (t < 0.5) return 0.38;
            return 0.38 * (1 - 0.72 * ((t - 0.5) / 0.5));
        },
        dorsalMat,
        18,
        10
    );
    body.scale.set(0.84, 0.92, 1);
    if (shadowOnly) body.userData.noShadow = true;
    bodyPivot.add(body);

    const belly = makeEllipsoid(THREE, 0.25, 0.20, 0.92, bellyMat, 12, 8);
    belly.position.set(0, -0.11, -0.2);
    if (shadowOnly) belly.userData.noShadow = true;
    bodyPivot.add(belly);

    // Swept pectoral fins flat in XZ plane
    for (const side of [-1, 1]) {
        const pec = makeEllipsoid(THREE, 0.38, 0.04, 0.15, dorsalMat, 10, 6);
        pec.rotation.set(0.06, side * -0.48, side * -0.18);
        pec.position.set(side * 0.42, -0.06, -0.34);
        if (shadowOnly) pec.userData.noShadow = true;
        bodyPivot.add(pec);
    }

    // Tall iconic dorsal fin
    const dorsal = makeFinShape(THREE, [[-0.26, 0], [0.06, 0.72], [0.36, 0.58], [0.28, 0]], 0.065, darkFinMat);
    dorsal.position.set(0, 0.24, -0.05);
    dorsal.visible = !shadowOnly;
    bodyPivot.add(dorsal);

    // Secondary small dorsal fin
    if (!shadowOnly) {
        const dorsal2 = makeFinShape(THREE, [[-0.10, 0], [0.05, 0.20], [0.16, 0.14], [0.12, 0]], 0.04, darkFinMat);
        dorsal2.position.set(0, 0.10, 0.80);
        bodyPivot.add(dorsal2);
        addEyes(THREE, bodyPivot, 0.19, 0.06, -0.98, 0.032, 0x0b0e12);
    }

    // Crescent tail fluke pivot
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.02, 1.18);
    const upperFluke = makeFinShape(THREE, [[0, 0], [0.28, 0.66], [0.46, 0.54], [0.24, -0.06]], 0.05, darkFinMat);
    const lowerFluke = makeFinShape(THREE, [[0, 0], [0.24, -0.40], [0.36, -0.34], [0.18, 0.02]], 0.048, darkFinMat);
    if (shadowOnly) {
        upperFluke.userData.noShadow = true;
        lowerFluke.userData.noShadow = true;
    }
    tailPivot.add(upperFluke, lowerFluke);
    bodyPivot.add(tailPivot);

    // Water surface overlays (<= 0.33 opacity so contour pass never outlines foam/ripples)
    const ripple = makeRippleGroup(THREE, shadowOnly ? 0.95 : 0.78, shadowOnly ? 1.55 : 1.38, shadowOnly ? 0x6ba7be : 0xd6eef7, shadowOnly ? 0.24 : 0.30);
    ripple.position.y = 0.02;
    root.add(ripple);

    const wake = makeVWake(THREE, 1.65, 0.88, 0.32);
    wake.position.set(0, 0.03, 0.05);
    wake.visible = false;
    root.add(wake);

    const splash = makeSplashCrown(THREE, 0.82, 0.72, 10, { maxOpacity: 0.32 });
    splash.visible = false;
    root.add(splash);

    // Deep tinted surface oval for shark-shadow
    const shadeOval = shadowOnly
        ? new THREE.Mesh(
            new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
            makeWaterTintMat(THREE, 0x0a1c26, 0.28)
        )
        : null;
    if (shadeOval) {
        shadeOval.scale.set(0.58, 1, 1.48);
        shadeOval.position.y = -0.01;
        shadeOval.userData.noShadow = true;
        root.add(shadeOval);
    }

    return {
        kind: shadowOnly ? "shark-shadow" : "shark",
        root,
        bodyPivot,
        tailPivot,
        dorsal,
        ripple,
        wake,
        splash,
        dorsalMat,
        bellyMat,
        darkFinMat
    };
}

// ---------------------------------------------------------------------------
// 2. Dolphin & Dolphin Pair
// ---------------------------------------------------------------------------

function buildSingleDolphin(THREE, seed = 620, scale = 1.0) {
    const grp = new THREE.Group();
    const backMat = createSkinMat(THREE, "#5A7D96", { seed, roughness: 0.24, mottleColor: "#46657D" });
    const bellyMat = createSkinMat(THREE, "#E2EBF0", { seed: seed + 1, roughness: 0.28 });
    const finMat = createSkinMat(THREE, "#47667D", { seed: seed + 2, roughness: 0.24 });

    const bodyPivot = new THREE.Group();
    bodyPivot.scale.setScalar(scale);
    grp.add(bodyPivot);

    const body = makeTube(
        THREE,
        [[0, -0.04, -1.04], [0, 0.04, -0.68], [0, 0.09, -0.1], [0, 0.04, 0.56], [0, -0.02, 1.04]],
        (t) => {
            if (t < 0.20) return 0.065 + 0.16 * (t / 0.20);
            if (t < 0.45) return 0.225 + 0.08 * ((t - 0.20) / 0.25);
            return 0.305 * (1 - 0.72 * ((t - 0.45) / 0.55));
        },
        backMat,
        18,
        10
    );
    body.scale.set(0.88, 0.96, 1);
    bodyPivot.add(body);

    const belly = makeEllipsoid(THREE, 0.22, 0.18, 0.68, bellyMat, 12, 8);
    belly.position.set(0, -0.09, -0.16);
    bodyPivot.add(belly);

    // Distinct bottlenose rostrum
    const snout = makeTube(THREE, [[0, -0.03, -0.90], [0, -0.06, -1.24]], (t) => 0.082 * (1 - 0.42 * t), backMat, 6, 8);
    bodyPivot.add(snout);
    addEyes(THREE, bodyPivot, 0.165, 0.05, -0.78, 0.028, 0x10161d);

    // Curved falcate dorsal fin
    const dorsal = makeFinShape(THREE, [[-0.22, 0], [0.06, 0.42], [0.28, 0.36], [0.18, 0]], 0.055, finMat);
    dorsal.position.set(0, 0.22, 0.06);
    bodyPivot.add(dorsal);

    // Pectoral flippers flat in XZ plane
    for (const side of [-1, 1]) {
        const pec = makeEllipsoid(THREE, 0.28, 0.035, 0.12, finMat, 10, 6);
        pec.rotation.set(0.06, side * -0.46, side * -0.18);
        pec.position.set(side * 0.32, -0.04, -0.32);
        bodyPivot.add(pec);
    }

    // Horizontal tail flukes
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.01, 0.98);
    for (const side of [-1, 1]) {
        const fluke = makeFinShape(THREE, [[0, 0], [0.18, 0.38], [0.34, 0.32], [0.14, -0.02]], 0.04, finMat);
        fluke.rotation.set(0, 0, side * Math.PI / 2);
        tailPivot.add(fluke);
    }
    bodyPivot.add(tailPivot);

    return { grp, bodyPivot, tailPivot };
}

function buildDolphin(THREE, { pair = false } = {}) {
    const root = new THREE.Group();
    if (!pair) {
        const main = buildSingleDolphin(THREE, 620, 1.0);
        root.add(main.grp);

        const buoy = makeLifebuoy(THREE);
        buoy.position.set(0, 0.02, 1.32);
        buoy.visible = false;
        root.add(buoy);

        const ripple = makeRippleGroup(THREE, 0.72, 1.25, 0xd4eef8, 0.30);
        ripple.position.y = 0.02;
        root.add(ripple);

        const wake = makeVWake(THREE, 1.35, 0.76, 0.32);
        wake.visible = false;
        root.add(wake);

        const splash = makeSplashCrown(THREE, 0.76, 0.66, 10, { maxOpacity: 0.32 });
        splash.visible = false;
        root.add(splash);

        return {
            kind: "dolphin",
            root,
            members: [main],
            buoy,
            ripple,
            wake,
            splash
        };
    }

    const d1 = buildSingleDolphin(THREE, 630, 0.86);
    const d2 = buildSingleDolphin(THREE, 640, 0.80);
    d1.grp.position.set(-0.66, 0, -0.18);
    d2.grp.position.set(0.66, 0, 0.24);
    root.add(d1.grp, d2.grp);

    const ripple = makeRippleGroup(THREE, 1.32, 1.48, 0xd4eef8, 0.30);
    ripple.position.y = 0.02;
    root.add(ripple);

    const wake = makeVWake(THREE, 1.55, 1.15, 0.32);
    wake.visible = false;
    root.add(wake);

    const splash = makeSplashCrown(THREE, 1.18, 0.72, 12, { maxOpacity: 0.32 });
    splash.visible = false;
    root.add(splash);

    return {
        kind: "dolphin-pair",
        root,
        members: [d1, d2],
        buoy: null,
        ripple,
        wake,
        splash
    };
}

// ---------------------------------------------------------------------------
// 3. Killer Whale (`n-sea-killer-whale`)
// ---------------------------------------------------------------------------

function buildKillerWhale(THREE) {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const blackMat = createSkinMat(THREE, "#1A1E24", { seed: 650, roughness: 0.20, variation: 10 });
    const whiteMat = createSkinMat(THREE, "#F1F5F7", { seed: 651, roughness: 0.24, variation: 8 });
    const saddleMat = createSkinMat(THREE, "#87939B", { seed: 652, roughness: 0.24, variation: 10 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xf4efe1, roughness: 0.45 });

    // Heavy rounded cetacean body facing -Z
    const body = makeTube(
        THREE,
        [[0, 0.0, -1.78], [0, 0.08, -1.16], [0, 0.14, -0.32], [0, 0.08, 0.66], [0, 0.02, 1.44], [0, 0.0, 1.82]],
        (t) => {
            if (t < 0.22) return 0.20 + 0.30 * (t / 0.22);
            if (t < 0.48) return 0.50 + 0.08 * ((t - 0.22) / 0.26);
            return 0.58 * (1 - 0.78 * ((t - 0.48) / 0.52));
        },
        blackMat,
        22,
        12
    );
    body.scale.set(0.92, 0.96, 1);
    bodyPivot.add(body);

    // Classic white underside / chin / flank patch
    const belly = makeEllipsoid(THREE, 0.40, 0.28, 1.24, whiteMat, 14, 10);
    belly.position.set(0, -0.18, -0.44);
    bodyPivot.add(belly);

    // Iconic white eye-patches on both sides of head
    for (const side of [-1, 1]) {
        const patch = makeEllipsoid(THREE, 0.06, 0.12, 0.24, whiteMat, 8, 6);
        patch.position.set(side * 0.38, 0.18, -1.10);
        patch.rotation.set(-0.18, side * -0.25, side * -0.22);
        bodyPivot.add(patch);

        // Rear white flank blaze sweeping upward
        const flank = makeEllipsoid(THREE, 0.08, 0.14, 0.38, whiteMat, 8, 6);
        flukeOrFlankPlace(flank, side);
        bodyPivot.add(flank);
    }

    // Subtle grey saddle patch behind dorsal fin
    const saddle = makeEllipsoid(THREE, 0.34, 0.18, 0.36, saddleMat, 10, 8);
    saddle.position.set(0, 0.42, 0.34);
    bodyPivot.add(saddle);

    // Very tall dramatic male dorsal fin
    const dorsal = makeFinShape(THREE, [[-0.28, 0], [-0.04, 1.18], [0.22, 1.12], [0.34, 0]], 0.085, blackMat);
    dorsal.position.set(0, 0.38, -0.12);
    bodyPivot.add(dorsal);

    // Broad rounded paddle flippers
    for (const side of [-1, 1]) {
        const pec = makeEllipsoid(THREE, 0.34, 0.055, 0.44, blackMat, 10, 6);
        pec.position.set(side * 0.56, -0.06, -0.68);
        pec.rotation.set(0.18, side * -0.35, side * -0.28);
        bodyPivot.add(pec);
    }

    // Hinged lower jaw (subtle white tooth ridge on beach lunge, zero blood!)
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.08, -1.18);
    const jaw = makeEllipsoid(THREE, 0.24, 0.09, 0.46, whiteMat, 8, 6);
    jaw.position.set(0, -0.05, -0.28);
    jawPivot.add(jaw);
    for (let i = -2; i <= 2; i++) {
        const t = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 5), toothMat);
        t.position.set(i * 0.075, 0.03, -0.58 + Math.abs(i) * 0.04);
        jawPivot.add(t);
    }
    jawPivot.visible = false;
    bodyPivot.add(jawPivot);

    // Wide horizontal tail flukes
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.02, 1.72);
    for (const side of [-1, 1]) {
        const fluke = makeFinShape(THREE, [[0, 0], [0.26, 0.72], [0.50, 0.58], [0.22, -0.04]], 0.06, blackMat);
        fluke.rotation.set(0, 0, side * Math.PI / 2);
        tailPivot.add(fluke);
    }
    bodyPivot.add(tailPivot);

    // Blowhole mist plume
    const mist = makeMistPlume(THREE, { maxOpacity: 0.32 });
    mist.position.set(0, 0.44, -0.96);
    mist.visible = false;
    bodyPivot.add(mist);

    // Surface ripple, V-wake, splash crown, and foaming beach wave (all <= 0.33 opacity)
    const ripple = makeRippleGroup(THREE, 0.96, 1.72, 0xd8eef7, 0.30);
    ripple.position.y = 0.02;
    root.add(ripple);

    const wake = makeVWake(THREE, 1.9, 1.05, 0.32);
    wake.visible = false;
    root.add(wake);

    const splash = makeSplashCrown(THREE, 1.08, 0.9, 12, { maxOpacity: 0.32 });
    splash.visible = false;
    root.add(splash);

    // Beach surf wave wash (fan of white surf + translucent teal backwash during `beach`)
    const beachWave = new THREE.Group();
    beachWave.userData.noShadow = true;
    const surf = makeEllipsoid(THREE, 1.15, 0.14, 0.62, makeFoamMat(THREE, 0.20, 0xf2f8fc), 14, 8);
    surf.position.set(0, 0.06, -0.82);
    surf.userData.noShadow = true;
    const surfRear = makeEllipsoid(THREE, 0.98, 0.10, 0.82, makeWaterTintMat(THREE, 0x3b869c, 0.16), 14, 8);
    surfRear.position.set(0, 0.02, 0.18);
    surfRear.userData.noShadow = true;
    beachWave.add(surf, surfRear);
    beachWave.visible = false;
    root.add(beachWave);

    root.scale.setScalar(1.34);
    return {
        kind: "killer-whale",
        root,
        bodyPivot,
        tailPivot,
        jawPivot,
        mist,
        ripple,
        wake,
        splash,
        beachWave
    };
}

function flukeOrFlankPlace(flank, side) {
    flank.position.set(side * 0.34, 0.04, 0.68);
    flank.rotation.set(0.28, side * 0.18, side * -0.35);
}

// ---------------------------------------------------------------------------
// 4. Seal & Seal Rock Group
// ---------------------------------------------------------------------------

function buildSingleSeal(THREE, { coatHex = "#BCC2C6", spotColor = "#4A5056", bellyHex = "#DFE3E6", seed = 670, scale = 1.0 } = {}) {
    const grp = new THREE.Group();
    const coat = createSkinMat(THREE, coatHex, {
        seed,
        roughness: 0.36,
        spots: { color: spotColor, count: 80, minR: 3, maxR: 8, alpha: 0.56 }
    });
    const belly = createSkinMat(THREE, bellyHex, { seed: seed + 1, roughness: 0.40 });
    const dark = createSkinMat(THREE, "#2A2E30", { seed: seed + 2, roughness: 0.38 });

    const bodyPivot = new THREE.Group();
    bodyPivot.scale.setScalar(scale);
    grp.add(bodyPivot);

    const torso = makeTube(
        THREE,
        [[0, 0.20, -0.58], [0, 0.26, -0.18], [0, 0.22, 0.32], [0, 0.14, 0.72]],
        (t) => 0.24 * (1 - 0.55 * t) + 0.04,
        coat,
        14,
        10
    );
    torso.scale.set(1.06, 0.88, 1);
    bodyPivot.add(torso);

    const tummy = makeEllipsoid(THREE, 0.24, 0.16, 0.44, belly, 10, 8);
    tummy.position.set(0, 0.13, -0.10);
    bodyPivot.add(tummy);

    // Front flippers
    for (const side of [-1, 1]) {
        const flip = makeEllipsoid(THREE, 0.22, 0.048, 0.10, dark, 8, 5);
        flip.position.set(side * 0.26, 0.08, -0.26);
        flip.rotation.set(0, side * 0.48, side * -0.18);
        bodyPivot.add(flip);
    }

    // Hind flippers fanning behind
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.12, 0.70);
    for (const side of [-1, 1]) {
        const hind = makeEllipsoid(THREE, 0.09, 0.045, 0.22, dark, 8, 5);
        hind.position.set(side * 0.09, -0.02, 0.18);
        hind.rotation.y = side * -0.28;
        tailPivot.add(hind);
    }
    bodyPivot.add(tailPivot);

    // Neck + adorable round whiskered head
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.28, -0.56);
    const neck = makeEllipsoid(THREE, 0.17, 0.18, 0.20, coat, 10, 8);
    neck.position.set(0, 0.06, -0.02);
    headPivot.add(neck);
    const head = makeEllipsoid(THREE, 0.15, 0.13, 0.17, coat, 10, 8);
    head.position.set(0, 0.18, -0.12);
    headPivot.add(head);
    const snout = makeEllipsoid(THREE, 0.085, 0.065, 0.09, belly, 8, 6);
    snout.position.set(0, 0.14, -0.24);
    headPivot.add(snout);
    const nose = makeEllipsoid(THREE, 0.036, 0.028, 0.03, dark, 6, 5);
    nose.position.set(0, 0.16, -0.31);
    headPivot.add(nose);
    addEyes(THREE, headPivot, 0.095, 0.21, -0.22, 0.032, 0x0c0e10);
    bodyPivot.add(headPivot);

    return { grp, bodyPivot, headPivot, tailPivot };
}

function makeSeaRock(THREE, rx, ry, rz, seed = 701) {
    const rockMat = createRockMat(THREE, seed);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), rockMat);
    rock.scale.set(rx, ry, rz);
    // Flatten top gently by modifying vertices
    const pos = rock.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y > 0.35) pos.setY(i, 0.35 + (y - 0.35) * 0.25);
        if (y < -0.2) pos.setY(i, -0.2);
    }
    rock.geometry.computeVertexNormals();
    return rock;
}

function buildSeal(THREE, { cluster = false } = {}) {
    const root = new THREE.Group();
    if (!cluster) {
        const rock = makeSeaRock(THREE, 1.02, 0.56, 0.96, 701);
        rock.position.y = 0.06;
        root.add(rock);

        const seal = buildSingleSeal(THREE, { coatHex: "#BCC2C6", spotColor: "#4A5056", bellyHex: "#E3E7E9", seed: 670, scale: 1.0 });
        seal.grp.position.set(0, 0.24, 0.04);
        root.add(seal.grp);

        const ripple = makeRippleGroup(THREE, 0.92, 1.15, 0xd4eef8, 0.30);
        ripple.position.y = 0.02;
        ripple.visible = false;
        root.add(ripple);

        const splash = makeSplashCrown(THREE, 0.78, 0.62, 10, { maxOpacity: 0.32 });
        splash.visible = false;
        root.add(splash);

        return {
            kind: "seal",
            root,
            rock,
            seals: [seal],
            ripple,
            splash
        };
    }

    // Coastal boulder cluster with two high-contrast seals (dark brown bull + silver harbour seal)
    const rock = new THREE.Group();
    const rMain = makeSeaRock(THREE, 1.48, 0.64, 1.28, 709);
    rMain.position.set(-0.18, 0.06, 0.04);
    const rSide = makeSeaRock(THREE, 0.92, 0.44, 0.86, 712);
    rSide.position.set(0.84, 0.04, 0.26);
    const rEdge = makeSeaRock(THREE, 0.58, 0.26, 0.52, 715);
    rEdge.position.set(-1.12, 0.02, -0.44);
    rock.add(rMain, rSide, rEdge);
    root.add(rock);

    const bull = buildSingleSeal(THREE, { coatHex: "#4A3628", spotColor: "#261B13", bellyHex: "#7A6250", seed: 675, scale: 1.06 });
    bull.grp.position.set(-0.34, 0.28, 0.08);
    bull.grp.rotation.y = 0.35;

    const smaller = buildSingleSeal(THREE, { coatHex: "#C4C9CC", spotColor: "#50565B", bellyHex: "#E6EAEC", seed: 682, scale: 0.84 });
    smaller.grp.position.set(0.68, 0.20, 0.22);
    smaller.grp.rotation.y = -0.68;

    root.add(bull.grp, smaller.grp);

    const splash = makeSplashCrown(THREE, 1.28, 0.66, 12, { maxOpacity: 0.32 });
    splash.visible = false;
    root.add(splash);

    return {
        kind: "seal-rock",
        root,
        rock,
        seals: [bull, smaller],
        splash
    };
}

// ---------------------------------------------------------------------------
// 5. Reusable Water Splash / Foam / Mist / Wave FX (`contourWidth: 0`)
// ---------------------------------------------------------------------------

function buildSplashFx(THREE) {
    const root = new THREE.Group();
    root.userData.noShadow = true;

    const crown = makeSplashCrown(THREE, 0.95, 1.05, 12, { maxOpacity: 0.85 });
    const ring1 = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.68, 32).rotateX(-Math.PI / 2),
        makeFoamMat(THREE, 0.78, 0xdff2fa)
    );
    ring1.position.y = 0.02;
    ring1.userData.noShadow = true;
    const ring2 = new THREE.Mesh(
        new THREE.RingGeometry(0.84, 1.02, 32).rotateX(-Math.PI / 2),
        makeFoamMat(THREE, 0.54, 0xc7e8f5)
    );
    ring2.position.y = 0.01;
    ring2.userData.noShadow = true;

    const mist = makeMistPlume(THREE, { maxOpacity: 0.72 });
    mist.position.y = 0.05;
    mist.visible = false;

    // Foaming curling beach wave
    const wave = new THREE.Group();
    wave.userData.noShadow = true;
    const wBody = makeTube(
        THREE,
        [[-1.25, 0.14, 0.12], [-0.45, 0.34, 0.0], [0.45, 0.34, 0.0], [1.25, 0.14, 0.12]],
        (t) => 0.24 * Math.sin(Math.max(0.08, t) * Math.PI * 0.92),
        makeFoamMat(THREE, 0.78, 0x3b8aa4),
        14,
        8
    );
    const wCrest = makeTube(
        THREE,
        [[-1.18, 0.26, -0.02], [-0.42, 0.48, -0.14], [0.42, 0.48, -0.14], [1.18, 0.26, -0.02]],
        (t) => 0.14 * Math.sin(Math.max(0.08, t) * Math.PI * 0.92),
        makeFoamMat(THREE, 0.92, 0xf3f9fc),
        14,
        8
    );
    wBody.userData.noShadow = true;
    wCrest.userData.noShadow = true;
    wave.add(wBody, wCrest);
    wave.visible = false;

    root.add(crown, ring1, ring2, mist, wave);
    return {
        kind: "splash",
        root,
        crown,
        ring1,
        ring2,
        mist,
        wave
    };
}

// ---------------------------------------------------------------------------
// Public Build + Pose Dispatch
// ---------------------------------------------------------------------------

export function buildSeaAnimal(THREE, id) {
    switch (id) {
    case "n-sea-shark": return buildShark(THREE, { shadowOnly: false });
    case "n-sea-shark-shadow": return buildShark(THREE, { shadowOnly: true });
    case "n-sea-dolphin": return buildDolphin(THREE, { pair: false });
    case "n-sea-dolphin-pair": return buildDolphin(THREE, { pair: true });
    case "n-sea-killer-whale": return buildKillerWhale(THREE);
    case "n-sea-seal": return buildSeal(THREE, { cluster: false });
    case "n-sea-seal-rock": return buildSeal(THREE, { cluster: true });
    case "n-sea-splash": return buildSplashFx(THREE);
    default: throw new Error(`Unknown sea animal sprite id: ${id}`);
    }
}

function animateCrown(crown, p) {
    crown.visible = true;
    const scaleXZ = 0.65 + 0.68 * p;
    const scaleY = Math.sin(Math.min(1, p) * Math.PI) * 1.15 + 0.18;
    crown.scale.set(scaleXZ, Math.max(0.18, scaleY), scaleXZ);
    const jets = crown.userData.jets || [];
    for (let i = 0; i < jets.length; i++) {
        const j = jets[i];
        const spread = j.baseR * (0.65 + 0.55 * p);
        j.mesh.position.set(
            Math.cos(j.ang) * spread,
            j.baseH * (0.35 + 0.72 * Math.sin(p * Math.PI)),
            Math.sin(j.ang) * spread
        );
    }
}

function animateMist(mist, p) {
    mist.visible = true;
    const puffs = mist.userData.puffs || [];
    for (let i = 0; i < puffs.length; i++) {
        const pf = puffs[i];
        const delay = i * 0.06;
        const raw = Math.max(0, Math.min(1, (p - delay) / 0.78));
        const local = i === 0 ? Math.max(0.32, raw) : i === 1 ? Math.max(0.18, raw) : raw;
        pf.mesh.visible = local > 0.02;
        const s = 0.65 + 0.85 * local;
        pf.mesh.scale.set(pf.rx * s, pf.ry * s * 1.15, pf.rz * s);
        pf.mesh.position.set(
            (i % 2 === 0 ? -1 : 1) * i * 0.032 * (0.4 + local),
            0.12 + i * 0.14 + local * 0.38,
            i * 0.04
        );
    }
    const drops = mist.userData.drops || [];
    for (const d of drops) {
        const spread = 0.08 + p * 0.18;
        d.mesh.position.set(
            Math.cos(d.ang) * spread,
            0.20 + d.idx * 0.12 + Math.sin(p * Math.PI) * 0.36,
            Math.sin(d.ang) * spread
        );
    }
}

export function applySeaPose(rig, id, anim, frame, totalFrames) {
    const t = totalFrames > 1 ? frame / totalFrames : 0;
    const p = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
    const phase = t * Math.PI * 2;
    const wave = totalFrames === 2 ? Math.cos(phase) : Math.sin(phase);
    rig.waterClipConstant = 50;

    if (rig.kind === "shark" || rig.kind === "shark-shadow") {
        const bp = rig.bodyPivot;
        bp.position.set(0, 0, 0);
        bp.rotation.set(0, 0, 0);
        bp.scale.setScalar(1);
        rig.tailPivot.rotation.set(0, 0, 0);
        rig.ripple.visible = true;
        rig.ripple.scale.setScalar(1);
        rig.wake.visible = false;
        rig.splash.visible = false;
        const isShadow = rig.kind === "shark-shadow";
        const isSubmerged = isShadow || anim === "shadow" || anim === "water";
        if (rig.dorsal) rig.dorsal.visible = !isSubmerged;
        if (!isShadow) {
            const op = isSubmerged ? 0.32 : 1.0;
            const tint = isSubmerged ? 0x163442 : 0xffffff;
            for (const m of [rig.dorsalMat, rig.bellyMat, rig.darkFinMat]) {
                m.transparent = isSubmerged;
                m.opacity = op;
                m.color.setHex(tint);
                m.needsUpdate = true;
            }
        }
        rig.waterClipConstant = isSubmerged ? 50 : 0.0;

        if (anim === "fin") {
            bp.position.y = -0.34 + 0.03 * wave;
            rig.tailPivot.rotation.y = wave * 0.28;
            rig.wake.visible = true;
            rig.wake.scale.set(1, 1, 0.9 + 0.15 * wave);
        } else if (anim === "shadow" || anim === "water" || anim === "swim") {
            bp.position.y = (isShadow ? -0.30 : -0.22) + 0.025 * wave;
            rig.tailPivot.rotation.y = wave * 0.24;
            rig.ripple.scale.setScalar(0.95 + 0.08 * wave);
        } else if (anim === "rush") {
            bp.position.y = isShadow ? -0.24 : -0.14;
            bp.position.z = -0.18 + 0.12 * Math.sin(phase);
            bp.rotation.x = 0.06;
            rig.tailPivot.rotation.y = Math.sin(phase * 2) * 0.42;
            rig.wake.visible = !isShadow;
            rig.wake.scale.set(1.18, 1, 1.15);
            if (!isShadow) animateCrown(rig.splash, (t + 0.25) % 1);
            if (!isShadow) rig.splash.scale.multiplyScalar(0.65);
        } else if (anim === "turn") {
            bp.position.set(Math.sin(phase) * 0.16, isShadow ? -0.26 : -0.14, 0);
            bp.rotation.set(0, 0.28, -0.20);
            rig.tailPivot.rotation.y = -0.35 + Math.sin(phase) * 0.18;
            rig.wake.visible = !isShadow;
        } else if (anim === "splash") {
            bp.position.y = -0.18 + 0.62 * Math.sin(p * Math.PI);
            bp.rotation.x = 0.46 - 0.92 * p;
            rig.tailPivot.rotation.y = Math.sin(p * Math.PI * 2) * 0.35;
            animateCrown(rig.splash, p);
        } else if (anim === "fall") {
            bp.position.y = -0.20 - 0.18 * p;
            bp.rotation.z = p * 1.35;
            rig.ripple.scale.setScalar(0.75 + 0.25 * p);
        } else {
            bp.position.y = -0.34 + 0.03 * wave;
            rig.tailPivot.rotation.y = wave * 0.22;
            rig.ripple.scale.setScalar(0.96 + 0.06 * wave);
        }
        return;
    }

    if (rig.kind === "dolphin" || rig.kind === "dolphin-pair") {
        rig.waterClipConstant = 0.0;
        if (rig.buoy) rig.buoy.visible = anim === "tow";
        rig.ripple.visible = true;
        rig.ripple.scale.setScalar(1);
        rig.wake.visible = false;
        rig.splash.visible = false;

        rig.members.forEach((m, idx) => {
            const off = idx * 0.28;
            const lt = (t + off) % 1;
            const lp = Math.min(1, Math.max(0, p));
            m.bodyPivot.position.set(0, 0, 0);
            m.bodyPivot.rotation.set(0, 0, 0);
            m.tailPivot.rotation.set(0, 0, 0);

            if (anim === "swim" || anim === "tow") {
                const lw = Math.sin(lt * Math.PI * 2);
                m.bodyPivot.position.y = 0.02 + 0.12 * lw;
                m.bodyPivot.rotation.x = -0.16 * Math.cos(lt * Math.PI * 2);
                m.tailPivot.rotation.x = 0.26 * lw;
                rig.wake.visible = true;
            } else if (anim === "leap") {
                const arc = Math.sin(((lp + off * 0.2) % 1) * Math.PI);
                m.bodyPivot.position.y = -0.06 + arc * 0.92;
                m.bodyPivot.rotation.x = 0.56 - lp * 1.12;
                m.tailPivot.rotation.x = 0.24 * Math.sin(lp * Math.PI * 2);
                animateCrown(rig.splash, lp);
                rig.splash.scale.multiplyScalar(0.76);
            } else if (anim === "circle") {
                const a = lt * Math.PI * 2;
                m.bodyPivot.position.set(Math.sin(a) * 0.14, 0.02 + 0.08 * Math.sin(a * 2), 0);
                m.bodyPivot.rotation.set(0.08 * Math.cos(a), 0.26, -0.26);
                m.tailPivot.rotation.x = 0.22 * Math.sin(a);
                rig.wake.visible = true;
            } else if (anim === "splash") {
                m.bodyPivot.position.y = 0.38 * Math.sin(lp * Math.PI);
                m.bodyPivot.rotation.x = -0.45 * (lp - 0.35);
                animateCrown(rig.splash, lp);
            } else if (anim === "fall") {
                m.bodyPivot.position.y = -0.24 * lp;
                m.bodyPivot.rotation.x = -0.35 * lp;
            } else {
                const lw = totalFrames === 2 ? Math.cos(lt * Math.PI * 2) : Math.sin(lt * Math.PI * 2);
                m.bodyPivot.position.y = 0.0 + 0.055 * lw;
                m.tailPivot.rotation.x = 0.16 * lw;
                rig.ripple.scale.setScalar(0.95 + 0.07 * wave);
            }
        });
        if (rig.buoy && anim === "tow") {
            rig.buoy.position.set(Math.sin(phase) * 0.04, 0.0, 1.32);
        }
        if (rig.splash.visible) rig.ripple.visible = false;
        return;
    }

    if (rig.kind === "killer-whale") {
        const bp = rig.bodyPivot;
        bp.position.set(0, 0, 0);
        bp.rotation.set(0, 0, 0);
        rig.tailPivot.rotation.set(0, 0, 0);
        rig.jawPivot.visible = false;
        rig.mist.visible = false;
        rig.ripple.visible = true;
        rig.ripple.scale.setScalar(1);
        rig.wake.visible = false;
        rig.splash.visible = false;
        rig.beachWave.visible = false;
        rig.waterClipConstant = 0.0;

        if (anim === "fin") {
            bp.position.y = -0.44 + 0.04 * wave;
            rig.tailPivot.rotation.x = 0.16 * wave;
            rig.wake.visible = true;
        } else if (anim === "breathe") {
            bp.position.y = -0.24 + 0.06 * Math.sin(p * Math.PI);
            animateMist(rig.mist, p);
            rig.ripple.scale.setScalar(1.0 + 0.12 * p);
        } else if (anim === "rush") {
            bp.position.y = -0.16;
            bp.position.z = -0.14 + 0.08 * Math.sin(phase);
            rig.tailPivot.rotation.x = 0.28 * Math.sin(phase * 2);
            rig.wake.visible = true;
            rig.wake.scale.set(1.18, 1, 1.12);
        } else if (anim === "beach") {
            // Slides forward up onto a foaming wave, opens jaw, then slides back
            const lunge = Math.sin(p * Math.PI);
            rig.waterClipConstant = 0.04 + 0.46 * lunge;
            bp.position.set(0, -0.18 + lunge * 0.34, 0.22 - lunge * 0.56);
            bp.rotation.x = 0.18 * lunge;
            rig.jawPivot.visible = lunge > 0.35;
            rig.jawPivot.rotation.x = 0.40 * lunge;
            rig.beachWave.visible = true;
            rig.beachWave.position.set(0, 0, 0.15 - lunge * 0.42);
            rig.beachWave.scale.set(0.88 + 0.24 * lunge, 1, 0.9 + 0.18 * lunge);
            rig.ripple.visible = false;
            animateCrown(rig.splash, p);
            rig.splash.position.set(0, 0, -0.74 * lunge);
            rig.splash.scale.multiplyScalar(0.68);
        } else if (anim === "splash") {
            bp.position.y = -0.18 + 0.68 * Math.sin(p * Math.PI);
            bp.rotation.x = 0.42 - 0.84 * p;
            rig.tailPivot.rotation.x = 0.25 * Math.sin(p * Math.PI * 2);
            animateCrown(rig.splash, p);
            rig.ripple.visible = false;
        } else if (anim === "water") {
            bp.position.y = -0.50 + 0.04 * wave;
            rig.tailPivot.rotation.x = 0.14 * wave;
            rig.ripple.scale.setScalar(0.95 + 0.07 * wave);
        } else if (anim === "fall") {
            bp.position.y = -0.28 - 0.24 * p;
            bp.rotation.z = p * 0.85;
        } else {
            bp.position.y = -0.44 + 0.045 * wave;
            rig.tailPivot.rotation.x = 0.14 * wave;
            rig.ripple.scale.setScalar(0.95 + 0.07 * wave);
        }
        return;
    }

    if (rig.kind === "seal" || rig.kind === "seal-rock") {
        const isCluster = rig.kind === "seal-rock";
        rig.rock.visible = anim !== "water";
        if (rig.ripple) rig.ripple.visible = anim === "water";
        rig.waterClipConstant = anim === "water" ? 0.0 : 50;
        rig.splash.visible = false;

        rig.seals.forEach((s, idx) => {
            const basePos = isCluster
                ? (idx === 0 ? [-0.34, 0.28, 0.08] : [0.68, 0.20, 0.22])
                : [0, 0.24, 0.04];
            const baseRotY = isCluster ? (idx === 0 ? 0.35 : -0.68) : 0;
            s.grp.position.set(...basePos);
            s.grp.rotation.set(0, baseRotY, 0);
            s.bodyPivot.position.set(0, 0, 0);
            s.bodyPivot.rotation.set(0, 0, 0);
            s.headPivot.rotation.set(0, 0, 0);
            s.tailPivot.rotation.set(0, 0, 0);
            const sw = totalFrames === 2 ? Math.cos(phase + idx * 0.7) : Math.sin(phase + idx * 0.7);

            if (anim === "rest") {
                s.bodyPivot.position.y = 0.015 * sw;
                s.headPivot.rotation.set(-0.22 + 0.06 * sw, 0.32 * (idx % 2 === 0 ? 1 : -1) + 0.08 * sw, 0.12);
                s.bodyPivot.rotation.z = 0.12 * (idx % 2 === 0 ? 1 : -1);
            } else if (anim === "bark") {
                s.bodyPivot.rotation.x = 0.22;
                s.headPivot.rotation.set(0.45 + 0.14 * Math.sin(phase + idx), 0, 0);
            } else if (anim === "look") {
                s.headPivot.rotation.set(0.18, Math.sin(phase) * 0.58, 0);
            } else if (anim === "slide" || anim === "scatter") {
                const dir = isCluster ? (idx === 0 ? -1 : 1) : 0;
                s.grp.position.x = basePos[0] + dir * p * 0.85;
                s.grp.position.y = Math.max(-0.08, basePos[1] - p * 0.42);
                s.grp.position.z = basePos[2] - (isCluster ? 0.28 : 0.92) * p;
                s.bodyPivot.rotation.x = -0.32 * Math.sin(p * Math.PI);
                s.tailPivot.rotation.y = Math.sin(p * Math.PI * 2) * 0.25;
                animateCrown(rig.splash, p);
                if (!isCluster) rig.splash.position.set(0, 0, -0.78 * p);
            } else if (anim === "water") {
                s.grp.position.set(0, -0.20 + 0.025 * wave, 0.28);
                s.bodyPivot.rotation.x = 0.26;
                s.headPivot.rotation.set(0.28 + 0.06 * wave, wave * 0.20, 0);
                if (rig.ripple) rig.ripple.scale.setScalar(0.95 + 0.08 * wave);
            } else if (anim === "fall") {
                s.bodyPivot.rotation.z = p * 1.15;
                s.headPivot.rotation.x = -0.25 * p;
            } else {
                s.bodyPivot.position.y = 0.015 * sw;
                s.headPivot.rotation.set(0.12 + 0.06 * sw, 0.20 * sw, 0);
            }
        });
        return;
    }

    if (rig.kind === "splash") {
        rig.waterClipConstant = 0.0;
        rig.crown.visible = false;
        rig.ring1.visible = false;
        rig.ring2.visible = false;
        rig.mist.visible = false;
        rig.wave.visible = false;

        if (anim === "small") {
            animateCrown(rig.crown, p);
            rig.crown.scale.multiplyScalar(0.68);
        } else if (anim === "big") {
            animateCrown(rig.crown, p);
            rig.crown.scale.multiplyScalar(1.08);
            rig.ring1.visible = true;
            rig.ring1.scale.setScalar(0.75 + 0.85 * p);
        } else if (anim === "ring") {
            rig.ring1.visible = true;
            rig.ring2.visible = true;
            rig.ring1.scale.setScalar(0.55 + 0.95 * p);
            rig.ring2.scale.setScalar(0.75 + 0.72 * p);
        } else if (anim === "mist") {
            animateMist(rig.mist, p);
            rig.ring1.visible = true;
            rig.ring1.scale.setScalar(0.45 + 0.35 * p);
        } else if (anim === "wave") {
            rig.wave.visible = true;
            rig.wave.position.z = 0.55 - p * 1.1;
            const sy = 0.65 + 0.58 * Math.sin(p * Math.PI);
            rig.wave.scale.set(0.95 + 0.14 * p, sy, 1);
        } else {
            rig.ring1.visible = true;
            rig.ring1.scale.setScalar(0.8 + 0.18 * wave);
        }
    }
}
