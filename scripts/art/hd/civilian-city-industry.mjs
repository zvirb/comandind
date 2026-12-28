/**
 * Shared Three.js HD PBR models for CV16 1950s city working edge:
 * waste works (5x5 compound w/ incinerator, sorting shed, weighbridge, tip w/ gulls
 * & rubbish lorries), scrapyard (claw crane & stacked cars), saw-tooth factory hall,
 * town dairy, sawmill, building site (scaffold & crane), and waterworks (round basins).
 *
 * Older and smaller than military faction industry so players never mistake them
 * for targets. Zero team colour, no real brands, no red cross/crescent.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addChimney,
    addDoor,
    addLamp,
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
        flagPivot: null
    };
}

function addDrainpipe(THREE, parent, { x, y0, z, height }) {
    const mat = new THREE.MeshStandardMaterial({ color: "#3A3F44", roughness: 0.52, metalness: 0.72 });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, height, 6), mat);
    pipe.position.set(x, y0 + height * 0.5, z);
    parent.add(pipe);
}

/**
 * Adds a back service door, side windows, and corner drainpipes so every walled
 * building is modelled on all four sides and ready to turn to its street (CV34).
 */
function addRearAndSideDetails(THREE, body, parts, { x, y0 = 0.10, z, w, d, h, kit, sideWindows = 1, backDoor = true }) {
    const halfW = w * 0.5;
    const halfD = d * 0.5;
    // Back service door (-Z face)
    if (backDoor) {
        const backDoorGrp = new THREE.Group();
        backDoorGrp.rotation.y = Math.PI;
        backDoorGrp.position.set(x, 0, z - halfD - 0.01);
        body.add(backDoorGrp);
        addDoor(THREE, backDoorGrp, parts, {
            x: 0, y: y0 + Math.min(0.22, h * 0.25), z: 0,
            width: Math.min(0.28, w * 0.22), height: Math.min(0.38, h * 0.48),
            kit, withLamp: false
        });
    }
    // Side windows (±X faces)
    const count = Math.max(1, sideWindows);
    for (const side of [-1, 1]) {
        for (let i = 0; i < count; i++) {
            const frac = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.62;
            const winGrp = new THREE.Group();
            winGrp.rotation.y = side * (Math.PI / 2);
            winGrp.position.set(x + side * (halfW + 0.01), 0, z + frac * d);
            body.add(winGrp);
            addWindow(THREE, winGrp, parts, {
                x: 0, y: y0 + Math.min(0.46, h * 0.52), z: 0,
                width: Math.min(0.28, d * 0.30 / Math.max(1, count * 0.7)),
                height: Math.min(0.26, h * 0.34),
                kit, withShutters: false
            });
        }
        // Corner drainpipes along back and front edges
        addDrainpipe(THREE, body, { x: x + side * (halfW - 0.02), y0, z: z - halfD - 0.02, height: h });
        addDrainpipe(THREE, body, { x: x + side * (halfW - 0.02), y0, z: z + halfD + 0.02, height: h });
    }
}

function addRubbishLorry(THREE, parent, { x, y = 0.10, z, rotY = 0 }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);

    const cabMat = new THREE.MeshStandardMaterial({ color: "#526358", roughness: 0.56, metalness: 0.22 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: "#686E66", roughness: 0.68, metalness: 0.3 });
    const tyreMat = new THREE.MeshStandardMaterial({ color: "#222426", roughness: 0.92 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), cabMat);
    cab.position.set(0.30, 0.19, 0);
    g.add(cab);
    const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.30), bodyMat);
    hopper.position.set(-0.16, 0.21, 0);
    g.add(hopper);
    for (const wx of [-0.30, 0.28]) {
        for (const wz of [-0.15, 0.15]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), tyreMat);
            w.rotation.x = Math.PI / 2;
            w.position.set(wx, 0.06, wz);
            g.add(w);
        }
    }
}

