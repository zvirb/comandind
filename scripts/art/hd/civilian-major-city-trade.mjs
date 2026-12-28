/**
 * Shared Three.js HD PBR models for CV24 1950s major city trade, health,
 * grand hotel, transport buildings, and modular airport ground tiles (16 sprites).
 *
 * Strictly 1947–1956 realistic architecture:
 *   - Zero team colour (`team: false`, no `sheet.team.png`).
 *   - NO red cross and NO red crescent: teaching hospital & isolation wing
 *     use pale blue (`#7CC4E8`, `#A6E1FA`, `addMedicineMarker`).
 *   - Every walled building models all four sides via `addRearAndSideDetails`.
 *   - Invented generic names on signs only; no real-world brands or slogans.
 *   - Modular airport ground tiles (`concrete-runway`, `airport-taxiway`,
 *     `airport-apron`) render shell-hole craters in `damaged`/`ruined`.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    MEDICINE_FLAG_COLOR,
    addAwning,
    addChimney,
    addDoor,
    addLamp,
    addMedicineMarker,
    addRearAndSideDetails,
    addRoof,
    addRoofVents,
    addSign,
    addStairs,
    addWaterTank,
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

function addPortico(THREE, body, { x = 0, baseY = 0.10, z, width = 1.2, height = 0.88, cols = 4, mat }) {
    for (let i = 0; i < cols; i++) {
        const cx = x - width * 0.42 + (i / Math.max(1, cols - 1)) * width * 0.84;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, height, 10), mat);
        col.position.set(cx, baseY + height * 0.5, z + 0.18);
        body.add(col);
    }
    const ent = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.12, 0.34), mat);
    ent.position.set(x, baseY + height + 0.06, z + 0.14);
    body.add(ent);

    const shape = new THREE.Shape();
    shape.moveTo(-(width + 0.16) * 0.5, 0);
    shape.lineTo((width + 0.16) * 0.5, 0);
    shape.lineTo(0, 0.26);
    shape.closePath();
    const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: false }), mat);
    ped.position.set(x, baseY + height + 0.12, z + 0.01);
    body.add(ped);
}

function makeCraterGroup(THREE, craters) {
    const grp = new THREE.Group();
    const rimMat = new THREE.MeshStandardMaterial({ color: "#4B4844", roughness: 0.98 });
    const pitMat = new THREE.MeshStandardMaterial({ color: "#1B1917", roughness: 1.0 });
    for (const [cx, cz, r] of craters) {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.32, 0.03, 12), rimMat);
        rim.position.set(cx, 0.115, cz * Z_DEPTH_SCALE);
        const pit = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.62, 0.035, 12), pitMat);
        pit.position.set(cx, 0.122, cz * Z_DEPTH_SCALE);
        grp.add(rim, pit);
    }
    grp.visible = false;
    return grp;
}

function makeTarmacTexture(THREE, wPx, hPx, paintFn) {
    const c = document.createElement("canvas");
    c.width = wPx;
    c.height = hPx;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#62666A";
    ctx.fillRect(0, 0, wPx, hPx);
    // Subtle concrete expansion joints
    ctx.strokeStyle = "rgba(38,40,42,0.42)";
    ctx.lineWidth = 2;
    for (let x = 0; x <= wPx; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, hPx); ctx.stroke();
    }
    for (let y = 0; y <= hPx; y += 64) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(wPx, y); ctx.stroke();
    }
    paintFn(ctx, wPx, hPx);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/* -------------------------------------------------------------------------- */
/* Money & trade (4)                                                          */
/* -------------------------------------------------------------------------- */

