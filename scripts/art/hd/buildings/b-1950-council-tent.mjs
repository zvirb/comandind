/**
 * Faction B 1950s NALF Council Tent (GB-W23, sprite id `b-1950-council-tent`, 2x2 tiles).
 * Period look (1947-1956 desert meeting tent, story panels 1.4 and 2.2):
 * - Swept organic 2x2 packed-earth desert clearing (no industrial concrete slab/bollards).
 * - Wide open-sided woven goat-hair desert pavilion canopy raised high over the north/centre
 *   on slender timber poles with guy ropes & wooden stakes so the entire interior meeting ring
 *   is clearly visible from the 45-degree oblique camera.
 * - Targeted team-colour woven valance trim strips along the eaves (never full roof fill).
 * - Eight patterned geometric woven rugs (terracotta, indigo, ochre, burgundy, cream stripes
 *   and diamond borders) arranged in a circle around a low hammered-brass brazier tray.
 * - Big hammered-brass tea kettle / samovar at center with rising steam wisps in `active`.
 * - Four low warm brass oil lamps around the ring (flickering in `active`, off in `unpowered`).
 * - Eight varied pairs of shoes/sandals/boots arranged neatly around the outer rug threshold.
 * - STRICTLY NO symbol of any one faith anywhere.
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function seededRng(seed) {
    let s = seed >>> 0;
    return () => {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createDesertClearingMaterial(THREE, seed = 2301) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#A38D67";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 28; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(196,172,128,0.18)" : "rgba(118,96,64,0.18)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 18 + rng() * 44, 12 + rng() * 30, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    const grad = ctx.createRadialGradient(size * 0.5, size * 0.58, 10, size * 0.5, size * 0.58, size * 0.42);
    grad.addColorStop(0, "rgba(86,68,44,0.34)");
    grad.addColorStop(1, "rgba(86,68,44,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(218,196,154,0.22)" : "rgba(78,60,38,0.22)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createGoatHairCanopyMaterial(THREE, seed = 2302) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#B39B73";
    ctx.fillRect(0, 0, size, size);

    // Classic striped Bedouin-inspired geometric woven tent cloth (non-religious stripes)
    const stripes = [
        [24, 14, "#4A3A2B"],
        [52, 8, "#7D4E32"],
        [96, 16, "#3C3024"],
        [142, 10, "#8B693C"],
        [182, 14, "#4A3A2B"],
        [224, 12, "#6E3F2C"]
    ];
    for (const [y, h, col] of stripes) {
        ctx.fillStyle = col;
        ctx.fillRect(0, y, size, h);
        ctx.fillStyle = "rgba(232,216,184,0.45)";
        ctx.fillRect(0, y - 3, size, 2);
        ctx.fillRect(0, y + h + 1, size, 2);
    }
    for (let i = 0; i < size; i += 4) {
        ctx.fillStyle = "rgba(32,24,16,0.08)";
        ctx.fillRect(i, 0, 1, size);
    }
    for (let i = 0; i < 360; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(225,205,168,0.08)" : "rgba(48,36,24,0.10)";
        ctx.fillRect(rng() * size, rng() * size, 6 + rng() * 14, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function createGeometricRugMaterial(THREE, baseHex, borderHex, accentHex, seed = 2310) {
    const w = 128;
    const h = 96;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = borderHex;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accentHex;
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = baseHex;
    ctx.fillRect(14, 14, w - 28, h - 28);

    // Simple repeating geometric diamonds/bars (zero symbols of any faith)
    ctx.fillStyle = accentHex;
    for (let i = 0; i < 3; i++) {
        const cx = 32 + i * 32;
        const cy = h / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 16);
        ctx.lineTo(cx + 12, cy);
        ctx.lineTo(cx, cy + 16);
        ctx.lineTo(cx - 12, cy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = borderHex;
        ctx.fillRect(cx - 4, cy - 4, 8, 8);
        ctx.fillStyle = accentHex;
    }

    // Subtle woven fringe strips at short ends
    ctx.fillStyle = "#D8CCB2";
    for (let y = 4; y < h - 4; y += 6) {
        ctx.fillRect(0, y, 4, 2);
        ctx.fillRect(w - 4, y, 4, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.96,
        metalness: 0.02
    });
    mat.userData = { seed };
    return mat;
}

function addRope(THREE, parent, a, b, mat) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, diff.length(), 5), mat);
    seg.position.copy(va.add(vb).multiplyScalar(0.5));
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(seg);
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const wood = materials.createMetalMaterial("#C89B2E", { seed: 2390, roughness: 0.56, metalness: 0.45 });
    const hw = w * 0.44;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.07), wood);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.30, h - 0.08]) {
        for (const sz of [-hd, hd]) {
            const bx = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.055, 0.055), wood);
            bx.position.set(0, hy, sz);
            g.add(bx);
        }
        for (const sx of [-hw, hw]) {
            const bz = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, hd * 2), wood);
            bz.position.set(sx, hy, 0);
            g.add(bz);
        }
    }
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const earthMat = createDesertClearingMaterial(THREE, 2301);
    const canopyMat = createGoatHairCanopyMaterial(THREE, 2302);
    const woodPole = materials.createArmorMaterial("#63472D", { seed: 2303, seamCount: 2, rivetDensity: 0.02 });
    const brass = materials.createMetalMaterial("#C49D4A", { seed: 2304, roughness: 0.28, metalness: 0.86 });
    const darkBrass = materials.createMetalMaterial("#7A5E2B", { seed: 2305, roughness: 0.42, metalness: 0.72 });
    const ropeMat = materials.createArmorMaterial("#8F7C5A", { seed: 2306, seamCount: 0, rivetDensity: 0.0 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 2307, seamCount: 1, rivetDensity: 0.04 });
    const stoneMat = materials.createArmorMaterial("#8C7D64", { seed: 2308, seamCount: 1, rivetDensity: 0.0 });
    const steamMat = new THREE.MeshStandardMaterial({
        color: "#DDD8CE",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.42
    });

    const lampGlow = materials.createEmissiveMaterial("#FFB64C", 1.85);
    const emberGlow = materials.createEmissiveMaterial("#FF6E22", 1.55);
    const emissiveMats = [lampGlow, emberGlow];
    const baseEmissiveIntensities = [1.85, 1.55];

    const rugPalette = [
        createGeometricRugMaterial(THREE, "#9A3F32", "#3A2820", "#DFC28E", 2310),
        createGeometricRugMaterial(THREE, "#2F4C68", "#202A36", "#E0CE9E", 2311),
        createGeometricRugMaterial(THREE, "#B47D32", "#47301C", "#EFE0BA", 2312),
        createGeometricRugMaterial(THREE, "#6D2E3B", "#2C1B20", "#D9B97D", 2313),
        createGeometricRugMaterial(THREE, "#476049", "#243025", "#E2CE9F", 2314),
        createGeometricRugMaterial(THREE, "#8B4A2E", "#2D394A", "#E6D3A8", 2315)
    ];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Swept Organic Packed-Earth Clearing (2x2 isotropic: |x|<=0.94, |z|<=0.94) ---
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.96, 0.04, 18), earthMat);
    pad.position.set(0, 0.02, 0.02);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    // Outer subtle scattered desert stones framing clearing
    for (const [sx, sz, sr] of [
        [-0.84, -0.58, 0.06],
        [0.82, -0.52, 0.055],
        [-0.80, 0.62, 0.05],
        [0.78, 0.68, 0.058]
    ]) {
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(sr, 0), stoneMat);
        stone.scale.set(1.2, 0.55, 1.0);
        stone.position.set(sx, 0.04, sz);
        body.add(stone);
    }

    // --- 2. Patterned Geometric Rugs in a Ring (clearly visible from 45° camera) ---
    const centerZ = 0.14;
    const centerMat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.30, 0.30, 0.022, 16),
        rugPalette[2]
    );
    centerMat.position.set(0, 0.048, centerZ);
    body.add(centerMat);

    const rugCount = 7;
    const rugRadius = 0.50;
    for (let i = 0; i < rugCount; i++) {
        const ang = (i / rugCount) * Math.PI * 2 + 0.18;
        const rx = Math.cos(ang) * rugRadius;
        const rz = centerZ + Math.sin(ang) * rugRadius * 0.92;
        const rug = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.018, 0.24), rugPalette[i % rugPalette.length]);
        rug.position.set(rx, 0.049, rz);
        rug.rotation.y = -ang;
        body.add(rug);

        // Low woven floor bolster/cushion toward the rear of each rug
        if (i !== 2) {
            const cush = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.15, 7), rugPalette[(i + 2) % rugPalette.length]);
            cush.rotation.z = Math.PI / 2;
            cush.rotation.y = -ang + Math.PI * 0.5;
            cush.position.set(rx * 1.18, 0.082, centerZ + (rz - centerZ) * 1.18);
            body.add(cush);
        }
    }

    // --- 3. Central Brazier Tray & Big Hammered-Brass Tea Kettle / Samovar ---
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.055, 14), darkBrass);
    brazier.position.set(0, 0.075, centerZ);
    body.add(brazier);
    const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.11, 0.03, 12), emberGlow);
    coals.position.set(0, 0.095, centerZ);
    body.add(coals);

    // Big hammered-brass kettle
    const kBase = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.06, 12), brass);
    kBase.position.set(0, 0.13, centerZ);
    body.add(kBase);
    const kBelly = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), brass);
    kBelly.scale.set(1.0, 0.85, 1.0);
    kBelly.position.set(0, 0.21, centerZ);
    body.add(kBelly);
    const kLid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.04, 10), darkBrass);
    kLid.position.set(0, 0.30, centerZ);
    body.add(kLid);
    const kFinial = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), brass);
    kFinial.position.set(0, 0.335, centerZ);
    body.add(kFinial);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.026, 0.14, 6), brass);
    spout.rotation.z = -0.82;
    spout.position.set(0.125, 0.235, centerZ);
    body.add(spout);
    const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 6, 12, Math.PI), darkBrass);
    kHandle.position.set(0, 0.285, centerZ);
    body.add(kHandle);

    // Rising tea-kettle steam wisps (active/idle)
    const steamPuffs = [];
    for (let p = 0; p < 2; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.042 + p * 0.016, 7, 5), steamMat);
        puff.position.set(0.17, 0.34 + p * 0.09, centerZ);
        body.add(puff);
        steamPuffs.push({ mesh: puff, idx: p });
    }

    // --- 4. Four Low Warm Brass Oil Lamps Around the Ring ---
    const lampPositions = [
        [-0.27, centerZ - 0.19],
        [0.27, centerZ - 0.19],
        [-0.28, centerZ + 0.22],
        [0.28, centerZ + 0.22]
    ];
    for (const [lx, lz] of lampPositions) {
        const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.035, 8), darkBrass);
        lBase.position.set(lx, 0.072, lz);
        body.add(lBase);
        const lGlobe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.030, 0.068, 8), lampGlow);
        lGlobe.position.set(lx, 0.122, lz);
        body.add(lGlobe);
        const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.028, 8), brass);
        lCap.position.set(lx, 0.168, lz);
        body.add(lCap);
    }

    // --- 5. Eight Varied Pairs of Shoes / Sandals / Boots Left at the Outer Edge ---
    const shoeColors = [
        "#3A271B", "#7C5634", "#242A32", "#A88856",
        "#5D2E2C", "#4B523E", "#2C2420", "#8D6D48"
    ];
    const shoeAngles = [0.22, 0.56, 0.90, 1.24, 1.88, 2.22, 2.56, 2.90];
    shoeAngles.forEach((ang, idx) => {
        const shoeMat = materials.createArmorMaterial(shoeColors[idx], { seed: 2330 + idx, seamCount: 0, rivetDensity: 0.0 });
        const dist = 0.77 + (idx % 2 === 0 ? 0.02 : -0.02);
        const px = Math.cos(ang) * dist;
        const pz = centerZ + Math.sin(ang) * (dist * 0.86);
        const pair = new THREE.Group();
        pair.position.set(px, 0.056, pz);
        pair.rotation.y = -ang + Math.PI * 0.5;
        body.add(pair);

        const isBoot = idx % 3 === 0;
        for (const side of [-0.032, 0.032]) {
            const shoe = new THREE.Mesh(
                new THREE.BoxGeometry(0.044, isBoot ? 0.056 : 0.028, 0.092),
                shoeMat
            );
            shoe.position.set(side, isBoot ? 0.022 : 0.008, 0);
            pair.add(shoe);
        }
    });

    // --- 6. Wide Open-Sided Goat-Hair Desert Meeting Pavilion Canopy (North Half) ---
    // Covers north side and rises high in front so all rugs, lamps, kettle & shoes read cleanly!
    const poleCoords = [
        [-0.80, 0.62, -0.78],
        [0.0, 0.78, -0.82],
        [0.80, 0.62, -0.78],
        [-0.84, 0.64, -0.10],
        [0.84, 0.64, -0.10]
    ];
    for (const [px, ph, pz] of poleCoords) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, ph, 6), woodPole);
        pole.position.set(px, 0.03 + ph * 0.5, pz);
        body.add(pole);
    }

    // Center tall mast lifting the back canopy ridge
    const ridgeMast = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.90, 6), woodPole);
    ridgeMast.position.set(0, 0.48, -0.46);
    body.add(ridgeMast);
    const mastFinial = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), brass);
    mastFinial.position.set(0, 0.94, -0.46);
    body.add(mastFinial);

    // Dual sloped woven canopy wings anchored high over north half (leaving S/E/W open!)
    const wingW = 0.92;
    const wingD = 0.78;
    for (const side of [-1, 1]) {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.028, wingD), canopyMat);
        roof.position.set(side * 0.43, 0.76, -0.46);
        roof.rotation.z = side * -0.26;
        roof.rotation.x = 0.14;
        body.add(roof);

        // Side valance strip marked for team colour (never full roof slab!)
        const sideVal = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.085, wingD + 0.02), teamRed);
        sideVal.position.set(side * 0.87, 0.63, -0.46);
        sideVal.rotation.x = 0.14;
        markTeam(sideVal);
        body.add(sideVal);
    }

    // Crisp scalloped/banded front valance strip across the high open mouth (team-marked!)
    const frontValL = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.075, 0.034), teamRed);
    frontValL.position.set(-0.44, 0.69, -0.09);
    frontValL.rotation.z = 0.25;
    markTeam(frontValL);
    body.add(frontValL);
    const frontValR = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.075, 0.034), teamRed);
    frontValR.position.set(0.44, 0.69, -0.09);
    frontValR.rotation.z = -0.25;
    markTeam(frontValR);
    body.add(frontValR);

    // Half-rolled dark back wind-screen curtain behind the poles
    const backCurtain = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.46, 0.03), canopyMat);
    backCurtain.position.set(0, 0.34, -0.78);
    body.add(backCurtain);

    // Corner guy ropes & wooden stakes
    const guyPairs = [
        [[-0.84, 0.64, -0.10], [-0.92, 0.05, 0.10]],
        [[0.84, 0.64, -0.10], [0.92, 0.05, 0.10]],
        [[-0.80, 0.62, -0.78], [-0.90, 0.05, -0.90]],
        [[0.80, 0.62, -0.78], [0.90, 0.05, -0.90]]
    ];
    for (const [topPt, stakePt] of guyPairs) {
        addRope(THREE, body, topPt, stakePt, ropeMat);
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.10, 5), woodPole);
        stake.position.set(stakePt[0], 0.06, stakePt[2]);
        body.add(stake);
    }

    // Scaffold, damage scorches, rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 0.90);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.36, 0.06, 0.22, 0.22, false],
        [0.34, 0.06, 0.10, 0.20, false],
        [0.0, 0.06, 0.16, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const ashStain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.82, 0.90, 0.04, 16),
        new THREE.MeshStandardMaterial({ color: "#1A1715", roughness: 1.0, metalness: 0 })
    );
    ashStain.position.set(0, 0.025, 0.04);
    rubble.add(ashStain);
    const rubCloth = materials.createArmorMaterial("#5D4B34", { seed: 2395, seamCount: 1, rivetDensity: 0.0 });
    const rubDark = materials.createArmorMaterial("#352A20", { seed: 2396, seamCount: 1, rivetDensity: 0.0 });
    for (const [x, y, z, sx, sy, sz, ry, mat] of [
        [0.0, 0.09, -0.22, 1.08, 0.12, 0.70, 0.12, rubCloth],
        [-0.32, 0.10, 0.22, 0.56, 0.09, 0.40, -0.28, rubDark],
        [0.28, 0.09, 0.28, 0.46, 0.08, 0.34, 0.34, rubCloth],
        [-0.08, 0.07, 0.46, 0.34, 0.06, 0.26, 0.55, rubDark]
    ]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        c.position.set(x, y, z);
        c.rotation.y = ry;
        rubble.add(c);
    }
    const fallenPole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.12, 6), woodPole);
    fallenPole.rotation.z = Math.PI * 0.46;
    fallenPole.rotation.y = 0.42;
    fallenPole.position.set(0.04, 0.13, 0.02);
    rubble.add(fallenPole);
    rubble.visible = false;
    zScaleGroup.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            applyStandardBuildingState(
                {
                    body,
                    scaffold,
                    rubble,
                    lightScorch,
                    heavyScorch,
                    emissiveMats,
                    baseEmissiveIntensities,
                    animateMotion(mode, f, total) {
                        const t = f / Math.max(1, total);
                        const phase = t * Math.PI * 2;

                        for (const p of steamPuffs) {
                            if (mode === "active" || mode === "idle") {
                                p.mesh.visible = true;
                                const cyc = ((mode === "active" ? t : t * 0.5) + p.idx * 0.5) % 1;
                                p.mesh.position.set(0.17 + cyc * 0.06, 0.34 + cyc * 0.20, centerZ);
                                const sc = (mode === "active" ? 0.85 : 0.52) + cyc * 0.35;
                                p.mesh.scale.set(sc, sc * 0.78, sc);
                            } else {
                                p.mesh.visible = false;
                            }
                        }

                        if (mode === "active") {
                            lampGlow.emissiveIntensity = 1.95 + Math.sin(phase * 2) * 0.35;
                            emberGlow.emissiveIntensity = 1.75 + Math.sin(phase) * 0.30;
                        } else if (mode === "idle") {
                            lampGlow.emissiveIntensity = 1.85;
                            emberGlow.emissiveIntensity = 1.55;
                        } else if (mode === "unpowered") {
                            lampGlow.emissiveIntensity = 0.0;
                            emberGlow.emissiveIntensity = 0.15;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
