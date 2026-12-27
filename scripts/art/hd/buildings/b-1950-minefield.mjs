/**
 * Faction B 1950s NALF Minefield (GB-W13, sprite id `b-1950-minefield`, 1x1 tiles).
 * Real-world inspiration: 1947-1956 desert anti-tank minefields.
 * - Organic 1x1 disturbed sandy desert earth patch kept visible under `build` and `destroyed`
 *   (no concrete slab or bollards). Strictly bounded inside |x|<=0.41, |z|<=0.41, apex<=0.24
 *   inside the compact 64x74 frame (`headroomTiles: 0.2`).
 * - Five half-buried circular stamped-steel anti-tank mines (olive/slate casings with raised
 *   steel & brass pressure-plate spider caps) nestled in subtle disturbed-soil rings.
 * - Three small wire-pin owner warning flags carrying `markTeam` triangular pennants
 *   (fluttering gently in `idle`/`active`, drooping slightly in `unpowered`) plus a tiny
 *   wooden marker stake.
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

function createDisturbedEarthMaterial(THREE, seed = 2131) {
    const size = 128;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#9C845E";
    ctx.fillRect(0, 0, size, size);

    // Subtle scuffed/dug-up dark earth patches
    for (let i = 0; i < 14; i++) {
        ctx.fillStyle = rng() > 0.45 ? "rgba(86,66,42,0.28)" : "rgba(196,172,130,0.22)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 10 + rng() * 20, 7 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 750; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(218,194,152,0.24)" : "rgba(70,54,34,0.28)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.97, metalness: 0.02 });
}

function makeLowScaffold(THREE, materials) {
    const g = new THREE.Group();
    const wood = materials.createMetalMaterial("#C89B2E", { seed: 2138, roughness: 0.58, metalness: 0.35 });
    const hw = 0.36;
    const hd = 0.36;
    const h = 0.22;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.032, h, 0.032), wood);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const sz of [-hd, hd]) {
        const bx = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.024, 0.024), wood);
        bx.position.set(0, h - 0.04, sz);
        g.add(bx);
    }
    for (const sx of [-hw, hw]) {
        const bz = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, hd * 2), wood);
        bz.position.set(sx, h - 0.04, 0);
        g.add(bz);
    }
    return g;
}

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const dirtMat = createDisturbedEarthMaterial(THREE, 2131);
    const spoilMat = materials.createArmorMaterial("#7D6746", { seed: 2132, seamCount: 1, rivetDensity: 0.0 });
    const pebbleMat = materials.createArmorMaterial("#9B8E76", { seed: 2133, seamCount: 0, rivetDensity: 0.0 });
    const mineOlive = materials.createArmorMaterial("#4F5740", { seed: 2134, seamCount: 1, rivetDensity: 0.14 });
    const mineSlate = materials.createArmorMaterial("#454D54", { seed: 2135, seamCount: 1, rivetDensity: 0.14 });
    const darkSteel = materials.createMetalMaterial("#2B2F34", { seed: 2136, roughness: 0.52, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B8984C", { seed: 2137, roughness: 0.38, metalness: 0.76 });
    const woodMat = materials.createArmorMaterial("#6D5034", { seed: 2139, seamCount: 1, rivetDensity: 0.0 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2E", { seed: 2140, seamCount: 0, rivetDensity: 0.0 });

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Organic sandy earth patch visible under build & destroyed
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.032, 14), dirtMat);
    pad.position.set(0, 0.016, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Five Half-Buried Stamped-Steel Anti-Tank Mines & Disturbed-Soil Rings ---
    const mineSpecs = [
        [-0.19, -0.17, mineOlive],
        [0.18, -0.16, mineSlate],
        [0.0, 0.01, mineOlive],
        [-0.20, 0.17, mineSlate],
        [0.19, 0.16, mineOlive]
    ];
    const plateMeshes = [];
    for (const [mx, mz, mat] of mineSpecs) {
        // Disturbed soil ring around each buried mine
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 12), spoilMat);
        ring.rotation.x = Math.PI * 0.5;
        ring.scale.set(1.0, 1.0, 0.55);
        ring.position.set(mx, 0.032, mz);
        body.add(ring);

        // Flat circular stamped-steel mine casing half-buried in sand
        const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.034, 12), mat);
        casing.position.set(mx, 0.042, mz);
        body.add(casing);

        // Raised pressure-plate spider cap & central brass fuze plug
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.018, 8), darkSteel);
        cap.position.set(mx, 0.064, mz);
        body.add(cap);
        plateMeshes.push(cap);

        const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.022, 6), brass);
        plug.position.set(mx, 0.072, mz);
        body.add(plug);
    }

    // Subtle scattered pebbles
    for (const [px, pz, pr] of [
        [-0.04, -0.25, 0.024],
        [0.09, -0.26, 0.020],
        [-0.31, -0.02, 0.026],
        [0.31, 0.02, 0.022],
        [0.03, 0.27, 0.025]
    ]) {
        const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 0), pebbleMat);
        pebble.scale.set(1.2, 0.55, 1.0);
        pebble.position.set(px, 0.034, pz);
        body.add(pebble);
    }

    // --- 2. Three Small Wire-Pin Owner Warning Flags (`markTeam` triangular pennants) ---
    const flagPivots = [];
    const flagCoords = [
        [-0.29, -0.23],
        [0.29, -0.08],
        [-0.10, 0.29]
    ];
    for (const [fx, fz] of flagCoords) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.19, 5), darkSteel);
        pin.position.set(fx, 0.125, fz);
        body.add(pin);

        const pivot = new THREE.Group();
        pivot.position.set(fx, 0.19, fz);
        body.add(pivot);

        const shape = new THREE.Shape();
        shape.moveTo(0, -0.035);
        shape.lineTo(0.095, 0);
        shape.lineTo(0, 0.035);
        shape.closePath();
        const fGeo = new THREE.ShapeGeometry(shape);
        const fMat = teamRed.clone();
        fMat.side = THREE.DoubleSide;
        const flagMesh = new THREE.Mesh(fGeo, fMat);
        markTeam(flagMesh);
        pivot.add(flagMesh);
        flagPivots.push(pivot);
    }

    // Tiny low wooden marker stake on south-east rim
    const stake = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.13, 0.022), woodMat);
    stake.position.set(0.28, 0.085, 0.26);
    stake.rotation.z = -0.14;
    body.add(stake);

    // Scaffold, scorches, destroyed craters
    const scaffold = makeLowScaffold(THREE, materials);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.14, 0.04, -0.12, 0.14, false],
        [0.12, 0.04, 0.10, 0.18, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const craterMat = new THREE.MeshStandardMaterial({ color: "#191614", roughness: 1.0, metalness: 0.0 });
    for (const [cx, cz, cr] of [[-0.14, -0.10, 0.16], [0.14, 0.10, 0.18]]) {
        const crDisc = new THREE.Mesh(new THREE.CylinderGeometry(cr, cr * 1.15, 0.03, 10), craterMat);
        crDisc.position.set(cx, 0.034, cz);
        rubble.add(crDisc);
    }
    for (const [sx, sz, ry] of [[-0.04, 0.02, 0.4], [0.18, -0.16, -0.6], [-0.22, 0.16, 0.8]]) {
        const shard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.04), darkSteel);
        shard.position.set(sx, 0.045, sz);
        shard.rotation.y = ry;
        rubble.add(shard);
    }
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
                    emissiveMats: [],
                    baseEmissiveIntensities: [],
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        flagPivots.forEach((fp, i) => {
                            if (mode === "active") {
                                fp.rotation.y = Math.sin(phase + i * 1.1) * 0.34;
                                fp.rotation.z = 0.04;
                            } else if (mode === "idle") {
                                fp.rotation.y = Math.sin(phase + i * 0.8) * 0.16;
                                fp.rotation.z = 0.0;
                            } else {
                                fp.rotation.y = 0.0;
                                fp.rotation.z = -0.28;
                            }
                        });
                        plateMeshes.forEach((pm) => {
                            pm.position.y = mode === "active" && f % 2 === 0 ? 0.068 : 0.064;
                        });
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
