/**
 * Shared Three.js HD PBR models for CV30 1950s Middle Eastern old town and new
 * streets (22 sprites):
 *   - Old quarter (12): narrow & wide mashrabiya town houses, 4 joining
 *     covered souq lane pieces (straight, corner, crossing, gate), hammam with
 *     glass-studded domes, madrasa with yard, sabil fountain house, old town
 *     gate & wall, coppersmith's and dyer's workshops.
 *   - Regional houses (2): Gulf wind-tower (barjeel) house, southern mountain
 *     brick tower house with crisp white gypsum geometric bands.
 *   - New streets of the 1950s (5): 4-floor curved-balcony flats, arcaded shop
 *     street, desert cinema with painted illustrative mural (no unchecked Arabic
 *     text), colonial sandstone railway station, garden villa with date palms.
 *   - Faiths side by side, all cared for (3): neighbourhood mosque (square
 *     Syrian/Maghrebi tower minaret — distinct from CV03's cylindrical minaret),
 *     Greek/Armenian dressed-limestone church with conical drum cupola, and
 *     small cared-for stone synagogue with twin-arched windows and carved roundel.
 *
 * Strictly 1947–1956 realistic architecture, zero team colour (`team: false`),
 * NO unchecked Arabic text (requirement 5: "Let somebody who reads Arabic
 * check them, or use none"), all four sides modelled via `addRearAndSideDetails`.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addAwning,
    addDoor,
    addLamp,
    addRearAndSideDetails,
    addRoof,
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

function addMashrabiyaBay(THREE, body, parts, { x, y, z, width = 0.44, height = 0.48, depth = 0.18 }) {
    const woodMat = new THREE.MeshStandardMaterial({ color: "#68472E", roughness: 0.88 });
    const latticeMat = new THREE.MeshStandardMaterial({ color: "#4D3220", roughness: 0.92 });
    const glowMat = new THREE.MeshStandardMaterial({ color: "#FFD590", emissive: "#FFB84D", emissiveIntensity: 0.72, roughness: 0.35 });

    const box = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), woodMat);
    box.position.set(x, y, z + depth * 0.5);
    const corbelL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, depth * 0.9), woodMat);
    corbelL.position.set(x - width * 0.34, y - height * 0.5 - 0.06, z + depth * 0.4);
    const corbelR = corbelL.clone();
    corbelR.position.x = x + width * 0.34;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(width * 0.80, height * 0.62, 0.03), glowMat);
    screen.position.set(x, y, z + depth + 0.005);
    markNightGlow(screen, "#FFB84D");
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.025, height * 0.62, 0.04), latticeMat);
    barV.position.set(x, y, z + depth + 0.01);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(width * 0.80, 0.025, 0.04), latticeMat);
    barH.position.set(x, y, z + depth + 0.01);
    body.add(box, corbelL, corbelR, screen, barV, barH);
    parts.nightGlowMeshes.push(screen);
    parts.emissiveMats.push(glowMat);
    parts.baseEmissiveIntensities.push(0.72);
}

function addDatePalm(THREE, body, { x, y = 0.10, z, height = 1.12 }) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#765C42", roughness: 0.96 });
    const leafMat = new THREE.MeshStandardMaterial({ color: "#4D6D38", roughness: 0.92 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, height, 7), trunkMat);
    trunk.position.set(x, y + height * 0.5, z);
    body.add(trunk);
    for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.12), leafMat);
        frond.position.set(x + Math.cos(a) * 0.18, y + height + 0.02, z + Math.sin(a) * 0.18);
        frond.rotation.y = -a;
        frond.rotation.z = -0.32;
        body.add(frond);
    }
}

/* -------------------------------------------------------------------------- */
/* Old quarter (12)                                                           */
/* -------------------------------------------------------------------------- */

