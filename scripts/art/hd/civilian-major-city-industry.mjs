/**
 * Shared Three.js HD PBR models for CV25 1950s major city heavy industry,
 * power (active + Geneva-owned cold/chained-gate variant, panel 4.7), gas
 * refinery (scenery with flare stack & dramatic burning state), and culture
 * (opera house, 6x4 stadium, botanical garden conservatory, 4x3 grand bazaar).
 *
 * Strictly 1947–1956 realistic architecture, zero team colour (`team: false`),
 * invented generic names on signs only, all four sides modelled via
 * `addRearAndSideDetails`.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addChimney,
    addDoor,
    addLamp,
    addRearAndSideDetails,
    addRoof,
    addRoofVents,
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
        flagPivot: null,
        burnGroup: null,
        flames: []
    };
}

function addBurnFlames(THREE, body, parts, positions, baseY = 0.25) {
    const burnGroup = new THREE.Group();
    const flames = [];
    const flameColors = ["#FFE258", "#FF8A22", "#FF4011"];
    for (let i = 0; i < positions.length; i++) {
        const [fx, fz, radius = 0.20, height = 0.72, yOff = 0] = positions[i];
        const fMat = new THREE.MeshStandardMaterial({
            color: flameColors[i % flameColors.length],
            emissive: flameColors[i % flameColors.length],
            emissiveIntensity: 2.2,
            roughness: 0.28
        });
        const flame = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 8), fMat);
        flame.position.set(fx, baseY + yOff + height * 0.5, fz);
        burnGroup.add(flame);
        flames.push(flame);
    }
    burnGroup.visible = false;
    body.add(burnGroup);
    parts.burnGroup = burnGroup;
    parts.flames = flames;
}

/* -------------------------------------------------------------------------- */
/* Industry & supply (8)                                                      */
/* -------------------------------------------------------------------------- */

