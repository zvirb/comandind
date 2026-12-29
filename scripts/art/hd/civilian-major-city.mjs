/**
 * Shared Three.js HD PBR models for CV23 1950s major city buildings (16 sprites):
 * homes (courtyard block, tenement, 10-floor apartment tower, grand residence,
 * student hostel), government (parliament, ministry, embassy with plain neutral
 * flag mast, national archive, statue square with triumphal arch), university
 * campus parts (lecture hall, story-start laboratory, library, dormitory), and
 * faith (cathedral and grand mosque, equal 3x3 scale and architectural care).
 *
 * Strictly 1947–1956 realistic architecture, zero team colour (`team: false`),
 * invented generic names only, all four sides modelled via `addRearAndSideDetails`.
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
    addTownHallFlag,
    addWashingLine,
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

    // Triangular classical pediment
    const shape = new THREE.Shape();
    shape.moveTo(-(width + 0.16) * 0.5, 0);
    shape.lineTo((width + 0.16) * 0.5, 0);
    shape.lineTo(0, 0.28);
    shape.closePath();
    const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: false }), mat);
    ped.position.set(x, baseY + height + 0.12, z + 0.01);
    body.add(ped);
}

/* -------------------------------------------------------------------------- */
/* Homes (5)                                                                  */
/* -------------------------------------------------------------------------- */

function buildCourtyardBlock(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "plaster", "#D5CCB8", { seed, repeatX: 3, repeatY: 3 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#A99E88", roughness: 0.86 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#585E64", roughness: 0.82 });
    const treeMat = new THREE.MeshStandardMaterial({ color: "#4D6938", roughness: 0.96 });
    const outerW = 2.66, outerD = 2.52 * Z_DEPTH_SCALE, thick = 0.58, h = 2.02;

    // Paved central courtyard + 2 small courtyard trees
    const courtFloor = new THREE.Mesh(
        new THREE.BoxGeometry(outerW - thick * 2, 0.04, outerD - thick * 2 * Z_DEPTH_SCALE),
        new THREE.MeshStandardMaterial({ color: "#A8A092", roughness: 0.94 })
    );
    courtFloor.position.set(0, baseY + 0.02, 0);
    body.add(courtFloor);
    for (const [tx, tz] of [[-0.36, -0.20], [0.36, 0.20]]) {
        const tree = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), treeMat);
        tree.position.set(tx, baseY + 0.34, tz * Z_DEPTH_SCALE);
        body.add(tree);
    }

    // 4 perimeter wings (6 compact storeys)
    const wingThickD = thick * Z_DEPTH_SCALE;
    const wings = [
        [0, -outerD * 0.5 + wingThickD * 0.5, outerW, wingThickD],
        [0, outerD * 0.5 - wingThickD * 0.5, outerW, wingThickD],
        [-outerW * 0.5 + thick * 0.5, 0, thick, outerD - wingThickD * 2],
        [outerW * 0.5 - thick * 0.5, 0, thick, outerD - wingThickD * 2]
    ];
    for (const [wx, wz, ww, wd] of wings) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, h, wd), stoneMat);
        mesh.position.set(wx, baseY + h * 0.5, wz);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.06, 0.12, wd + 0.06), roofMat);
        cap.position.set(wx, baseY + h + 0.06, wz);
        body.add(mesh, cap);
    }
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.10, 0.06, outerD + 0.10), trimMat);
    cornice.position.set(0, baseY + h - 0.08, 0);
    body.add(cornice);

    // 6 compact rows of front windows & central arched entry
    const fz = outerD * 0.5;
    for (let fl = 0; fl < 6; fl++) {
        const wy = baseY + 0.26 + fl * 0.30;
        for (const wx of [-0.96, -0.50, 0, 0.50, 0.96]) {
            if (fl === 0 && wx === 0) continue;
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.19, height: 0.19, kit, withShutters: false });
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: fz + 0.01, width: 0.34, height: 0.34, kit, doubleDoor: true, withLamp: true });
    addChimney(THREE, body, parts, { x: -0.96, y: baseY + h + 0.06, z: -outerD * 0.40, height: 0.30, kit });
    addChimney(THREE, body, parts, { x: 0.96, y: baseY + h + 0.06, z: -outerD * 0.40, height: 0.30, kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w: outerW, d: outerD, h, kit, sideWindows: 3 });
    return { w: outerW, d: outerD, h, cx: 0, cz: 0 };
}

