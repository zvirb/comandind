/**
 * GV65 — 3D HD PBR catalog, procedural organic materials, articulated rigs,
 * and pose/action animator for Australian rare wildlife: drop bears, boxing
 * kangaroos (solo and pair), and laughing kookaburras (`art/shared/n-aus-<slug>/`).
 *
 * Facing convention matches render-animals.mjs:
 *   North = -Z, Up = +Y, East = +X, feet/tail grounded on y = 0.
 * Zero team colour, zero blood, zero real-world emblems.
 * Pure ESM (no DOM imports at module evaluation time).
 */

export const AUS_DENSITY = 2;
export const AUS_DISPLAY_SCALE = 0.5;
export const AUS_PIXELS_PER_METER = 17.6;

export const DROP_BEAR_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.6, loop: true }),
    sit: Object.freeze({ frames: 2, fps: 1.4, loop: true }),
    fall: Object.freeze({ frames: 4, fps: 10, loop: false }),
    hold: Object.freeze({ frames: 4, fps: 8, loop: true }),
    shaken: Object.freeze({ frames: 4, fps: 9, loop: false }),
    climb: Object.freeze({ frames: 4, fps: 8, loop: true })
});

export const BOXING_KANGAROO_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2.2, loop: true }),
    stand: Object.freeze({ frames: 3, fps: 7, loop: false }),
    box: Object.freeze({ frames: 4, fps: 10, loop: true }),
    kick: Object.freeze({ frames: 4, fps: 9, loop: false }),
    knockback: Object.freeze({ frames: 4, fps: 8, loop: false })
});

export const BOXING_PAIR_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 2.2, loop: true }),
    stand: Object.freeze({ frames: 3, fps: 7, loop: false }),
    box: Object.freeze({ frames: 4, fps: 10, loop: true }),
    kick: Object.freeze({ frames: 4, fps: 9, loop: true }),
    knockback: Object.freeze({ frames: 4, fps: 8, loop: false })
});

export const KOOKABURRA_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    sit: Object.freeze({ frames: 2, fps: 1.5, loop: true }),
    laugh: Object.freeze({ frames: 4, fps: 7, loop: true }),
    fly: Object.freeze({ frames: 4, fps: 12, loop: true }),
    steal: Object.freeze({ frames: 4, fps: 12, loop: true })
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

export const AUSTRALIAN_ANIMAL_SPECS = Object.freeze([
    spec("n-aus-drop-bear", [92, 92], DROP_BEAR_ANIMS, {
        anchor: [0.5, 0.62],
        castShadow: true,
        shadowAnims: ["idle", "sit", "climb", "shaken"]
    }),
    spec("n-aus-boxing-kangaroo", [104, 104], BOXING_KANGAROO_ANIMS, {
        anchor: [0.5, 0.66],
        castShadow: true
    }),
    spec("n-aus-boxing-kangaroo-pair", [124, 124], BOXING_PAIR_ANIMS, {
        anchor: [0.5, 0.64],
        castShadow: true
    }),
    spec("n-aus-kookaburra", [60, 60], KOOKABURRA_ANIMS, {
        anchor: [0.5, 0.60],
        castShadow: true,
        shadowAnims: ["idle", "sit", "laugh"]
    })
]);

const SPEC_BY_ID = new Map(AUSTRALIAN_ANIMAL_SPECS.map((s) => [s.id, s]));