function buildPowerPlant(THREE, body, parts, kit, seed, { cold = false } = {}) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", cold ? "#7E564C" : "#8D4E3E", { seed, repeatX: 3, repeatY: 2 });
    const concMat = new THREE.MeshStandardMaterial({ color: "#888985", roughness: 0.88 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4E555B", roughness: 0.55, metalness: 0.56 });
    const w = 3.24, d = 1.62 * Z_DEPTH_SCALE, h = 1.48, cz = -0.14 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);

    // Twin tall tapered power-station stacks (peak ~2.85 inside headroomTiles: 3.4)
    for (const sx of [-0.94, 0.34]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 2.52, 12), concMat);
        stack.position.set(sx, baseY + 1.26, cz - 0.36 * Z_DEPTH_SCALE);
        body.add(stack);
        if (!cold) {
            addChimney(THREE, body, parts, { x: sx, y: baseY + 2.36, z: cz - 0.36 * Z_DEPTH_SCALE, height: 0.20, kit });
        }
    }

    // Transformer bay on right flank
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.58, 0.64 * Z_DEPTH_SCALE), steelMat);
    bay.position.set(1.26, baseY + 0.29, cz + 0.42 * Z_DEPTH_SCALE);
    body.add(bay);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.92, y: baseY + 0.28, z: fz + 0.01, width: 0.46, height: 0.48, kit, doubleDoor: true, withLamp: !cold });
    for (const wx of [-0.18, 0.36, 0.90]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.72, z: fz + 0.01, width: 0.32, height: 0.72, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 1.22, z: fz + 0.05, width: 1.56, height: 0.16, text: cold ? "POWER CLOSED" : "POWER STATION", kit });

    if (cold) {
        // Closed iron perimeter gate across front with heavy chain & brass padlock (panel 4.7)
        const gz = fz + 0.44;
        for (const px of [-0.72, 0.72]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.18), brickMat);
            pier.position.set(px, baseY + 0.31, gz);
            body.add(pier);
        }
        const gate = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.48, 0.05), steelMat);
        gate.position.set(0, baseY + 0.26, gz);
        const chain = new THREE.Mesh(
            new THREE.BoxGeometry(0.84, 0.06, 0.08),
            new THREE.MeshStandardMaterial({ color: "#A2A8AE", roughness: 0.35, metalness: 0.85 })
        );
        chain.position.set(0, baseY + 0.30, gz + 0.04);
        const lock = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.16, 0.10),
            new THREE.MeshStandardMaterial({ color: "#D4AE4A", roughness: 0.32, metalness: 0.78 })
        );
        lock.position.set(0, baseY + 0.24, gz + 0.06);
        body.add(gate, chain, lock);
    }

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildSteelworks(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4D545B", roughness: 0.56, metalness: 0.56 });
    const rustMat = createWallMaterial(THREE, "brick", "#7E4B3E", { seed, repeatX: 3, repeatY: 2 });
    const concMat = new THREE.MeshStandardMaterial({ color: "#808280", roughness: 0.86 });
    const w = 3.42, d = 1.62 * Z_DEPTH_SCALE, h = 1.24, cz = -0.10 * Z_DEPTH_SCALE;

    const mill = new THREE.Mesh(new THREE.BoxGeometry(2.08, h, d), rustMat);
    mill.position.set(-0.62, baseY + h * 0.5, cz);
    body.add(mill);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.10, d + 0.10), steelMat);
    roof.position.set(-0.62, baseY + h + 0.05, cz);
    body.add(roof);

    // Hot-blast stoves + blast furnace cylinder on right
    for (const sx of [0.84, 1.30]) {
        const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 1.68, 12), steelMat);
        stove.position.set(sx, baseY + 0.84, cz - 0.18 * Z_DEPTH_SCALE);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), steelMat);
        cap.position.set(sx, baseY + 1.68, cz - 0.18 * Z_DEPTH_SCALE);
        body.add(stove, cap);
    }
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 2.38, 10), concMat);
    stack.position.set(-1.26, baseY + 1.19, cz - 0.34 * Z_DEPTH_SCALE);
    body.add(stack);
    addChimney(THREE, body, parts, { x: -1.26, y: baseY + 2.22, z: cz - 0.34 * Z_DEPTH_SCALE, height: 0.22, kit });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.62, y: baseY + 0.28, z: fz + 0.01, width: 0.56, height: 0.48, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: -0.62, y: baseY + 0.92, z: fz + 0.05, width: 1.48, height: 0.16, text: "STEELWORKS", kit });
    addRearAndSideDetails(THREE, body, parts, { x: -0.62, y0: baseY, z: cz, w: 2.08, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildOilRefinery(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const tankMat = new THREE.MeshStandardMaterial({ color: "#C8CCD0", roughness: 0.52, metalness: 0.28 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#586066", roughness: 0.5, metalness: 0.58 });
    const brickMat = createWallMaterial(THREE, "brick", "#8A5444", { seed, repeatX: 1, repeatY: 1 });

    // Round storage tanks
    for (const [tx, tz, r, h] of [[-1.12, -0.34, 0.44, 0.72], [-1.12, 0.48, 0.38, 0.62], [1.14, 0.36, 0.42, 0.70]]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), tankMat);
        tank.position.set(tx, baseY + h * 0.5, tz * Z_DEPTH_SCALE);
        body.add(tank);
    }
    // Distillation columns + pipe rack
    for (const [cx, r, h] of [[0.08, 0.16, 2.02], [0.56, 0.14, 1.72], [1.06, 0.18, 1.56]]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), steelMat);
        col.position.set(cx, baseY + h * 0.5, -0.34 * Z_DEPTH_SCALE);
        body.add(col);
    }
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.10, 0.20), steelMat);
    rack.position.set(0, baseY + 0.56, 0.04);
    body.add(rack);

    const shed = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.66, 0.64 * Z_DEPTH_SCALE), brickMat);
    shed.position.set(0.08, baseY + 0.33, 0.46 * Z_DEPTH_SCALE);
    body.add(shed);
    addDoor(THREE, body, parts, { x: 0.08, y: baseY + 0.20, z: 0.78 * Z_DEPTH_SCALE + 0.01, width: 0.22, height: 0.32, kit, withLamp: true });
    addSign(THREE, body, { x: 0.08, y: baseY + 0.54, z: 0.78 * Z_DEPTH_SCALE + 0.04, width: 0.78, height: 0.13, text: "REFINERY", kit });

    addBurnFlames(THREE, body, parts, [
        [-1.12, -0.34 * Z_DEPTH_SCALE, 0.32, 1.05, 0.56],
        [0.08, -0.34 * Z_DEPTH_SCALE, 0.26, 1.15, 0.92],
        [0.56, -0.34 * Z_DEPTH_SCALE, 0.24, 0.96, 0.80],
        [1.14, 0.36 * Z_DEPTH_SCALE, 0.30, 1.00, 0.52]
    ], baseY + 0.25);
    return { w: 2.8, d: 1.6 * Z_DEPTH_SCALE, h: 1.0, cx: 0, cz: 0 };
}