function buildTenement(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8A5342", { seed, repeatX: 2, repeatY: 3 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C8BBA6", roughness: 0.85 });
    const w = 1.56, d = 1.18 * Z_DEPTH_SCALE, h = 1.68, cz = -0.04 * Z_DEPTH_SCALE;

    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    block.position.set(0, baseY + h * 0.5, cz);
    body.add(block);
    for (const fy of [0.46, 0.88, 1.30]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.045, d + 0.06), trimMat);
        band.position.set(0, baseY + fy, cz);
        body.add(band);
    }

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 4 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.48, y: roof.topY - 0.08, z: cz - 0.18, height: 0.30, kit });
    addWashingLine(THREE, body, parts, { x: 0.14, y: roof.topY - 0.04, z: cz + 0.12, span: 0.64 });

    const fz = cz + d * 0.5;
    for (let fl = 0; fl < 4; fl++) {
        const wy = baseY + 0.24 + fl * 0.39;
        for (const wx of [-0.48, 0, 0.48]) {
            if (fl === 0 && wx === 0) continue;
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.21, height: 0.22, kit, withShutters: true });
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: fz + 0.01, width: 0.24, height: 0.34, kit, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildApartmentTower(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#B8B5AA", { seed, repeatX: 2, repeatY: 5 });
    const balcMat = new THREE.MeshStandardMaterial({ color: "#9C9A92", roughness: 0.86 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#3A4046", roughness: 0.55, metalness: 0.58 });
    const w = 1.48, d = 1.12 * Z_DEPTH_SCALE, h = 3.56, cz = -0.06 * Z_DEPTH_SCALE;

    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
    tower.position.set(0, baseY + h * 0.5, cz);
    body.add(tower);

    // Rooftop parapet & lift-motor penthouse
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 7 });
    roof.group.position.set(0, baseY + h, cz);
    const lift = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.44 * Z_DEPTH_SCALE), concMat);
    lift.position.set(0, roof.topY + 0.17, cz - 0.10 * Z_DEPTH_SCALE);
    body.add(lift);
    addWaterTank(THREE, body, { x: 0.42, y: roof.topY, z: cz - 0.14 * Z_DEPTH_SCALE, kit: CIVILIAN_KITS["plain-concrete"] });

    // 10 compact residential floors with concrete balcony strips
    const fz = cz + d * 0.5;
    for (let fl = 0; fl < 10; fl++) {
        const wy = baseY + 0.24 + fl * 0.33;
        if (fl > 0) {
            const slab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.035, 0.16), balcMat);
            slab.position.set(0, wy - 0.12, fz + 0.08);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.06, 0.025), railMat);
            rail.position.set(0, wy - 0.06, fz + 0.15);
            body.add(slab, rail);
        }
        for (const wx of [-0.46, 0, 0.46]) {
            if (fl === 0 && wx === 0) continue;
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.20, height: 0.18, kit, withShutters: false });
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: fz + 0.01, width: 0.28, height: 0.34, kit, doubleDoor: true, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildGrandResidence(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DDD3BF", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C8BDA8", roughness: 0.84 });
    const wallMat = createWallMaterial(THREE, "stone", "#C4B69D", { seed: seed + 3, repeatX: 3, repeatY: 1 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: "#68824B", roughness: 0.96 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#2D3338", roughness: 0.55, metalness: 0.62 });

    // Walled forecourt lawn
    const fw = 2.66, fd = 1.66 * Z_DEPTH_SCALE;
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.16, 0.025, fd - 0.16), lawnMat);
    lawn.position.set(0, baseY + 0.012, 0);
    body.add(lawn);
    for (const fx of [-0.88, 0.88]) {
        const frontW = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.26, 0.08), wallMat);
        frontW.position.set(fx, baseY + 0.13, fd * 0.5);
        body.add(frontW);
    }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.30, 0.03), ironMat);
    gate.position.set(0, baseY + 0.15, fd * 0.5);
    body.add(gate);

    // Main residence
    const w = 2.18, d = 0.98 * Z_DEPTH_SCALE, h = 1.24, cz = -0.22 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit: { ...CIVILIAN_KITS["european-brick"], roofColor: "#505860" }, seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.78, y: roof.topY - 0.08, z: cz - 0.16, height: 0.32, kit });
    addChimney(THREE, body, parts, { x: 0.78, y: roof.topY - 0.08, z: cz - 0.16, height: 0.32, kit });

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.04, width: 0.96, steps: 2, color: "#C8BDA8" });
    addPortico(THREE, body, { x: 0, baseY, z: fz, width: 0.92, height: 0.82, cols: 4, mat: trimMat });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.76, 0.76]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.36, z: fz + 0.01, width: 0.24, height: 0.28, kit, withShutters: true });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.88, z: fz + 0.01, width: 0.24, height: 0.28, kit, withShutters: true });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildStudentHostel(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#945E48", { seed, repeatX: 2, repeatY: 2 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#3A4046", roughness: 0.58, metalness: 0.55 });
    const w = 1.56, d = 1.12 * Z_DEPTH_SCALE, h = 1.32, cz = -0.10 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 6 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: 0.50, y: roof.topY - 0.08, z: cz - 0.18, height: 0.28, kit });

    const fz = cz + d * 0.5;
    for (let fl = 0; fl < 3; fl++) {
        const wy = baseY + 0.26 + fl * 0.39;
        for (const wx of [-0.46, 0, 0.46]) {
            if (fl === 0 && wx === 0) continue;
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.21, height: 0.22, kit, withShutters: false });
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.26, height: 0.34, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 0.52, z: fz + 0.05, width: 0.88, height: 0.13, text: "HOSTEL", kit });

    // Small bicycle rack in front yard
    for (const bx of [-0.56, -0.40, 0.40, 0.56]) {
        const hoop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.18), railMat);
        hoop.position.set(bx, baseY + 0.07, fz + 0.26);
        body.add(hoop);
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Government (5)                                                             */
/* -------------------------------------------------------------------------- */