function buildMashrabiyaHouse(THREE, body, parts, kit, seed, wide = false) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D8C5A5", { seed, repeatX: wide ? 2 : 1, repeatY: 2 });
    const plasterMat = createWallMaterial(THREE, "plaster", "#E2D2B4", { seed: seed + 3, repeatX: wide ? 2 : 1, repeatY: 2 });
    const w = wide ? 1.56 : 0.88;
    const d = 1.38 * Z_DEPTH_SCALE;
    const h = wide ? 1.62 : 1.54;
    const cz = -0.06 * Z_DEPTH_SCALE;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.62, d), stoneMat);
    lower.position.set(0, baseY + 0.31, cz);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.62, d), plasterMat);
    upper.position.set(0, baseY + 0.62 + (h - 0.62) * 0.5, cz);
    body.add(lower, upper);
    const roof = addRoof(THREE, body, { width: w + 0.04, depth: d + 0.04, baseY: baseY + h, kit, seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: wide ? -0.38 : 0, y: baseY + 0.22, z: fz + 0.01, width: 0.26, height: 0.36, kit, withLamp: true });
    if (wide) {
        addMashrabiyaBay(THREE, body, parts, { x: -0.38, y: baseY + 1.06, z: fz, width: 0.46, height: 0.52 });
        addMashrabiyaBay(THREE, body, parts, { x: 0.38, y: baseY + 1.06, z: fz, width: 0.46, height: 0.52 });
        addWindow(THREE, body, parts, { x: 0.38, y: baseY + 0.34, z: fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: true });
    } else {
        addMashrabiyaBay(THREE, body, parts, { x: 0, y: baseY + 1.02, z: fz, width: 0.50, height: 0.48 });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildSouqStraight(THREE, body, parts, _kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC0A4", { seed, repeatX: 2, repeatY: 1 });
    const vaultMat = new THREE.MeshStandardMaterial({ color: "#B8A688", roughness: 0.9 });
    const w = 1.94, wallH = 0.64, d = 0.88 * Z_DEPTH_SCALE;

    for (const sz of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, 0.14), stoneMat);
        wall.position.set(0, baseY + wallH * 0.5, sz * (d * 0.5 - 0.07));
        body.add(wall);
    }
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(0.38 * Z_DEPTH_SCALE, 0.38 * Z_DEPTH_SCALE, w, 12, 1, false, 0, Math.PI), vaultMat);
    vault.rotation.z = Math.PI / 2;
    vault.scale.set(1.0, 0.62, 1.0);
    vault.position.set(0, baseY + wallH, 0);
    body.add(vault);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.52, z: 0, color: "#FFD080", scale: 0.8 });
    return { w: 1.6, d: 0.72 * Z_DEPTH_SCALE, h: 0.64, cx: 0, cz: 0, flatScorch: true };
}

function buildSouqCorner(THREE, body, parts, _kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC0A4", { seed, repeatX: 2, repeatY: 1 });
    const vaultMat = new THREE.MeshStandardMaterial({ color: "#B8A688", roughness: 0.9 });
    const wallH = 0.64;

    const armX = new THREE.Mesh(new THREE.BoxGeometry(1.42, wallH, 0.78 * Z_DEPTH_SCALE), stoneMat);
    armX.position.set(0.24, baseY + wallH * 0.5, 0);
    const armZ = new THREE.Mesh(new THREE.BoxGeometry(0.84, wallH, 1.42 * Z_DEPTH_SCALE), stoneMat);
    armZ.position.set(0, baseY + wallH * 0.5, 0.24 * Z_DEPTH_SCALE);
    const roofX = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.20, 0.76 * Z_DEPTH_SCALE), vaultMat);
    roofX.position.set(0.24, baseY + wallH + 0.10, 0);
    const roofZ = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.20, 1.44 * Z_DEPTH_SCALE), vaultMat);
    roofZ.position.set(0, baseY + wallH + 0.10, 0.24 * Z_DEPTH_SCALE);
    body.add(armX, armZ, roofX, roofZ);
    addLamp(THREE, body, parts, { x: 0.10, y: baseY + 0.54, z: 0.10, color: "#FFD080", scale: 0.8 });
    return { w: 1.4, d: 1.4 * Z_DEPTH_SCALE, h: 0.72, cx: 0, cz: 0, flatScorch: true };
}