function buildChemicalWorks(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8A6250", { seed, repeatX: 2, repeatY: 2 });
    const tankMat = new THREE.MeshStandardMaterial({ color: "#B8C2C8", roughness: 0.48, metalness: 0.38 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#505860", roughness: 0.54, metalness: 0.52 });
    const w = 1.62, d = 1.24 * Z_DEPTH_SCALE, h = 1.22, cz = -0.32 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(-0.34, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 7 });
    roof.group.position.set(-0.34, baseY + h, cz);

    for (const [tx, tz] of [[0.82, -0.38], [0.82, 0.34], [0.22, 0.52]]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.86, 12), tankMat);
        tank.position.set(tx, baseY + 0.43, tz * Z_DEPTH_SCALE);
        body.add(tank);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.14), steelMat);
    bridge.position.set(0.28, baseY + 0.82, -0.32 * Z_DEPTH_SCALE);
    body.add(bridge);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 2.02, 10), brickMat);
    stack.position.set(-0.88, baseY + 1.01, cz - 0.28 * Z_DEPTH_SCALE);
    body.add(stack);
    addChimney(THREE, body, parts, { x: -0.88, y: baseY + 1.88, z: cz - 0.28 * Z_DEPTH_SCALE, height: 0.20, kit });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.34, y: baseY + 0.24, z: fz + 0.01, width: 0.32, height: 0.38, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: -0.34, y: baseY + 0.86, z: fz + 0.05, width: 1.24, height: 0.14, text: "CHEMICALS", kit });
    addRearAndSideDetails(THREE, body, parts, { x: -0.34, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });

    addBurnFlames(THREE, body, parts, [
        [0.82, -0.38 * Z_DEPTH_SCALE, 0.26, 0.98, 0.56],
        [0.82, 0.34 * Z_DEPTH_SCALE, 0.24, 0.86, 0.52],
        [-0.34, cz, 0.26, 1.04, 0.88]
    ], baseY + 0.25);
    return { w: 2.2, d: 1.6 * Z_DEPTH_SCALE, h: 1.1, cx: 0, cz: 0 };
}

function buildFreightWarehouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#969690", { seed, repeatX: 5, repeatY: 1 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#4E555C", roughness: 0.82 });
    const w = 4.56, d = 1.24 * Z_DEPTH_SCALE, h = 1.12, cz = -0.08 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, 0.09, d + 0.12), slateMat);
    roof.position.set(0, baseY + h + 0.045, cz);
    const clere = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.22, 0.42), concMat);
    clere.position.set(0, baseY + h + 0.18, cz);
    body.add(shell, roof, clere);

    const fz = cz + d * 0.5;
    for (let i = 0; i < 5; i++) {
        const bx = -1.68 + i * 0.84;
        addDoor(THREE, body, parts, { x: bx, y: baseY + 0.28, z: fz + 0.01, width: 0.48, height: 0.46, kit, doubleDoor: true, withLamp: i % 2 === 0 });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.86, z: fz + 0.05, width: 1.72, height: 0.15, text: "FREIGHT SHED", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildColdStorageHall(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#C8CAC4", { seed, repeatX: 3, repeatY: 1 });
    const unitMat = new THREE.MeshStandardMaterial({ color: "#586066", roughness: 0.5, metalness: 0.58 });
    const w = 2.48, d = 1.24 * Z_DEPTH_SCALE, h = 1.12, cz = -0.06 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    for (const ux of [-0.68, 0, 0.68]) {
        const cond = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.36), unitMat);
        cond.position.set(ux, baseY + h + 0.12, cz);
        body.add(cond);
    }
    const fz = cz + d * 0.5;
    for (const dx of [-0.64, 0.64]) {
        addDoor(THREE, body, parts, { x: dx, y: baseY + 0.26, z: fz + 0.01, width: 0.44, height: 0.42, kit, doubleDoor: true, withLamp: true });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.84, z: fz + 0.05, width: 1.48, height: 0.15, text: "COLD STORAGE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildPumpingStation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8B5444", { seed, repeatX: 2, repeatY: 1 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: "#525A62", roughness: 0.5, metalness: 0.62 });
    const w = 1.46, d = 1.14 * Z_DEPTH_SCALE, h = 1.02, cz = -0.06 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["coastal-stone"], seed: seed + 9 });
    roof.group.position.set(0, baseY + h, cz);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.56, 10), brickMat);
    stack.position.set(0.46, baseY + 0.78, cz - 0.24 * Z_DEPTH_SCALE);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.78, 12), pipeMat);
    stand.position.set(-0.48, baseY + 0.39, cz + 0.42 * Z_DEPTH_SCALE);
    body.add(stack, stand);
    addChimney(THREE, body, parts, { x: 0.46, y: baseY + 1.44, z: cz - 0.24 * Z_DEPTH_SCALE, height: 0.20, kit });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0.08, y: baseY + 0.22, z: fz + 0.01, width: 0.28, height: 0.36, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 0.78, z: fz + 0.05, width: 1.06, height: 0.14, text: "PUMP STATION", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Gas refinery (1) — 5x4, flare stack with warm night glow & fierce burning  */
/* -------------------------------------------------------------------------- */

function buildGasRefinery(THREE, body, parts, kit) {
    const baseY = 0.10;
    const sphereMat = new THREE.MeshStandardMaterial({ color: "#CFD4D8", roughness: 0.48, metalness: 0.32 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#525A62", roughness: 0.48, metalness: 0.62 });

    // Round spherical pressure tanks (Hortonspheres)
    for (const [sx, sz, r] of [[-1.56, 0.42, 0.52], [-0.46, 0.68, 0.46], [1.46, 0.52, 0.52]]) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), sphereMat);
        s.position.set(sx, baseY + r + 0.18, sz * Z_DEPTH_SCALE);
        body.add(s);
        for (const lx of [-r * 0.65, r * 0.65]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 6), steelMat);
            leg.position.set(sx + lx, baseY + 0.17, sz * Z_DEPTH_SCALE);
            body.add(leg);
        }
    }

    // Tall thin fractionating columns + pipe racks
    for (const [cx, cz, r, h] of [[-1.12, -0.58, 0.14, 2.74], [-0.48, -0.62, 0.16, 2.42], [0.16, -0.56, 0.15, 2.58], [0.84, -0.58, 0.18, 2.12]]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), steelMat);
        col.position.set(cx, baseY + h * 0.5, cz * Z_DEPTH_SCALE);
        body.add(col);
    }
    for (const rz of [-0.14, 0.08]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.09, 0.14), steelMat);
        rack.position.set(0, baseY + 0.68, rz * Z_DEPTH_SCALE);
        body.add(rack);
    }

    // Tall flare stack with glowing pilot flame & warm ground light pool (peak ~3.35 inside headroomTiles: 3.8)
    const fx = 1.72, fz = -0.68 * Z_DEPTH_SCALE;
    const flarePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 2.94, 8), steelMat);
    flarePipe.position.set(fx, baseY + 1.47, fz);
    const flareMat = new THREE.MeshStandardMaterial({ color: "#FFE266", emissive: "#FF8822", emissiveIntensity: 2.2 });
    const flareTip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 7), flareMat);
    flareTip.position.set(fx, baseY + 3.08, fz);
    markNightGlow(flareTip, "#FF9933");
    const glowMat = new THREE.MeshStandardMaterial({ color: "#FFB454", emissive: "#FF8822", emissiveIntensity: 0.72, transparent: true, opacity: 0.36 });
    const groundGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.02, 16), glowMat);
    groundGlow.position.set(fx, baseY + 0.02, fz);
    markNightGlow(groundGlow, "#FF9933");
    body.add(flarePipe, flareTip, groundGlow);
    parts.nightGlowMeshes.push(flareTip, groundGlow);
    parts.emissiveMats.push(flareMat, glowMat);
    parts.baseEmissiveIntensities.push(2.2, 0.72);

    addSign(THREE, body, { x: 0.46, y: baseY + 0.42, z: 1.42 * Z_DEPTH_SCALE, width: 1.38, height: 0.16, text: "GAS REFINERY", kit });

    // Fierce burning state — 7 tall flames engulfing spheres and fractionating columns
    addBurnFlames(THREE, body, parts, [
        [-1.56, 0.42 * Z_DEPTH_SCALE, 0.42, 1.45, 0.68],
        [-0.46, 0.68 * Z_DEPTH_SCALE, 0.38, 1.35, 0.62],
        [1.46, 0.52 * Z_DEPTH_SCALE, 0.42, 1.48, 0.68],
        [-1.12, -0.58 * Z_DEPTH_SCALE, 0.30, 1.42, 1.18],
        [-0.48, -0.62 * Z_DEPTH_SCALE, 0.32, 1.56, 1.02],
        [0.16, -0.56 * Z_DEPTH_SCALE, 0.30, 1.46, 1.10],
        [0.84, -0.58 * Z_DEPTH_SCALE, 0.34, 1.32, 0.94]
    ], baseY + 0.25);
    return { w: 3.4, d: 2.2 * Z_DEPTH_SCALE, h: 1.2, cx: 0, cz: 0 };
}