function buildParliament(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DDD4C0", { seed, repeatX: 4, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C8BDA7", roughness: 0.82 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#5F7C74", roughness: 0.52, metalness: 0.36 });
    const w = 3.52, d = 1.88 * Z_DEPTH_SCALE, h = 1.34, cz = -0.10 * Z_DEPTH_SCALE;

    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.20, d + 0.16), trimMat);
    basePlinth.position.set(0, baseY + 0.10, cz);
    body.add(basePlinth);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + 0.18 + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + 0.18 + h, kit: CIVILIAN_KITS["coastal-stone"], seed: seed + 9 });
    roof.group.position.set(0, baseY + 0.18 + h, cz);

    // Grand central drum, ribbed dome & finial (top ~2.76 well inside headroomTiles: 3.4)
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.42, 18), trimMat);
    drum.position.set(0, roof.topY + 0.21, cz);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.66, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(0, roof.topY + 0.38, cz);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.24, 10), trimMat);
    lantern.position.set(0, roof.topY + 1.06, cz);
    body.add(drum, dome, lantern);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.08, width: 1.88, steps: 3, color: "#C8BDA7" });
    addPortico(THREE, body, { x: 0, baseY: baseY + 0.18, z: fz, width: 1.62, height: 1.02, cols: 6, mat: trimMat });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.38, z: fz + 0.01, width: 0.44, height: 0.46, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-1.32, -0.96, 0.96, 1.32]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.58, z: fz + 0.01, width: 0.22, height: 0.36, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 1.12, z: fz + 0.01, width: 0.22, height: 0.34, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 1.24, z: fz + 0.31, width: 1.56, height: 0.15, text: "PARLIAMENT", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY + 0.18, z: cz, w, d, h, kit, sideWindows: 3 });
    return { w, d, h, cx: 0, cz };
}