function buildStockExchange(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DDD4C0", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C5BA9F", roughness: 0.84 });
    const w = 2.48, d = 1.88 * Z_DEPTH_SCALE, h = 1.48, cz = -0.06 * Z_DEPTH_SCALE;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.16, d + 0.14), trimMat);
    plinth.position.set(0, baseY + 0.08, cz);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + 0.16 + h * 0.5, cz);
    body.add(plinth, hall);

    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + 0.16 + h, kit: CIVILIAN_KITS["coastal-stone"], seed: seed + 4 });
    roof.group.position.set(0, baseY + 0.16 + h, cz);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.06, width: 1.78, steps: 3, color: "#C5BA9F" });
    addPortico(THREE, body, { x: 0, baseY: baseY + 0.16, z: fz, width: 1.66, height: 1.06, cols: 6, mat: trimMat });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.36, z: fz + 0.01, width: 0.38, height: 0.44, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.94, 0.94]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.78, z: fz + 0.01, width: 0.24, height: 0.52, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 1.26, z: fz + 0.31, width: 1.56, height: 0.15, text: "EXCHANGE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY + 0.16, z: cz, w, d, h, kit, sideWindows: 3 });
    return { w, d, h, cx: 0, cz };
}

function buildCompanyTower(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4E5860", roughness: 0.42, metalness: 0.62 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#90AFC2", roughness: 0.22, metalness: 0.35 });
    const concMat = createWallMaterial(THREE, "concrete", "#B4B6B2", { seed, repeatX: 2, repeatY: 4 });
    const w = 1.46, d = 1.12 * Z_DEPTH_SCALE, h = 4.02, cz = -0.06 * Z_DEPTH_SCALE;

    const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steelMat);
    core.position.set(0, baseY + h * 0.5, cz);
    body.add(core);

    // 1950s glass-and-steel curtain wall mullions + 12 floors
    const fz = cz + d * 0.5;
    const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, h - 0.36, 0.04), glassMat);
    glassPanel.position.set(0, baseY + 0.22 + (h - 0.36) * 0.5, fz + 0.005);
    body.add(glassPanel);
    for (let fl = 0; fl < 12; fl++) {
        const wy = baseY + 0.22 + fl * 0.31;
        const spandrel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.06, d + 0.03), steelMat);
        spandrel.position.set(0, wy - 0.13, cz);
        body.add(spandrel);
        if (fl > 0) {
            for (const wx of [-0.46, 0, 0.46]) {
                addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.012, width: 0.28, height: 0.17, kit, glowColor: "#FFE8BA", withShutters: false });
            }
        }
    }
    const plant = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.52 * Z_DEPTH_SCALE), concMat);
    plant.position.set(0, baseY + h + 0.14, cz - 0.08 * Z_DEPTH_SCALE);
    body.add(plant);
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: fz + 0.02, width: 0.34, height: 0.34, kit, doubleDoor: true, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildShoppingArcade(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DDD3BF", { seed, repeatX: 2, repeatY: 2 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#CBE8F5", emissive: "#FFE099", emissiveIntensity: 0.72, roughness: 0.22 });
    const w = 2.48, d = 1.24 * Z_DEPTH_SCALE, h = 1.12, cz = -0.04 * Z_DEPTH_SCALE;

    for (const sx of [-0.88, 0.88]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.72, h, d), stoneMat);
        wing.position.set(sx, baseY + h * 0.5, cz);
        body.add(wing);
    }
    const backW = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), stoneMat);
    backW.position.set(0, baseY + h * 0.5, cz - d * 0.5 + 0.07);
    body.add(backW);

    // Vaulted glass gallery roof
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, d + 0.06, 14, 1, false, 0, Math.PI), glassMat);
    vault.rotation.z = Math.PI / 2;
    vault.rotation.y = Math.PI / 2;
    vault.position.set(0, baseY + h - 0.10, cz);
    markNightGlow(vault, "#FFE099");
    body.add(vault);
    parts.nightGlowMeshes.push(vault);
    parts.emissiveMats.push(glassMat);
    parts.baseEmissiveIntensities.push(0.72);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.28, z: fz - 0.12, width: 0.62, height: 0.48, kit, doubleDoor: true, withLamp: true });
    for (const sx of [-0.88, 0.88]) {
        addWindow(THREE, body, parts, { x: sx, y: baseY + 0.72, z: fz + 0.01, width: 0.26, height: 0.28, kit, withShutters: false });
        addAwning(THREE, body, { x: sx, y: baseY + 0.44, z: fz, width: 0.58, depth: 0.22, kit });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.96, z: fz + 0.04, width: 1.24, height: 0.15, text: "ARCADE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildGrandHotel(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "plaster", "#E4D9C2", { seed, repeatX: 3, repeatY: 3 });
    const mansardMat = new THREE.MeshStandardMaterial({ color: "#4D5862", roughness: 0.72, metalness: 0.18 });
    const goldMat = new THREE.MeshStandardMaterial({ color: "#C8A85C", roughness: 0.38, metalness: 0.6 });
    const w = 2.52, d = 1.94 * Z_DEPTH_SCALE, h = 2.04, cz = -0.06 * Z_DEPTH_SCALE;

    const palace = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    palace.position.set(0, baseY + h * 0.5, cz);
    body.add(palace);

    // Classic Zurich mansard roof + twin corner cupolas
    const mansard = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, 0.38, d + 0.10), mansardMat);
    mansard.position.set(0, baseY + h + 0.19, cz);
    body.add(mansard);
    for (const sx of [-1.06, 1.06]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mansardMat);
        cap.position.set(sx, baseY + h + 0.38, cz + d * 0.32);
        const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.24, 6), goldMat);
        fin.position.set(sx, baseY + h + 0.74, cz + d * 0.32);
        body.add(cap, fin);
    }

    const fz = cz + d * 0.5;
    addAwning(THREE, body, { x: 0, y: baseY + 0.52, z: fz, width: 1.08, depth: 0.34, kit, customColor: "#6B2E2E" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.42, height: 0.40, kit, doubleDoor: true, withLamp: true });
    for (let fl = 0; fl < 5; fl++) {
        const wy = baseY + 0.32 + fl * 0.36;
        for (const wx of [-0.94, -0.48, 0, 0.48, 0.94]) {
            if (fl === 0 && wx === 0) continue;
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.21, height: 0.22, kit, glowColor: "#FFD488", withShutters: false });
        }
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.60, z: fz + 0.06, width: 1.38, height: 0.16, text: "GRAND HOTEL", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 3 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Health & safety (4) — ZERO red cross, ZERO red crescent                    */
/* -------------------------------------------------------------------------- */