export function spriteJsonForAus(id) {
    const s = SPEC_BY_ID.get(id);
    if (!s) throw new Error(`Unknown Australian animal sprite id: ${id}`);
    return {
        size: [...s.size],
        anchor: [...s.anchor],
        facings: s.facings,
        team: false,
        density: AUS_DENSITY,
        displayScale: AUS_DISPLAY_SCALE,
        animations: Object.fromEntries(
            Object.entries(s.animations).map(([name, cfg]) => [name, { ...cfg }])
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

function finishMat(THREE, colorCanvas, bumpCanvas, { roughness = 0.86, bumpScale = 0.032, metalness = 0.0 } = {}) {
    const map = new THREE.CanvasTexture(colorCanvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, metalness });
}

function createFurMat(THREE, baseHex, { seed = 1, streakHex = null, roughness = 0.90, variation = 20, count = 1400 } = {}) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(256);
    const rng = makeRng(seed);
    const [br, bg, bb] = hexToRgb(baseHex);
    const [sr, sg, sb] = streakHex ? hexToRgb(streakHex) : [br, bg, bb];
    cctx.fillStyle = `rgb(${br},${bg},${bb})`;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 80; i++) {
        const d = (rng() - 0.5) * variation * 1.3;
        cctx.fillStyle = `rgba(${clampByte(br + d)},${clampByte(bg + d)},${clampByte(bb + d)},0.25)`;
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 12 + rng() * 30, 8 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
        cctx.fill();
    }
    for (let i = 0; i < count; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 4 + rng() * 11;
        const d = (rng() - 0.5) * variation * 1.7;
        cctx.strokeStyle = `rgba(${clampByte(sr + d)},${clampByte(sg + d)},${clampByte(sb + d)},0.34)`;
        cctx.lineWidth = 0.8 + rng() * 1.2;
        cctx.beginPath();
        cctx.moveTo(x, y);
        cctx.lineTo(x + (rng() - 0.5) * 3.0, y + len);
        cctx.stroke();

        const bv = clampByte(128 + d * 2.2);
        bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.35)`;
        bctx.lineWidth = 1.0;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x, y + len);
        bctx.stroke();
    }
    return finishMat(THREE, color, bump, { roughness, bumpScale: 0.036 });
}

function createFeatherMat(THREE, baseHex, tipHex, seed, { bars = null, roughness = 0.78 } = {}) {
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
        const mix = rng() * 0.65;
        cctx.fillStyle = `rgba(${clampByte(br * (1 - mix) + tr * mix)},${clampByte(bg * (1 - mix) + tg * mix)},${clampByte(bb * (1 - mix) + tb * mix)},0.55)`;
        cctx.beginPath();
        cctx.ellipse(x, y, 5 + rng() * 10, 9 + rng() * 16, (rng() - 0.5) * 0.3, 0, Math.PI * 2);
        cctx.fill();
        const bv = clampByte(114 + rng() * 44);
        bctx.fillStyle = `rgba(${bv},${bv},${bv},0.32)`;
        bctx.beginPath();
        bctx.ellipse(x, y, 6, 10, 0, 0, Math.PI * 2);
        bctx.fill();
    }
    if (bars) {
        cctx.fillStyle = bars.color;
        for (let y = 10; y < size; y += bars.step ?? 26) {
            cctx.fillRect(0, y, size, bars.width ?? 7);
        }
    }
    return finishMat(THREE, color, bump, { roughness, bumpScale: 0.03 });
}

function createSolidMat(THREE, hex, roughness = 0.60, metalness = 0.0) {
    return new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness, metalness });
}

function createSausageMat(THREE) {
    const { color, bump, cctx, bctx, size } = createCanvasPair(128);
    cctx.fillStyle = "#A45328";
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "rgb(128,128,128)";
    bctx.fillRect(0, 0, size, size);
    // Warm golden sear mottling + dark grill marks (zero blood-red!)
    const rng = makeRng(991);
    for (let i = 0; i < 60; i++) {
        cctx.fillStyle = rng() > 0.5 ? "rgba(182,102,52,0.38)" : "rgba(128,58,30,0.35)";
        cctx.beginPath();
        cctx.ellipse(rng() * size, rng() * size, 10 + rng() * 14, 6 + rng() * 10, 0, 0, Math.PI * 2);
        cctx.fill();
    }
    cctx.fillStyle = "#3A1C12";
    for (let y = 18; y < size; y += 28) {
        cctx.fillRect(0, y, size, 6);
        bctx.fillStyle = "rgb(95,95,95)";
        bctx.fillRect(0, y, size, 6);
    }
    return finishMat(THREE, color, bump, { roughness: 0.42, bumpScale: 0.025 });
}

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------

function makeEllipsoid(THREE, rx, ry, rz, mat, segW = 12, segH = 9) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segW, segH), mat);
    mesh.scale.set(rx, ry, rz);
    return mesh;
}

function makeTube(THREE, pts, radiusFn, mat, tubularSegs = 12, radialSegs = 8) {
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
    const eyeMat = createSolidMat(THREE, irisHex, 0.14, 0.10);
    for (const side of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), eyeMat);
        e.position.set(side * sepX, y, z);
        parent.add(e);
    }
}

// ---------------------------------------------------------------------------
// 1) Drop Bear (twice koala size, grumpy brows, small ivory fangs, clawed limbs)
// ---------------------------------------------------------------------------

function buildDropBear(THREE) {
    const fur = createFurMat(THREE, "#6D7076", { seed: 1101, streakHex: "#494C52", variation: 22 });
    const furDark = createFurMat(THREE, "#4D5057", { seed: 1102, streakHex: "#31343A", variation: 16 });
    const cream = createFurMat(THREE, "#DDD5C6", { seed: 1103, streakHex: "#B8AEA0", variation: 12 });
    const noseMat = createSolidMat(THREE, "#1A191C", 0.34, 0.08);
    const clawMat = createSolidMat(THREE, "#2B2622", 0.50, 0.06);
    const fangMat = createSolidMat(THREE, "#F5EFE0", 0.25);
    const mouthMat = createSolidMat(THREE, "#3E2224", 0.65);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.88, 0);
    root.add(bodyPivot);

    // Stout heavy koala-built torso (twice koala scale)
    const torso = makeEllipsoid(THREE, 0.60, 0.68, 0.52, fur, 14, 10);
    torso.position.set(0, 0.06, 0.04);
    bodyPivot.add(torso);
    const ruff = makeEllipsoid(THREE, 0.50, 0.44, 0.36, furDark, 12, 9);
    ruff.position.set(0, 0.34, -0.02);
    bodyPivot.add(ruff);
    const chest = makeEllipsoid(THREE, 0.42, 0.46, 0.28, cream, 12, 9);
    chest.position.set(0, 0.06, -0.34);
    bodyPivot.add(chest);
    const rump = makeEllipsoid(THREE, 0.54, 0.42, 0.42, furDark, 12, 8);
    rump.position.set(0, -0.34, 0.14);
    bodyPivot.add(rump);

    // Big round grumpy head with tufted ears, broad nose, furrowed brows & fangs
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.78, -0.18);
    bodyPivot.add(headPivot);

    headPivot.add(makeEllipsoid(THREE, 0.46, 0.40, 0.42, fur, 14, 10));
    const cheek = makeEllipsoid(THREE, 0.38, 0.22, 0.24, cream, 10, 8);
    cheek.position.set(0, -0.16, -0.22);
    headPivot.add(cheek);

    // Big fluffy koala ears with cream tufts
    for (const side of [-1, 1]) {
        const ear = makeEllipsoid(THREE, 0.22, 0.22, 0.11, furDark, 10, 7);
        ear.position.set(side * 0.44, 0.24, 0.04);
        headPivot.add(ear);
        const tuft = makeEllipsoid(THREE, 0.14, 0.15, 0.09, cream, 8, 6);
        tuft.position.set(side * 0.45, 0.22, -0.04);
        headPivot.add(tuft);
    }

    // Broad black leathery nose
    const nose = makeEllipsoid(THREE, 0.145, 0.165, 0.12, noseMat, 9, 7);
    nose.position.set(0, 0.0, -0.40);
    headPivot.add(nose);

    // Eyes + furrowed angry/hurt brow ridges
    addEyes(THREE, headPivot, 0.20, 0.11, -0.35, 0.052, "#191518");
    for (const side of [-1, 1]) {
        const brow = makeEllipsoid(THREE, 0.13, 0.044, 0.075, furDark, 7, 5);
        brow.position.set(side * 0.20, 0.20, -0.37);
        brow.rotation.z = side * 0.42;
        headPivot.add(brow);
    }

    // Snarl mouth + two bright small ivory fangs
    const mouth = makeEllipsoid(THREE, 0.16, 0.085, 0.08, mouthMat, 8, 6);
    mouth.position.set(0, -0.19, -0.37);
    headPivot.add(mouth);
    for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.135, 6), fangMat);
        fang.position.set(side * 0.095, -0.20, -0.43);
        fang.rotation.x = Math.PI * 0.92;
        headPivot.add(fang);
    }

    // Stout clawed arms
    const arms = [];
    for (const side of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(side * 0.56, 0.36, -0.14);
        arm.add(makeTube(THREE, [[0, 0, 0], [side * 0.22, -0.26, -0.24], [side * 0.10, -0.48, -0.50]], (t) => 0.175 * (1 - 0.18 * t), furDark, 8, 7));
        const paw = makeEllipsoid(THREE, 0.15, 0.11, 0.14, clawMat, 7, 5);
        paw.position.set(side * 0.10, -0.50, -0.52);
        arm.add(paw);
        for (const cx of [-0.08, 0, 0.08]) {
            const claw = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 5), fangMat);
            claw.position.set(side * 0.10 + cx, -0.56, -0.62);
            claw.rotation.x = -Math.PI * 0.65;
            arm.add(claw);
        }
        bodyPivot.add(arm);
        arms.push(arm);
    }

    // Stout clawed hind legs
    const legs = [];
    for (const side of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.48, -0.34, 0.02);
        leg.add(makeTube(THREE, [[0, 0, 0], [side * 0.18, -0.28, -0.16], [side * 0.08, -0.46, -0.32]], (t) => 0.19 * (1 - 0.22 * t), furDark, 8, 7));
        const foot = makeEllipsoid(THREE, 0.16, 0.10, 0.20, clawMat, 7, 5);
        foot.position.set(side * 0.08, -0.48, -0.36);
        leg.add(foot);
        bodyPivot.add(leg);
        legs.push(leg);
    }

    return { kind: "drop-bear", root, bodyPivot, headPivot, arms, legs, restY: 0.88 };
}

// ---------------------------------------------------------------------------
// 2) Big Red Kangaroo Rig (matches animals.mjs buildKangaroo palette & shape)
// ---------------------------------------------------------------------------

function makeKangarooActor(THREE, baseHex, streakHex, seed, beefy = 1.0) {
    const ochre = createFurMat(THREE, baseHex, { seed, streakHex, variation: 18 });
    const pale = createFurMat(THREE, "#E6D2B2", { seed: seed + 1, streakHex: "#C7AF8D", variation: 12 });
    const dark = createSolidMat(THREE, "#3E261A", 0.62);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 1.12, 0);
    root.add(bodyPivot);

    // Muscular inclined pear torso (slightly broader shoulders for big red boxer)
    const hipsBody = makeEllipsoid(THREE, 0.42 * beefy, 0.46, 0.45, ochre, 14, 10);
    hipsBody.position.set(0, 0.02, 0.14);
    bodyPivot.add(hipsBody);

    const chest = makeEllipsoid(THREE, 0.34 * beefy, 0.54, 0.34, ochre, 12, 10);
    chest.position.set(0, 0.54, -0.10);
    chest.rotation.x = 0.22;
    bodyPivot.add(chest);

    const belly = makeEllipsoid(THREE, 0.28 * beefy, 0.54, 0.21, pale, 10, 8);
    belly.position.set(0, 0.34, -0.22);
    belly.rotation.x = 0.22;
    bodyPivot.add(belly);

    // Long thick muscular counterbalance tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.14, 0.42);
    const tail = makeTube(THREE, [
        [0, 0, 0], [0, -0.34, 0.44], [0, -0.74, 0.88], [0, -0.84, 1.14]
    ], (t) => 0.21 * (1 - 0.70 * t) + 0.03, ochre, 12, 8);
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    // Muscular boxing forearms with dark paws
    const arms = [];
    for (const side of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(side * 0.32 * beefy, 0.68, -0.18);
        const upper = makeTube(THREE, [[0, 0, 0], [side * 0.10, -0.14, -0.24], [side * 0.02, -0.06, -0.52]], (t) => 0.095 * (1 - 0.24 * t), ochre, 7, 7);
        arm.add(upper);
        const paw = makeEllipsoid(THREE, 0.095, 0.088, 0.105, dark, 7, 6);
        paw.position.set(side * 0.02, -0.05, -0.56);
        arm.add(paw);
        bodyPivot.add(arm);
        arms.push(arm);
    }

    // Neck + head + tall oval ears
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.94, -0.18);
    bodyPivot.add(neckPivot);

    neckPivot.add(makeTube(THREE, [[0, 0, 0], [0, 0.24, -0.08], [0, 0.44, -0.12]], (t) => 0.175 * (1 - 0.26 * t), ochre, 8, 8));

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.46, -0.12);
    neckPivot.add(headPivot);

    headPivot.add(makeEllipsoid(THREE, 0.15, 0.15, 0.20, ochre, 10, 8));
    headPivot.add(makeTube(THREE, [[0, -0.02, -0.10], [0, -0.06, -0.34]], (t) => 0.10 * (1 - 0.38 * t), pale, 6, 8));
    const nose = makeEllipsoid(THREE, 0.054, 0.044, 0.048, dark, 6, 5);
    nose.position.set(0, -0.06, -0.36);
    headPivot.add(nose);
    addEyes(THREE, headPivot, 0.12, 0.05, -0.10, 0.032);

    const ears = [];
    for (const side of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(side * 0.085, 0.11, 0.04);
        const ear = makeEllipsoid(THREE, 0.050, 0.19, 0.075, ochre, 8, 6);
        ear.position.set(side * 0.04, 0.15, 0.02);
        ear.rotation.set(0.18, side * 0.2, side * -0.22);
        earPivot.add(ear);
        headPivot.add(earPivot);
        ears.push(earPivot);
    }

    // Powerful hind legs with long flat feet on y = 0
    const legs = [];
    for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.35 * beefy, 0.98, 0.16);
        const thigh = makeEllipsoid(THREE, 0.175, 0.36, 0.29, ochre, 10, 8);
        thigh.position.set(0, -0.18, -0.06);
        thigh.rotation.x = 0.26;
        hip.add(thigh);
        const knee = new THREE.Group();
        knee.position.set(0, -0.44, -0.14);
        hip.add(knee);
        knee.add(makeTube(THREE, [[0, 0, 0], [0, -0.46, 0.18]], (t) => 0.088 * (1 - 0.32 * t), pale, 6, 6));
        const foot = makeEllipsoid(THREE, 0.082, 0.058, 0.32, dark, 8, 6);
        foot.position.set(0, -0.48, -0.06);
        knee.add(foot);
        root.add(hip);
        legs.push({ hip, knee });
    }

    return { root, bodyPivot, neckPivot, headPivot, tailPivot, ears, arms, legs, restHipY: 1.12 };
}

function buildBoxingKangaroo(THREE) {
    const actor = makeKangarooActor(THREE, "#B8663B", "#8F4A28", 1201, 1.12);
    return { kind: "kangaroo", ...actor };
}

function buildBoxingKangarooPair(THREE) {
    const root = new THREE.Group();
    const left = makeKangarooActor(THREE, "#B8663B", "#8F4A28", 1221, 1.06);
    const right = makeKangarooActor(THREE, "#A85A34", "#7D3E20", 1241, 1.06);
    left.root.position.set(-1.12, 0, 0);
    left.root.rotation.y = -Math.PI / 2; // faces +X toward opponent
    right.root.position.set(1.12, 0, 0);
    right.root.rotation.y = Math.PI / 2; // faces -X toward opponent
    left.root.scale.setScalar(0.92);
    right.root.scale.setScalar(0.92);
    root.add(left.root);
    root.add(right.root);
    return { kind: "kangaroo-pair", root, left, right };
}

// ---------------------------------------------------------------------------
// 3) Laughing Kookaburra (dagger bill, blue shoulder flecks, barred tail, sausage)
// ---------------------------------------------------------------------------

function buildKookaburra(THREE) {
    const cream = createFeatherMat(THREE, "#F0EAE0", "#DCD2C2", 1301);
    const brownWing = createFeatherMat(THREE, "#614835", "#3E2C1F", 1302);
    const blueFleck = createSolidMat(THREE, "#4DA2D6", 0.50, 0.14);
    const eyeMask = createSolidMat(THREE, "#3F2B1D", 0.72);
    const tailMat = createFeatherMat(THREE, "#A9663A", "#5C361E", 1303, {
        bars: { color: "rgba(38,24,14,0.62)", step: 26, width: 8 }
    });
    const upperBillMat = createSolidMat(THREE, "#2B2624", 0.36, 0.08);
    const lowerBillMat = createSolidMat(THREE, "#CFC1A8", 0.44);
    const legMat = createSolidMat(THREE, "#6E655E", 0.65);
    const sausageMat = createSausageMat(THREE);

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.50, 0);
    root.add(bodyPivot);

    // Stout kingfisher torso
    const torso = makeEllipsoid(THREE, 0.25, 0.24, 0.36, cream, 12, 9);
    torso.rotation.x = 0.28;
    bodyPivot.add(torso);
    const mantle = makeEllipsoid(THREE, 0.23, 0.14, 0.29, brownWing, 10, 7);
    mantle.position.set(0, 0.12, 0.05);
    mantle.rotation.x = 0.28;
    bodyPivot.add(mantle);

    // Oversized classic kookaburra head + hinged laughing dagger bill
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.28, -0.22);
    bodyPivot.add(headPivot);

    headPivot.add(makeEllipsoid(THREE, 0.22, 0.20, 0.23, cream, 12, 9));
    // Crown patch & dark chocolate eye-stripe masks
    const crown = makeEllipsoid(THREE, 0.14, 0.075, 0.16, eyeMask, 8, 5);
    crown.position.set(0, 0.17, 0.01);
    headPivot.add(crown);
    for (const side of [-1, 1]) {
        const stripe = makeEllipsoid(THREE, 0.06, 0.065, 0.17, eyeMask, 7, 5);
        stripe.position.set(side * 0.18, 0.02, -0.06);
        headPivot.add(stripe);
    }
    addEyes(THREE, headPivot, 0.145, 0.035, -0.145, 0.032, "#191514");

    // Heavy dagger bill (upper dark mandible, hinged lower pale mandible)
    const upperBill = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.36, 6), upperBillMat);
    upperBill.position.set(0, -0.01, -0.34);
    upperBill.rotation.x = -Math.PI * 0.50;
    headPivot.add(upperBill);

    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.045, -0.17);
    const lowerBill = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.32, 6), lowerBillMat);
    lowerBill.position.set(0, 0.0, -0.15);
    lowerBill.rotation.x = -Math.PI * 0.50;
    jawPivot.add(lowerBill);
    headPivot.add(jawPivot);

    // Stolen grilled sausage held crosswise in bill (hidden except in `steal`)
    const sausage = new THREE.Group();
    sausage.position.set(0, -0.06, -0.36);
    const link = makeTube(THREE, [
        [-0.34, -0.02, 0.03], [-0.16, 0.01, 0.0], [0.0, 0.02, -0.01], [0.16, 0.01, 0.0], [0.34, -0.02, 0.03]
    ], () => 0.088, sausageMat, 12, 8);
    sausage.add(link);
    sausage.visible = false;
    headPivot.add(sausage);

    // Rufous-barred tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.06, 0.34);
    const tail = makeEllipsoid(THREE, 0.16, 0.032, 0.34, tailMat, 8, 5);
    tail.position.set(0, 0.0, 0.20);
    tail.rotation.x = -0.18;
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    // Two-segment wings with signature sky-blue shoulder flecks
    const wings = [];
    for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.21, 0.10, -0.02);
        const inner = makeEllipsoid(THREE, 0.34, 0.044, 0.19, brownWing, 9, 5);
        inner.position.set(side * 0.28, 0, 0.05);
        shoulder.add(inner);
        for (const [fx, fz] of [[0.18, -0.02], [0.30, 0.02], [0.22, 0.08]]) {
            const fleck = makeEllipsoid(THREE, 0.075, 0.032, 0.065, blueFleck, 6, 4);
            fleck.position.set(side * fx, 0.032, fz);
            shoulder.add(fleck);
        }
        const wrist = new THREE.Group();
        wrist.position.set(side * 0.54, 0, 0.05);
        const outer = makeEllipsoid(THREE, 0.28, 0.032, 0.14, brownWing, 8, 4);
        outer.position.set(side * 0.22, 0, 0.06);
        outer.rotation.y = side * -0.22;
        wrist.add(outer);
        shoulder.add(wrist);
        bodyPivot.add(shoulder);
        wings.push({ side, shoulder, wrist });
    }

    const legs = [];
    for (const side of [-1, 1]) {
        const lp = new THREE.Group();
        lp.position.set(side * 0.10, -0.18, 0.02);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.28, 6), legMat);
        leg.position.y = -0.14;
        lp.add(leg);
        const foot = makeEllipsoid(THREE, 0.058, 0.028, 0.095, legMat, 6, 4);
        foot.position.set(0, -0.28, -0.03);
        lp.add(foot);
        bodyPivot.add(lp);
        legs.push(lp);
    }

    root.scale.setScalar(0.85);
    return { kind: "kookaburra", root, bodyPivot, headPivot, jawPivot, tailPivot, wings, legs, sausage, restY: 0.50 };
}

export function buildAusAnimal(THREE, id) {
    switch (id) {
    case "n-aus-drop-bear": return buildDropBear(THREE);
    case "n-aus-boxing-kangaroo": return buildBoxingKangaroo(THREE);
    case "n-aus-boxing-kangaroo-pair": return buildBoxingKangarooPair(THREE);
    case "n-aus-kookaburra": return buildKookaburra(THREE);
    default: throw new Error(`Unknown Australian animal id: ${id}`);
    }
}

// ---------------------------------------------------------------------------
// Pose & Action Animator
// ---------------------------------------------------------------------------

function resetKangaroo(actor) {
    actor.bodyPivot.position.set(0, actor.restHipY, 0);
    actor.bodyPivot.rotation.set(0, 0, 0);
    actor.neckPivot.rotation.set(0, 0, 0);
    actor.headPivot.rotation.set(0, 0, 0);
    actor.tailPivot.rotation.set(0, 0, 0);
    for (const e of actor.ears) e.rotation.set(0, 0, 0);
    for (const a of actor.arms) a.rotation.set(0, 0, 0);
    for (const l of actor.legs) {
        l.hip.rotation.set(0, 0, 0);
        l.knee.rotation.set(0, 0, 0);
    }
}

function poseKangaroo(actor, anim, frameIdx, totalFrames, phaseOffset = 0, forceRole = null) {
    resetKangaroo(actor);
    const t = totalFrames > 0 ? ((frameIdx / totalFrames) + phaseOffset) % 1 : 0;
    const p = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
    const angle = t * Math.PI * 2;
    const mode = forceRole || anim;

    if (mode === "idle") {
        // Bobbing boxing guard (cos avoids sin(0)==sin(pi)==0 on 2-frame idle loops)
        const c = Math.cos(angle);
        actor.bodyPivot.position.y = actor.restHipY + c * 0.04;
        actor.arms[0].rotation.set(-0.35 + c * 0.14, 0.18, 0);
        actor.arms[1].rotation.set(-0.22 - c * 0.14, -0.18, 0);
        actor.tailPivot.rotation.x = 0.08 + c * 0.04;
    } else if (mode === "stand") {
        // Rising tall onto toes & tail
        actor.bodyPivot.position.y = actor.restHipY - 0.14 + p * 0.24;
        actor.bodyPivot.rotation.x = -0.34 + p * 0.40;
        actor.neckPivot.rotation.x = 0.18 * (1 - p);
        actor.arms[0].rotation.set(-0.55 * p, 0.16, 0);
        actor.arms[1].rotation.set(-0.42 * p, -0.16, 0);
        actor.tailPivot.rotation.x = 0.20 - p * 0.22;
    } else if (mode === "box") {
        const jL = Math.max(0, Math.sin(angle));
        const jR = Math.max(0, -Math.sin(angle));
        actor.bodyPivot.position.y = actor.restHipY + Math.abs(Math.cos(angle)) * 0.05;
        actor.bodyPivot.rotation.y = Math.sin(angle) * 0.22;
        actor.bodyPivot.rotation.x = 0.14;
        actor.arms[0].rotation.set(-0.28 - jL * 0.72, 0.12 - jL * 0.22, -jL * 0.15);
        actor.arms[1].rotation.set(-0.28 - jR * 0.72, -0.12 + jR * 0.22, jR * 0.15);
        actor.headPivot.rotation.y = -Math.sin(angle) * 0.18;
        actor.tailPivot.rotation.x = 0.12;
    } else if (mode === "kick") {
        // Lean back braced on massive tail & double-kick hind feet forward (distinct chamber vs snap frames)
        const k = Math.sin(p * Math.PI);
        const snap = p - 0.5;
        actor.bodyPivot.position.y = actor.restHipY + 0.06 + k * 0.14 + snap * 0.05;
        actor.bodyPivot.rotation.x = -0.46 * k - snap * 0.14;
        actor.tailPivot.rotation.x = 0.48 * k + snap * 0.12;
        actor.neckPivot.rotation.x = 0.34 * k + snap * 0.10;
        actor.arms[0].rotation.set(-0.25 - snap * 0.16, 0.2, 0.35 * k);
        actor.arms[1].rotation.set(-0.25 - snap * 0.16, -0.2, -0.35 * k);
        for (const l of actor.legs) {
            l.hip.rotation.x = 1.05 * k + snap * 0.18;
            l.knee.rotation.x = -0.35 * k + snap * 0.18;
        }
    } else if (mode === "knockback") {
        // Reeling backward onto tail/rump & shaking head (no injury/blood)
        const r = Math.sin(p * Math.PI * 0.85);
        actor.bodyPivot.position.y = actor.restHipY - r * 0.18;
        actor.bodyPivot.position.z = r * 0.24;
        actor.bodyPivot.rotation.x = -0.58 * r;
        actor.headPivot.rotation.y = Math.sin(p * Math.PI * 3) * 0.42;
        actor.arms[0].rotation.set(-0.55, 0.4, 0.55 * r);
        actor.arms[1].rotation.set(-0.45, -0.4, -0.55 * r);
        actor.tailPivot.rotation.x = 0.55 * r;
        for (const l of actor.legs) l.hip.rotation.x = 0.45 * r;
    } else if (mode === "guard") {
        actor.bodyPivot.position.y = actor.restHipY;
        actor.arms[0].rotation.set(-0.4, 0.15, 0);
        actor.arms[1].rotation.set(-0.3, -0.15, 0);
    }
}

export function applyAusPose(rig, id, anim, frameIdx, totalFrames) {
    const t = totalFrames > 0 ? frameIdx / totalFrames : 0;
    const p = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
    const angle = t * Math.PI * 2;

    if (rig.kind === "drop-bear") {
        rig.root.position.set(0, 0, 0);
        rig.root.rotation.set(0, 0, 0);
        rig.bodyPivot.position.set(0, rig.restY, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.headPivot.rotation.set(0, 0, 0);
        for (const a of rig.arms) a.rotation.set(0, 0, 0);
        for (const l of rig.legs) l.rotation.set(0, 0, 0);

        if (anim === "idle") {
            rig.bodyPivot.position.y = rig.restY + Math.sin(angle) * 0.03;
            rig.headPivot.rotation.y = frameIdx === 0 ? -0.16 : 0.16;
            rig.arms[0].rotation.set(-0.22, 0, -0.15);
            rig.arms[1].rotation.set(-0.22, 0, 0.15);
        } else if (anim === "sit") {
            // Perched hugging a gum fork stance
            rig.bodyPivot.position.y = rig.restY - 0.10;
            rig.bodyPivot.rotation.x = 0.16;
            rig.headPivot.rotation.x = -0.12 + (frameIdx === 1 ? -0.06 : 0.04);
            for (const a of rig.arms) a.rotation.set(-0.72, 0, 0);
            for (const l of rig.legs) l.rotation.set(-0.42, 0, 0);
        } else if (anim === "fall") {
            // Spread-eagled drop plunging claws-first
            rig.bodyPivot.position.y = rig.restY + (1 - p) * 0.56 - p * 0.08;
            rig.bodyPivot.rotation.x = 0.55 + p * 0.52;
            rig.headPivot.rotation.x = -0.40;
            rig.arms[0].rotation.set(-1.15, 0, -0.78);
            rig.arms[1].rotation.set(-1.15, 0, 0.78);
            rig.legs[0].rotation.set(-0.28, 0, -0.62);
            rig.legs[1].rotation.set(-0.28, 0, 0.62);
        } else if (anim === "hold") {
            // Clinging tightly forward snarling
            const bounce = Math.sin(angle) * 0.06;
            rig.bodyPivot.position.y = rig.restY + bounce;
            rig.bodyPivot.rotation.x = 0.34;
            rig.headPivot.rotation.y = Math.sin(angle) * 0.18;
            rig.arms[0].rotation.set(-1.05 + bounce * 1.2, 0.28, 0.18);
            rig.arms[1].rotation.set(-1.05 - bounce * 1.2, -0.28, -0.18);
            rig.legs[0].rotation.set(-0.76, 0.22, 0);
            rig.legs[1].rotation.set(-0.76, -0.22, 0);
        } else if (anim === "shaken") {
            // Flung backward tumbling offended onto rump
            rig.bodyPivot.position.y = rig.restY + Math.sin(p * Math.PI) * 0.28 - p * 0.22;
            rig.bodyPivot.rotation.x = -0.25 - p * 0.85;
            rig.headPivot.rotation.y = Math.sin(p * Math.PI * 2) * 0.30;
            rig.arms[0].rotation.set(-0.55, 0, -0.72);
            rig.arms[1].rotation.set(-0.55, 0, 0.72);
            rig.legs[0].rotation.set(0.35, 0, -0.35);
            rig.legs[1].rotation.set(0.35, 0, 0.35);
        } else if (anim === "climb") {
            // Hand-over-hand bear hug climbing upward
            const s = Math.sin(angle);
            rig.bodyPivot.position.y = rig.restY + 0.04 + Math.abs(s) * 0.08;
            rig.bodyPivot.rotation.x = 0.26;
            rig.arms[0].rotation.set(-0.92 - s * 0.55, 0.22, 0);
            rig.arms[1].rotation.set(-0.92 + s * 0.55, -0.22, 0);
            rig.legs[0].rotation.set(-0.56 + s * 0.48, 0.18, 0);
            rig.legs[1].rotation.set(-0.56 - s * 0.48, -0.18, 0);
        }
        return;
    }

    if (rig.kind === "kangaroo") {
        poseKangaroo(rig, anim, frameIdx, totalFrames);
        return;
    }

    if (rig.kind === "kangaroo-pair") {
        if (anim === "knockback") {
            // Left lands big punch while right reels back offended
            poseKangaroo(rig.left, "box", frameIdx, totalFrames, 0.0, "box");
            poseKangaroo(rig.right, "knockback", frameIdx, totalFrames, 0.0, "knockback");
        } else if (anim === "kick") {
            poseKangaroo(rig.left, "kick", frameIdx, totalFrames, 0.0, frameIdx < 2 ? "kick" : "guard");
            poseKangaroo(rig.right, "kick", frameIdx, totalFrames, 0.0, frameIdx >= 2 ? "kick" : "guard");
        } else {
            poseKangaroo(rig.left, anim, frameIdx, totalFrames, 0.0);
            poseKangaroo(rig.right, anim, frameIdx, totalFrames, 0.5);
        }
        return;
    }

    if (rig.kind === "kookaburra") {
        rig.bodyPivot.position.set(0, rig.restY, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.headPivot.rotation.set(0, 0, 0);
        rig.jawPivot.rotation.set(0, 0, 0);
        rig.tailPivot.rotation.set(0, 0, 0);
        rig.sausage.visible = anim === "steal";
        for (const l of rig.legs) l.rotation.set(0, 0, 0);
        for (const w of rig.wings) {
            w.shoulder.rotation.set(0, 0, 0);
            w.wrist.rotation.set(0, 0, 0);
        }

        if (anim === "idle" || anim === "sit") {
            rig.bodyPivot.position.y = rig.restY + (anim === "sit" ? -0.05 : 0) + Math.cos(angle) * 0.018;
            rig.headPivot.rotation.y = frameIdx === 0 ? -0.22 : 0.22;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0.14, w.side * -0.28, w.side * -0.96);
                w.wrist.rotation.set(0, 0, w.side * -0.24);
            }
        } else if (anim === "laugh") {
            // Iconic kookaburra laugh: head thrown far back, bill wide open skyward, tail cocked
            // Alternate chatter sign per frame (sin(angle * 2) is 0 on all 4 frames!) + rising chest swell
            const chatter = frameIdx % 2 === 0 ? 1 : -1;
            const swell = Math.sin(((frameIdx + 0.5) / Math.max(1, totalFrames)) * Math.PI);
            rig.bodyPivot.rotation.x = 0.26 + chatter * 0.09 + swell * 0.05;
            rig.headPivot.rotation.x = 0.86 + swell * 0.24 + chatter * 0.14;
            rig.jawPivot.rotation.x = 0.56 + (chatter > 0 ? 0.26 : 0.04) + swell * 0.12;
            rig.tailPivot.rotation.x = 0.68 + chatter * 0.18 + swell * 0.08;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0.14, w.side * -0.20, w.side * (-0.68 - swell * 0.14 - (chatter > 0 ? 0.08 : 0)));
                w.wrist.rotation.set(0, 0, w.side * -0.20);
            }
        } else if (anim === "fly" || anim === "steal") {
            const s = Math.sin(angle);
            const c = Math.cos(angle);
            rig.bodyPivot.position.y = rig.restY + 0.34 - s * 0.08;
            rig.bodyPivot.rotation.x = -0.06 + s * 0.06;
            for (const w of rig.wings) {
                w.shoulder.rotation.set(0.05, w.side * -0.10, w.side * (s * 0.80));
                w.wrist.rotation.set(0, 0, w.side * (c * 0.34));
            }
            for (const l of rig.legs) l.rotation.x = 1.24;
            if (anim === "steal") {
                rig.jawPivot.rotation.x = 0.14;
                rig.headPivot.rotation.x = -0.08;
            }
        }
    }
}