function buildMinistry(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#C9C5B9", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#AEABA0", roughness: 0.85 });
    const w = 2.52, d = 1.18 * Z_DEPTH_SCALE, h = 1.56, cz = -0.06 * Z_DEPTH_SCALE;

    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    block.position.set(0, baseY + h * 0.5, cz);
    body.add(block);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 3 });
    roof.group.position.set(0, baseY + h, cz);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.04, width: 1.16, steps: 2, color: "#AEABA0" });
    addPortico(THREE, body, { x: 0, baseY, z: fz, width: 1.12, height: 1.18, cols: 4, mat: trimMat });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.32, height: 0.40, kit, doubleDoor: true, withLamp: true });
    for (const wy of [baseY + 0.48, baseY + 0.92, baseY + 1.32]) {
        for (const wx of [-0.88, -0.58, 0.58, 0.88]) {
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.19, height: 0.26, kit, withShutters: false });
        }
    }
    addSign(THREE, body, { x: 0, y: baseY + 1.24, z: fz + 0.31, width: 1.06, height: 0.14, text: "MINISTRY", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildEmbassy(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#E0D6C3", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C6BBA4", roughness: 0.84 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: "#68824B", roughness: 0.96 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#2D3338", roughness: 0.55, metalness: 0.6 });

    // Garden wall + wrought gate
    const gw = 2.66, gd = 1.66 * Z_DEPTH_SCALE;
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(gw - 0.16, 0.025, gd - 0.16), lawnMat);
    lawn.position.set(0, baseY + 0.012, 0);
    body.add(lawn);
    for (const fx of [-0.88, 0.88]) {
        const fw = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.08), trimMat);
        fw.position.set(fx, baseY + 0.14, gd * 0.5);
        body.add(fw);
    }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.32, 0.03), ironMat);
    gate.position.set(0, baseY + 0.16, gd * 0.5);
    body.add(gate);

    const w = 2.08, d = 0.96 * Z_DEPTH_SCALE, h = 1.24, cz = -0.22 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["coastal-stone"], seed: seed + 6 });
    roof.group.position.set(0, baseY + h, cz);

    // Plain neutral flag mast (zero team colour)
    addTownHallFlag(THREE, body, parts, { x: 0.92, y: baseY, z: 0.44 * Z_DEPTH_SCALE, color: "#D6DCE2" });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.66, -0.34, 0.34, 0.66]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.36, z: fz + 0.01, width: 0.20, height: 0.25, kit, withShutters: true });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.88, z: fz + 0.01, width: 0.20, height: 0.25, kit, withShutters: true });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.62, z: fz + 0.05, width: 0.96, height: 0.14, text: "EMBASSY", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildNationalArchive(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC8B8", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#B8B09E", roughness: 0.85 });
    const w = 2.48, d = 1.18 * Z_DEPTH_SCALE, h = 1.38, cz = -0.06 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["coastal-stone"], seed: seed + 11 });
    roof.group.position.set(0, baseY + h, cz);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.04, width: 1.08, steps: 3, color: "#B8B09E" });
    for (const px of [-0.98, -0.52, 0.52, 0.98]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.11, h - 0.12, 0.08), trimMat);
        pil.position.set(px, baseY + h * 0.5, fz + 0.03);
        body.add(pil);
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.28, z: fz + 0.01, width: 0.34, height: 0.42, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.74, 0.74]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.74, z: fz + 0.01, width: 0.26, height: 0.62, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 1.12, z: fz + 0.05, width: 1.24, height: 0.15, text: "ARCHIVE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildStatueSquare(THREE, body, parts) {
    const baseY = 0.10;
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#CFC6B2", roughness: 0.88 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: "#4D635B", roughness: 0.45, metalness: 0.68 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: "#4D6938", roughness: 0.95 });

    // Stone triumphal arch at back edge
    const archZ = -0.78 * Z_DEPTH_SCALE;
    for (const sx of [-0.52, 0.52]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.18, 0.42), stoneMat);
        pier.position.set(sx, baseY + 0.59, archZ);
        body.add(pier);
    }
    const attic = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 0.46), stoneMat);
    attic.position.set(0, baseY + 1.38, archZ);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.09, 0.54), stoneMat);
    crown.position.set(0, baseY + 1.62, archZ);
    body.add(attic, crown);

    // Central bronze statue on stepped plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.56), stoneMat);
    plinth.position.set(0, baseY + 0.22, 0.22 * Z_DEPTH_SCALE);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.48, 8), bronzeMat);
    torso.position.set(0, baseY + 0.68, 0.22 * Z_DEPTH_SCALE);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), bronzeMat);
    head.position.set(0, baseY + 0.98, 0.22 * Z_DEPTH_SCALE);
    body.add(plinth, torso, head);

    // Hedge beds & corner lamp posts
    for (const [hx, hz] of [[-0.92, 0.44], [0.92, 0.44], [-0.92, -0.18], [0.92, -0.18]]) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.42), hedgeMat);
        bed.position.set(hx, baseY + 0.06, hz * Z_DEPTH_SCALE);
        body.add(bed);
        addLamp(THREE, body, parts, { x: hx * 1.12, y: baseY + 0.48, z: hz * Z_DEPTH_SCALE, color: "#FFD688", scale: 0.85 });
    }
    return { w: 2.0, d: 1.8 * Z_DEPTH_SCALE, h: 0.6, cx: 0, cz: 0, flatScorch: true };
}