function buildTeachingHospital(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const whiteMat = createWallMaterial(THREE, "plaster", "#ECEBE4", { seed, repeatX: 3, repeatY: 2 });
    const blueMat = new THREE.MeshStandardMaterial({ color: MEDICINE_FLAG_COLOR, roughness: 0.6 });
    const h = 1.48, cz = -0.20 * Z_DEPTH_SCALE;

    // 3-wing E/U-shaped teaching hospital
    const main = new THREE.Mesh(new THREE.BoxGeometry(3.48, h, 0.94 * Z_DEPTH_SCALE), whiteMat);
    main.position.set(0, baseY + h * 0.5, cz);
    body.add(main);
    const roof = addRoof(THREE, body, { width: 3.54, depth: 0.94 * Z_DEPTH_SCALE + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);

    for (const sx of [-1.24, 1.24]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.98, h * 0.88, 0.92 * Z_DEPTH_SCALE), whiteMat);
        wing.position.set(sx, baseY + h * 0.44, 0.56 * Z_DEPTH_SCALE);
        body.add(wing);
    }

    const fz = cz + 0.47 * Z_DEPTH_SCALE;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.08, 0.06), blueMat);
    strip.position.set(0, baseY + 0.66, fz + 0.03);
    body.add(strip);
    addAwning(THREE, body, { x: 0, y: baseY + 0.56, z: fz, width: 1.06, depth: 0.30, kit, customColor: MEDICINE_FLAG_COLOR });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.38, height: 0.38, kit, doubleDoor: true, withLamp: false });
    addMedicineMarker(THREE, body, parts, { x: 0.48, y: baseY + 0.78, z: fz + 0.04 });
    for (const fl of [0.36, 0.92, 1.28]) {
        for (const wx of [-0.52, 0.52]) {
            addWindow(THREE, body, parts, { x: wx, y: baseY + fl, z: fz + 0.01, width: 0.24, height: 0.22, kit, glowColor: "#E6F6FF", withShutters: false });
        }
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.78, z: fz + 0.06, width: 1.28, height: 0.15, text: "HOSPITAL", kit, accentHex: MEDICINE_FLAG_COLOR });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w: 3.48, d: 0.94 * Z_DEPTH_SCALE, h, kit, sideWindows: 2 });
    return { w: 3.48, d: 1.2 * Z_DEPTH_SCALE, h, cx: 0, cz };
}

