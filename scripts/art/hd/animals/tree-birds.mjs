/**
 * GV24 — 3D HD PBR catalog, procedural feather/foliage materials, two-segment
 * articulated wing rigs, and flight animator for birds that fly up from trees
 * (`art/shared/n-bird-<slug>/`).
 *
 * Facing convention matches render-animals.mjs:
 *   North = -Z, Up = +Y, East = +X, feet grounded on y = 0 when perched.
 * Zero team colour, zero blood, zero real-world emblems.
 * Pure ESM (no DOM imports at module evaluation time).
 */

export const TREE_BIRD_DENSITY = 2;
export const TREE_BIRD_DISPLAY_SCALE = 0.5;
export const TREE_BIRD_PIXELS_PER_METER = 17.6;

export const BIRD_FLIGHT_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    takeoff: Object.freeze({ frames: 4, fps: 11, loop: false }),
    flap: Object.freeze({ frames: 4, fps: 12, loop: true }),
    glide: Object.freeze({ frames: 2, fps: 3.0, loop: true }),
    land: Object.freeze({ frames: 4, fps: 10, loop: false })
});

export const BIRD_SHADOW_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1.0, loop: true }),
    small: Object.freeze({ frames: 4, fps: 12, loop: true }),
    medium: Object.freeze({ frames: 4, fps: 12, loop: true }),
    large: Object.freeze({ frames: 4, fps: 11, loop: true }),
    glide: Object.freeze({ frames: 2, fps: 3.0, loop: true })
});

export const BIRD_BURST_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    leaves: Object.freeze({ frames: 5, fps: 8, loop: false }),
    feathers: Object.freeze({ frames: 5, fps: 7, loop: false }),
    burst: Object.freeze({ frames: 5, fps: 9, loop: false })
});