function buildSouqCrossing(THREE, body, parts, _kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC0A4", { seed, repeatX: 2, repeatY: 1 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#B8A688", roughness: 0.86 });
    const wallH = 0.64;

    const barX = new THREE.Mesh(new THREE.BoxGeometry(1.94, wallH, 0.82 * Z_DEPTH_SCALE), stoneMat);
    barX.position.set(0, baseY + wallH * 0.5, 0);
    const barZ = new THREE.Mesh(new THREE.BoxGeometry(0.86, wallH, 1.94 * Z_DEPTH_SCALE), stoneMat);
    barZ.position.set(0, baseY + wallH * 0.5, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(0, baseY + wallH + 0.06, 0);
    body.add(barX, barZ, dome);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 1.18, z: 0, color: "#FFD688", scale: 0.85 });
    return { w: 1.5, d: 1.5 * Z_DEPTH_SCALE, h: 0.78, cx: 0, cz: 0, flatScorch: true };
}

function buildSouqGate(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#C9B796", { seed, repeatX: 2, repeatY: 1 });
    const doorMat = new THREE.MeshStandardMaterial({ color: "#583D28", roughness: 0.88 });
    const w = 1.88, d = 0.76 * Z_DEPTH_SCALE, h = 1.08;

    for (const sx of [-0.62, 0.62]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.56, h, d), stoneMat);
        pier.position.set(sx, baseY + h * 0.5, 0);
        body.add(pier);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, d), stoneMat);
    lintel.position.set(0, baseY + h - 0.18, 0);
    const leafL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.64, 0.30), doorMat);
    leafL.position.set(-0.32, baseY + 0.32, d * 0.34);
    const leafR = leafL.clone();
    leafR.position.x = 0.32;
    body.add(lintel, leafL, leafR);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.72, z: d * 0.5 + 0.06, color: "#FFD280", scale: 0.95 });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w: 1.88, d, h, kit, sideWindows: 1, backDoor: false });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildHammam(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D8CAB0", { seed, repeatX: 2, repeatY: 1 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#C6B69A", roughness: 0.86 });
    const starMat = new THREE.MeshStandardMaterial({ color: "#E6F6FF", emissive: "#A6DDF8", emissiveIntensity: 1.4 });
    const w = 1.62, d = 1.38 * Z_DEPTH_SCALE, h = 0.86;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, 0);
    body.add(hall);
    // Cluster of glass-studded domes
    for (const [dx, dz, r] of [[0, -0.10, 0.42], [-0.46, 0.24, 0.24], [0.46, 0.24, 0.24], [-0.46, -0.44, 0.22], [0.46, -0.44, 0.22]]) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
        dome.position.set(dx, baseY + h, dz * Z_DEPTH_SCALE);
        body.add(dome);
        const stud = new THREE.Mesh(new THREE.SphereGeometry(r * 0.16, 6, 5), starMat);
        stud.position.set(dx, baseY + h + r * 0.92, dz * Z_DEPTH_SCALE);
        markNightGlow(stud, "#A6DDF8");
        body.add(stud);
        parts.nightGlowMeshes.push(stud);
    }
    parts.emissiveMats.push(starMat);
    parts.baseEmissiveIntensities.push(1.4);

    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: d * 0.5 + 0.01, width: 0.30, height: 0.36, kit, doubleDoor: true, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildMadrasa(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DED0B4", { seed, repeatX: 2, repeatY: 1 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#C6B698", roughness: 0.85 });
    const w = 1.66, d = 1.56 * Z_DEPTH_SCALE, h = 0.88;

    // U-shaped arcaded courtyard hall + domed prayer bay
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.56 * Z_DEPTH_SCALE), stoneMat);
    back.position.set(0, baseY + h * 0.5, -0.50 * Z_DEPTH_SCALE);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(0, baseY + h, -0.50 * Z_DEPTH_SCALE);
    body.add(back, dome);
    for (const sx of [-0.66, 0.66]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.34, h * 0.84, 1.00 * Z_DEPTH_SCALE), stoneMat);
        wing.position.set(sx, baseY + h * 0.42, 0.26 * Z_DEPTH_SCALE);
        body.add(wing);
    }
    const fountain = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.16, 10), new THREE.MeshStandardMaterial({ color: "#4D829E", roughness: 0.2 }));
    fountain.position.set(0, baseY + 0.08, 0.24 * Z_DEPTH_SCALE);
    body.add(fountain);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.44, z: -0.20 * Z_DEPTH_SCALE, color: "#FFD280", scale: 0.9 });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -0.50 * Z_DEPTH_SCALE, w, d: 0.56 * Z_DEPTH_SCALE, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildSabil(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DED0B2", { seed, repeatX: 1, repeatY: 1 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: "#685C42", roughness: 0.45, metalness: 0.68 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#5C402B", roughness: 0.86 });
    const w = 0.68, d = 0.62 * Z_DEPTH_SCALE, h = 0.84;

    const bodyBox = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    bodyBox.position.set(0, baseY + h * 0.5, 0);
    const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.07, d + 0.22), woodMat);
    eave.position.set(0, baseY + h + 0.035, 0);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.04), bronzeMat);
    grille.position.set(0, baseY + 0.42, d * 0.5 + 0.01);
    const basin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.18), stoneMat);
    basin.position.set(0, baseY + 0.07, d * 0.5 + 0.09);
    body.add(bodyBox, eave, grille, basin);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.72, z: d * 0.5 + 0.08, color: "#FFD280", scale: 0.8 });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildOldTownGate(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CCB996", { seed, repeatX: 3, repeatY: 2 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#583E2A", roughness: 0.9 });

    // Flanking crenellated towers + central gate + adjoining wall piece
    for (const sx of [-0.64, 0.64]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.48, 0.78 * Z_DEPTH_SCALE), stoneMat);
        tower.position.set(sx, baseY + 0.74, 0);
        body.add(tower);
        for (const cx of [-0.18, 0.18]) {
            const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), stoneMat);
            merlon.position.set(sx + cx, baseY + 1.56, 0.32 * Z_DEPTH_SCALE);
            body.add(merlon);
        }
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.66 * Z_DEPTH_SCALE), stoneMat);
    lintel.position.set(0, baseY + 1.06, 0);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.76, 0.08), woodMat);
    door.position.set(0, baseY + 0.38, 0.27 * Z_DEPTH_SCALE);
    const wallStub = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.04, 0.42 * Z_DEPTH_SCALE), stoneMat);
    wallStub.position.set(1.12, baseY + 0.52, -0.06 * Z_DEPTH_SCALE);
    body.add(lintel, door, wallStub);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.92, z: 0.38 * Z_DEPTH_SCALE, color: "#FFD280", scale: 0.95 });
    addRearAndSideDetails(THREE, body, parts, { x: -0.64, y0: baseY, z: 0, w: 0.62, d: 0.78 * Z_DEPTH_SCALE, h: 1.48, kit, sideWindows: 1 });
    return { w: 2.0, d: 0.86 * Z_DEPTH_SCALE, h: 1.2, cx: 0, cz: 0 };
}