function buildIsolationWing(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const whiteMat = createWallMaterial(THREE, "plaster", "#E8EAE4", { seed, repeatX: 2, repeatY: 1 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: "#586066", roughness: 0.6, metalness: 0.5 });

    // Low walled & gated perimeter
    const pw = 1.72, pd = 1.56 * Z_DEPTH_SCALE;
    for (const fx of [-0.56, 0.56]) {
        const fw = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.26, 0.07), whiteMat);
        fw.position.set(fx, baseY + 0.13, pd * 0.5);
        body.add(fw);
    }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.03), fenceMat);
    gate.position.set(0, baseY + 0.14, pd * 0.5);
    body.add(gate);

    const w = 1.26, d = 0.88 * Z_DEPTH_SCALE, h = 0.92, cz = -0.18 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), whiteMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 3 });
    roof.group.position.set(0, baseY + h, cz);
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: fz + 0.01, width: 0.26, height: 0.34, kit, withLamp: false });
    addMedicineMarker(THREE, body, parts, { x: 0.34, y: baseY + 0.62, z: fz + 0.02 });
    addSign(THREE, body, { x: 0, y: baseY + 0.68, z: fz + 0.05, width: 0.96, height: 0.13, text: "ISOLATION", kit, accentHex: MEDICINE_FLAG_COLOR });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildPoliceHQ(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#B8BCC0", { seed, repeatX: 3, repeatY: 2 });
    const w = 2.48, d = 1.18 * Z_DEPTH_SCALE, h = 1.44, cz = -0.06 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 7 });
    roof.group.position.set(0, baseY + h, cz);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.34, height: 0.40, kit, doubleDoor: true, withLamp: false });
    for (const lx of [-0.28, 0.28]) {
        addLamp(THREE, body, parts, { x: lx, y: baseY + 0.38, z: fz + 0.08, color: "#68B4F2", scale: 1.15 });
    }
    for (const wy of [baseY + 0.44, baseY + 0.96]) {
        for (const wx of [-0.88, -0.50, 0.50, 0.88]) {
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.22, height: 0.26, kit, withShutters: false });
        }
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.66, z: fz + 0.05, width: 1.18, height: 0.14, text: "POLICE HQ", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildFireHQ(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#944A3C", { seed, repeatX: 4, repeatY: 2 });
    const bayDoorMat = new THREE.MeshStandardMaterial({ color: "#A23A30", roughness: 0.58, metalness: 0.22 });
    const w = 3.56, d = 1.18 * Z_DEPTH_SCALE, h = 1.16, cz = -0.06 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 11 });
    roof.group.position.set(0, baseY + h, cz);

    // Tall brick hose-drying tower (top ~2.58 well inside headroomTiles: 3.2)
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.42, 0.56 * Z_DEPTH_SCALE), brickMat);
    tower.position.set(1.44, baseY + 1.21, cz - 0.14 * Z_DEPTH_SCALE);
    body.add(tower);

    // Six appliance-bay doors across the front
    const fz = cz + d * 0.5;
    for (let i = 0; i < 6; i++) {
        const bx = -1.40 + i * 0.54;
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.05), bayDoorMat);
        door.position.set(bx, baseY + 0.26, fz + 0.015);
        body.add(door);
        if (i % 2 === 0) addLamp(THREE, body, parts, { x: bx, y: baseY + 0.58, z: fz + 0.06, color: "#FFD280", scale: 0.85 });
    }
    addSign(THREE, body, { x: -0.10, y: baseY + 0.88, z: fz + 0.05, width: 1.48, height: 0.15, text: "FIRE HQ", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Transport (5)                                                              */
/* -------------------------------------------------------------------------- */

function buildGrandCentralStation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D8CEB8", { seed, repeatX: 4, repeatY: 2 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#525C64", roughness: 0.48, metalness: 0.58 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#CBE6F2", emissive: "#FFE099", emissiveIntensity: 0.72, roughness: 0.2 });

    // 6x3 terminus headhouse along front + twin vaulted glass train sheds behind
    const hw = 5.42, hd = 0.86 * Z_DEPTH_SCALE, hh = 1.24, hz = 0.78 * Z_DEPTH_SCALE;
    const head = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), stoneMat);
    head.position.set(0, baseY + hh * 0.5, hz);
    body.add(head);

    // Central clock tower gable
    const clk = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.74, 0.52 * Z_DEPTH_SCALE), stoneMat);
    clk.position.set(0, baseY + hh + 0.37, hz);
    const face = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16),
        new THREE.MeshStandardMaterial({ color: "#F6F0DC", emissive: "#FFE2A0", emissiveIntensity: 0.8 })
    );
    face.rotation.x = Math.PI / 2;
    face.position.set(0, baseY + hh + 0.38, hz + 0.27 * Z_DEPTH_SCALE);
    markNightGlow(face, "#FFE2A0");
    body.add(clk, face);
    parts.nightGlowMeshes.push(face);
    parts.emissiveMats.push(face.material);
    parts.baseEmissiveIntensities.push(0.8);

    // Twin vaulted steel-and-glass train sheds over rear platforms
    for (const sx of [-1.36, 1.36]) {
        const shed = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 1.72 * Z_DEPTH_SCALE, 16, 1, false, 0, Math.PI), glassMat);
        shed.rotation.z = Math.PI / 2;
        shed.rotation.y = Math.PI / 2;
        shed.scale.set(1.0, 0.62, 1.0);
        shed.position.set(sx, baseY + 0.42, -0.46 * Z_DEPTH_SCALE);
        markNightGlow(shed, "#FFE099");
        body.add(shed);
        parts.nightGlowMeshes.push(shed);
        parts.emissiveMats.push(glassMat);
        parts.baseEmissiveIntensities.push(0.72);
        // Steel end arch rib
        const rib = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.06, 6, 16, Math.PI), steelMat);
        rib.scale.set(1.0, 0.62, 1.0);
        rib.position.set(sx, baseY + 0.42, -1.32 * Z_DEPTH_SCALE);
        body.add(rib);
    }

    const fz = hz + hd * 0.5;
    for (const dx of [-1.62, 0, 1.62]) {
        addDoor(THREE, body, parts, { x: dx, y: baseY + 0.24, z: fz + 0.01, width: 0.48, height: 0.40, kit, doubleDoor: true, withLamp: true });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.88, z: fz + 0.05, width: 1.92, height: 0.16, text: "CENTRAL STATION", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: hz, w: hw, d: hd, h: hh, kit, sideWindows: 1 });
    return { w: hw, d: 1.8 * Z_DEPTH_SCALE, h: hh, cx: 0, cz: 0 };
}