function buildWasteWorks(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#7E4F40", { seed, repeatX: 3, repeatY: 2 });
    const shedMat = createWallMaterial(THREE, "concrete", "#828480", { seed: seed + 5, repeatX: 2, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4D5459", roughness: 0.56, metalness: 0.6 });
    const tipMat = new THREE.MeshStandardMaterial({ color: "#6E6556", roughness: 0.98 });
    const gullMat = new THREE.MeshStandardMaterial({ color: "#F2F0EC", roughness: 0.7 });

    // Brick incinerator hall on back-left with tall brick smokestack & animated smoke
    const incW = 1.62, incD = 1.06 * Z_DEPTH_SCALE, incH = 1.18;
    const incX = -1.24, incZ = -1.04 * Z_DEPTH_SCALE;
    const inc = new THREE.Mesh(new THREE.BoxGeometry(incW, incH, incD), brickMat);
    inc.position.set(incX, baseY + incH * 0.5, incZ);
    body.add(inc);
    const incRoof = addRoof(THREE, body, { width: incW + 0.08, depth: incD + 0.08, baseY: baseY + incH, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 7 });
    incRoof.group.position.set(incX, baseY + incH, incZ);
    addSign(THREE, body, { x: incX, y: baseY + 0.86, z: incZ + incD * 0.5 + 0.05, width: 1.06, height: 0.16, text: "WASTE WORKS", kit });
    addDoor(THREE, body, parts, { x: incX, y: baseY + 0.24, z: incZ + incD * 0.5 + 0.01, width: 0.42, height: 0.44, kit, doubleDoor: true, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: incX, y0: baseY, z: incZ, w: incW, d: incD, h: incH, kit, sideWindows: 2 });
    // Tall incinerator brick stack
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.85, 10), brickMat);
    stack.position.set(incX + 0.98, baseY + 0.925, incZ - 0.18);
    body.add(stack);
    addChimney(THREE, body, parts, { x: incX + 0.98, y: baseY + 1.62, z: incZ - 0.18, height: 0.34, kit });

    // Corrugated sorting shed on back-right
    const sW = 1.48, sD = 0.86 * Z_DEPTH_SCALE, sH = 0.78;
    const sX = 1.24, sZ = -0.96 * Z_DEPTH_SCALE;
    const sortShed = new THREE.Mesh(new THREE.BoxGeometry(sW, sH, sD), shedMat);
    sortShed.position.set(sX, baseY + sH * 0.5, sZ);
    body.add(sortShed);
    const sRoof = new THREE.Mesh(new THREE.BoxGeometry(sW + 0.10, 0.07, sD + 0.12), steelMat);
    sRoof.position.set(sX, baseY + sH + 0.04, sZ);
    body.add(sRoof);
    addRearAndSideDetails(THREE, body, parts, { x: sX, y0: baseY, z: sZ, w: sW, d: sD, h: sH, kit, sideWindows: 1 });

    // Refuse tip mound on front-left with tiny white perched gulls
    const tipX = -1.10, tipZ = 0.96 * Z_DEPTH_SCALE;
    const mound = new THREE.Mesh(new THREE.ConeGeometry(1.10, 0.54, 9), tipMat);
    mound.scale.set(1.15, 1.0, 0.95);
    mound.position.set(tipX, baseY + 0.25, tipZ);
    body.add(mound);
    for (const [gx, gy, gz] of [[-0.25, 0.52, 0.08], [0.18, 0.48, -0.14], [0.02, 0.58, 0.10]]) {
        const gull = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), gullMat);
        gull.position.set(tipX + gx, baseY + gy, tipZ + gz);
        body.add(gull);
    }

    // Flat steel weighbridge near front gate
    const wb = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 0.56 * Z_DEPTH_SCALE), steelMat);
    wb.position.set(1.10, baseY + 0.025, 1.26 * Z_DEPTH_SCALE);
    body.add(wb);

    // Two parked 1950s rubbish lorries in the yard
    addRubbishLorry(THREE, body, { x: 0.72, y: baseY, z: 0.26 * Z_DEPTH_SCALE, rotY: 0.12 });
    addRubbishLorry(THREE, body, { x: 1.56, y: baseY, z: 0.48 * Z_DEPTH_SCALE, rotY: -Math.PI * 0.42 });

    // Low perimeter fence posts
    const fenceMat = new THREE.MeshStandardMaterial({ color: "#484C4E", roughness: 0.8 });
    for (const sz of [-2.28, 2.28]) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.20, 0.04), fenceMat);
        f.position.set(0, baseY + 0.10, sz * Z_DEPTH_SCALE);
        body.add(f);
    }

    return { w: incW, d: incD, h: incH, cx: incX, cz: incZ };
}

