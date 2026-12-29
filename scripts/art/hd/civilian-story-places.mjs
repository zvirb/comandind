/**
 * Shared Three.js HD PBR models for CV26 — 1950s places of the story
 * (Storyboard I: Panels 1.5, 2.4, 3.3, 4.7):
 *   1. `n-1950-harvester-loading-bay` (3x2, facings 4, `lit` day ash / `night-crystal` floodlit crystal)
 *   2. `n-1950-annex-entrance` (2x2, facings 8, villa above + steel blast door, goods lift & test yard below)
 *   3. `n-1950-switching-hall` (4x3, facings 4, marble hall + switchgear yard + `going-dark` 4-frame sequence)
 *
 * Strictly 1947–1956 realistic architecture (rivets, cast steel, canvas, wood,
 * marble, porcelain insulators, glass tubes/dials). Zero team colour
 * (`team: false`), zero red-cross/red-crescent emblems, all four sides modelled
 * via `addRearAndSideDetails`.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addLamp,
    addRearAndSideDetails,
    addRoof,
    addSign,
    addStairs,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial,
    markNightGlow
} from "/hd/civilian-parts.mjs";

function makeParts() {
    return {
        body: null,
        rubble: null,
        scorch: null,
        cracks: null,
        smokePuffs: [],
        shuttersOpen: [],
        shuttersClosed: [],
        shuttersBroken: [],
        washingIntact: [],
        washingSlack: [],
        nightGlowMeshes: [],
        lampsOn: [],
        lampsOff: [],
        emissiveMats: [],
        baseEmissiveIntensities: [],
        flagPivot: null
    };
}

function addBox(THREE, p, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function addCyl(THREE, p, rt, rb, h, segs, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function buildLoadingBay(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#91918B", { seed, repeatX: 2, repeatY: 1 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: "#434A52", roughness: 0.52, metalness: 0.62 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#586168", roughness: 0.58, metalness: 0.45 });
    const canvasMat = new THREE.MeshStandardMaterial({ color: "#C8BDA2", roughness: 0.92 });
    const truckCabMat = new THREE.MeshStandardMaterial({ color: "#D6D1C3", roughness: 0.68, metalness: 0.18 });
    const tireMat = new THREE.MeshStandardMaterial({ color: "#232528", roughness: 0.92 });
    const ashMat = new THREE.MeshStandardMaterial({ color: "#76797E", roughness: 0.95 });
    const crystalMat = new THREE.MeshStandardMaterial({
        color: "#4CD4FF",
        emissive: "#22A8F0",
        emissiveIntensity: 1.85,
        roughness: 0.20,
        metalness: 0.15
    });
    const floodMat = new THREE.MeshStandardMaterial({
        color: "#DCF6FF",
        emissive: "#94DCFF",
        emissiveIntensity: 1.6,
        roughness: 0.2
    });
    const floodOffMat = new THREE.MeshStandardMaterial({ color: "#4C565E", roughness: 0.4, metalness: 0.4 });
    const ivorySignKit = { ...kit, signBg: "#2E353B", signFg: "#F0ECE0" };

    // Concrete haul-road ramp (left side climbing to hopper deck)
    addBox(THREE, body, 0.92, 0.34, 1.32 * Z_DEPTH_SCALE, concMat, -0.96, baseY + 0.17, -0.18 * Z_DEPTH_SCALE);
    const ramp = addBox(THREE, body, 0.72, 0.16, 1.24 * Z_DEPTH_SCALE, concMat, -1.24, baseY + 0.08, -0.18 * Z_DEPTH_SCALE, 0, 0, 0.38);
    ramp.position.y = baseY + 0.14;

    // Steel gantry frame & twin elevated riveted hoppers
    const frameW = 1.62;
    const gantryX = -0.12;
    const gantryZ = -0.22 * Z_DEPTH_SCALE;
    for (const sx of [-0.72, 0, 0.72]) {
        for (const sz of [-0.42 * Z_DEPTH_SCALE, 0.42 * Z_DEPTH_SCALE]) {
            addBox(THREE, body, 0.10, 1.52, 0.10, darkSteel, gantryX + sx, baseY + 0.76, gantryZ + sz);
        }
    }
    // Overhead steel deck & safety rails
    addBox(THREE, body, frameW + 0.14, 0.12, 0.98 * Z_DEPTH_SCALE, slateMat, gantryX, baseY + 1.50, gantryZ);
    addBox(THREE, body, frameW + 0.14, 0.14, 0.04, darkSteel, gantryX, baseY + 1.64, gantryZ + 0.48 * Z_DEPTH_SCALE);
    addBox(THREE, body, frameW + 0.14, 0.14, 0.04, darkSteel, gantryX, baseY + 1.64, gantryZ - 0.48 * Z_DEPTH_SCALE);
    // Steel corrugated hopper roof canopy
    addBox(THREE, body, frameW + 0.24, 0.09, 1.08 * Z_DEPTH_SCALE, slateMat, gantryX, baseY + 2.08, gantryZ);
    for (const sx of [-0.76, 0.76]) {
        addBox(THREE, body, 0.08, 0.54, 0.08, darkSteel, gantryX + sx, baseY + 1.80, gantryZ + 0.44 * Z_DEPTH_SCALE);
        addBox(THREE, body, 0.08, 0.54, 0.08, darkSteel, gantryX + sx, baseY + 1.80, gantryZ - 0.44 * Z_DEPTH_SCALE);
    }

    const dayAshGroup = new THREE.Group();
    const nightCrystalGroup = new THREE.Group();
    const floodOnGroup = new THREE.Group();
    const floodOffGroup = new THREE.Group();

    // Twin elevated hoppers with chutes
    for (const hx of [-0.36, 0.36]) {
        addBox(THREE, body, 0.56, 0.44, 0.56 * Z_DEPTH_SCALE, slateMat, gantryX + hx, baseY + 1.24, gantryZ);
        addCyl(THREE, body, 0.28, 0.14, 0.34, 4, darkSteel, gantryX + hx, baseY + 0.88, gantryZ, 0, Math.PI / 4, 0);

        // Day ash mound inside hopper top
        addCyl(THREE, dayAshGroup, 0.18, 0.26, 0.14, 8, ashMat, gantryX + hx, baseY + 1.54, gantryZ);
        // Night glowing crystal pile & pouring stream
        for (let k = 0; k < 3; k++) {
            const shard = addCyl(THREE, nightCrystalGroup, 0.04, 0.13, 0.38 + k * 0.06, 6, crystalMat,
                gantryX + hx + (k - 1) * 0.13, baseY + 1.66, gantryZ + ((k % 2) * 0.08 - 0.04),
                0.2 * (k - 1), k * 0.8, 0.15 * (1 - k));
            shard.castShadow = false;
        }
        // Bright stream falling from chute into open tailgate
        const stream = addCyl(THREE, nightCrystalGroup, 0.08, 0.13, 0.42, 6, crystalMat, gantryX + hx, baseY + 0.62, gantryZ + 0.16 * Z_DEPTH_SCALE);
        stream.castShadow = false;
    }

    // Two covered canvas lorries backed under the chutes
    for (const tx of [-0.36, 0.36]) {
        const tz = baseY + 0.20;
        const pz = gantryZ + 0.22 * Z_DEPTH_SCALE;
        // Chassis & wheels
        addBox(THREE, body, 0.42, 0.14, 0.84 * Z_DEPTH_SCALE, darkSteel, gantryX + tx, tz, pz);
        for (const wz of [-0.26 * Z_DEPTH_SCALE, 0.24 * Z_DEPTH_SCALE]) {
            for (const wx of [-0.21, 0.21]) {
                addCyl(THREE, body, 0.11, 0.11, 0.07, 8, tireMat, gantryX + tx + wx, baseY + 0.11, pz + wz, 0, 0, Math.PI / 2);
            }
        }
        // Covered canvas bed & cab facing +Z
        addBox(THREE, body, 0.44, 0.34, 0.56 * Z_DEPTH_SCALE, canvasMat, gantryX + tx, baseY + 0.44, pz - 0.12 * Z_DEPTH_SCALE);
        addBox(THREE, body, 0.40, 0.28, 0.26 * Z_DEPTH_SCALE, truckCabMat, gantryX + tx, baseY + 0.36, pz + 0.30 * Z_DEPTH_SCALE);

        // Day: closed canvas tailgate flap
        addBox(THREE, dayAshGroup, 0.42, 0.28, 0.04, canvasMat, gantryX + tx, baseY + 0.42, pz - 0.40 * Z_DEPTH_SCALE);
        // Night: glowing crystal heap peeking inside open tailgate
        const heap = addBox(THREE, nightCrystalGroup, 0.42, 0.30, 0.38 * Z_DEPTH_SCALE, crystalMat, gantryX + tx, baseY + 0.50, pz - 0.10 * Z_DEPTH_SCALE);
        heap.castShadow = false;
    }

    // Floodlights hanging under canopy
    for (const fx of [-0.70, 0, 0.70]) {
        const fz = gantryZ + 0.46 * Z_DEPTH_SCALE;
        addBox(THREE, floodOffGroup, 0.14, 0.08, 0.08, floodOffMat, gantryX + fx, baseY + 1.98, fz);
        addBox(THREE, floodOnGroup, 0.16, 0.10, 0.10, floodMat, gantryX + fx, baseY + 1.98, fz);
    }

    nightCrystalGroup.visible = false;
    floodOnGroup.visible = false;
    body.add(dayAshGroup, nightCrystalGroup, floodOnGroup, floodOffGroup);

    // Weighbridge cabin on the right (11 TONNES dial, door, windows, rear/sides)
    const cabW = 0.78, cabD = 1.02 * Z_DEPTH_SCALE, cabH = 0.94, cabX = 0.98, cabZ = -0.14 * Z_DEPTH_SCALE;
    const cabin = addBox(THREE, body, cabW, cabH, cabD, concMat, cabX, baseY + cabH * 0.5, cabZ);
    cabin.castShadow = true;
    const cabRoof = addRoof(THREE, body, { width: cabW + 0.08, depth: cabD + 0.08, baseY: baseY + cabH, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 11 });
    cabRoof.group.position.set(cabX, baseY + cabH, cabZ);

    addDoor(THREE, body, parts, { x: cabX, y: baseY + 0.23, z: cabZ + cabD * 0.5 + 0.01, width: 0.26, height: 0.46, kit: ivorySignKit, withLamp: false });
    addWindow(THREE, body, parts, { x: cabX - 0.16, y: baseY + 0.62, z: cabZ + cabD * 0.5 + 0.01, width: 0.24, height: 0.24, kit: ivorySignKit, withShutters: false });
    const dial = addCyl(THREE, body, 0.12, 0.12, 0.05, 10, new THREE.MeshStandardMaterial({ color: "#ECE6D4", roughness: 0.6 }),
        cabX + 0.20, baseY + 0.62, cabZ + cabD * 0.5 + 0.02, Math.PI / 2, 0, 0);
    markNightGlow(dial, "#ECE6D4");

    addSign(THREE, body, { x: cabX, y: baseY + cabH - 0.10, z: cabZ + cabD * 0.5 + 0.02, width: 0.66, height: 0.14, text: "WEIGHBRIDGE", kit: ivorySignKit });

    addLamp(THREE, body, parts, { x: cabX - 0.26, y: baseY + 0.72, z: cabZ + cabD * 0.5 + 0.08, color: kit.lampColor });

    // Steel ladder on gantry side & CV34 rear/side details on weighbridge cabin
    addBox(THREE, body, 0.05, 1.5, 0.05, darkSteel, gantryX - 0.78, baseY + 0.75, gantryZ + 0.10);
    addBox(THREE, body, 0.05, 1.5, 0.05, darkSteel, gantryX - 0.78, baseY + 0.75, gantryZ + 0.26);
    addRearAndSideDetails(THREE, body, parts, {
        x: cabX, y0: baseY, z: cabZ, w: cabW, d: cabD, h: cabH, kit: ivorySignKit, sideWindows: 1, backDoor: true
    });

    return {
        w: 2.6, d: 1.5 * Z_DEPTH_SCALE, h: 2.1, cx: 0, cz: gantryZ, damageY: baseY,
        extraGroups: { dayAshGroup, nightCrystalGroup, floodOnGroup, floodOffGroup }
    };
}

function buildAnnexEntrance(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DDD4C2", { seed, repeatX: 2, repeatY: 1 });
    const concMat = createWallMaterial(THREE, "concrete", "#82847F", { seed: seed + 9, repeatX: 2, repeatY: 1 });
    const blastDoorMat = new THREE.MeshStandardMaterial({ color: "#4D555E", roughness: 0.45, metalness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#5C636B", roughness: 0.52, metalness: 0.58 });
    const vanMat = new THREE.MeshStandardMaterial({ color: "#EAE6DA", roughness: 0.58, metalness: 0.16 });
    const redBucketMat = new THREE.MeshStandardMaterial({ color: "#A23028", roughness: 0.65 });
    const glassFlaskMat = new THREE.MeshStandardMaterial({ color: "#9CDCF2", roughness: 0.22, emissive: "#4BA8D2", emissiveIntensity: 0.35 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#7D5E3C", roughness: 0.88 });
    const genevaKit = { ...kit, signBg: "#222A32", signFg: "#EFECE2", lampColor: "#FFD99B" };

    // Lower hillside bunker concrete retaining plinth & fenced test yard (front half)
    const plinthH = 0.66;
    const plinthW = 1.66, plinthD = 0.96 * Z_DEPTH_SCALE, plinthZ = -0.26 * Z_DEPTH_SCALE;
    addBox(THREE, body, plinthW, plinthH, plinthD, concMat, 0, baseY + plinthH * 0.5, plinthZ);

    // Heavy riveted steel blast door sunk into lower front face
    const bDoorZ = plinthZ + plinthD * 0.5 + 0.02;
    addBox(THREE, body, 0.56, 0.52, 0.08, steelMat, -0.34, baseY + 0.26, bDoorZ);
    addBox(THREE, body, 0.44, 0.46, 0.09, blastDoorMat, -0.34, baseY + 0.24, bDoorZ + 0.01);
    for (const ry of [0.14, 0.34]) {
        for (const rx of [-0.48, -0.20]) {
            addBox(THREE, body, 0.04, 0.04, 0.11, steelMat, rx, baseY + ry, bDoorZ + 0.02);
        }
    }

    // Goods lift steel headframe & shaft grille beside blast door
    const liftX = 0.42;
    addBox(THREE, body, 0.44, 0.58, 0.24 * Z_DEPTH_SCALE, steelMat, liftX, baseY + 0.29, bDoorZ + 0.06);
    addBox(THREE, body, 0.32, 0.44, 0.28 * Z_DEPTH_SCALE, new THREE.MeshStandardMaterial({ color: "#2D3338", roughness: 0.7 }), liftX, baseY + 0.24, bDoorZ + 0.07);
    addBox(THREE, body, 0.50, 0.10, 0.30 * Z_DEPTH_SCALE, steelMat, liftX, baseY + 0.62, bDoorZ + 0.06);

    // Upper classical 1949 Geneva stone villa pavilion perched over the bunker
    const vW = 1.56, vD = 0.90 * Z_DEPTH_SCALE, vH = 1.06, vY = baseY + plinthH;
    addBox(THREE, body, vW, vH, vD, stoneMat, 0, vY + vH * 0.5, plinthZ);
    // Cornice ledge
    addBox(THREE, body, vW + 0.10, 0.09, vD + 0.10, new THREE.MeshStandardMaterial({ color: "#C6BFA8", roughness: 0.85 }), 0, vY + vH + 0.03, plinthZ);
    const roof = addRoof(THREE, body, {
        width: vW + 0.12,
        depth: vD + 0.12,
        baseY: vY + vH + 0.07,
        kit: { ...CIVILIAN_KITS["european-brick"], roofStyle: "tiled", roofColor: "#48525B" },
        seed: seed + 19
    });
    roof.group.position.set(0, vY + vH + 0.07, plinthZ);

    // Warm press-hall windows across upper villa front
    for (const wx of [-0.48, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: vY + 0.54, z: plinthZ + vD * 0.5 + 0.01, width: 0.28, height: 0.44, kit: genevaKit, withShutters: true });
    }
    addDoor(THREE, body, parts, { x: 0, y: vY + 0.21, z: plinthZ + vD * 0.5 + 0.02, width: 0.28, height: 0.42, kit: genevaKit, withLamp: false });
    // Discreet CAUTION banner (Panel 1.5)
    addSign(THREE, body, { x: 0, y: vY + vH - 0.14, z: plinthZ + vD * 0.5 + 0.03, width: 0.96, height: 0.16, text: "CAUTION", kit: genevaKit });

    // Warm villa porch lamp + rear/side details (CV34)
    addLamp(THREE, body, parts, { x: -0.22, y: vY + 0.46, z: plinthZ + vD * 0.5 + 0.06, color: genevaKit.lampColor });
    addRearAndSideDetails(THREE, body, parts, {
        x: 0, y0: vY, z: plinthZ, w: vW, d: vD, h: vH, kit: genevaKit, sideWindows: 1, backDoor: true
    });
    addRearAndSideDetails(THREE, body, parts, {
        x: 0, y0: baseY, z: plinthZ, w: plinthW, d: plinthD, h: plinthH, kit: genevaKit, sideWindows: 1, backDoor: true
    });

    // Fenced test yard on front apron: silent battery van, fuel carboy crate, red fire sand buckets
    const yardZ = 0.48 * Z_DEPTH_SCALE;
    // Low yard railing posts
    for (const fx of [-0.78, -0.26, 0.78]) {
        addBox(THREE, body, 0.06, 0.34, 0.06, steelMat, fx, baseY + 0.17, yardZ + 0.28 * Z_DEPTH_SCALE);
    }
    addBox(THREE, body, 0.54, 0.04, 0.04, steelMat, -0.52, baseY + 0.30, yardZ + 0.28 * Z_DEPTH_SCALE);

    // Experimental silent battery delivery van (clean ivory body, no markings)
    addBox(THREE, body, 0.58, 0.30, 0.30 * Z_DEPTH_SCALE, vanMat, -0.34, baseY + 0.20, yardZ);
    addBox(THREE, body, 0.22, 0.22, 0.28 * Z_DEPTH_SCALE, new THREE.MeshStandardMaterial({ color: "#9BAEB8", roughness: 0.3 }), -0.18, baseY + 0.24, yardZ);
    // Tiny crystal-fuel carboy crate + red sand buckets beside every secret work
    addBox(THREE, body, 0.28, 0.18, 0.24 * Z_DEPTH_SCALE, woodMat, 0.26, baseY + 0.09, yardZ + 0.04);
    addCyl(THREE, body, 0.07, 0.08, 0.20, 8, glassFlaskMat, 0.26, baseY + 0.24, yardZ + 0.04);
    for (const bx of [0.56, 0.68]) {
        addCyl(THREE, body, 0.065, 0.05, 0.14, 8, redBucketMat, bx, baseY + 0.07, yardZ + 0.06);
    }

    return { w: vW, d: vD, h: plinthH + vH + 0.55, cx: 0, cz: plinthZ, damageY: baseY };
}

function buildSwitchingHall(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const marbleMat = createWallMaterial(THREE, "stone", "#E4DFD2", { seed, repeatX: 3, repeatY: 2 });
    const plinthMat = createWallMaterial(THREE, "concrete", "#9D9A90", { seed: seed + 4, repeatX: 3, repeatY: 1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#526862", roughness: 0.62, metalness: 0.32 }); // patinated copper
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4D555E", roughness: 0.50, metalness: 0.62 });
    const porcelainMat = new THREE.MeshStandardMaterial({ color: "#EDEBE3", roughness: 0.25, metalness: 0.05 });
    const frameMat = new THREE.MeshStandardMaterial({ color: "#3A3F45", roughness: 0.65, metalness: 0.35 });
    const darkGlassMat = new THREE.MeshStandardMaterial({ color: "#262D35", roughness: 0.28, metalness: 0.25 });
    const hallKit = { ...kit, signBg: "#222A32", signFg: "#EFECE2", lampColor: "#FFD488" };

    // Grand marble switching hall (left 2.5 tiles)
    const hW = 2.48, hD = 1.66 * Z_DEPTH_SCALE, hH = 1.72, hX = -0.58, hZ = -0.18 * Z_DEPTH_SCALE;
    addBox(THREE, body, hW + 0.12, 0.24, hD + 0.12, plinthMat, hX, baseY + 0.12, hZ);
    addBox(THREE, body, hW, hH, hD, marbleMat, hX, baseY + 0.24 + hH * 0.5, hZ);

    // Cornice & hipped copper-patina roof
    addBox(THREE, body, hW + 0.16, 0.12, hD + 0.16, marbleMat, hX, baseY + 0.24 + hH + 0.06, hZ);
    const roof = addRoof(THREE, body, {
        width: hW + 0.14,
        depth: hD + 0.14,
        baseY: baseY + 0.24 + hH + 0.12,
        kit: { ...CIVILIAN_KITS["european-brick"], roofStyle: "tiled", roofColor: "#4F6560" },
        seed: seed + 13
    });
    roof.group.position.set(hX, baseY + 0.24 + hH + 0.12, hZ);
    addBox(THREE, body, hW * 0.62, 0.18, hD * 0.26, roofMat, hX, baseY + 0.24 + hH + 0.56, hZ);

    // Front grand steps & colonnade pilasters + sign
    addStairs(THREE, body, { x: hX, y: baseY, z: hZ + hD * 0.5 + 0.02, width: 0.92, steps: 3 });
    const frontZ = hZ + hD * 0.5 + 0.02;
    const bayGroups = [];
    const bayXs = [-0.90, -0.30, 0.30, 0.90];
    for (let i = 0; i < 4; i++) {
        const bx = hX + bayXs[i];
        // Pilaster divider between bays
        addBox(THREE, body, 0.10, hH - 0.10, 0.10, plinthMat, bx - 0.30, baseY + 0.24 + hH * 0.5, frontZ + 0.02);

        // Tall arched window bay with individually controllable glow panel (Panel 4.7)
        addBox(THREE, body, 0.42, 1.06, 0.05, frameMat, bx, baseY + 0.96, frontZ);
        addBox(THREE, body, 0.36, 0.98, 0.06, darkGlassMat, bx, baseY + 0.96, frontZ + 0.005);

        const litGroup = new THREE.Group();
        const litPane = new THREE.MeshStandardMaterial({
            color: "#FFE3A4",
            emissive: "#FFBE52",
            emissiveIntensity: 1.55,
            roughness: 0.2
        });
        const gPane = addBox(THREE, litGroup, 0.34, 0.94, 0.07, litPane, bx, baseY + 0.96, frontZ + 0.01);
        gPane.castShadow = false;
        // Faint brass switchboard silhouette lines visible inside glowing tall windows
        addBox(THREE, litGroup, 0.04, 0.88, 0.08, frameMat, bx, baseY + 0.96, frontZ + 0.015);
        addBox(THREE, litGroup, 0.34, 0.04, 0.08, frameMat, bx, baseY + 0.98, frontZ + 0.015);
        body.add(litGroup);
        bayGroups.push(litGroup);
    }
    addBox(THREE, body, 0.10, hH - 0.10, 0.10, plinthMat, hX + 1.20, baseY + 0.24 + hH * 0.5, frontZ + 0.02);

    addDoor(THREE, body, parts, { x: hX, y: baseY + 0.24 + 0.22, z: frontZ + 0.04, width: 0.34, height: 0.44, kit: hallKit, withLamp: false, doubleDoor: true });
    addSign(THREE, body, { x: hX, y: baseY + 0.24 + hH - 0.10, z: frontZ + 0.05, width: 1.48, height: 0.18, text: "SWITCHING HALL", kit: hallKit });

    // CV34 all four sides modelled (rear/side arched windows, doors & drainpipes)
    addRearAndSideDetails(THREE, body, parts, {
        x: hX, y0: baseY + 0.24, z: hZ, w: hW, d: hD, h: hH, kit: hallKit, sideWindows: 2, backDoor: true
    });

    // Fenced high-voltage switchgear yard on the right (1.15 tiles wide)
    const yX = 1.24, yZ = -0.10 * Z_DEPTH_SCALE, yW = 1.06, yD = 1.66 * Z_DEPTH_SCALE;
    // Steel perimeter posts + chained front gate
    for (const px of [-yW * 0.5, yW * 0.5]) {
        for (const pz of [-yD * 0.5, 0, yD * 0.5]) {
            addBox(THREE, body, 0.06, 0.54, 0.06, steelMat, yX + px, baseY + 0.27, yZ + pz);
        }
    }
    addBox(THREE, body, yW, 0.04, 0.04, steelMat, yX, baseY + 0.46, yZ + yD * 0.5);
    addBox(THREE, body, yW, 0.04, 0.04, steelMat, yX, baseY + 0.46, yZ - yD * 0.5);
    addBox(THREE, body, 0.04, 0.04, yD, steelMat, yX + yW * 0.5, baseY + 0.46, yZ);

    // Steel busbar gantry + 4 oil circuit breakers with ribbed porcelain bushings & section lamps
    for (const gz of [-0.46 * Z_DEPTH_SCALE, 0.42 * Z_DEPTH_SCALE]) {
        for (const gx of [-0.36, 0.36]) {
            addBox(THREE, body, 0.07, 1.38, 0.07, steelMat, yX + gx, baseY + 0.69, yZ + gz);
        }
        addBox(THREE, body, 0.84, 0.08, 0.08, steelMat, yX, baseY + 1.36, yZ + gz);
    }
    // Overhead busbar conductors running between gantries
    for (const bx of [-0.24, 0, 0.24]) {
        addBox(THREE, body, 0.03, 0.03, 0.90 * Z_DEPTH_SCALE, steelMat, yX + bx, baseY + 1.40, yZ - 0.02 * Z_DEPTH_SCALE);
    }

    const lampOnMat = new THREE.MeshStandardMaterial({ color: "#FFE89A", emissive: "#FFB838", emissiveIntensity: 1.8 });
    for (let i = 0; i < 4; i++) {
        const ix = yX + (i % 2 === 0 ? -0.24 : 0.24);
        const iz = yZ + (i < 2 ? -0.28 : 0.24) * Z_DEPTH_SCALE;
        addCyl(THREE, body, 0.14, 0.15, 0.46, 10, steelMat, ix, baseY + 0.23, iz);
        addCyl(THREE, body, 0.055, 0.07, 0.42, 8, porcelainMat, ix, baseY + 0.66, iz);
        // Tiny yard section indicator lamp wired directly into bayGroups[i]
        const ind = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), lampOnMat);
        ind.position.set(ix, baseY + 0.92, iz);
        ind.castShadow = false;
        bayGroups[i].add(ind);
    }

    return {
        w: 3.4, d: hD, h: hH + 0.85, cx: 0, cz: hZ, damageY: baseY,
        bayGroups
    };
}

const KIND_SPECS = Object.freeze({
    "harvester-loading-bay": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2601, build: buildLoadingBay },
    "annex-entrance": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2617, build: buildAnnexEntrance },
    "switching-hall": { wTiles: 4, hTiles: 3, kitId: "coastal-stone", seed: 2633, build: buildSwitchingHall }
});

export function buildStoryPlaceBuilding(THREE, materials, { kind }) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV26 story place kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["plain-concrete"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const info = spec.build(THREE, body, parts, kit, spec.seed);
    const overlays = createDamageOverlays(THREE, info.w * 0.56, info.d * 0.56, info.h * 0.62);
    overlays.scorch.position.set(info.cx, info.damageY, info.cz);
    overlays.cracks.position.set(info.cx, info.damageY, info.cz);
    body.add(overlays.scorch, overlays.cracks);
    parts.scorch = overlays.scorch;
    parts.cracks = overlays.cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 37 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        if (state === "night-crystal" && info.extraGroups) {
            applyCivilianBuildingState(parts, "lit", frameIdx, totalFrames);
            info.extraGroups.dayAshGroup.visible = false;
            info.extraGroups.nightCrystalGroup.visible = true;
            info.extraGroups.floodOnGroup.visible = true;
            info.extraGroups.floodOffGroup.visible = false;
            return;
        }
        if (state === "going-dark" && info.bayGroups) {
            applyCivilianBuildingState(parts, "dark", frameIdx, totalFrames);
            const litCount = Math.max(0, 3 - frameIdx); // f0: 3, f1: 2, f2: 1, f3: 0
            for (let i = 0; i < info.bayGroups.length; i++) {
                info.bayGroups[i].visible = i < litCount;
            }
            return;
        }

        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        if (info.extraGroups) {
            info.extraGroups.dayAshGroup.visible = true;
            info.extraGroups.nightCrystalGroup.visible = false;
            info.extraGroups.floodOnGroup.visible = false;
            info.extraGroups.floodOffGroup.visible = true;
        }
        if (info.bayGroups) {
            const showLit = state === "lit";
            for (let i = 0; i < info.bayGroups.length; i++) {
                info.bayGroups[i].visible = showLit;
            }
        }
    };

    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