/* -------------------------------------------------------------------------- */
/* University campus parts (4)                                                */
/* -------------------------------------------------------------------------- */

function buildUniLectureHall(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D4CAB4", { seed, repeatX: 3, repeatY: 1 });
    const brickMat = createWallMaterial(THREE, "brick", "#8B5846", { seed: seed + 3, repeatX: 3, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C2B69E", roughness: 0.84 });
    const w = 2.48, d = 1.20 * Z_DEPTH_SCALE, h = 1.24, cz = -0.06 * Z_DEPTH_SCALE;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.56, d), stoneMat);
    lower.position.set(0, baseY + 0.28, cz);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.56, d), brickMat);
    upper.position.set(0, baseY + 0.56 + (h - 0.56) * 0.5, cz);
    body.add(lower, upper);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["coastal-stone"], seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);

    // Rooftop skylight ridge
    const skyMat = new THREE.MeshStandardMaterial({ color: "#FFE8B0", emissive: "#FFD07A", emissiveIntensity: 0.85, roughness: 0.2 });
    const sky = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.42), skyMat);
    sky.position.set(0, roof.topY + 0.09, cz);
    markNightGlow(sky, "#FFD07A");
    body.add(sky);
    parts.nightGlowMeshes.push(sky);
    parts.emissiveMats.push(skyMat);
    parts.baseEmissiveIntensities.push(0.85);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.04, width: 1.02, steps: 2, color: "#C2B69E" });
    addPortico(THREE, body, { x: 0, baseY, z: fz, width: 0.96, height: 0.84, cols: 4, mat: trimMat });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.30, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.82, 0.82]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.78, z: fz + 0.01, width: 0.28, height: 0.38, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.90, z: fz + 0.31, width: 1.04, height: 0.14, text: "LECTURE HALL", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildUniLaboratory(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFCAC0", { seed, repeatX: 2, repeatY: 1 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#4D555C", roughness: 0.84 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#C9ECFF", emissive: "#7AC4EE", emissiveIntensity: 0.95, roughness: 0.2 });
    const w = 1.56, d = 1.18 * Z_DEPTH_SCALE, h = 1.18, cz = -0.06 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    // Sawtooth science skylight roof + fume hoods (panel 1.2 story start!)
    for (let i = 0; i < 2; i++) {
        const bx = -0.38 + i * 0.76;
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, d + 0.04), slateMat);
        slope.rotation.z = 0.32;
        slope.position.set(bx, baseY + h + 0.14, cz);
        const sky = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, d - 0.12), glassMat);
        sky.position.set(bx + 0.32, baseY + h + 0.14, cz);
        markNightGlow(sky, "#7AC4EE");
        body.add(slope, sky);
        parts.nightGlowMeshes.push(sky);
        parts.emissiveMats.push(glassMat);
        parts.baseEmissiveIntensities.push(0.95);
    }
    addRoofVents(THREE, body, { x: -0.44, y: baseY + h + 0.12, z: cz - 0.24, kit: CIVILIAN_KITS["plain-concrete"], count: 2 });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.28, height: 0.36, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.46, 0.46]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.36, z: fz + 0.01, width: 0.24, height: 0.26, kit, glowColor: "#C9ECFF", withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.84, z: fz + 0.01, width: 0.24, height: 0.26, kit, glowColor: "#C9ECFF", withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.62, z: fz + 0.05, width: 1.06, height: 0.14, text: "LABORATORY", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildUniLibrary(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DDD3BF", { seed, repeatX: 3, repeatY: 2 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#648078", roughness: 0.54, metalness: 0.34 });
    const w = 2.48, d = 1.22 * Z_DEPTH_SCALE, h = 1.30, cz = -0.06 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["coastal-stone"], seed: seed + 8 });
    roof.group.position.set(0, baseY + h, cz);

    // Central reading-room clerestory dome
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.24, 14), stoneMat);
    drum.position.set(0, roof.topY + 0.12, cz);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(0, roof.topY + 0.22, cz);
    body.add(drum, dome);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.04, width: 1.04, steps: 2, color: "#C8BDA8" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.26, z: fz + 0.01, width: 0.30, height: 0.40, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.88, -0.52, 0.52, 0.88]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.68, z: fz + 0.01, width: 0.22, height: 0.54, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 1.02, z: fz + 0.05, width: 1.24, height: 0.14, text: "UNI LIBRARY", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildUniDormitory(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8B5240", { seed, repeatX: 2, repeatY: 2 });
    const slateKit = { ...CIVILIAN_KITS["european-brick"], roofColor: "#4E565E" };
    const w = 1.56, d = 1.14 * Z_DEPTH_SCALE, h = 1.32, cz = -0.06 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: slateKit, seed: seed + 4 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.46, y: roof.topY - 0.08, z: cz - 0.16, height: 0.30, kit: slateKit });
    addChimney(THREE, body, parts, { x: 0.46, y: roof.topY - 0.08, z: cz - 0.16, height: 0.30, kit: slateKit });

    const fz = cz + d * 0.5;
    for (let fl = 0; fl < 3; fl++) {
        const wy = baseY + 0.26 + fl * 0.39;
        for (const wx of [-0.46, 0, 0.46]) {
            if (fl === 0 && wx === 0) continue;
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.20, height: 0.22, kit, withShutters: true });
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.26, height: 0.34, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 0.54, z: fz + 0.05, width: 0.90, height: 0.13, text: "UNI HALL", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Faith (2) — equal 3x3 scale, height (3.55), and architectural care         */
/* -------------------------------------------------------------------------- */