function buildScrapyard(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const shedMat = createWallMaterial(THREE, "concrete", "#787A76", { seed, repeatX: 1, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#585E62", roughness: 0.58, metalness: 0.65 });
    const rustMat = new THREE.MeshStandardMaterial({ color: "#7C4E3A", roughness: 0.78, metalness: 0.45 });

    // Small corrugated office shed on back-left
    const sW = 0.96, sD = 0.68 * Z_DEPTH_SCALE, sH = 0.72, sX = -0.82, sZ = -0.78 * Z_DEPTH_SCALE;
    const shed = new THREE.Mesh(new THREE.BoxGeometry(sW, sH, sD), shedMat);
    shed.position.set(sX, baseY + sH * 0.5, sZ);
    body.add(shed);
    addDoor(THREE, body, parts, { x: sX - 0.18, y: baseY + 0.20, z: sZ + sD * 0.5 + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addSign(THREE, body, { x: sX, y: baseY + 0.58, z: sZ + sD * 0.5 + 0.04, width: 0.88, height: 0.14, text: "SCRAPYARD", kit });
    addRearAndSideDetails(THREE, body, parts, { x: sX, y0: baseY, z: sZ, w: sW, d: sD, h: sH, kit, sideWindows: 1 });

    // Tall riveted steel jib crane with hanging claw grab
    const cX = 0.66, cZ = -0.44 * Z_DEPTH_SCALE;
    const cBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.46), rustMat);
    cBase.position.set(cX, baseY + 0.13, cZ);
    body.add(cBase);
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.32, 0.20), steelMat);
    mast.position.set(cX, baseY + 0.92, cZ);
    body.add(mast);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.10, 0.10), rustMat);
    jib.rotation.z = 0.42;
    jib.position.set(cX - 0.46, baseY + 1.62, cZ + 0.14);
    body.add(jib);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.66, 5), steelMat);
    cable.position.set(cX - 0.94, baseY + 1.48, cZ + 0.14);
    body.add(cable);
    const claw = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), rustMat);
    claw.position.set(cX - 0.94, baseY + 1.12, cZ + 0.14);
    body.add(claw);

    // Stacks of crushed/aged 1950s cars
    const wreckColors = ["#6E4A42", "#4A5C66", "#78725A", "#5A4E5E"];
    for (let pile = 0; pile < 2; pile++) {
        for (let lvl = 0; lvl < 2; lvl++) {
            const car = new THREE.Mesh(
                new THREE.BoxGeometry(0.56, 0.16, 0.28),
                new THREE.MeshStandardMaterial({ color: wreckColors[pile * 2 + lvl], roughness: 0.85, metalness: 0.3 })
            );
            car.position.set(-0.78 + pile * 1.42, baseY + 0.08 + lvl * 0.16, 0.56 * Z_DEPTH_SCALE);
            car.rotation.y = pile === 0 ? 0.14 : -0.18 + lvl * 0.22;
            body.add(car);
        }
    }

    return { w: sW, d: sD, h: sH, cx: sX, cz: sZ };
}

function buildFactoryHall(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8A4F40", { seed, repeatX: 4, repeatY: 1 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#FFE8B0", emissive: "#FFB84D", emissiveIntensity: 0.95, roughness: 0.2 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#4D5154", roughness: 0.86 });

    const w = 3.24, d = 1.98 * Z_DEPTH_SCALE, h = 0.96, cz = -0.10 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);

    // Classic 1950s saw-tooth north-light skylight roof (4 bays)
    for (let i = 0; i < 4; i++) {
        const bx = -1.20 + i * 0.80;
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, d + 0.04), slateMat);
        slope.rotation.z = 0.38;
        slope.position.set(bx, baseY + h + 0.18, cz);
        body.add(slope);
        const northLight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, d - 0.08), glassMat);
        northLight.position.set(bx + 0.34, baseY + h + 0.18, cz);
        markNightGlow(northLight, "#FFD280");
        body.add(northLight);
        parts.nightGlowMeshes.push(northLight);
        parts.emissiveMats.push(glassMat);
        parts.baseEmissiveIntensities.push(0.95);
    }

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.96, y: baseY + 0.26, z: fz + 0.01, width: 0.44, height: 0.48, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.24, 0.36, 0.96]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.46, z: fz + 0.01, width: 0.36, height: 0.34, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.82, z: fz + 0.06, width: 1.38, height: 0.16, text: "TEXTILE MILL", kit });
    addChimney(THREE, body, parts, { x: 1.34, y: baseY + h + 0.10, z: cz - 0.48, height: 0.72, kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 3 });

    return { w, d, h, cx: 0, cz };
}