/* -------------------------------------------------------------------------- */
/* Culture (4)                                                                */
/* -------------------------------------------------------------------------- */

function buildOperaHouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#E0D6C0", { seed, repeatX: 4, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C6B89D", roughness: 0.84 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#5F7E75", roughness: 0.5, metalness: 0.35 });
    const w = 3.36, d = 1.84 * Z_DEPTH_SCALE, h = 1.28, cz = -0.06 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const fly = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, 0.92 * Z_DEPTH_SCALE), stoneMat);
    fly.position.set(0, baseY + h + 0.36, cz - 0.34 * Z_DEPTH_SCALE);
    body.add(fly);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(0, baseY + h + 0.08, cz + 0.28 * Z_DEPTH_SCALE);
    body.add(dome);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.06, width: 1.84, steps: 3, color: "#C6B89D" });
    for (const cx of [-0.72, -0.24, 0.24, 0.72]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.072, 0.92, 10), trimMat);
        col.position.set(cx, baseY + 0.46, fz + 0.16);
        body.add(col);
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.26, z: fz + 0.01, width: 0.44, height: 0.42, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 1.04, z: fz + 0.18, width: 1.56, height: 0.16, text: "OPERA HOUSE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 3 });
    return { w, d, h, cx: 0, cz };
}

function buildStadium(THREE, body, parts) {
    const baseY = 0.10;
    const concMat = new THREE.MeshStandardMaterial({ color: "#9C9C96", roughness: 0.88 });
    const tierMat = new THREE.MeshStandardMaterial({ color: "#B8B5AC", roughness: 0.9 });
    const turfMat = new THREE.MeshStandardMaterial({ color: "#4D7E42", roughness: 0.95 });
    const lineMat = new THREE.MeshStandardMaterial({ color: "#EFECE2", roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#58626A", roughness: 0.65, metalness: 0.35 });
    const mastMat = new THREE.MeshStandardMaterial({ color: "#505860", roughness: 0.5, metalness: 0.65 });

    // Green pitch + crisp white football markings
    const pw = 3.84, pd = 1.98 * Z_DEPTH_SCALE;
    const turf = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.04, pd), turfMat);
    turf.position.set(0, baseY + 0.02, 0);
    body.add(turf);
    const midLine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, pd - 0.16), lineMat);
    midLine.position.set(0, baseY + 0.025, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 18), lineMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, baseY + 0.048, 0);
    body.add(midLine, ring);

    // Tiered stands around all 4 sides + covered back grandstand
    const outerW = 5.42, outerD = 3.42 * Z_DEPTH_SCALE;
    for (const sz of [-1, 1]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(outerW, 0.68, 0.62 * Z_DEPTH_SCALE), tierMat);
        stand.position.set(0, baseY + 0.34, sz * (outerD * 0.5 - 0.31 * Z_DEPTH_SCALE));
        body.add(stand);
    }
    for (const sx of [-1, 1]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, outerD - 1.24 * Z_DEPTH_SCALE), concMat);
        stand.position.set(sx * (outerW * 0.5 - 0.34), baseY + 0.34, 0);
        body.add(stand);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(outerW - 0.4, 0.08, 0.72 * Z_DEPTH_SCALE), roofMat);
    canopy.position.set(0, baseY + 0.88, -(outerD * 0.5 - 0.36 * Z_DEPTH_SCALE));
    body.add(canopy);

    // 4 corner floodlight masts (night-glow)
    for (const sx of [-2.44, 2.44]) {
        for (const sz of [-1.42, 1.42]) {
            const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.78, 6), mastMat);
            mast.position.set(sx, baseY + 0.89, sz * Z_DEPTH_SCALE);
            body.add(mast);
            addLamp(THREE, body, parts, { x: sx, y: baseY + 1.82, z: sz * Z_DEPTH_SCALE, color: "#FFF2C8", scale: 1.05 });
        }
    }
    return { w: 4.0, d: 2.6 * Z_DEPTH_SCALE, h: 0.72, cx: 0, cz: 0, flatScorch: true };
}