function buildCoppersmith(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const plasterMat = createWallMaterial(THREE, "plaster", "#DFCFAE", { seed, repeatX: 1, repeatY: 1 });
    const copperMat = new THREE.MeshStandardMaterial({ color: "#C67C46", roughness: 0.35, metalness: 0.76 });
    const w = 0.86, d = 1.24 * Z_DEPTH_SCALE, h = 0.94, cz = -0.10 * Z_DEPTH_SCALE;

    const shop = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plasterMat);
    shop.position.set(0, baseY + h * 0.5, cz);
    body.add(shop);
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.14, y: baseY + 0.22, z: fz + 0.01, width: 0.26, height: 0.34, kit, withLamp: true });
    addAwning(THREE, body, { x: 0, y: baseY + 0.50, z: fz, width: w - 0.04, depth: 0.26, kit });
    // Hammered copper trays & ewers outside
    for (const [tx, ty] of [[0.24, 0.18], [0.24, 0.34], [-0.30, 0.14]]) {
        const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), copperMat);
        tray.rotation.x = Math.PI / 2;
        tray.position.set(tx, baseY + ty, fz + 0.18);
        body.add(tray);
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildDyersWorkshop(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const plasterMat = createWallMaterial(THREE, "plaster", "#D8C6A8", { seed, repeatX: 2, repeatY: 1 });
    const w = 1.62, d = 0.88 * Z_DEPTH_SCALE, h = 0.88, cz = -0.34 * Z_DEPTH_SCALE;

    const shop = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plasterMat);
    shop.position.set(0, baseY + h * 0.5, cz);
    body.add(shop);
    // Stone dye vats with indigo, saffron & crimson pigment + drying cloths
    const dyeColors = ["#2D4E7A", "#C48A32", "#8E3434"];
    for (let i = 0; i < 3; i++) {
        const vx = -0.48 + i * 0.48;
        const vat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.18, 12), plasterMat);
        vat.position.set(vx, baseY + 0.09, 0.44 * Z_DEPTH_SCALE);
        const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12), new THREE.MeshStandardMaterial({ color: dyeColors[i], roughness: 0.25 }));
        liq.position.set(vx, baseY + 0.17, 0.44 * Z_DEPTH_SCALE);
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.03), new THREE.MeshStandardMaterial({ color: dyeColors[i], roughness: 0.9 }));
        cloth.position.set(vx, baseY + 0.62, cz + d * 0.5 + 0.06);
        body.add(vat, liq, cloth);
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: cz + d * 0.5 + 0.01, width: 0.26, height: 0.34, kit, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Regional houses (2)                                                        */
/* -------------------------------------------------------------------------- */

function buildWindTowerHouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const coralMat = createWallMaterial(THREE, "plaster", "#E4D4B4", { seed, repeatX: 2, repeatY: 1 });
    const poleMat = new THREE.MeshStandardMaterial({ color: "#684B32", roughness: 0.92 });
    const w = 1.62, d = 1.38 * Z_DEPTH_SCALE, h = 0.96, cz = -0.04 * Z_DEPTH_SCALE;

    const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), coralMat);
    house.position.set(0, baseY + h * 0.5, cz);
    body.add(house);
    const roof = addRoof(THREE, body, { width: w + 0.04, depth: d + 0.04, baseY: baseY + h, kit, seed: seed + 4 });
    roof.group.position.set(0, baseY + h, cz);

    // Square Gulf wind tower (barjeel) with dark vent recesses & protruding timber poles
    const tw = 0.56, th = 1.38;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tw * Z_DEPTH_SCALE), coralMat);
    tower.position.set(0.32, baseY + h + th * 0.5, cz - 0.12 * Z_DEPTH_SCALE);
    const darkVent = new THREE.Mesh(new THREE.BoxGeometry(tw * 0.62, 0.72, tw * Z_DEPTH_SCALE + 0.02), new THREE.MeshStandardMaterial({ color: "#2D2620", roughness: 0.95 }));
    darkVent.position.set(0.32, baseY + h + th * 0.56, cz - 0.12 * Z_DEPTH_SCALE);
    body.add(tower, darkVent);
    for (const py of [0.3, 0.6, 0.9]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.22, 0.03, 0.03), poleMat);
        pole.position.set(0.32, baseY + h + py, cz - 0.12 * Z_DEPTH_SCALE);
        body.add(pole);
    }

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.34, y: baseY + 0.22, z: fz + 0.01, width: 0.26, height: 0.36, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.34, y: baseY + 0.44, z: fz + 0.01, width: 0.22, height: 0.26, kit, withShutters: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildSouthernTowerHouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#96543E", { seed, repeatX: 2, repeatY: 3 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: "#F2EFE6", roughness: 0.72 });
    const w = 1.24, d = 1.12 * Z_DEPTH_SCALE, h = 2.48;

    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    tower.position.set(0, baseY + h * 0.5, 0);
    body.add(tower);
    // Crisp white gypsum geometric string bands & rooftop crown
    for (const by of [0.58, 1.06, 1.54, 2.02, 2.42]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.075, d + 0.05), whiteMat);
        band.position.set(0, baseY + by, 0);
        body.add(band);
    }
    const fz = d * 0.5;
    for (const wy of [baseY + 0.82, baseY + 1.30, baseY + 1.78, baseY + 2.22]) {
        for (const wx of [-0.30, 0.30]) {
            const trim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.04), whiteMat);
            trim.position.set(wx, wy, fz + 0.008);
            body.add(trim);
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.015, width: 0.16, height: 0.16, kit, withShutters: false });
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.26, height: 0.34, kit, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz: 0 };
}

/* -------------------------------------------------------------------------- */
/* New streets of the 1950s (5)                                               */
/* -------------------------------------------------------------------------- */