function buildMetroEntrance(THREE, body, parts, kit) {
    const baseY = 0.10;
    const ironMat = new THREE.MeshStandardMaterial({ color: "#324842", roughness: 0.5, metalness: 0.55 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#C8E6F0", emissive: "#FFE090", emissiveIntensity: 0.8, roughness: 0.2 });

    // Stairwell opening & 1950s iron-and-glass canopy
    const pit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.56 * Z_DEPTH_SCALE), new THREE.MeshStandardMaterial({ color: "#1A1E22", roughness: 0.95 }));
    pit.position.set(0, baseY + 0.025, 0);
    body.add(pit);
    for (const sx of [-0.32, 0.32]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.62 * Z_DEPTH_SCALE), ironMat);
        rail.position.set(sx, baseY + 0.21, 0);
        body.add(rail);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.66 * Z_DEPTH_SCALE), glassMat);
    canopy.position.set(0, baseY + 0.46, 0);
    markNightGlow(canopy, "#FFE090");
    body.add(canopy);
    parts.nightGlowMeshes.push(canopy);
    parts.emissiveMats.push(glassMat);
    parts.baseEmissiveIntensities.push(0.8);
    addSign(THREE, body, { x: 0, y: baseY + 0.60, z: 0.32 * Z_DEPTH_SCALE, width: 0.68, height: 0.13, text: "METRO", kit });
    return { w: 0.64, d: 0.56 * Z_DEPTH_SCALE, h: 0.48, cx: 0, cz: 0, flatScorch: true };
}