function buildDairy(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "plaster", "#E8E2D4", { seed, repeatX: 2, repeatY: 1 });
    const churnMat = new THREE.MeshStandardMaterial({ color: "#C8CFD4", roughness: 0.28, metalness: 0.78 });

    const w = 1.56, d = 1.22 * Z_DEPTH_SCALE, h = 0.92, cz = -0.10 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.34, y: baseY + 0.22, z: fz + 0.01, width: 0.26, height: 0.34, kit, doubleDoor: true, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.34, y: baseY + 0.36, z: fz + 0.01, width: 0.32, height: 0.28, kit, withShutters: false });
    addSign(THREE, body, { x: 0, y: baseY + 0.72, z: fz + 0.06, width: 1.04, height: 0.15, text: "TOWN DAIRY", kit });

    // Shiny aluminium milk churns stacked on front loading apron
    for (let i = 0; i < 4; i++) {
        const churn = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.16, 8), churnMat);
        churn.position.set(-0.22 + i * 0.14, baseY + 0.08, fz + 0.20);
        body.add(churn);
    }

    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: seed + 9 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: 0.48, y: roof.topY - 0.10, z: cz - 0.18, height: 0.28, kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });

    return { w, d, h, cx: 0, cz };
}

function buildSawmill(THREE, body, parts, kit) {
    const baseY = 0.10;
    const timberMat = new THREE.MeshStandardMaterial({ color: "#6E5035", roughness: 0.92 });
    const plankMat = new THREE.MeshStandardMaterial({ color: "#C29C6A", roughness: 0.88 });
    const dustMat = new THREE.MeshStandardMaterial({ color: "#D4B67E", roughness: 0.98 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#62676A", roughness: 0.62, metalness: 0.35 });

    // Open timber-framed saw shed on back-left
    const sW = 1.62, sD = 1.02 * Z_DEPTH_SCALE, sH = 0.84, sX = -0.52, sZ = -0.22 * Z_DEPTH_SCALE;
    for (const sx of [-0.74, 0, 0.74]) {
        for (const sz of [-0.46, 0.46]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, sH, 0.08), timberMat);
            p.position.set(sX + sx, baseY + sH * 0.5, sZ + sz * Z_DEPTH_SCALE);
            body.add(p);
        }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(sW + 0.16, 0.07, sD + 0.16), roofMat);
    roof.position.set(sX, baseY + sH + 0.04, sZ);
    body.add(roof);
    addSign(THREE, body, { x: sX, y: baseY + sH + 0.04, z: sZ + sD * 0.5 + 0.09, width: 0.96, height: 0.14, text: "SAWMILL", kit });
    addLamp(THREE, body, parts, { x: sX, y: baseY + sH - 0.06, z: sZ + 0.36 * Z_DEPTH_SCALE, color: "#FFD280" });

    // Stacked cut timber logs (front-left) & sawn plank stacks (right)
    for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 3 - row; i++) {
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.82, 7), timberMat);
            log.rotation.z = Math.PI / 2;
            log.position.set(-0.62, baseY + 0.07 + row * 0.11, 0.54 * Z_DEPTH_SCALE + (i + row * 0.5) * 0.15);
            body.add(log);
        }
    }
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.32, 0.52 * Z_DEPTH_SCALE), plankMat);
    stack.position.set(0.88, baseY + 0.16, 0.24 * Z_DEPTH_SCALE);
    body.add(stack);

    // Sawdust heap
    const dust = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.26, 8), dustMat);
    dust.position.set(0.84, baseY + 0.13, -0.46 * Z_DEPTH_SCALE);
    body.add(dust);

    return { w: sW, d: sD, h: sH, cx: sX, cz: sZ };
}