function buildLevantFlats(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const plasterMat = createWallMaterial(THREE, "plaster", "#E4D8C0", { seed, repeatX: 2, repeatY: 3 });
    const slabMat = new THREE.MeshStandardMaterial({ color: "#CFC5AE", roughness: 0.86 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#365446", roughness: 0.62, metalness: 0.25 });
    const w = 1.56, d = 1.18 * Z_DEPTH_SCALE, h = 1.88, cz = -0.06 * Z_DEPTH_SCALE;

    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plasterMat);
    block.position.set(0, baseY + h * 0.5, cz);
    body.add(block);
    const fz = cz + d * 0.5;
    for (let fl = 0; fl < 4; fl++) {
        const wy = baseY + 0.30 + fl * 0.43;
        if (fl > 0) {
            const slab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.05, 0.22), slabMat);
            slab.position.set(0, wy - 0.16, fz + 0.10);
            const curveL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 10), slabMat);
            curveL.position.set(-w * 0.46, wy - 0.10, fz + 0.09);
            const curveR = curveL.clone();
            curveR.position.x = w * 0.46;
            const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.90, 0.06, 0.03), railMat);
            rail.position.set(0, wy - 0.06, fz + 0.20);
            body.add(slab, curveL, curveR, rail);
        }
        for (const wx of [-0.46, 0, 0.46]) {
            if (fl === 0 && wx === 0) continue;
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: true });
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.28, height: 0.34, kit, doubleDoor: true, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildArcadedShops(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DACBB0", { seed, repeatX: 3, repeatY: 2 });
    const w = 2.52, d = 1.18 * Z_DEPTH_SCALE, h = 1.24, cz = -0.06 * Z_DEPTH_SCALE;

    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, 0.68, d), stoneMat);
    upper.position.set(0, baseY + 0.56 + 0.34, cz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.56, d * 0.72), stoneMat);
    back.position.set(0, baseY + 0.28, cz - d * 0.14);
    body.add(upper, back);
    for (const px of [-1.14, -0.57, 0, 0.57, 1.14]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.16), stoneMat);
        pier.position.set(px, baseY + 0.28, cz + d * 0.5 - 0.08);
        body.add(pier);
    }
    const fz = cz + d * 0.5;
    for (const wx of [-0.84, -0.28, 0.28, 0.84]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.90, z: fz + 0.01, width: 0.22, height: 0.26, kit, withShutters: true });
    }
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.48, z: fz - 0.10, color: "#FFD280", scale: 0.95 });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildDesertCinema(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const plasterMat = createWallMaterial(THREE, "plaster", "#E4D6BE", { seed, repeatX: 2, repeatY: 1 });
    const muralMat = new THREE.MeshStandardMaterial({ color: "#3B6682", roughness: 0.72 });
    const marqueeMat = new THREE.MeshStandardMaterial({ color: "#FFE8A8", emissive: "#FFC85A", emissiveIntensity: 1.05 });
    const w = 1.66, d = 1.38 * Z_DEPTH_SCALE, h = 1.18, cz = -0.04 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plasterMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.42), new THREE.MeshStandardMaterial({ color: "#B85C42", roughness: 0.65 }));
    fin.position.set(-0.56, baseY + h + 0.26, cz + d * 0.34);
    body.add(fin);

    const fz = cz + d * 0.5;
    // Bulb-lit streamline marquee + painted illustrative poster mural (no unchecked Arabic text)
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.16, 0.30), marqueeMat);
    marquee.position.set(0, baseY + 0.58, fz + 0.14);
    markNightGlow(marquee, "#FFC85A");
    const mural = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 0.04), muralMat);
    mural.position.set(0.12, baseY + 0.90, fz + 0.02);
    const sunDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12), new THREE.MeshStandardMaterial({ color: "#E6A844", roughness: 0.6 }));
    sunDisc.rotation.x = Math.PI / 2;
    sunDisc.position.set(0.12, baseY + 0.92, fz + 0.025);
    body.add(marquee, mural, sunDisc);
    parts.nightGlowMeshes.push(marquee);
    parts.emissiveMats.push(marqueeMat);
    parts.baseEmissiveIntensities.push(1.05);

    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.44, height: 0.34, kit, doubleDoor: true, withLamp: false });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildColonialStation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DAC8A8", { seed, repeatX: 3, repeatY: 1 });
    const tileKit = { ...CIVILIAN_KITS["european-brick"], roofColor: "#8C4A38" };
    const w = 2.48, d = 1.12 * Z_DEPTH_SCALE, h = 0.98, cz = -0.06 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.14, depth: d + 0.18, baseY: baseY + h, kit: tileKit, seed: seed + 9 });
    roof.group.position.set(0, baseY + h, cz);

    const fz = cz + d * 0.5;
    addAwning(THREE, body, { x: 0, y: baseY + 0.56, z: fz, width: w - 0.12, depth: 0.34, kit, customColor: "#6B523E" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.34, height: 0.36, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.78, 0.78]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.36, z: fz + 0.01, width: 0.26, height: 0.28, kit, withShutters: true });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildPalmVilla(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const plasterMat = createWallMaterial(THREE, "plaster", "#E8DEC8", { seed, repeatX: 2, repeatY: 1 });
    const wallMat = createWallMaterial(THREE, "stone", "#CFC0A2", { seed: seed + 5, repeatX: 2, repeatY: 1 });
    const gw = 1.72, gd = 1.62 * Z_DEPTH_SCALE;

    for (const fx of [-0.56, 0.56]) {
        const fw = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.24, 0.07), wallMat);
        fw.position.set(fx, baseY + 0.12, gd * 0.5);
        body.add(fw);
    }
    const w = 1.24, d = 0.88 * Z_DEPTH_SCALE, h = 1.04, cz = -0.22 * Z_DEPTH_SCALE;
    const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plasterMat);
    house.position.set(0, baseY + h * 0.5, cz);
    body.add(house);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 6 });
    roof.group.position.set(0, baseY + h, cz);

    addDatePalm(THREE, body, { x: -0.58, y: baseY, z: 0.42 * Z_DEPTH_SCALE, height: 1.06 });
    addDatePalm(THREE, body, { x: 0.58, y: baseY, z: 0.42 * Z_DEPTH_SCALE, height: 0.94 });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.22, height: 0.34, kit, withLamp: true });
    for (const wx of [-0.34, 0.34]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.72, z: fz + 0.01, width: 0.20, height: 0.22, kit, withShutters: true });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Faiths side by side, all cared for (3)                                     */