function buildBotanicalGarden(THREE, body, parts) {
    const baseY = 0.10;
    const lawnMat = new THREE.MeshStandardMaterial({ color: "#5F8246", roughness: 0.96 });
    const pathMat = new THREE.MeshStandardMaterial({ color: "#C8BDA8", roughness: 0.92 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#E6EAE4", roughness: 0.48, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#CBEAF2", emissive: "#FFE8B0", emissiveIntensity: 0.65, roughness: 0.2 });
    const treeMat = new THREE.MeshStandardMaterial({ color: "#416434", roughness: 0.96 });

    const lawn = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.025, 2.58 * Z_DEPTH_SCALE), lawnMat);
    lawn.position.set(0, baseY + 0.012, 0);
    const walkX = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.03, 0.24), pathMat);
    walkX.position.set(0, baseY + 0.018, 0);
    const walkZ = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 2.58 * Z_DEPTH_SCALE), pathMat);
    walkZ.position.set(0, baseY + 0.018, 0);
    body.add(lawn, walkX, walkZ);

    // Central white-iron & glass palm house conservatory
    const cons = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.48, 14, 1, false, 0, Math.PI), glassMat);
    cons.rotation.z = Math.PI / 2;
    cons.position.set(0, baseY + 0.18, -0.22 * Z_DEPTH_SCALE);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
    dome.position.set(0, baseY + 0.68, -0.22 * Z_DEPTH_SCALE);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 1.18), ironMat);
    frame.position.set(0, baseY + 0.09, -0.22 * Z_DEPTH_SCALE);
    markNightGlow(cons, "#FFE8B0");
    markNightGlow(dome, "#FFE8B0");
    body.add(cons, dome, frame);
    parts.nightGlowMeshes.push(cons, dome);
    parts.emissiveMats.push(glassMat);
    parts.baseEmissiveIntensities.push(0.65);

    for (const [tx, tz] of [[-0.86, 0.68], [0.86, 0.68], [-0.88, -0.82], [0.88, -0.82]]) {
        const tree = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), treeMat);
        tree.position.set(tx, baseY + 0.28, tz * Z_DEPTH_SCALE);
        body.add(tree);
    }
    return { w: 1.8, d: 1.4 * Z_DEPTH_SCALE, h: 0.6, cx: 0, cz: 0, flatScorch: true };
}

