/**
 * Faction B 1950s NALF Fuel Drum Trap (GB-W30, sprite id `b-1950-fuel-drum-trap`, 1x1 tiles).
 * Real-world inspiration: flame fougasses (Britain 1940, Greece, Korea 1950-1953).
 * - Compact roadside earth bank on an organic sandy soil patch (no concrete slab or bollards),
 *   strictly bounded inside |x|<=0.41, |z|<=0.41, apex<=0.24 for the 64x74 frame (`headroomTiles: 0.2`).
 * - Three rusty 55-gallon steel oil drums half-buried in the bank so only their circular ends,
 *   rim chimes, and bung plugs protrude toward `+Z`, camouflaged by tufts of dry scrub grass.
 * - Thin taut tripwire stretched across the roadside edge (`z=+0.29`) between two low wooden pegs,
 *   plus two tiny wire-pin owner warning flags carrying NALF crimson (#B83A2D) `markTeam` pennants.
 * - Distinct asymmetric bank-and-drums silhouette vs `b-1950-minefield` (5 flat buried discs).
 * - Active frames (`f === 2 || f === 4`, guarded during `build` when `t < 0.86`): low forward sheet
 *   of burning oil flame & amber glow strictly within bounds (`y<=0.21, z<=0.39`).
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

function createRoadsideEarthMaterial(THREE, seed = 2301) {
    const size = 128;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#8F7753";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 16; i++) {
        ctx.fillStyle = rng() > 0.45 ? "rgba(74,58,36,0.32)" : "rgba(182,158,118,0.24)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 12 + rng() * 20, 7 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 800; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(210,188,148,0.22)" : "rgba(62,48,30,0.30)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.97, metalness: 0.02 });
}

function makeLowScaffold(THREE, materials) {
    const g = new THREE.Group();
    const wood = materials.createMetalMaterial("#C89B2E", { seed: 2308, roughness: 0.58, metalness: 0.35 });
    const hw = 0.36;
    const hd = 0.36;
    const h = 0.21;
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

    const dirtMat = createRoadsideEarthMaterial(THREE, 2301);
    const bankMat = materials.createArmorMaterial("#755E3E", { seed: 2302, seamCount: 1, rivetDensity: 0.0, wear: 0.68 });
    const bankDark = materials.createArmorMaterial("#51402B", { seed: 2303, seamCount: 1, rivetDensity: 0.0, wear: 0.72 });
    const grassMat = materials.createArmorMaterial("#87854A", { seed: 2304, seamCount: 1, rivetDensity: 0.0, wear: 0.60 });
    const grassDry = materials.createArmorMaterial("#A89658", { seed: 2305, seamCount: 0, rivetDensity: 0.0, wear: 0.55 });
    const drumRust = materials.createMetalMaterial("#9C5732", { seed: 2306, roughness: 0.72, metalness: 0.28 });
    const drumLid = materials.createMetalMaterial("#8A4E30", { seed: 2307, roughness: 0.74, metalness: 0.26 });
    const drumRim = materials.createMetalMaterial("#6E5848", { seed: 2309, roughness: 0.62, metalness: 0.42 });
    const steelDark = materials.createMetalMaterial("#2B2F34", { seed: 2310, roughness: 0.58, metalness: 0.68 });
    const woodPeg = materials.createArmorMaterial("#6D5034", { seed: 2311, seamCount: 1, rivetDensity: 0.0 });
    const teamRed = materials.createArmorMaterial(pal.crimsonPrimary || "#B83A2D", { seed: 2312, seamCount: 0, rivetDensity: 0.0 });

    const flameCore = materials.createEmissiveMaterial("#FFD054", 3.2);
    const flameOuter = materials.createEmissiveMaterial("#FF5A0A", 2.8);
    const emissiveMats = [flameCore, flameOuter];
    const baseEmissiveIntensities = [3.2, 2.8];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Organic sandy roadside ground patch kept visible in build & destroyed
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.030, 14), dirtMat);
    pad.position.set(0, 0.015, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Sloped Roadside Earth Bank Burying Three Rusty 55-Gallon Oil Drums ---
    const bankBack = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.115, 0.24), bankMat);
    bankBack.position.set(0.0, 0.075, -0.14);
    bankBack.rotation.y = 0.04;
    body.add(bankBack);

    const bankCrest = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 7), bankMat);
    bankCrest.scale.set(1.16, 0.30, 0.62);
    bankCrest.position.set(-0.01, 0.105, -0.13);
    body.add(bankCrest);

    const ditchApron = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.022, 0.17), bankDark);
    ditchApron.position.set(0.0, 0.034, 0.09);
    body.add(ditchApron);

    // Three tilted rusty fuel drums emerging slightly from the earth bank toward +Z
    const drumSpecs = [
        [-0.20, 0.100, 0.01, -0.08],
        [0.01, 0.104, 0.04, 0.02],
        [0.21, 0.096, 0.00, 0.09]
    ];
    for (let i = 0; i < drumSpecs.length; i++) {
        const [dx, dy, dz, yaw] = drumSpecs[i];
        const dg = new THREE.Group();
        dg.position.set(dx, dy, dz);
        dg.rotation.x = -0.32; // Slightly steeper upward tilt so rusty drum lids catch sunlight
        dg.rotation.y = yaw;
        body.add(dg);

        // Buried barrel body
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.20, 12), drumRust);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0, -0.03);
        dg.add(barrel);

        // Recessed front circular lid & raised rolled rim chime
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.014, 12), drumLid);
        lid.rotation.x = Math.PI / 2;
        lid.position.set(0, 0, 0.072);
        dg.add(lid);

        const chime = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.009, 6, 12), drumRim);
        chime.position.set(0, 0, 0.074);
        dg.add(chime);

        // Two small steel bung plugs on the exposed drum face
        const bungA = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 6), steelDark);
        bungA.rotation.x = Math.PI / 2;
        bungA.position.set(-0.024, 0.024, 0.079);
        dg.add(bungA);
        const bungB = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6), steelDark);
        bungB.rotation.x = Math.PI / 2;
        bungB.position.set(0.026, -0.018, 0.079);
        dg.add(bungB);
    }

    // --- 2. Dry Scrub Grass Tufts Camouflaging the Earth Bank ---
    const grassCoords = [
        [-0.25, 0.148, -0.18, 0.072, grassMat],
        [-0.12, 0.158, -0.10, 0.068, grassDry],
        [0.02, 0.162, -0.16, 0.076, grassMat],
        [0.14, 0.154, -0.09, 0.064, grassDry],
        [0.24, 0.146, -0.18, 0.070, grassMat],
        [-0.08, 0.152, -0.02, 0.056, grassDry],
        [0.10, 0.148, -0.02, 0.054, grassMat]
    ];
    for (let i = 0; i < grassCoords.length; i++) {
        const [gx, gy, gz, gr, mat] = grassCoords[i];
        const clump = new THREE.Mesh(new THREE.DodecahedronGeometry(gr, 0), mat);
        clump.scale.set(1.25, 0.42, 0.90);
        clump.position.set(gx, gy, gz);
        clump.rotation.set(0.12, i * 0.9, -0.08);
        body.add(clump);
    }

    // --- 3. Thin Taut Tripwire Across Roadside Edge (+Z) Between Wooden Pegs ---
    for (const px of [-0.29, 0.29]) {
        const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.105, 6), woodPeg);
        peg.position.set(px, 0.068, 0.27);
        body.add(peg);
    }
    const tripwire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.58, 5), steelDark);
    tripwire.rotation.z = Math.PI / 2;
    tripwire.position.set(0, 0.078, 0.27);
    body.add(tripwire);

    // Subtle oil seep dark stain on ground below the central drum mouth
    const stain = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.008, 10), bankDark);
    stain.scale.set(1.4, 1.0, 0.8);
    stain.position.set(0.0, 0.032, 0.16);
    body.add(stain);

    // --- 4. Two Tiny Wire-Pin Owner Warning Flags (`markTeam` NALF crimson pennants) ---
    const flagPivots = [];
    for (const [fx, fz] of [[-0.31, -0.08], [0.29, 0.08]]) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.18, 5), steelDark);
        pin.position.set(fx, 0.118, fz);
        body.add(pin);

        const pivot = new THREE.Group();
        pivot.position.set(fx, 0.18, fz);
        body.add(pivot);

        const shape = new THREE.Shape();
        shape.moveTo(0, -0.034);
        shape.lineTo(0.092, 0);
        shape.lineTo(0, 0.034);
        shape.closePath();
        const fGeo = new THREE.ShapeGeometry(shape);
        const fMat = teamRed.clone();
        fMat.side = THREE.DoubleSide;
        const flagMesh = new THREE.Mesh(fGeo, fMat);
        markTeam(flagMesh);
        pivot.add(flagMesh);
        flagPivots.push(pivot);
    }

    // --- 5. Active Burning-Oil Sheet / Flame Tongues (Hidden unless active f2 / f4) ---
    const flameGroup = new THREE.Group();
    for (const [fx, fw, fl] of [[-0.19, 0.09, 0.22], [0.01, 0.12, 0.28], [0.20, 0.09, 0.21]]) {
        const outer = new THREE.Mesh(new THREE.ConeGeometry(fw * 0.65, fl, 6), flameOuter);
        outer.rotation.x = Math.PI / 2 - 0.18;
        outer.scale.set(1.25, 1.0, 0.45);
        outer.position.set(fx, 0.088, 0.18 + fl * 0.30);
        flameGroup.add(outer);

        const inner = new THREE.Mesh(new THREE.ConeGeometry(fw * 0.38, fl * 0.68, 6), flameCore);
        inner.rotation.x = Math.PI / 2 - 0.14;
        inner.scale.set(1.15, 1.0, 0.42);
        inner.position.set(fx, 0.090, 0.14 + fl * 0.24);
        flameGroup.add(inner);
    }
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.014, 10), flameOuter);
    pool.scale.set(1.38, 1.0, 0.56);
    pool.position.set(0.0, 0.042, 0.23);
    flameGroup.add(pool);
    flameGroup.visible = false;
    body.add(flameGroup);

    // Custom low scaffold, damage scorch & destroyed rubble (strictly inside 64x74 bounds)
    const scaffold = makeLowScaffold(THREE, materials);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.12, 0.14, -0.08, 0.13, false],
        [0.08, 0.09, 0.08, 0.18, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const charMat = new THREE.MeshStandardMaterial({ color: "#1A1614", roughness: 1.0, metalness: 0.0 });
    const burnPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.026, 12), charMat);
    burnPatch.position.set(0.0, 0.032, 0.06);
    rubble.add(burnPatch);

    // Split burnt oil drum remnants
    for (const [bx, bz, ry, rz] of [[-0.14, -0.06, 0.42, 0.22], [0.12, 0.08, -0.58, -0.18]]) {
        const halfDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 8), drumRim);
        halfDrum.position.set(bx, 0.062, bz);
        halfDrum.rotation.set(Math.PI / 2, ry, rz);
        rubble.add(halfDrum);
    }
    const burntBank = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.18), charMat);
    burntBank.position.set(0.0, 0.048, -0.14);
    burntBank.rotation.y = 0.08;
    rubble.add(burntBank);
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
                        const t = total > 0 ? f / total : 0;
                        const activeOk = mode === "active" && !(anim === "build" && t < 0.86);
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        flagPivots.forEach((fp, i) => {
                            if (mode === "active") {
                                fp.rotation.y = Math.sin(phase + i * 1.1) * 0.32;
                                fp.rotation.z = 0.03;
                            } else if (mode === "idle") {
                                fp.rotation.y = Math.sin(phase + i * 0.9) * 0.16;
                                fp.rotation.z = 0.0;
                            } else {
                                fp.rotation.y = 0.0;
                                fp.rotation.z = -0.26;
                            }
                        });
                        flameGroup.visible = activeOk && (f === 2 || f === 4);
                        if (flameGroup.visible) {
                            flameGroup.scale.set(1.0, f === 2 ? 0.92 : 1.05, f === 2 ? 0.88 : 1.04);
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