/* -------------------------------------------------------------------------- */

function buildNeighbourhoodMosque(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DED2B8", { seed, repeatX: 2, repeatY: 1 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#DFD7C4", roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#B89D6D", roughness: 0.72, metalness: 0.14 });
    const w = 1.48, d = 1.34 * Z_DEPTH_SCALE, h = 0.88;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(-0.08, baseY + h * 0.5, 0.02 * Z_DEPTH_SCALE);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(-0.08, baseY + h + 0.08, 0.0);
    body.add(hall, dome);

    // Distinct square Syrian/Maghrebi tower minaret with crenellations & lantern cupola
    // (clearly different from CV03's slender cylindrical minaret!)
    const mx = 0.62, mz = -0.54 * Z_DEPTH_SCALE;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.08, 0.34), stoneMat);
    shaft.position.set(mx, baseY + 1.04, mz);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), trimMat);
    crown.position.set(mx, baseY + 2.12, mz);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), stoneMat);
    lantern.position.set(mx, baseY + 2.30, mz);
    const cupola = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    cupola.position.set(mx, baseY + 2.44, mz);
    body.add(shaft, crown, lantern, cupola);
    addLamp(THREE, body, parts, { x: mx, y: baseY + 2.26, z: mz + 0.16, color: "#FFD280", scale: 0.85 });

    const fz = 0.02 * Z_DEPTH_SCALE + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.08, y: baseY + 0.26, z: fz + 0.01, width: 0.30, height: 0.40, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.46, 0.30]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.44, z: fz + 0.01, width: 0.20, height: 0.30, kit, glowColor: "#FFD488", withShutters: false });
    }
    addRearAndSideDetails(THREE, body, parts, { x: -0.08, y0: baseY, z: 0.02 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: -0.08, cz: 0 };
}