function buildGrandBazaar(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D8C6A8", { seed, repeatX: 4, repeatY: 1 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#C4A882", roughness: 0.86 });
    const w = 3.48, d = 2.02 * Z_DEPTH_SCALE, h = 0.96, cz = -0.04 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);

    // Multi-domed vaulted market roof grid (3x2 domes)
    for (const dx of [-1.06, 0, 1.06]) {
        for (const dz of [-0.46, 0.46]) {
            const dome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
            dome.position.set(dx, baseY + h, cz + dz * Z_DEPTH_SCALE);
            body.add(dome);
        }
    }

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.30, z: fz + 0.01, width: 0.62, height: 0.52, kit, doubleDoor: true, withLamp: true });
    for (const lx of [-1.12, 1.12]) {
        addLamp(THREE, body, parts, { x: lx, y: baseY + 0.54, z: fz + 0.08, color: "#FFD280", scale: 1.0 });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.78, z: fz + 0.05, width: 1.56, height: 0.16, text: "GRAND BAZAAR", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 3 });
    return { w, d, h, cx: 0, cz };
}

const KIND_SPECS = {
    "city-power-plant": { wTiles: 4, hTiles: 3, kitId: "european-brick", seed: 2501, build: (T, b, p, k, s) => buildPowerPlant(T, b, p, k, s, { cold: false }) },
    "city-power-plant-cold": { wTiles: 4, hTiles: 3, kitId: "european-brick", seed: 2502, build: (T, b, p, k, s) => buildPowerPlant(T, b, p, k, s, { cold: true }) },
    "steelworks": { wTiles: 4, hTiles: 3, kitId: "european-brick", seed: 2503, build: buildSteelworks },
    "oil-refinery": { wTiles: 4, hTiles: 3, kitId: "plain-concrete", seed: 2504, build: buildOilRefinery },
    "chemical-works": { wTiles: 3, hTiles: 3, kitId: "european-brick", seed: 2505, build: buildChemicalWorks },
    "freight-warehouse": { wTiles: 5, hTiles: 2, kitId: "plain-concrete", seed: 2506, build: buildFreightWarehouse },
    "cold-storage-hall": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2507, build: buildColdStorageHall },
    "pumping-station": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 2508, build: buildPumpingStation },
    "gas-refinery": { wTiles: 5, hTiles: 4, kitId: "plain-concrete", seed: 2509, build: buildGasRefinery },
    "opera-house": { wTiles: 4, hTiles: 3, kitId: "coastal-stone", seed: 2510, build: buildOperaHouse },
    "stadium": { wTiles: 6, hTiles: 4, kitId: "plain-concrete", seed: 2511, build: buildStadium },
    "botanical-garden": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 2512, build: buildBotanicalGarden },
    "grand-bazaar": { wTiles: 4, hTiles: 3, kitId: "coastal-stone", seed: 2513, build: buildGrandBazaar }
};

export function buildMajorCityIndustryBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV25 major city industry kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["plain-concrete"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0, damageY = 0.10, flatScorch = false } = spec.build(THREE, body, parts, kit, spec.seed);

    let scorch;
    let cracks;
    if (flatScorch) {
        scorch = new THREE.Group();
        cracks = new THREE.Group();
        const sm = new THREE.Mesh(
            new THREE.CylinderGeometry(0.46, 0.52, 0.02, 10),
            new THREE.MeshStandardMaterial({ color: "#1B1816", roughness: 1.0, metalness: 0.02 })
        );
        sm.position.set(cx, 0.12, cz);
        scorch.add(sm);
        body.add(scorch, cracks);
    } else {
        const overlays = createDamageOverlays(THREE, w, d, h);
        scorch = overlays.scorch;
        cracks = overlays.cracks;
        scorch.position.set(cx, damageY, cz);
        cracks.position.set(cx, damageY, cz);
        body.add(scorch, cracks);
    }
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 31 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        if (state === "burning") {
            applyCivilianBuildingState(parts, "damaged", frameIdx, totalFrames);
            if (parts.burnGroup) {
                parts.burnGroup.visible = true;
                for (let i = 0; i < parts.flames.length; i++) {
                    const s = 0.85 + 0.35 * Math.sin((frameIdx / Math.max(1, totalFrames)) * Math.PI * 2 + i * 1.4);
                    parts.flames[i].scale.set(1, s, 1);
                }
            }
            return;
        }
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        if (parts.burnGroup) parts.burnGroup.visible = false;
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