function buildCathedral(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC8B6", { seed, repeatX: 3, repeatY: 3 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#4E5860", roughness: 0.72, metalness: 0.2 });
    const roseMat = new THREE.MeshStandardMaterial({ color: "#FFD892", emissive: "#E2A84B", emissiveIntensity: 0.85, roughness: 0.25 });

    // Central nave & transept with proper pitched gable roofs
    const nw = 1.66, nd = 2.18 * Z_DEPTH_SCALE, nh = 1.48;
    const nave = new THREE.Mesh(new THREE.BoxGeometry(nw, nh, nd), stoneMat);
    nave.position.set(0, baseY + nh * 0.5, -0.06 * Z_DEPTH_SCALE);
    body.add(nave);

    const pitchH = 0.52;
    const slopeLen = Math.hypot(nw * 0.5 + 0.08, pitchH);
    const slopeAngle = Math.atan2(pitchH, nw * 0.5 + 0.08);
    for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.08, nd + 0.08), slateMat);
        slope.position.set(side * (nw * 0.25 + 0.02), baseY + nh + pitchH * 0.5, -0.06 * Z_DEPTH_SCALE);
        slope.rotation.z = -side * slopeAngle;
        body.add(slope);
    }
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, nd + 0.12), slateMat);
    ridge.position.set(0, baseY + nh + pitchH, -0.06 * Z_DEPTH_SCALE);
    body.add(ridge);

    const trans = new THREE.Mesh(new THREE.BoxGeometry(2.44, nh * 0.86, 0.72 * Z_DEPTH_SCALE), stoneMat);
    trans.position.set(0, baseY + nh * 0.43, -0.22 * Z_DEPTH_SCALE);
    body.add(trans);
    const tPitchH = 0.36;
    const tDepth = 0.72 * Z_DEPTH_SCALE;
    const tSlopeLen = Math.hypot(tDepth * 0.5 + 0.06, tPitchH);
    const tSlopeAngle = Math.atan2(tPitchH, tDepth * 0.5 + 0.06);
    for (const side of [-1, 1]) {
        const tSlope = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.07, tSlopeLen), slateMat);
        tSlope.position.set(0, baseY + nh * 0.86 + tPitchH * 0.5, -0.22 * Z_DEPTH_SCALE + side * (tDepth * 0.25 + 0.01));
        tSlope.rotation.x = side * tSlopeAngle;
        body.add(tSlope);
    }

    // Slender central crossing spire (flèche)
    const crossSpire = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.96, 8), slateMat);
    crossSpire.position.set(0, baseY + nh + pitchH + 0.44, -0.22 * Z_DEPTH_SCALE);
    body.add(crossSpire);

    // Twin front bell towers + spires (peak ~3.55 inside headroomTiles: 4.4)
    for (const sx of [-0.72, 0.72]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.52, 0.56 * Z_DEPTH_SCALE), stoneMat);
        tower.position.set(sx, baseY + 1.26, 0.78 * Z_DEPTH_SCALE);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.94, 4), slateMat);
        spire.rotation.y = Math.PI / 4;
        spire.position.set(sx, baseY + 2.52 + 0.47, 0.78 * Z_DEPTH_SCALE);
        body.add(tower, spire);
        // Tall lancet belfry windows on front face
        addWindow(THREE, body, parts, { x: sx, y: baseY + 2.02, z: 1.06 * Z_DEPTH_SCALE + 0.01, width: 0.16, height: 0.42, kit, glowColor: "#FFD892", withShutters: false });
    }

    // Illuminated rose window in stone surround & main portal
    const fz = 1.06 * Z_DEPTH_SCALE;
    const roseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 16), new THREE.MeshStandardMaterial({ color: "#8B8476", roughness: 0.88 }));
    roseRing.rotation.x = Math.PI / 2;
    roseRing.position.set(0, baseY + 1.18, fz - 0.06);
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 16), roseMat);
    rose.rotation.x = Math.PI / 2;
    rose.position.set(0, baseY + 1.18, fz - 0.05);
    markNightGlow(rose, "#E2A84B");
    body.add(roseRing, rose);
    parts.nightGlowMeshes.push(rose);
    parts.emissiveMats.push(roseMat);
    parts.baseEmissiveIntensities.push(0.85);

    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.02, width: 0.96, steps: 2, color: "#B8B09E" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.32, z: fz - 0.02, width: 0.40, height: 0.54, kit, doubleDoor: true, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -0.06 * Z_DEPTH_SCALE, w: nw, d: nd, h: nh, kit, sideWindows: 3 });
    return { w: nw, d: nd, h: nh, cx: 0, cz: -0.06 * Z_DEPTH_SCALE };
}