function buildAirportTerminal(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#D8D6CE", { seed, repeatX: 3, repeatY: 1 });
    const hangarMat = new THREE.MeshStandardMaterial({ color: "#687078", roughness: 0.58, metalness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#B8DCEB", emissive: "#FFD688", emissiveIntensity: 0.85, roughness: 0.18 });

    // Central 1950s concrete terminal + glazed control tower
    const tw = 1.48, td = 1.06 * Z_DEPTH_SCALE, th = 0.92;
    const term = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), concMat);
    term.position.set(0, baseY + th * 0.5, 0);
    body.add(term);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.38, 0.42 * Z_DEPTH_SCALE), concMat);
    tower.position.set(0, baseY + th + 0.69, -0.10 * Z_DEPTH_SCALE);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.30, 0.52 * Z_DEPTH_SCALE), glassMat);
    cab.position.set(0, baseY + th + 1.46, -0.10 * Z_DEPTH_SCALE);
    markNightGlow(cab, "#FFD688");
    body.add(tower, cab);
    parts.nightGlowMeshes.push(cab);
    parts.emissiveMats.push(glassMat);
    parts.baseEmissiveIntensities.push(0.85);

    // Two flanking curved-roof hangars
    for (const sx of [-1.32, 1.32]) {
        const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.24 * Z_DEPTH_SCALE, 14, 1, false, 0, Math.PI), hangarMat);
        arch.rotation.z = Math.PI / 2;
        arch.rotation.y = Math.PI / 2;
        arch.position.set(sx, baseY + 0.10, -0.10 * Z_DEPTH_SCALE);
        body.add(arch);
    }

    const fz = td * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.42, height: 0.34, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 0.72, z: fz + 0.05, width: 1.18, height: 0.14, text: "AIRPORT", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w: tw, d: td, h: th, kit, sideWindows: 1 });
    return { w: 3.4, d: 1.2 * Z_DEPTH_SCALE, h: th, cx: 0, cz: 0 };
}

function buildCarPark(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#9D9E98", { seed, repeatX: 3, repeatY: 2 });
    const darkMat = new THREE.MeshStandardMaterial({ color: "#282C30", roughness: 0.9 });
    const w = 2.48, d = 1.24 * Z_DEPTH_SCALE, cz = -0.06 * Z_DEPTH_SCALE;

    // 4 stacked open-deck concrete parking levels
    for (let fl = 0; fl < 4; fl++) {
        const y0 = baseY + fl * 0.38;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), concMat);
        deck.position.set(0, y0 + 0.07, cz);
        body.add(deck);
        if (fl < 3) {
            const gap = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, 0.24, d - 0.18), darkMat);
            gap.position.set(0, y0 + 0.26, cz);
            body.add(gap);
        }
    }
    const stairTower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.66, 0.44 * Z_DEPTH_SCALE), concMat);
    stairTower.position.set(w * 0.5 - 0.24, baseY + 0.83, cz + d * 0.5 - 0.22);
    body.add(stairTower);
    addSign(THREE, body, { x: -0.22, y: baseY + 0.18, z: cz + d * 0.5 + 0.04, width: 1.12, height: 0.13, text: "CAR PARK", kit });
    return { w, d, h: 1.52, cx: 0, cz };
}