function spec(id, size, anims, {
    anchor = [0.5, 0.56],
    facings = 16,
    castShadow = true,
    shadowAnims = ["idle"],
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

export const TREE_BIRD_SPECS = Object.freeze([
    spec("n-bird-small", [56, 56], BIRD_FLIGHT_ANIMS),
    spec("n-bird-crow", [68, 68], BIRD_FLIGHT_ANIMS),
    spec("n-bird-pigeon", [64, 64], BIRD_FLIGHT_ANIMS),
    spec("n-bird-gull", [68, 68], BIRD_FLIGHT_ANIMS),
    spec("n-bird-owl", [68, 68], BIRD_FLIGHT_ANIMS),
    spec("n-bird-shadow", [64, 64], BIRD_SHADOW_ANIMS, {
        anchor: [0.5, 0.5],
        castShadow: false,
        shadowAnims: null,
        contourWidth: 0
    }),
    spec("n-bird-burst", [72, 72], BIRD_BURST_ANIMS, {
        anchor: [0.5, 0.5],
        facings: 4,
        castShadow: false,
        shadowAnims: null,
        contourWidth: 1
    })
]);

const SPEC_BY_ID = new Map(TREE_BIRD_SPECS.map((s) => [s.id, s]));

export function spriteJsonForTreeBird(id) {
    const s = SPEC_BY_ID.get(id);
    if (!s) throw new Error(`Unknown tree bird sprite id: ${id}`);
    return {
        size: [...s.size],
        anchor: [...s.anchor],
        facings: s.facings,
        team: false,
        density: TREE_BIRD_DENSITY,
        displayScale: TREE_BIRD_DISPLAY_SCALE,
        animations: Object.fromEntries(
            Object.entries(s.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

// ---------------------------------------------------------------------------
// Deterministic RNG & Procedural Feather / Foliage Materials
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

function finishMat(THREE, colorCanvas, bumpCanvas, { roughness = 0.80, bumpScale = 0.03, metalness = 0.0, side = null } = {}) {
    const map = new THREE.CanvasTexture(colorCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    const opts = { map, bumpMap, bumpScale, roughness, metalness };
    if (side !== null) opts.side = side;
    return new THREE.MeshStandardMaterial(opts);
}

function createFeatherMat(THREE, baseHex, tipHex, seed, { speckles = null, bars = null, roughness = 0.78, metalness = 0.04, side = null } = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    const [tr, tg, tb] = hexToRgb(tipHex);
    cctx.fillStyle = `rgb(${br},${bg},${bb})`;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 420; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const rw = 5 + rng() * 11;
        const rh = 9 + rng() * 18;
        const mix = rng() * 0.65;
        cctx.fillStyle = `rgba(${clampByte(br * (1 - mix) + tr * mix)},${clampByte(bg * (1 - mix) + tg * mix)},${clampByte(bb * (1 - mix) + tb * mix)},0.52)`;
        cctx.beginPath();
        cctx.ellipse(x, y, rw, rh, (rng() - 0.5) * 0.35, 0, Math.PI * 2);
        cctx.fill();
        const bv = clampByte(112 + rng() * 48);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.34)`;
        bctx.beginPath();
        bctx.ellipse(x, y, rw * 0.85, rh * 0.85, 0, 0, Math.PI * 2);
        bctx.fill();
    }

    if (bars) {
        cctx.fillStyle = bars.color;
        for (let y = bars.offset ?? 14; y < size; y += bars.step ?? 26) {
            cctx.fillRect(0, y, size, bars.width ?? 6);
        }
    }

    if (speckles) {
        cctx.fillStyle = speckles.color;
        for (let i = 0; i < (speckles.count ?? 90); i++) {
            cctx.beginPath();
            cctx.ellipse(rng() * size, rng() * size, 3 + rng() * 5, 4 + rng() * 7, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
            cctx.fill();
        }
    }

    return finishMat(THREE, color, bump, { roughness, bumpScale: 0.032, metalness, side });
}

function createSolidMat(THREE, hex, roughness = 0.62, metalness = 0.0, opts = {}) {
    return new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness, metalness, ...opts });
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
    const eyeMat = createSolidMat(THREE, irisHex, 0.16, 0.08);
    const pupilMat = createSolidMat(THREE, "#0A0B0E", 0.08, 0.12);
    for (const side of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), eyeMat);
        e.position.set(side * sepX, y, z);
        parent.add(e);
        if (irisHex !== "#111216") {
            const p = new THREE.Mesh(new THREE.SphereGeometry(r * 0.56, 6, 4), pupilMat);
            p.position.set(side * (sepX + r * 0.12), y, z - r * 0.58);
            parent.add(p);
        }
    }
}

/**
 * Build a two-segment articulated wing (inner arm + outer primary fan)
 * extending along `side * +X` when open so flapping/gliding silhouettes are crisp.
 */
function makeWingPair(THREE, bodyPivot, cfg) {
    const wings = [];
    for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * cfg.attachX, cfg.attachY, cfg.attachZ);

        // Inner arm/covert panel
        const inner = makeEllipsoid(THREE, cfg.innerLen * 0.58, cfg.thick, cfg.innerChord, cfg.innerMat, 10, 6);
        inner.position.set(side * cfg.innerLen * 0.48, 0, cfg.innerSweep ?? 0.03);
        inner.rotation.y = side * -(cfg.innerYaw ?? 0.08);
        shoulder.add(inner);

        if (cfg.barMat) {
            for (const barOff of cfg.barOffsets ?? [-0.04, 0.06]) {
                const bar = makeEllipsoid(THREE, cfg.innerLen * 0.46, cfg.thick * 0.65, 0.032, cfg.barMat, 7, 4);
                bar.position.set(side * cfg.innerLen * 0.46, cfg.thick * 0.65, barOff);
                shoulder.add(bar);
            }
        }

        // Wrist pivot + outer primary feather fan
        const wrist = new THREE.Group();
        wrist.position.set(side * cfg.innerLen * 0.90, 0.0, cfg.wristZ ?? 0.04);

        const outer = makeEllipsoid(THREE, cfg.outerLen * 0.56, cfg.thick * 0.72, cfg.outerChord, cfg.outerMat, 9, 5);
        outer.position.set(side * cfg.outerLen * 0.46, 0, cfg.outerSweep ?? 0.08);
        outer.rotation.y = side * -(cfg.outerYaw ?? 0.22);
        wrist.add(outer);

        // Optional wingtips or slotted primary feathers
        if (cfg.tipMat) {
            const tip = makeEllipsoid(THREE, cfg.tipLen * 0.55, cfg.thick * 0.52, cfg.outerChord * 0.70, cfg.tipMat, 7, 4);
            tip.position.set(side * (cfg.outerLen * 0.78 + cfg.tipLen * 0.2), 0, (cfg.outerSweep ?? 0.08) + 0.05);
            tip.rotation.y = side * -(cfg.outerYaw ?? 0.26);
            wrist.add(tip);
        }

        if (cfg.slottedTips) {
            const featherMat = cfg.tipMat || cfg.outerMat;
            for (let i = 0; i < 4; i++) {
                const f = makeEllipsoid(THREE, cfg.outerLen * 0.30, cfg.thick * 0.38, 0.045, featherMat, 6, 4);
                f.position.set(
                    side * (cfg.outerLen * 0.76 + (3 - i) * 0.032),
                    0.0,
                    0.02 + i * 0.075
                );
                f.rotation.y = side * (-0.08 - i * 0.16);
                wrist.add(f);
            }
        }

        shoulder.add(wrist);
        bodyPivot.add(shoulder);
        wings.push({ side, shoulder, wrist });
    }
    return wings;
}

function makeBirdLegs(THREE, bodyPivot, { x, y, z, len, r, mat, toeLen = 0.10, footSpan = 0.06 }) {
    const legs = [];
    for (const side of [-1, 1]) {
        const lp = new THREE.Group();
        lp.position.set(side * x, y, z);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 6), mat);
        leg.position.y = -len * 0.5;
        lp.add(leg);
        for (const angle of [-0.45, 0, 0.45]) {
            const toe = makeEllipsoid(THREE, r * 1.15, r * 0.65, toeLen, mat, 5, 4);
            toe.position.set(Math.sin(angle) * footSpan, -len, -toeLen * 0.65 * Math.cos(angle));
            toe.rotation.y = -angle;
            lp.add(toe);
        }
        const backToe = makeEllipsoid(THREE, r * 1.0, r * 0.6, toeLen * 0.65, mat, 5, 4);
        backToe.position.set(0, -len, toeLen * 0.45);
        lp.add(backToe);
        bodyPivot.add(lp);
        legs.push(lp);
    }
    return legs;
}

// ---------------------------------------------------------------------------
// Species Builders
// ---------------------------------------------------------------------------

function buildSmallBird(THREE) {
    const back = createFeatherMat(THREE, "#4D463E", "#332E29", 101);
    const breast = createFeatherMat(THREE, "#C7B291", "#8C7052", 102, { speckles: { color: "rgba(58,44,32,0.55)", count: 110 } });
    const wingDark = createFeatherMat(THREE, "#3E3832", "#221E1B", 103);
    const wingTip = createSolidMat(THREE, "#221E1C", 0.72);
    const beakMat = createSolidMat(THREE, "#D69E3B", 0.44);
    const legMat = createSolidMat(THREE, "#4A3C32", 0.65);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.40;
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.21, 0.20, 0.34, back, 12, 9);
    torso.rotation.x = 0.20;
    bodyPivot.add(torso);
    const belly = makeEllipsoid(THREE, 0.175, 0.15, 0.27, breast, 10, 7);
    belly.position.set(0, -0.055, -0.05);
    belly.rotation.x = 0.22;
    bodyPivot.add(belly);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.18, -0.26);
    headPivot.add(makeEllipsoid(THREE, 0.14, 0.135, 0.155, back, 10, 8));
    const cheek = makeEllipsoid(THREE, 0.11, 0.085, 0.09, breast, 8, 6);
    cheek.position.set(0, -0.04, -0.06);
    headPivot.add(cheek);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 5), beakMat);
    beak.position.set(0, -0.015, -0.19);
    beak.rotation.x = -Math.PI * 0.52;
    headPivot.add(beak);
    addEyes(THREE, headPivot, 0.095, 0.032, -0.09, 0.026);
    bodyPivot.add(headPivot);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.02, 0.31);
    for (const [dx, yaw] of [[-0.065, 0.14], [0.065, -0.14]]) {
        const f = makeEllipsoid(THREE, 0.06, 0.026, 0.25, wingDark, 7, 4);
        f.position.set(dx, 0.03, 0.16);
        f.rotation.set(-0.22, yaw, 0);
        tailPivot.add(f);
    }
    bodyPivot.add(tailPivot);

    const wings = makeWingPair(THREE, bodyPivot, {
        attachX: 0.18, attachY: 0.08, attachZ: -0.04,
        innerLen: 0.44, innerChord: 0.17, thick: 0.036, innerMat: wingDark,
        outerLen: 0.44, outerChord: 0.135, outerMat: wingDark,
        tipLen: 0.14, tipMat: wingTip, outerSweep: 0.10
    });

    const legs = makeBirdLegs(THREE, bodyPivot, { x: 0.085, y: -0.15, z: 0.01, len: 0.24, r: 0.022, mat: legMat, toeLen: 0.095, footSpan: 0.05 });

    return {
        kind: "bird",
        species: "small",
        root,
        bodyPivot,
        headPivot,
        tailPivot,
        wings,
        legs,
        restY: 0.40,
        perchedWingFoldZ: 0.96,
        perchedWristZ: 0.22,
        flapAmp: 0.88,
        wingSweepBack: 0.14
    };
}

function buildCrow(THREE) {
    const black = createFeatherMat(THREE, "#1B1E29", "#2B3244", 201, { roughness: 0.48, metalness: 0.22 });
    const slate = createFeatherMat(THREE, "#222633", "#101219", 202, { roughness: 0.52, metalness: 0.18 });
    const beakMat = createSolidMat(THREE, "#1F2126", 0.40, 0.12);
    const legMat = createSolidMat(THREE, "#252427", 0.58);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.50;
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.24, 0.24, 0.44, black, 12, 9);
    torso.rotation.x = 0.24;
    bodyPivot.add(torso);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.24, -0.34);
    headPivot.add(makeEllipsoid(THREE, 0.155, 0.15, 0.18, black, 10, 8));
    // Heavy wedge-shaped crow bill
    const upperBill = makeEllipsoid(THREE, 0.055, 0.052, 0.17, beakMat, 7, 5);
    upperBill.position.set(0, -0.015, -0.22);
    upperBill.rotation.x = 0.08;
    headPivot.add(upperBill);
    const tipBill = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.16, 6), beakMat);
    tipBill.position.set(0, -0.025, -0.31);
    tipBill.rotation.x = -Math.PI * 0.54;
    headPivot.add(tipBill);
    addEyes(THREE, headPivot, 0.105, 0.036, -0.10, 0.026, "#34373E");
    bodyPivot.add(headPivot);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.03, 0.40);
    for (const [dx, yaw] of [[-0.12, 0.24], [-0.04, 0.08], [0.04, -0.08], [0.12, -0.24]]) {
        const f = makeEllipsoid(THREE, 0.078, 0.026, 0.28, slate, 7, 4);
        f.position.set(dx, 0.02, 0.18);
        f.rotation.set(-0.20, yaw, 0);
        tailPivot.add(f);
    }
    bodyPivot.add(tailPivot);

    const wings = makeWingPair(THREE, bodyPivot, {
        attachX: 0.20, attachY: 0.10, attachZ: -0.05,
        innerLen: 0.56, innerChord: 0.23, thick: 0.042, innerMat: black,
        outerLen: 0.56, outerChord: 0.18, outerMat: slate,
        tipMat: beakMat, slottedTips: true, outerSweep: 0.06
    });

    const legs = makeBirdLegs(THREE, bodyPivot, { x: 0.105, y: -0.18, z: 0.02, len: 0.30, r: 0.026, mat: legMat, toeLen: 0.12, footSpan: 0.06 });

    return {
        kind: "bird",
        species: "crow",
        root,
        bodyPivot,
        headPivot,
        tailPivot,
        wings,
        legs,
        restY: 0.50,
        perchedWingFoldZ: 0.94,
        perchedWristZ: 0.24,
        flapAmp: 0.78,
        wingSweepBack: 0.08
    };
}

function buildPigeon(THREE) {
    const bodyGrey = createFeatherMat(THREE, "#7C8693", "#606A77", 301);
    const wingGrey = createFeatherMat(THREE, "#959FA9", "#747E8A", 302);
    const barMat = createSolidMat(THREE, "#2B2F38", 0.65);
    const rumpMat = createSolidMat(THREE, "#E2E6EA", 0.78);
    const collarMat = createSolidMat(THREE, "#3B7062", 0.38, 0.28);
    const collarPurp = createSolidMat(THREE, "#5A4978", 0.40, 0.24);
    const beakMat = createSolidMat(THREE, "#323034", 0.52);
    const legMat = createSolidMat(THREE, "#B86E66", 0.60);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.45;
    root.add(bodyPivot);

    // Plump rock dove torso with pale rump patch
    const torso = makeEllipsoid(THREE, 0.25, 0.24, 0.38, bodyGrey, 12, 9);
    torso.rotation.x = 0.22;
    bodyPivot.add(torso);
    const chest = makeEllipsoid(THREE, 0.22, 0.21, 0.24, bodyGrey, 10, 8);
    chest.position.set(0, 0.02, -0.18);
    bodyPivot.add(chest);
    const rump = makeEllipsoid(THREE, 0.16, 0.10, 0.16, rumpMat, 8, 6);
    rump.position.set(0, 0.08, 0.28);
    bodyPivot.add(rump);

    // Iridescent green/purple neck collar
    const neckCollar = makeEllipsoid(THREE, 0.155, 0.12, 0.155, collarMat, 9, 6);
    neckCollar.position.set(0, 0.14, -0.25);
    bodyPivot.add(neckCollar);
    const neckLower = makeEllipsoid(THREE, 0.175, 0.08, 0.15, collarPurp, 9, 5);
    neckLower.position.set(0, 0.08, -0.26);
    bodyPivot.add(neckLower);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.24, -0.30);
    headPivot.add(makeEllipsoid(THREE, 0.125, 0.12, 0.145, bodyGrey, 10, 8));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.12, 5), beakMat);
    beak.position.set(0, -0.015, -0.175);
    beak.rotation.x = -Math.PI * 0.54;
    headPivot.add(beak);
    const cere = makeEllipsoid(THREE, 0.034, 0.024, 0.028, rumpMat, 6, 4);
    cere.position.set(0, 0.012, -0.13);
    headPivot.add(cere);
    addEyes(THREE, headPivot, 0.088, 0.030, -0.08, 0.024, "#C7782B");
    bodyPivot.add(headPivot);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.01, 0.34);
    const tail = makeEllipsoid(THREE, 0.18, 0.028, 0.25, wingGrey, 8, 5);
    tail.position.set(0, 0.01, 0.14);
    tail.rotation.x = -0.18;
    tailPivot.add(tail);
    const tailBand = makeEllipsoid(THREE, 0.175, 0.032, 0.068, barMat, 8, 4);
    tailBand.position.set(0, -0.012, 0.29);
    tailBand.rotation.x = -0.18;
    tailPivot.add(tailBand);
    bodyPivot.add(tailPivot);

    const wings = makeWingPair(THREE, bodyPivot, {
        attachX: 0.20, attachY: 0.09, attachZ: -0.05,
        innerLen: 0.50, innerChord: 0.22, thick: 0.042, innerMat: wingGrey,
        barMat, barOffsets: [-0.01, 0.10],
        outerLen: 0.48, outerChord: 0.16, outerMat: wingGrey,
        tipLen: 0.16, tipMat: barMat, outerSweep: 0.10
    });

    const legs = makeBirdLegs(THREE, bodyPivot, { x: 0.095, y: -0.17, z: 0.0, len: 0.26, r: 0.024, mat: legMat, toeLen: 0.095, footSpan: 0.055 });

    return {
        kind: "bird",
        species: "pigeon",
        root,
        bodyPivot,
        headPivot,
        tailPivot,
        wings,
        legs,
        restY: 0.45,
        perchedWingFoldZ: 0.96,
        perchedWristZ: 0.22,
        flapAmp: 0.84,
        wingSweepBack: 0.12
    };
}

function buildGull(THREE) {
    const white = createFeatherMat(THREE, "#F0F2F5", "#DCE2E8", 401, { roughness: 0.68 });
    const mantle = createFeatherMat(THREE, "#9BA8B7", "#808F9F", 402, { roughness: 0.66 });
    const tipBlack = createSolidMat(THREE, "#1C1F26", 0.62);
    const billMat = createSolidMat(THREE, "#E6B836", 0.40);
    const legMat = createSolidMat(THREE, "#CC9C4A", 0.52);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.56;
    root.add(bodyPivot);

    const torso = makeEllipsoid(THREE, 0.23, 0.22, 0.44, white, 12, 9);
    torso.rotation.x = 0.16;
    bodyPivot.add(torso);
    const backSaddle = makeEllipsoid(THREE, 0.20, 0.10, 0.34, mantle, 10, 6);
    backSaddle.position.set(0, 0.14, 0.03);
    backSaddle.rotation.x = 0.12;
    bodyPivot.add(backSaddle);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.21, -0.37);
    headPivot.add(makeEllipsoid(THREE, 0.145, 0.135, 0.18, white, 10, 8));
    const bill = new THREE.Mesh(new THREE.ConeGeometry(0.040, 0.22, 6), billMat);
    bill.position.set(0, -0.02, -0.25);
    bill.rotation.x = -Math.PI * 0.54;
    headPivot.add(bill);
    addEyes(THREE, headPivot, 0.10, 0.036, -0.09, 0.024, "#D6AE2E");
    bodyPivot.add(headPivot);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.0, 0.40);
    const tail = makeEllipsoid(THREE, 0.19, 0.028, 0.24, white, 8, 5);
    tail.position.set(0, 0.01, 0.14);
    tail.rotation.x = -0.10;
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    // Long tapered angled gull wings with black primary tips
    const wings = makeWingPair(THREE, bodyPivot, {
        attachX: 0.19, attachY: 0.10, attachZ: -0.05,
        innerLen: 0.72, innerChord: 0.185, thick: 0.036, innerMat: mantle,
        innerSweep: -0.04, innerYaw: -0.12,
        wristZ: -0.04,
        outerLen: 0.72, outerChord: 0.125, outerMat: mantle,
        tipLen: 0.22, tipMat: tipBlack, outerSweep: 0.14, outerYaw: 0.30
    });

    const legs = makeBirdLegs(THREE, bodyPivot, { x: 0.10, y: -0.19, z: 0.0, len: 0.34, r: 0.024, mat: legMat, toeLen: 0.11, footSpan: 0.06 });

    root.scale.setScalar(0.82);
    return {
        kind: "bird",
        species: "gull",
        root,
        bodyPivot,
        headPivot,
        tailPivot,
        wings,
        legs,
        restY: 0.56,
        perchedWingFoldZ: 0.94,
        perchedWristZ: 0.20,
        flapAmp: 0.66,
        wingSweepBack: 0.10,
        gullArch: true
    };
}

function buildOwl(THREE) {
    const plumage = createFeatherMat(THREE, "#7B6144", "#473422", 501, {
        bars: { color: "rgba(42,30,18,0.48)", step: 22, width: 6 },
        speckles: { color: "rgba(232,218,192,0.52)", count: 120 }
    });
    const cream = createFeatherMat(THREE, "#E6D8BD", "#9C815F", 502, {
        bars: { color: "rgba(86,66,44,0.36)", step: 24, width: 4 }
    });
    const wingDark = createFeatherMat(THREE, "#5A442E", "#2C2015", 503, {
        bars: { color: "rgba(225,210,182,0.40)", step: 24, width: 5 }
    });
    const beakMat = createSolidMat(THREE, "#2B2620", 0.45);
    const legMat = createSolidMat(THREE, "#594838", 0.72);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.58;
    root.add(bodyPivot);

    // Broad plush barrel-bodied owl torso
    const torso = makeEllipsoid(THREE, 0.30, 0.32, 0.38, plumage, 12, 10);
    torso.rotation.x = 0.36;
    bodyPivot.add(torso);
    const chest = makeEllipsoid(THREE, 0.26, 0.26, 0.22, cream, 10, 8);
    chest.position.set(0, -0.02, -0.20);
    chest.rotation.x = 0.34;
    bodyPivot.add(chest);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.29, -0.22);
    headPivot.add(makeEllipsoid(THREE, 0.23, 0.20, 0.21, plumage, 11, 9));
    // Pale facial disc + tufts + glowing amber eyes
    const disc = makeEllipsoid(THREE, 0.195, 0.155, 0.08, cream, 10, 7);
    disc.position.set(0, -0.01, -0.155);
    headPivot.add(disc);
    for (const side of [-1, 1]) {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.16, 5), plumage);
        tuft.position.set(side * 0.16, 0.17, -0.03);
        tuft.rotation.set(0.25, 0, side * -0.45);
        headPivot.add(tuft);
    }
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.13, 5), beakMat);
    beak.position.set(0, -0.04, -0.23);
    beak.rotation.x = -Math.PI * 0.68;
    headPivot.add(beak);
    addEyes(THREE, headPivot, 0.095, 0.02, -0.19, 0.042, "#E6A628");
    bodyPivot.add(headPivot);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.14, 0.34);
    const tail = makeEllipsoid(THREE, 0.24, 0.035, 0.26, wingDark, 8, 5);
    tail.position.set(0, 0.0, 0.14);
    tail.rotation.x = -0.22;
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    // Broad rounded silent-flight wings
    const wings = makeWingPair(THREE, bodyPivot, {
        attachX: 0.25, attachY: 0.12, attachZ: -0.03,
        innerLen: 0.68, innerChord: 0.28, thick: 0.048, innerMat: plumage,
        outerLen: 0.62, outerChord: 0.25, outerMat: wingDark,
        outerSweep: 0.06
    });

    const legs = makeBirdLegs(THREE, bodyPivot, { x: 0.115, y: -0.25, z: 0.02, len: 0.30, r: 0.034, mat: legMat, toeLen: 0.11, footSpan: 0.065 });

    root.scale.setScalar(0.82);
    return {
        kind: "bird",
        species: "owl",
        root,
        bodyPivot,
        headPivot,
        tailPivot,
        wings,
        legs,
        restY: 0.58,
        perchedWingFoldZ: 0.98,
        perchedWristZ: 0.22,
        flapAmp: 0.68,
        wingSweepBack: 0.04
    };
}

function buildShadow(THREE) {
    const innerMat = new THREE.MeshBasicMaterial({
        color: "#0b0e14",
        transparent: true,
        opacity: 0.42,
        depthWrite: false
    });
    const outerMat = new THREE.MeshBasicMaterial({
        color: "#0b0e14",
        transparent: true,
        opacity: 0.24,
        depthWrite: false
    });

    const root = new THREE.Group();
    const core = new THREE.Group();
    root.add(core);

    const body = makeEllipsoid(THREE, 0.20, 0.015, 0.44, innerMat, 10, 5);
    body.userData.noShadow = true;
    core.add(body);
    const halo = makeEllipsoid(THREE, 0.28, 0.01, 0.54, outerMat, 10, 5);
    halo.position.y = -0.005;
    halo.userData.noShadow = true;
    core.add(halo);
    const tail = makeEllipsoid(THREE, 0.16, 0.012, 0.24, innerMat, 8, 4);
    tail.position.z = 0.44;
    tail.userData.noShadow = true;
    core.add(tail);

    const wings = [];
    for (const side of [-1, 1]) {
        const wp = new THREE.Group();
        wp.position.set(side * 0.14, 0, -0.04);
        const wi = makeEllipsoid(THREE, 0.62, 0.014, 0.20, innerMat, 9, 4);
        wi.position.set(side * 0.52, 0, 0.06);
        wi.rotation.y = side * -0.18;
        wi.userData.noShadow = true;
        wp.add(wi);
        const wo = makeEllipsoid(THREE, 0.72, 0.01, 0.28, outerMat, 9, 4);
        wo.position.set(side * 0.56, -0.005, 0.08);
        wo.rotation.y = side * -0.18;
        wo.userData.noShadow = true;
        wp.add(wo);
        core.add(wp);
        wings.push(wp);
    }

    return { kind: "shadow", root, core, wings };
}

function buildBurst(THREE) {
    const leafColors = ["#5A8A3C", "#839A3D", "#C48A34", "#466E2E", "#AD7130"];
    const stemMat = createSolidMat(THREE, "#3F311E", 0.78);
    const featherColors = ["#323640", "#E8EBF0", "#7A624A", "#9099A8", "#D4C2A6"];
    const root = new THREE.Group();
    const rng = makeRng(701);

    const leaves = [];
    for (let i = 0; i < 9; i++) {
        const g = new THREE.Group();
        const m = createSolidMat(THREE, leafColors[i % leafColors.length], 0.68, 0.0, { side: THREE.DoubleSide });
        const blade = makeEllipsoid(THREE, 0.13 + rng() * 0.05, 0.022, 0.24 + rng() * 0.07, m, 8, 4);
        g.add(blade);
        const midrib = makeEllipsoid(THREE, 0.018, 0.026, 0.26, stemMat, 5, 3);
        midrib.position.z = 0.03;
        g.add(midrib);
        root.add(g);
        const angle = (i / 9) * Math.PI * 2 + (rng() - 0.5) * 0.35;
        leaves.push({
            mesh: g,
            angle,
            baseR: 0.28 + rng() * 0.22,
            maxR: 1.08 + rng() * 0.28,
            baseY: 0.18 + (rng() - 0.5) * 0.36,
            spinX: (rng() - 0.5) * 4.4,
            spinY: (rng() - 0.5) * 3.8,
            spinZ: (rng() - 0.5) * 5.2
        });
    }

    const feathers = [];
    for (let i = 0; i < 8; i++) {
        const g = new THREE.Group();
        const m = createSolidMat(THREE, featherColors[i % featherColors.length], 0.72, 0.0, { side: THREE.DoubleSide });
        const vane = makeEllipsoid(THREE, 0.075, 0.020, 0.26 + rng() * 0.07, m, 7, 4);
        g.add(vane);
        const shaft = makeEllipsoid(THREE, 0.018, 0.024, 0.31, createSolidMat(THREE, "#ECEAE2", 0.55), 5, 3);
        g.add(shaft);
        root.add(g);
        const angle = ((i + 0.5) / 8) * Math.PI * 2 + (rng() - 0.5) * 0.30;
        feathers.push({
            mesh: g,
            angle,
            baseR: 0.26 + rng() * 0.24,
            maxR: 1.00 + rng() * 0.28,
            baseY: 0.26 + (rng() - 0.5) * 0.32,
            spinX: (rng() - 0.5) * 3.2,
            spinY: (rng() - 0.5) * 2.8,
            spinZ: (rng() - 0.5) * 4.0
        });
    }

    return { kind: "burst", root, leaves, feathers };
}

export function buildTreeBird(THREE, id) {
    switch (id) {
    case "n-bird-small": return buildSmallBird(THREE);
    case "n-bird-crow": return buildCrow(THREE);
    case "n-bird-pigeon": return buildPigeon(THREE);
    case "n-bird-gull": return buildGull(THREE);
    case "n-bird-owl": return buildOwl(THREE);
    case "n-bird-shadow": return buildShadow(THREE);
    case "n-bird-burst": return buildBurst(THREE);
    default: throw new Error(`Unknown tree bird id: ${id}`);
    }
}

// ---------------------------------------------------------------------------
// Pose & Flight Animator
// ---------------------------------------------------------------------------

function setWingAngles(rig, shoulderZ, wristZ, sweepY = 0, pitchX = 0) {
    for (const w of rig.wings) {
        w.shoulder.rotation.set(pitchX, w.side * -sweepY, w.side * shoulderZ);
        w.wrist.rotation.set(0, w.side * -(sweepY * 0.55), w.side * wristZ);
    }
}

export function applyTreeBirdPose(rig, id, anim, frameIdx, totalFrames) {
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const p = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
    const angle = t * Math.PI * 2;

    if (rig.kind === "bird") {
        rig.root.position.set(0, 0, 0);
        rig.root.rotation.set(0, 0, 0);
        rig.bodyPivot.position.set(0, rig.restY, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.headPivot.rotation.set(0, 0, 0);
        rig.tailPivot.rotation.set(0, 0, 0);
        for (const l of rig.legs) l.rotation.set(0, 0, 0);

        if (anim === "idle") {
            rig.bodyPivot.position.y = rig.restY + Math.sin(angle) * 0.018;
            rig.headPivot.rotation.y = frameIdx === 0 ? -0.24 : 0.24;
            rig.tailPivot.rotation.x = frameIdx === 0 ? 0.06 : -0.05;
            setWingAngles(rig, -rig.perchedWingFoldZ, -rig.perchedWristZ, 0.28, 0.14);
        } else if (anim === "takeoff") {
            // Spring crouch -> powerful upward burst with legs tucking back
            rig.bodyPivot.position.y = rig.restY - 0.06 + p * 0.52;
            rig.bodyPivot.rotation.x = 0.28 + Math.sin(p * Math.PI) * 0.28;
            const wingZ = p < 0.34 ? 0.92 : p < 0.67 ? -0.58 : 0.72;
            const wristZ = p < 0.34 ? 0.20 : p < 0.67 ? -0.35 : 0.18;
            setWingAngles(rig, wingZ, wristZ, 0.08 + p * rig.wingSweepBack, 0.06);
            rig.tailPivot.rotation.x = -0.32 * p;
            for (const l of rig.legs) l.rotation.x = 0.25 + p * 0.98;
            rig.headPivot.rotation.x = -0.18;
        } else if (anim === "flap") {
            const s = Math.sin(angle);
            const c = Math.cos(angle);
            rig.bodyPivot.position.y = rig.restY + 0.36 - s * 0.09;
            rig.bodyPivot.rotation.x = -0.06 + s * 0.07;
            const shoulderZ = s * rig.flapAmp;
            const wristZ = c * (rig.flapAmp * 0.42);
            setWingAngles(rig, shoulderZ, wristZ, rig.wingSweepBack + (rig.gullArch ? 0.08 : 0), 0.04);
            rig.tailPivot.rotation.x = 0.08 + c * 0.08;
            for (const l of rig.legs) l.rotation.x = 1.28;
            rig.headPivot.rotation.x = 0.06;
        } else if (anim === "glide") {
            rig.bodyPivot.position.y = rig.restY + 0.36 + Math.sin(angle) * 0.03;
            rig.bodyPivot.rotation.x = -0.05;
            rig.bodyPivot.rotation.z = frameIdx === 0 ? 0.07 : -0.07;
            const baseZ = rig.gullArch ? 0.22 : 0.10;
            const wristZ = rig.gullArch ? -0.34 : -0.06;
            setWingAngles(rig, baseZ, wristZ, rig.wingSweepBack + 0.06, 0.0);
            for (const l of rig.legs) l.rotation.x = 1.32;
            rig.headPivot.rotation.y = frameIdx === 0 ? -0.08 : 0.08;
        } else if (anim === "land") {
            // Braking flare -> wings raised, tail fanned down, legs extended forward
            rig.bodyPivot.position.y = rig.restY + (1 - p) * 0.50;
            rig.bodyPivot.rotation.x = 0.48 * (1 - p * 0.65);
            const wingZ = p < 0.34 ? 0.72 : p < 0.70 ? 0.86 : -0.25;
            const wristZ = p < 0.70 ? 0.16 : -0.18;
            setWingAngles(rig, wingZ, wristZ, 0.04, 0.10);
            rig.tailPivot.rotation.x = -0.46 * (1 - p * 0.5);
            for (const l of rig.legs) l.rotation.x = -0.42 * (1 - p * 0.7);
            rig.headPivot.rotation.x = -0.22;
        }
        return;
    }

    if (rig.kind === "shadow") {
        let sx = 0.78;
        let sz = 0.72;
        let wingScaleX = 0.90;
        let wingSweep = 0.10;
        if (anim === "idle") {
            sx = 0.74;
            sz = 0.72;
            wingScaleX = 0.86;
        } else if (anim === "small") {
            sx = 0.56;
            sz = 0.52;
            wingScaleX = 0.42 + Math.abs(Math.cos(angle)) * 0.24;
            wingSweep = 0.20;
        } else if (anim === "medium") {
            sx = 0.78;
            sz = 0.72;
            wingScaleX = 0.54 + Math.abs(Math.cos(angle)) * 0.30;
            wingSweep = 0.14;
        } else if (anim === "large") {
            sx = 0.96;
            sz = 0.88;
            wingScaleX = 0.68 + Math.abs(Math.cos(angle)) * 0.34;
            wingSweep = 0.08;
        } else if (anim === "glide") {
            sx = 0.96;
            sz = 0.86;
            const sway = Math.cos(angle);
            wingScaleX = 0.98 + sway * 0.06;
            wingSweep = 0.16 + sway * 0.04;
            rig.core.rotation.y = sway * 0.06;
        } else {
            rig.core.rotation.y = 0;
        }
        rig.core.scale.set(sx, 1, sz);
        for (let i = 0; i < rig.wings.length; i++) {
            const side = i === 0 ? -1 : 1;
            rig.wings[i].scale.set(wingScaleX, 1, 1);
            rig.wings[i].rotation.y = side * -wingSweep;
        }
        return;
    }

    if (rig.kind === "burst") {
        const showLeaves = anim === "leaves" || anim === "burst" || anim === "idle";
        const showFeathers = anim === "feathers" || anim === "burst" || anim === "idle";
        const progress = anim === "idle" ? 0.32 + 0.12 * Math.cos(angle) : 0.12 + p * 0.88;
        const drop = anim === "idle" ? 0 : Math.pow(p, 1.4) * 0.62;
        const spread = anim === "idle" ? 0.55 + 0.10 * Math.cos(angle) : progress;

        for (let i = 0; i < rig.leaves.length; i++) {
            const item = rig.leaves[i];
            item.mesh.visible = showLeaves && (anim !== "idle" || i < 5);
            const r = item.baseR + (item.maxR - item.baseR) * spread;
            const drift = Math.sin(progress * Math.PI * 1.5 + i) * 0.14;
            item.mesh.position.set(
                Math.cos(item.angle) * r + drift,
                item.baseY + Math.sin(progress * Math.PI) * 0.32 - drop * (0.65 + (i % 3) * 0.18),
                Math.sin(item.angle) * r * 0.82
            );
            item.mesh.rotation.set(item.spinX * progress, item.spinY * progress, item.spinZ * progress);
            const s = anim === "idle" ? 0.88 : 1.0 - p * 0.18;
            item.mesh.scale.setScalar(s);
        }

        for (let i = 0; i < rig.feathers.length; i++) {
            const item = rig.feathers[i];
            item.mesh.visible = showFeathers && (anim !== "idle" || i < 3);
            const r = item.baseR + (item.maxR - item.baseR) * (spread * 0.92);
            const flutter = Math.cos(progress * Math.PI * 2.0 + i * 1.3) * 0.16;
            item.mesh.position.set(
                Math.cos(item.angle) * r + flutter,
                item.baseY + Math.sin(progress * Math.PI) * 0.42 - drop * (0.42 + (i % 3) * 0.14),
                Math.sin(item.angle) * r * 0.82
            );
            item.mesh.rotation.set(item.spinX * progress, item.spinY * progress, item.spinZ * progress);
            const s = anim === "idle" ? 0.86 : 1.0 - p * 0.15;
            item.mesh.scale.setScalar(s);
        }
    }
}