function buildGrandMosque(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DED4BC", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C6B89A", roughness: 0.84 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#58827D", roughness: 0.48, metalness: 0.3 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#4D829E", roughness: 0.18, metalness: 0.25 });

    // Prayer hall (same 3x3 scale & mass as cathedral)
    const hw = 2.46, hd = 1.48 * Z_DEPTH_SCALE, hh = 1.38, hz = -0.34 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), stoneMat);
    hall.position.set(0, baseY + hh * 0.5, hz);
    body.add(hall);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.08, 0.12, hd + 0.08), trimMat);
    parapet.position.set(0, baseY + hh + 0.06, hz);
    body.add(parapet);

    // Grand central ribbed dome + flanking half-domes
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.28, 18), trimMat);
    drum.position.set(0, baseY + hh + 0.18, hz);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.66, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(0, baseY + hh + 0.30, hz);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.30, 8), new THREE.MeshStandardMaterial({ color: "#C8A85C", metalness: 0.65, roughness: 0.35 }));
    finial.position.set(0, baseY + hh + 1.10, hz);
    body.add(drum, dome, finial);

    for (const sx of [-0.78, 0.78]) {
        const sub = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
        sub.position.set(sx, baseY + hh + 0.10, hz);
        body.add(sub);
    }

    // Twin slender minarets with balconies & conical caps (peak ~3.55 matching cathedral spires!)
    for (const mx of [-1.06, 1.06]) {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 2.74, 12), stoneMat);
        shaft.position.set(mx, baseY + 1.37, 0.78 * Z_DEPTH_SCALE);
        const balc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.12, 12), trimMat);
        balc.position.set(mx, baseY + 2.24, 0.78 * Z_DEPTH_SCALE);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.74, 12), domeMat);
        cap.position.set(mx, baseY + 2.74 + 0.37, 0.78 * Z_DEPTH_SCALE);
        body.add(shaft, balc, cap);
    }

    // Front courtyard & ablution fountain
    const courtZ = 0.76 * Z_DEPTH_SCALE;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.20, 12), trimMat);
    basin.position.set(0, baseY + 0.10, courtZ);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12), waterMat);
    pool.position.set(0, baseY + 0.20, courtZ);
    body.add(basin, pool);

    const fz = hz + hd * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.32, z: fz + 0.01, width: 0.44, height: 0.52, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.74, 0.74]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.66, z: fz + 0.01, width: 0.26, height: 0.42, kit, glowColor: "#FFE2A6", withShutters: false });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: hz, w: hw, d: hd, h: hh, kit, sideWindows: 3 });
    return { w: hw, d: hd, h: hh, cx: 0, cz: hz };
}

const KIND_SPECS = {
    "courtyard-block": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 2301, build: buildCourtyardBlock },
    "tenement": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 2302, build: buildTenement },
    "apartment-tower": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 2303, build: buildApartmentTower },
    "grand-residence": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 2304, build: buildGrandResidence },
    "student-hostel": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 2305, build: buildStudentHostel },
    "parliament": { wTiles: 4, hTiles: 3, kitId: "coastal-stone", seed: 2306, build: buildParliament },
    "ministry": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2307, build: buildMinistry },
    "embassy": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 2308, build: buildEmbassy },
    "national-archive": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 2309, build: buildNationalArchive },
    "statue-square": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 2310, build: buildStatueSquare },
    "uni-lecture-hall": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 2311, build: buildUniLectureHall },
    "uni-laboratory": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 2312, build: buildUniLaboratory },
    "uni-library": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 2313, build: buildUniLibrary },
    "uni-dormitory": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 2314, build: buildUniDormitory },
    "cathedral": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 2315, build: buildCathedral },
    "grand-mosque": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 2316, build: buildGrandMosque }
};

export function buildMajorCityBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV23 major city kind: ${kind}`);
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