function buildRoadFlyover(THREE, body, parts) {
    const baseY = 0.10;
    const concMat = new THREE.MeshStandardMaterial({ color: "#A2A098", roughness: 0.88 });
    const deckMat = new THREE.MeshStandardMaterial({ color: "#4D5054", roughness: 0.94 });
    const lineMat = new THREE.MeshStandardMaterial({ color: "#DFDCD0", roughness: 0.8 });

    for (const px of [-0.88, 0.88]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.64, 0.86 * Z_DEPTH_SCALE), concMat);
        pier.position.set(px, baseY + 0.32, 0);
        body.add(pier);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.16, 1.18 * Z_DEPTH_SCALE), concMat);
    deck.position.set(0, baseY + 0.68, 0);
    const road = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.04, 0.98 * Z_DEPTH_SCALE), deckMat);
    road.position.set(0, baseY + 0.78, 0);
    body.add(deck, road);
    for (const lx of [-0.90, -0.30, 0.30, 0.90]) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.05), lineMat);
        dash.position.set(lx, baseY + 0.805, 0);
        body.add(dash);
    }
    for (const pz of [-0.54, 0.54]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.18, 0.10), concMat);
        wall.position.set(0, baseY + 0.86, pz * Z_DEPTH_SCALE);
        body.add(wall);
    }
    for (const lx of [-1.20, 1.20]) {
        addLamp(THREE, body, parts, { x: lx, y: baseY + 0.98, z: 0.54 * Z_DEPTH_SCALE, color: "#FFD588", scale: 0.85 });
    }
    return { w: 2.2, d: 1.0 * Z_DEPTH_SCALE, h: 0.6, cx: 0, cz: 0, flatScorch: true };
}

/* -------------------------------------------------------------------------- */
/* Modular airport ground tiles (3) — craters in damaged/ruined               */
/* -------------------------------------------------------------------------- */

function buildAirportTile(THREE, body, parts, { wTiles, hTiles, paintFn, lightColor, craters }) {
    const baseY = 0.10;
    const tex = makeTarmacTexture(THREE, 256, 256, paintFn);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0.02 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(wTiles - 0.06, 0.03, hTiles * Z_DEPTH_SCALE - 0.06), mat);
    slab.position.set(0, baseY + 0.015, 0);
    slab.receiveShadow = true;
    body.add(slab);

    // Night-glow edge lights along top/bottom sides
    if (lightColor) {
        for (let lx = -wTiles * 0.4; lx <= wTiles * 0.4 + 0.01; lx += Math.max(0.8, wTiles * 0.35)) {
            for (const sz of [-1, 1]) {
                addLamp(THREE, body, parts, { x: lx, y: baseY + 0.08, z: sz * (hTiles * 0.46) * Z_DEPTH_SCALE, color: lightColor, scale: 0.62 });
            }
        }
    }

    const damageCraters = makeCraterGroup(THREE, craters);
    body.add(damageCraters);
    return { damageCraters };
}

function buildConcreteRunway(THREE, body, parts) {
    return buildAirportTile(THREE, body, parts, {
        wTiles: 4,
        hTiles: 4,
        lightColor: "#FFE69C",
        craters: [[-0.6, -0.4, 0.42], [0.8, 0.5, 0.36], [-0.1, 0.9, 0.28]],
        paintFn: (ctx, w, h) => {
            ctx.fillStyle = "#ECEAE0";
            // Dashed centre line
            for (let x = 12; x < w; x += 48) ctx.fillRect(x, h * 0.5 - 5, 28, 10);
            // Edge threshold stripes
            ctx.fillRect(0, 12, w, 6);
            ctx.fillRect(0, h - 18, w, 6);
            // Piano-key end markers + painted runway number "09"
            for (let y = 34; y < h - 34; y += 26) ctx.fillRect(14, y, 28, 14);
            ctx.save();
            ctx.translate(82, h * 0.5);
            ctx.rotate(Math.PI / 2);
            ctx.font = "bold 46px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("09", 0, 0);
            ctx.restore();
        }
    });
}