function buildEasternChurch(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D8CFC0", { seed, repeatX: 2, repeatY: 1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#8C5844", roughness: 0.82 });
    const w = 1.48, d = 1.38 * Z_DEPTH_SCALE, h = 0.94;

    const nave = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    nave.position.set(0, baseY + h * 0.5, 0);
    body.add(nave);

    // Tall octagonal drum & conical Armenian/Greek cupola
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.62, 8), stoneMat);
    drum.position.set(0, baseY + h + 0.31, -0.06 * Z_DEPTH_SCALE);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.56, 8), roofMat);
    cone.position.set(0, baseY + h + 0.62 + 0.28, -0.06 * Z_DEPTH_SCALE);
    body.add(drum, cone);

    const fz = d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.02, width: 0.58, steps: 2, color: "#C2B8A4" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.26, z: fz + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.46, 0.46]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.46, z: fz + 0.01, width: 0.18, height: 0.32, kit, glowColor: "#FFD892", withShutters: false });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildSmallSynagogue(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DDD3BD", { seed, repeatX: 2, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C2B496", roughness: 0.84 });
    const brassMat = new THREE.MeshStandardMaterial({ color: "#C8A85C", roughness: 0.35, metalness: 0.68 });
    const w = 1.48, d = 1.32 * Z_DEPTH_SCALE, h = 1.04;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, 0);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08), trimMat);
    parapet.position.set(0, baseY + h + 0.06, 0);
    body.add(hall, parapet);

    const fz = d * 0.5;
    // Carved stone roundel + twin-arched clerestory windows + brass entrance lamps
    const roundel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 16), trimMat);
    roundel.rotation.x = Math.PI / 2;
    roundel.position.set(0, baseY + 0.78, fz + 0.01);
    const starA = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 3), brassMat);
    starA.rotation.x = Math.PI / 2;
    starA.position.set(0, baseY + 0.78, fz + 0.02);
    const starB = starA.clone();
    starB.rotation.z = Math.PI;
    body.add(roundel, starA, starB);

    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.30, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.46, 0.46]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.52, z: fz + 0.01, width: 0.20, height: 0.42, kit, glowColor: "#FFD892", withShutters: false });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz: 0 };
}

const KIND_SPECS = {
    "mashrabiya-house-narrow": { wTiles: 1, hTiles: 2, kitId: "coastal-stone", seed: 3001, build: (T, b, p, k, s) => buildMashrabiyaHouse(T, b, p, k, s, false) },
    "mashrabiya-house-wide": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3002, build: (T, b, p, k, s) => buildMashrabiyaHouse(T, b, p, k, s, true) },
    "souq-lane-straight": { wTiles: 2, hTiles: 1, kitId: "coastal-stone", seed: 3003, build: buildSouqStraight },
    "souq-lane-corner": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3004, build: buildSouqCorner },
    "souq-lane-crossing": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3005, build: buildSouqCrossing },
    "souq-lane-gate": { wTiles: 2, hTiles: 1, kitId: "coastal-stone", seed: 3006, build: buildSouqGate },
    "hammam": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3007, build: buildHammam },
    "madrasa": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3008, build: buildMadrasa },
    "sabil": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 3009, build: buildSabil },
    "old-town-gate": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 3045, build: buildOldTownGate },
    "coppersmith": { wTiles: 1, hTiles: 2, kitId: "coastal-stone", seed: 3011, build: buildCoppersmith },
    "dyers-workshop": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3012, build: buildDyersWorkshop },
    "wind-tower-house": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3013, build: buildWindTowerHouse },
    "southern-tower-house": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3014, build: buildSouthernTowerHouse },
    "levant-flats": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3015, build: buildLevantFlats },
    "arcaded-shops": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 3016, build: buildArcadedShops },
    "desert-cinema": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3017, build: buildDesertCinema },
    "colonial-station": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 3018, build: buildColonialStation },
    "palm-villa": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3019, build: buildPalmVilla },
    "neighbourhood-mosque": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3020, build: buildNeighbourhoodMosque },
    "eastern-church": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3021, build: buildEasternChurch },
    "small-synagogue": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 3022, build: buildSmallSynagogue }
};

export function buildMiddleEastTownBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV30 Middle Eastern town kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["coastal-stone"];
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