function buildBuildingSite(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#945746", { seed, repeatX: 2, repeatY: 2 });
    const scafMat = new THREE.MeshStandardMaterial({ color: "#687076", roughness: 0.48, metalness: 0.72 });
    const plankMat = new THREE.MeshStandardMaterial({ color: "#BA9462", roughness: 0.90 });
    const craneMat = new THREE.MeshStandardMaterial({ color: "#C99A32", roughness: 0.52, metalness: 0.4 });
    const sandMat = new THREE.MeshStandardMaterial({ color: "#CCB68C", roughness: 0.98 });

    // Half-built 2-storey brick shell
    const w = 1.56, d = 1.24 * Z_DEPTH_SCALE, h = 1.12, cx = -0.32, cz = -0.22 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(cx, baseY + h * 0.5, cz);
    body.add(shell);

    // Tubular steel scaffolding + wooden plank walkways around front
    const fz = cz + d * 0.5;
    for (const px of [-0.72, -0.24, 0.24, 0.72]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.38, 5), scafMat);
        pole.position.set(cx + px, baseY + 0.69, fz + 0.14);
        body.add(pole);
    }
    for (const py of [0.56, 1.12]) {
        const walk = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.04, 0.16), plankMat);
        walk.position.set(cx, baseY + py, fz + 0.14);
        body.add(walk);
    }

    // Tall yellow lattice tower crane on right edge (well inside headroom 3.0)
    const tx = 0.96, tz = -0.10 * Z_DEPTH_SCALE;
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.38, 0.18), craneMat);
    mast.position.set(tx, baseY + 1.19, tz);
    body.add(mast);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.11, 0.11), craneMat);
    jib.position.set(tx - 0.56, baseY + 2.36, tz);
    body.add(jib);
    addLamp(THREE, body, parts, { x: tx, y: baseY + 2.48, z: tz, color: "#FF6644", scale: 1.05 });

    // Sand pile & brick pallet in front yard
    const sand = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 8), sandMat);
    sand.position.set(-0.68, baseY + 0.12, 0.78 * Z_DEPTH_SCALE);
    body.add(sand);
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.30), brickMat);
    pallet.position.set(0.18, baseY + 0.09, 0.76 * Z_DEPTH_SCALE);
    body.add(pallet);
    addRearAndSideDetails(THREE, body, parts, { x: cx, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });

    return { w, d, h, cx, cz };
}

function buildWaterworks(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8F5646", { seed, repeatX: 2, repeatY: 1 });
    const concMat = new THREE.MeshStandardMaterial({ color: "#A9A8A0", roughness: 0.88 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2D7A8E", roughness: 0.16, metalness: 0.18 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#3A3F44", roughness: 0.55, metalness: 0.65 });

    // Small brick pump house on the left
    const pW = 0.96, pD = 1.24 * Z_DEPTH_SCALE, pH = 0.92, pX = -0.88, pZ = -0.06 * Z_DEPTH_SCALE;
    const house = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, pD), brickMat);
    house.position.set(pX, baseY + pH * 0.5, pZ);
    body.add(house);
    const roof = addRoof(THREE, body, { width: pW + 0.06, depth: pD + 0.06, baseY: baseY + pH, kit, seed: seed + 13 });
    roof.group.position.set(pX, baseY + pH, pZ);
    addDoor(THREE, body, parts, { x: pX, y: baseY + 0.22, z: pZ + pD * 0.5 + 0.01, width: 0.22, height: 0.32, kit, withLamp: true });
    addSign(THREE, body, { x: pX, y: baseY + 0.68, z: pZ + pD * 0.5 + 0.05, width: 0.88, height: 0.14, text: "WATERWORKS", kit });
    addRearAndSideDetails(THREE, body, parts, { x: pX, y0: baseY, z: pZ, w: pW, d: pD, h: pH, kit, sideWindows: 2 });

    // Two round concrete settling basins filled with calm blue-teal water + walkways
    for (const bx of [0.22, 1.06]) {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.22, 18), concMat);
        rim.position.set(bx, baseY + 0.11, 0);
        body.add(rim);
        const water = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 18), waterMat);
        water.position.set(bx, baseY + 0.21, 0);
        body.add(water);
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.04, 0.09), ironMat);
        bridge.position.set(bx, baseY + 0.25, 0);
        body.add(bridge);
    }

    return { w: pW, d: pD, h: pH, cx: pX, cz: pZ };
}

const KIND_SPECS = {
    "waste-works": { wTiles: 5, hTiles: 5, kitId: "plain-concrete", seed: 1601, build: buildWasteWorks },
    "scrapyard": { wTiles: 3, hTiles: 3, kitId: "plain-concrete", seed: 1611, build: buildScrapyard },
    "factory-hall": { wTiles: 4, hTiles: 3, kitId: "european-brick", seed: 1621, build: buildFactoryHall },
    "dairy": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 1631, build: buildDairy },
    "sawmill": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 1641, build: buildSawmill },
    "building-site": { wTiles: 3, hTiles: 3, kitId: "plain-concrete", seed: 1651, build: buildBuildingSite },
    "waterworks": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 1661, build: buildWaterworks }
};

export function buildCityIndustryBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV16 city industry kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["european-brick"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0 } = spec.build(THREE, body, parts, kit, spec.seed);

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    scorch.position.set(cx, 0.10, cz);
    cracks.position.set(cx, 0.10, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 29 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