function buildAirportTaxiway(THREE, body, parts) {
    return buildAirportTile(THREE, body, parts, {
        wTiles: 2,
        hTiles: 2,
        lightColor: "#6EC4FF",
        craters: [[0.2, -0.1, 0.28], [-0.4, 0.3, 0.22]],
        paintFn: (ctx, w, h) => {
            ctx.fillStyle = "#DFBC4A";
            ctx.fillRect(0, h * 0.5 - 6, w, 12);
        }
    });
}

function buildAirportApron(THREE, body, parts) {
    return buildAirportTile(THREE, body, parts, {
        wTiles: 3,
        hTiles: 3,
        lightColor: "#FFE69C",
        craters: [[-0.5, 0.2, 0.34], [0.6, -0.4, 0.30]],
        paintFn: (ctx, w, h) => {
            ctx.strokeStyle = "#DFBC4A";
            ctx.lineWidth = 6;
            ctx.strokeRect(24, 24, w - 48, h - 48);
            ctx.beginPath();
            ctx.moveTo(w * 0.5, 24);
            ctx.lineTo(w * 0.5, h - 24);
            ctx.moveTo(w * 0.5 - 40, h * 0.5);
            ctx.lineTo(w * 0.5 + 40, h * 0.5);
            ctx.stroke();
        }
    });
}

const KIND_SPECS = {
    "stock-exchange": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 2401, build: buildStockExchange },
    "company-tower": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 2402, build: buildCompanyTower },
    "shopping-arcade": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 2403, build: buildShoppingArcade },
    "grand-hotel": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 2404, build: buildGrandHotel },
    "teaching-hospital": { wTiles: 4, hTiles: 3, kitId: "plain-concrete", seed: 2405, build: buildTeachingHospital },
    "isolation-wing": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 2406, build: buildIsolationWing },
    "police-hq": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2407, build: buildPoliceHQ },
    "fire-hq": { wTiles: 4, hTiles: 2, kitId: "european-brick", seed: 2408, build: buildFireHQ },
    "grand-central-station": { wTiles: 6, hTiles: 3, kitId: "coastal-stone", seed: 2409, build: buildGrandCentralStation },
    "metro-entrance": { wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 2410, build: buildMetroEntrance },
    "airport-terminal": { wTiles: 4, hTiles: 3, kitId: "plain-concrete", seed: 2411, build: buildAirportTerminal },
    "car-park": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2412, build: buildCarPark },
    "road-flyover": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2413, build: buildRoadFlyover },
    "concrete-runway": { wTiles: 4, hTiles: 4, kitId: "plain-concrete", seed: 2414, isGroundTile: true, build: buildConcreteRunway },
    "airport-taxiway": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 2415, isGroundTile: true, build: buildAirportTaxiway },
    "airport-apron": { wTiles: 3, hTiles: 3, kitId: "plain-concrete", seed: 2416, isGroundTile: true, build: buildAirportApron }
};

export function buildMajorCityTradeBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV24 major city trade kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["plain-concrete"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const built = spec.build(THREE, body, parts, kit, spec.seed);

    if (spec.isGroundTile) {
        const craterOverlay = built.damageCraters;
        const ruinedCraters = makeCraterGroup(THREE, [[-0.5, -0.3, 0.45], [0.5, 0.4, 0.40], [0, 0, 0.36]]);
        root.add(ruinedCraters);
        const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
            applyCivilianBuildingState(parts, state === "ruined" ? "dark" : state, frameIdx, totalFrames);
            body.visible = true;
            if (craterOverlay) craterOverlay.visible = state === "damaged" || state === "ruined";
            ruinedCraters.visible = state === "ruined";
        };
        applyPose("lit", 0, 4);
        return { root, parts, applyPose };
    }

    const { w, d, h, cx = 0, cz = 0, damageY = 0.10, flatScorch = false } = built;
    let scorch;
    let cracks;
    if (flatScorch) {
        scorch = new THREE.Group();
        cracks = new THREE.Group();
        const sm = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.48, 0.02, 10),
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
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
