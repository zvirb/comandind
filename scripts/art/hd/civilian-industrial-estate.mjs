/**
 * Shared Three.js HD PBR models for CV37 1950s industrial estate: small works,
 * yards, loading docks, and shared estate infrastructure (18 sprites).
 *
 * Distinctly smaller and simpler than military faction factories so players
 * never mistake them for targets. All walled units model all four sides via
 * `addRearAndSideDetails` (office front, dock back, side windows, drainpipes)
 * for CV34. First aid hut uses pale blue medicine marker (`addMedicineMarker`,
 * NO red cross/crescent). `estate-siding` includes animated `burning` flames
 * for barrels & paint cans. Zero team colour, no real brands.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addChimney,
    addDoor,
    addLamp,
    addMedicineMarker,
    addRearAndSideDetails,
    addRoof,
    addSign,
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

function buildEstateWorkshopRow(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8C5442", { seed, repeatX: 4, repeatY: 1 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#4E5358", roughness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#FFE8B0", emissive: "#FFB84D", emissiveIntensity: 0.95, roughness: 0.2 });

    const w = 3.56, d = 1.28 * Z_DEPTH_SCALE, h = 0.92, cz = -0.06 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    // 4-bay saw-tooth north-light skylight roof
    for (let i = 0; i < 4; i++) {
        const bx = -1.32 + i * 0.88;
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, d + 0.04), slateMat);
        slope.rotation.z = 0.34;
        slope.position.set(bx, baseY + h + 0.16, cz);
        body.add(slope);
        const sky = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, d - 0.08), glassMat);
        sky.position.set(bx + 0.38, baseY + h + 0.16, cz);
        markNightGlow(sky, "#FFD280");
        body.add(sky);
        parts.nightGlowMeshes.push(sky);
        parts.emissiveMats.push(glassMat);
        parts.baseEmissiveIntensities.push(0.95);
    }
    const fz = cz + d * 0.5;
    const signs = ["JOINER", "PRINTER", "TYRES", "RADIO"];
    for (let i = 0; i < 4; i++) {
        const ux = -1.32 + i * 0.88;
        addDoor(THREE, body, parts, { x: ux, y: baseY + 0.22, z: fz + 0.01, width: 0.34, height: 0.40, kit, doubleDoor: true, withLamp: i % 2 === 0 });
        addSign(THREE, body, { x: ux, y: baseY + 0.68, z: fz + 0.05, width: 0.72, height: 0.12, text: signs[i], kit });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildBrickWorksUnit(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#965442", { seed, repeatX: 2, repeatY: 1 });
    const w = 1.62, d = 1.24 * Z_DEPTH_SCALE, h = 1.02, cz = -0.10 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.34, y: baseY + 0.22, z: fz + 0.01, width: 0.24, height: 0.36, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.30, y: baseY + 0.40, z: fz + 0.01, width: 0.44, height: 0.30, kit, withShutters: false });
    addSign(THREE, body, { x: 0, y: baseY + 0.80, z: fz + 0.05, width: 1.22, height: 0.14, text: "BRICK WORKS", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildNissenShed(THREE, body, parts, kit) {
    const baseY = 0.10;
    const corrMat = new THREE.MeshStandardMaterial({ color: "#687074", roughness: 0.62, metalness: 0.45 });
    const w = 1.54, d = 1.28 * Z_DEPTH_SCALE;
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, d, 14, 1, false, 0, Math.PI), corrMat);
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.scale.set(1.0, 1.0, 1.12);
    arch.position.set(0, baseY + 0.06, 0);
    body.add(arch);
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: d * 0.5 + 0.01, width: 0.46, height: 0.42, kit, doubleDoor: true, withLamp: true });
    return { w, d, h: 0.78, cx: 0, cz: 0 };
}

function buildLoadingStorehouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#969690", { seed, repeatX: 3, repeatY: 1 });
    const dockMat = new THREE.MeshStandardMaterial({ color: "#6E5A46", roughness: 0.90 });
    const w = 2.66, d = 1.22 * Z_DEPTH_SCALE, h = 1.08, cz = -0.14 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.08, d + 0.12), new THREE.MeshStandardMaterial({ color: "#4F5459", roughness: 0.85 }));
    roof.position.set(0, baseY + h + 0.04, cz);
    body.add(roof);
    const fz = cz + d * 0.5;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.34), dockMat);
    apron.position.set(0, baseY + 0.06, fz + 0.18);
    body.add(apron);
    for (const bx of [-0.82, 0, 0.82]) {
        addDoor(THREE, body, parts, { x: bx, y: baseY + 0.28, z: fz + 0.01, width: 0.44, height: 0.46, kit, doubleDoor: true, withLamp: bx === 0 });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.86, z: fz + 0.05, width: 1.56, height: 0.14, text: "STOREHOUSE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildEstateColdStore(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#C4C6C0", { seed, repeatX: 2, repeatY: 1 });
    const unitMat = new THREE.MeshStandardMaterial({ color: "#586066", roughness: 0.55, metalness: 0.6 });
    const w = 1.62, d = 1.24 * Z_DEPTH_SCALE, h = 0.96, cz = -0.08 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    for (const ux of [-0.36, 0.36]) {
        const cond = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.22, 0.32), unitMat);
        cond.position.set(ux, baseY + h + 0.11, cz);
        body.add(cond);
    }
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.40, height: 0.42, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 0.72, z: fz + 0.05, width: 1.18, height: 0.14, text: "COLD STORE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildBottlingPlant(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#94624B", { seed, repeatX: 3, repeatY: 1 });
    const w = 2.62, d = 1.24 * Z_DEPTH_SCALE, h = 1.12, cz = -0.08 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: seed + 9 });
    roof.group.position.set(0, baseY + h, cz);
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.78, y: baseY + 0.24, z: fz + 0.01, width: 0.40, height: 0.44, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.08, 0.42, 0.90]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.44, z: fz + 0.01, width: 0.34, height: 0.32, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.88, z: fz + 0.05, width: 1.56, height: 0.14, text: "BOTTLING PLANT", kit });
    addChimney(THREE, body, parts, { x: 0.96, y: roof.topY - 0.10, z: cz - 0.20, height: 0.38, kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildBuildersYard(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const shedMat = createWallMaterial(THREE, "brick", "#8C5A46", { seed, repeatX: 1, repeatY: 1 });
    const sandMat = new THREE.MeshStandardMaterial({ color: "#CCB68C", roughness: 0.98 });
    const timberMat = new THREE.MeshStandardMaterial({ color: "#A98456", roughness: 0.92 });
    const sw = 0.96, sd = 0.72 * Z_DEPTH_SCALE, sh = 0.76, sx = -0.36, sz = -0.36 * Z_DEPTH_SCALE;
    const shed = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), shedMat);
    shed.position.set(sx, baseY + sh * 0.5, sz);
    body.add(shed);
    addDoor(THREE, body, parts, { x: sx, y: baseY + 0.20, z: sz + sd * 0.5 + 0.01, width: 0.24, height: 0.32, kit, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: sx, y0: baseY, z: sz, w: sw, d: sd, h: sh, kit, sideWindows: 1 });
    const sand = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 8), sandMat);
    sand.position.set(0.48, baseY + 0.11, -0.22 * Z_DEPTH_SCALE);
    body.add(sand);
    // Layered timber stack with plank gaps
    for (let row = 0; row < 3; row++) {
        const plank = new THREE.Mesh(
            new THREE.BoxGeometry(0.76 - row * 0.04, 0.055, 0.36 * Z_DEPTH_SCALE),
            new THREE.MeshStandardMaterial({ color: row % 2 === 0 ? "#B08A5A" : "#967247", roughness: 0.92 })
        );
        plank.position.set(0.08, baseY + 0.03 + row * 0.068, 0.44 * Z_DEPTH_SCALE);
        body.add(plank);
    }
    return { w: sw, d: sd, h: sh, cx: sx, cz: sz };
}

function buildCoalMerchant(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const hutMat = createWallMaterial(THREE, "concrete", "#82827C", { seed, repeatX: 1, repeatY: 1 });
    const coalMat = new THREE.MeshStandardMaterial({ color: "#34383E", roughness: 0.88, metalness: 0.1 });
    const hw = 0.76, hd = 0.62 * Z_DEPTH_SCALE, hh = 0.68, hx = -0.44, hz = -0.34 * Z_DEPTH_SCALE;
    const hut = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), hutMat);
    hut.position.set(hx, baseY + hh * 0.5, hz);
    body.add(hut);
    addDoor(THREE, body, parts, { x: hx, y: baseY + 0.20, z: hz + hd * 0.5 + 0.01, width: 0.20, height: 0.30, kit, withLamp: true });
    addSign(THREE, body, { x: hx, y: baseY + 0.54, z: hz + hd * 0.5 + 0.04, width: 0.68, height: 0.12, text: "COAL", kit });
    addRearAndSideDetails(THREE, body, parts, { x: hx, y0: baseY, z: hz, w: hw, d: hd, h: hh, kit, sideWindows: 1 });
    for (const [cx, cz, r] of [[0.46, -0.22, 0.34], [0.22, 0.42, 0.38]]) {
        const heap = new THREE.Mesh(new THREE.ConeGeometry(r, 0.28, 9), coalMat);
        heap.position.set(cx, baseY + 0.14, cz * Z_DEPTH_SCALE);
        body.add(heap);
    }
    return { w: hw, d: hd, h: hh, cx: hx, cz: hz };
}

function buildLorryGarage(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "concrete", "#92928B", { seed, repeatX: 3, repeatY: 1 });
    const w = 2.66, d = 1.24 * Z_DEPTH_SCALE, h = 0.96, cz = -0.10 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.07, d + 0.10), new THREE.MeshStandardMaterial({ color: "#4D5258", roughness: 0.86 }));
    roof.position.set(0, baseY + h + 0.035, cz);
    body.add(roof);
    const fz = cz + d * 0.5;
    for (const bx of [-0.82, 0, 0.82]) {
        addDoor(THREE, body, parts, { x: bx, y: baseY + 0.28, z: fz + 0.01, width: 0.52, height: 0.50, kit, doubleDoor: true, withLamp: true });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.78, z: fz + 0.05, width: 1.48, height: 0.14, text: "LORRY GARAGE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildEstateGate(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8C5442", { seed, repeatX: 1, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#687076", roughness: 0.55, metalness: 0.45 });
    const hut = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.54 * Z_DEPTH_SCALE), brickMat);
    hut.position.set(-0.56, baseY + 0.34, 0);
    body.add(hut);
    addDoor(THREE, body, parts, { x: -0.56, y: baseY + 0.18, z: 0.27 * Z_DEPTH_SCALE + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    // Slatted iron estate gate with stone/brick end pier
    const gateTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.05), steelMat);
    gateTop.position.set(0.32, baseY + 0.38, 0);
    const gateBot = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.05), steelMat);
    gateBot.position.set(0.32, baseY + 0.10, 0);
    body.add(gateTop, gateBot);
    for (let i = 0; i < 6; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.03), steelMat);
        bar.position.set(-0.10 + i * 0.165, baseY + 0.22, 0);
        body.add(bar);
    }
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.60, 0.14), brickMat);
    pier.position.set(0.82, baseY + 0.30, 0);
    body.add(pier);
    addSign(THREE, body, { x: 0.24, y: baseY + 0.62, z: 0.08, width: 1.18, height: 0.13, text: "VALLEY ESTATE", kit });
    return { w: 0.62, d: 0.54 * Z_DEPTH_SCALE, h: 0.68, cx: -0.56, cz: 0 };
}

function buildEstateWeighbridge(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const hutMat = createWallMaterial(THREE, "concrete", "#9A9A92", { seed, repeatX: 1, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#6D747A", roughness: 0.62, metalness: 0.38 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C8B878", roughness: 0.7 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.56 * Z_DEPTH_SCALE), steelMat);
    deck.position.set(0.28, baseY + 0.03, 0);
    const edgeF = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.035), trimMat);
    edgeF.position.set(0.28, baseY + 0.032, 0.27 * Z_DEPTH_SCALE);
    const edgeB = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.035), trimMat);
    edgeB.position.set(0.28, baseY + 0.032, -0.27 * Z_DEPTH_SCALE);
    const hut = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.52 * Z_DEPTH_SCALE), hutMat);
    hut.position.set(-0.58, baseY + 0.31, 0);
    body.add(deck, edgeF, edgeB, hut);
    addDoor(THREE, body, parts, { x: -0.58, y: baseY + 0.18, z: 0.26 * Z_DEPTH_SCALE + 0.01, width: 0.16, height: 0.26, kit, withLamp: true });
    return { w: 0.56, d: 0.52 * Z_DEPTH_SCALE, h: 0.62, cx: -0.58, cz: 0 };
}

function buildEstateBoilerHouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8A4A3A", { seed, repeatX: 2, repeatY: 1 });
    const w = 1.48, d = 1.12 * Z_DEPTH_SCALE, h = 0.96, cz = -0.06 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.82, 10), brickMat);
    stack.position.set(0.46, baseY + 0.91, cz - 0.18);
    body.add(hall, stack);
    addChimney(THREE, body, parts, { x: 0.46, y: baseY + 1.62, z: cz - 0.18, height: 0.30, kit });
    addDoor(THREE, body, parts, { x: -0.26, y: baseY + 0.22, z: cz + d * 0.5 + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildEstateWaterTower(THREE, body, parts) {
    const baseY = 0.10;
    const legMat = new THREE.MeshStandardMaterial({ color: "#687076", roughness: 0.58, metalness: 0.42 });
    const tankMat = new THREE.MeshStandardMaterial({ color: "#889198", roughness: 0.55, metalness: 0.36 });
    const hoopMat = new THREE.MeshStandardMaterial({ color: "#50565C", roughness: 0.6, metalness: 0.48 });
    for (const lx of [-0.22, 0.22]) {
        for (const lz of [-0.22, 0.22]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.24, 0.05), legMat);
            leg.position.set(lx, baseY + 0.62, lz);
            body.add(leg);
        }
    }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.035), legMat);
    brace.position.set(0, baseY + 0.64, 0.22);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.58, 14), tankMat);
    tank.position.set(0, baseY + 1.52, 0);
    const hoop1 = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 14), hoopMat);
    hoop1.position.set(0, baseY + 1.38, 0);
    const hoop2 = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 14), hoopMat);
    hoop2.position.set(0, baseY + 1.66, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.14, 14), hoopMat);
    cap.position.set(0, baseY + 1.88, 0);
    body.add(brace, tank, hoop1, hoop2, cap);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 1.98, z: 0, color: "#FF7744", scale: 0.7 });
    // Keep damage overlays centered on the tank drum (not floating between legs)
    return { w: 0.44, d: 0.58, h: 0.52, cx: 0, cz: 0, damageY: 1.28 };
}

function buildEstateSubstation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8F5442", { seed, repeatX: 1, repeatY: 1 });
    const insMat = new THREE.MeshStandardMaterial({ color: "#C8D0D4", roughness: 0.35 });
    const w = 0.72, d = 0.62 * Z_DEPTH_SCALE, h = 0.68;
    const hut = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hut.position.set(0, baseY + h * 0.5, 0);
    body.add(hut);
    for (const ix of [-0.18, 0, 0.18]) {
        const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.24, 8), insMat);
        bush.position.set(ix, baseY + h + 0.12, 0);
        body.add(bush);
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.18, z: d * 0.5 + 0.01, width: 0.20, height: 0.30, kit, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildEstateCanteen(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "plaster", "#D8D2C4", { seed, repeatX: 2, repeatY: 1 });
    const w = 1.56, d = 0.66 * Z_DEPTH_SCALE, h = 0.76, cz = -0.04 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 7 });
    roof.group.position.set(0, baseY + h, cz);
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.44, y: baseY + 0.20, z: fz + 0.01, width: 0.22, height: 0.32, kit, withLamp: true });
    for (const wx of [0.06, 0.46]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.34, z: fz + 0.01, width: 0.28, height: 0.24, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.62, z: fz + 0.04, width: 0.96, height: 0.12, text: "CANTEEN", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildFirstAidHut(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "plaster", "#E4E0D4", { seed, repeatX: 1, repeatY: 1 });
    const w = 0.76, d = 0.62 * Z_DEPTH_SCALE, h = 0.72;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, 0);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 13 });
    roof.group.position.set(0, baseY + h, 0);
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.18, z: d * 0.5 + 0.01, width: 0.20, height: 0.30, kit, withLamp: false });
    addMedicineMarker(THREE, body, parts, { x: 0, y: baseY + 0.52, z: d * 0.5 + 0.04 });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz: 0 };
}

function buildBicycleShed(THREE, body) {
    const baseY = 0.10;
    const steelMat = new THREE.MeshStandardMaterial({ color: "#6B7379", roughness: 0.58, metalness: 0.42 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#3E4448", roughness: 0.6, metalness: 0.5 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.58 * Z_DEPTH_SCALE), steelMat);
    roof.position.set(0, baseY + 0.44, 0);
    body.add(roof);
    for (const px of [-0.36, 0.36]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.04), steelMat);
        post.position.set(px, baseY + 0.22, -0.20 * Z_DEPTH_SCALE);
        body.add(post);
    }
    // Galvanised bicycle rack hoops visible under the open front
    for (const rx of [-0.26, -0.09, 0.09, 0.26]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.22 * Z_DEPTH_SCALE), railMat);
        rack.position.set(rx, baseY + 0.08, 0.14 * Z_DEPTH_SCALE);
        body.add(rack);
    }
    return { w: 0.56, d: 0.48 * Z_DEPTH_SCALE, h: 0.44, cx: 0, cz: -0.04 };
}

function buildEstateSiding(THREE, body, parts) {
    const baseY = 0.10;
    const railMat = new THREE.MeshStandardMaterial({ color: "#6C7278", roughness: 0.48, metalness: 0.65 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: "#5C4736", roughness: 0.95 });
    const rampMat = new THREE.MeshStandardMaterial({ color: "#9C9486", roughness: 0.92 });
    const bufferMat = new THREE.MeshStandardMaterial({ color: "#8C3D34", roughness: 0.72 });
    const drumMat = new THREE.MeshStandardMaterial({ color: "#8E6944", roughness: 0.9 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: "#9E463B", roughness: 0.58, metalness: 0.38 });

    for (let sx = -1.30; sx <= 1.30; sx += 0.26) {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.34 * Z_DEPTH_SCALE), sleeperMat);
        sleeper.position.set(sx, baseY + 0.01, -0.09 * Z_DEPTH_SCALE);
        body.add(sleeper);
    }
    for (const rz of [-0.20, 0.02]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.035, 0.035), railMat);
        rail.position.set(0, baseY + 0.025, rz * Z_DEPTH_SCALE);
        body.add(rail);
    }
    // Painted steel buffer stop at left end
    const buffer = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.32 * Z_DEPTH_SCALE), bufferMat);
    buffer.position.set(-1.38, baseY + 0.08, -0.09 * Z_DEPTH_SCALE);
    body.add(buffer);

    const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.40 * Z_DEPTH_SCALE), rampMat);
    ramp.position.set(-0.62, baseY + 0.06, 0.22 * Z_DEPTH_SCALE);
    const cableDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.14, 10), drumMat);
    cableDrum.rotation.z = Math.PI / 2;
    cableDrum.position.set(-0.36, baseY + 0.22, 0.20 * Z_DEPTH_SCALE);
    body.add(ramp, cableDrum);
    for (const bx of [0.36, 0.56, 0.76]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 10), barrelMat);
        barrel.position.set(bx, baseY + 0.11, 0.20 * Z_DEPTH_SCALE);
        body.add(barrel);
    }

    // Animated flames group (visible ONLY during `burning` frames)
    const burnGroup = new THREE.Group();
    const flames = [];
    const flameColors = ["#FFD844", "#FF8822", "#FF4411"];
    for (let i = 0; i < 4; i++) {
        const fMat = new THREE.MeshStandardMaterial({
            color: flameColors[i % flameColors.length],
            emissive: flameColors[i % flameColors.length],
            emissiveIntensity: 2.0
        });
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.10 + (i % 2) * 0.03, 0.38 + (i % 3) * 0.14, 7), fMat);
        f.position.set(0.30 + i * 0.17, baseY + 0.36, 0.20 * Z_DEPTH_SCALE);
        burnGroup.add(f);
        flames.push(f);
    }
    burnGroup.visible = false;
    body.add(burnGroup);
    parts.burnGroup = burnGroup;
    parts.flames = flames;

    // Ground-hugging compact scorch overlay (never clips borders or hides flames)
    return { w: 0.78, d: 0.42 * Z_DEPTH_SCALE, h: 0.24, cx: 0.56, cz: 0.14 * Z_DEPTH_SCALE, flatScorch: true };
}

const KIND_SPECS = {
    "estate-workshop-row": { wTiles: 4, hTiles: 2, kitId: "european-brick", seed: 3701, build: buildEstateWorkshopRow },
    "brick-works-unit": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 3702, build: buildBrickWorksUnit },
    "nissen-shed": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 3703, build: buildNissenShed },
    "loading-storehouse": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 3704, build: buildLoadingStorehouse },
    "estate-cold-store": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 3705, build: buildEstateColdStore },
    "bottling-plant": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 3706, build: buildBottlingPlant },
    "builders-yard": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 3707, build: buildBuildersYard },
    "coal-merchant": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 3708, build: buildCoalMerchant },
    "lorry-garage": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 3709, build: buildLorryGarage },
    "estate-gate": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 3710, build: buildEstateGate },
    "estate-weighbridge": { wTiles: 2, hTiles: 1, kitId: "plain-concrete", seed: 3711, build: buildEstateWeighbridge },
    "estate-boiler-house": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 3712, build: buildEstateBoilerHouse },
    "estate-water-tower": { wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 3713, build: buildEstateWaterTower },
    "estate-substation": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3714, build: buildEstateSubstation },
    "estate-canteen": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 3715, build: buildEstateCanteen },
    "first-aid-hut": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 3716, build: buildFirstAidHut },
    "bicycle-shed": { wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 3717, build: buildBicycleShed },
    "estate-siding": { wTiles: 3, hTiles: 1, kitId: "plain-concrete", seed: 3718, build: buildEstateSiding }
};

export function buildIndustrialEstateBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV37 industrial estate kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["european-brick"];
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
            new THREE.CylinderGeometry(0.36, 0.42, 0.02, 10),
            new THREE.MeshStandardMaterial({ color: "#1B1816", roughness: 1.0, metalness: 0.02 })
        );
        sm.position.set(cx, 0.11, cz);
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
