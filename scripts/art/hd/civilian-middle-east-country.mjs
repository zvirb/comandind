/**
 * Shared Three.js HD PBR models for CV29 1950s Middle Eastern countryside:
 * oasis, Nile river village, desert road, and Bedouin herders' camp (17 sprites).
 *
 * Vernacular references (1940s-1950s Egypt, Levant & Gulf): mud-brick houses w/
 * protruding palm-log beams, Nile valley pigeon towers, ox-driven saqiya,
 * shaduf lifting well, domed tabun oven, Gulf arish palm-frond hut, khan
 * caravan inn, whitewashed qubba tomb, crenellated desert police fort, and
 * black goat-hair bayt al-sha'r tents.
 * Zero team colour, no real brands, no red cross/crescent.
 * Solid walled buildings include back door, side windows & drainpipes for CV34.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addChimney,
    addDoor,
    addLamp,
    addRearAndSideDetails,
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
        saqiyaPivot: null
    };
}

function addPalmLogBeams(THREE, parent, { x = 0, y, z, w, count = 4 }) {
    const beamMat = new THREE.MeshStandardMaterial({ color: "#684B32", roughness: 0.94 });
    for (let i = 0; i < count; i++) {
        const bx = x + (i / (count - 1) - 0.5) * (w * 0.78);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 6), beamMat);
        beam.rotation.x = Math.PI / 2;
        beam.position.set(bx, y, z);
        parent.add(beam);
    }
}

function addDatePalm(THREE, parent, { x, y = 0.10, z, height = 0.88 }) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#6E5238", roughness: 0.95 });
    const frondMat = new THREE.MeshStandardMaterial({ color: "#4D6C3B", roughness: 0.90 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.05, height, 6), trunkMat);
    trunk.position.set(x, y + height * 0.5, z);
    parent.add(trunk);
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.08), frondMat);
        frond.position.set(x + Math.cos(ang) * 0.16, y + height, z + Math.sin(ang) * 0.16);
        frond.rotation.y = -ang;
        frond.rotation.z = -0.35;
        parent.add(frond);
    }
}

function buildMudbrickHouse(THREE, body, parts, kit, seed, variant) {
    const baseY = 0.10;
    const tones = ["#C8AE86", "#BF9E76", "#D2BEA0"];
    const mudMat = createWallMaterial(THREE, "plaster", tones[(variant - 1) % 3], { seed, repeatX: 1, repeatY: 1 });
    const w = 0.76, d = 0.64 * Z_DEPTH_SCALE, h = variant === 2 ? 0.80 : 0.66, cz = -0.06 * Z_DEPTH_SCALE;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mudMat);
    box.position.set(0, baseY + h * 0.5, cz);
    body.add(box);
    // Low flat-roof mud parapet (U39 roof garrisonable)
    const parapetMat = new THREE.MeshStandardMaterial({ color: "#B89A70", roughness: 0.96 });
    for (const pz of [cz - d * 0.5 + 0.03, cz + d * 0.5 - 0.03]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.05), parapetMat);
        p.position.set(0, baseY + h + 0.04, pz);
        body.add(p);
    }
    const fz = cz + d * 0.5;
    // Protruding palm-log roof beams
    addPalmLogBeams(THREE, body, { x: 0, y: baseY + h - 0.06, z: fz + 0.05, w, count: variant === 3 ? 5 : 4 });
    addDoor(THREE, body, parts, { x: -0.18, y: baseY + 0.18, z: fz + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.18, y: baseY + 0.34, z: fz + 0.01, width: 0.20, height: 0.18, kit, withShutters: true });
    if (variant === 2) {
        addChimney(THREE, body, parts, { x: 0.22, y: baseY + h + 0.06, z: cz - 0.12, height: 0.24, kit });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildWalledFarm(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const mudMat = createWallMaterial(THREE, "plaster", "#C4A77D", { seed, repeatX: 2, repeatY: 1 });
    // Low mud-brick courtyard enclosure wall
    for (const wz of [-0.82, 0.82]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.32, 0.08), mudMat);
        w.position.set(0, baseY + 0.16, wz * Z_DEPTH_SCALE);
        body.add(w);
    }
    for (const wx of [-0.84, 0.84]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 1.66 * Z_DEPTH_SCALE), mudMat);
        w.position.set(wx, baseY + 0.16, 0);
        body.add(w);
    }
    // Small mud house inside back-left corner (flat U39 roof)
    const hw = 0.92, hd = 0.68 * Z_DEPTH_SCALE, hh = 0.72, hx = -0.34, hz = -0.36 * Z_DEPTH_SCALE;
    const house = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), mudMat);
    house.position.set(hx, baseY + hh * 0.5, hz);
    body.add(house);
    addPalmLogBeams(THREE, body, { x: hx, y: baseY + hh - 0.06, z: hz + hd * 0.5 + 0.05, w: hw, count: 4 });
    addDoor(THREE, body, parts, { x: hx - 0.16, y: baseY + 0.19, z: hz + hd * 0.5 + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: hx + 0.20, y: baseY + 0.36, z: hz + hd * 0.5 + 0.01, width: 0.22, height: 0.20, kit, withShutters: true });
    addRearAndSideDetails(THREE, body, parts, { x: hx, y0: baseY, z: hz, w: hw, d: hd, h: hh, kit, sideWindows: 1 });
    // Date palm & straw bale inside yard
    addDatePalm(THREE, body, { x: 0.46, y: baseY, z: -0.26 * Z_DEPTH_SCALE, height: 0.92 });
    const bale = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.24), new THREE.MeshStandardMaterial({ color: "#CCA962", roughness: 0.98 }));
    bale.position.set(0.36, baseY + 0.09, 0.42 * Z_DEPTH_SCALE);
    body.add(bale);
    return { w: hw, d: hd, h: hh, cx: hx, cz: hz };
}

function buildPigeonTower(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const mudMat = createWallMaterial(THREE, "plaster", "#C9B08A", { seed, repeatX: 2, repeatY: 2 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#5E432C", roughness: 0.95 });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.40, 1.56, 12), mudMat);
    tower.position.set(0, baseY + 0.78, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mudMat);
    dome.position.set(0, baseY + 1.54, 0);
    body.add(tower, dome);
    // Protruding wooden pigeon perch sticks around upper tower
    for (const py of [0.84, 1.12, 1.36]) {
        for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const r = 0.34 - (py - 0.8) * 0.12;
            const stick = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.025), woodMat);
            stick.position.set(Math.cos(ang) * r, baseY + py, Math.sin(ang) * r);
            stick.rotation.y = -ang;
            body.add(stick);
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.18, z: 0.36, width: 0.16, height: 0.26, kit, withLamp: false });
    return { w: 0.72, d: 0.72, h: 1.62, cx: 0, cz: 0 };
}

function buildOxWaterwheel(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#A88868", { seed, repeatX: 2, repeatY: 1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#6E4E33", roughness: 0.92 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2D7A8E", roughness: 0.16, metalness: 0.16 });
    const oxMat = new THREE.MeshStandardMaterial({ color: "#7C5E44", roughness: 0.94 });

    // Low brick saqiya ring basin + water trough
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.16, 18), brickMat);
    basin.position.set(0, baseY + 0.08, 0);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.04, 18), waterMat);
    pool.position.set(0, baseY + 0.15, 0);
    body.add(basin, pool);
    // Vertical gear axle & rotating wooden sweep arm with ox
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.58, 8), woodMat);
    axle.position.set(0, baseY + 0.34, 0);
    body.add(axle);
    const saqiyaPivot = new THREE.Group();
    saqiyaPivot.position.set(0, baseY + 0.38, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.05), woodMat);
    beam.position.x = 0.42;
    const ox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.14), oxMat);
    ox.position.set(0.76, -0.22, 0.08);
    saqiyaPivot.add(beam, ox);
    body.add(saqiyaPivot);
    parts.saqiyaPivot = saqiyaPivot;
    return { w: 1.44, d: 1.44, h: 0.62, cx: 0, cz: 0 };
}

function buildShadufWell(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#C4B69C", { seed, repeatX: 1, repeatY: 1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#684B32", roughness: 0.94 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2D7A8E", roughness: 0.16 });
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.20, 12), stoneMat);
    well.position.set(-0.08, baseY + 0.10, 0.06);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 12), waterMat);
    water.position.set(-0.08, baseY + 0.19, 0.06);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.92, 6), woodMat);
    post.position.set(0.14, baseY + 0.46, -0.06);
    const sweep = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.035, 0.035), woodMat);
    sweep.rotation.z = -0.34;
    sweep.position.set(0.04, baseY + 0.90, -0.06);
    const weight = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), stoneMat);
    weight.position.set(0.42, baseY + 0.78, -0.06);
    body.add(well, water, post, sweep, weight);
    return { w: 0.74, d: 0.62, h: 0.98, cx: 0, cz: 0 };
}

function buildVillageOven(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const mudMat = createWallMaterial(THREE, "plaster", "#D8CEBC", { seed, repeatX: 1, repeatY: 1 });
    const glowMat = new THREE.MeshStandardMaterial({ color: "#FF9B40", emissive: "#FF5A14", emissiveIntensity: 1.4 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.24, 12), mudMat);
    base.position.set(0, baseY + 0.12, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mudMat);
    dome.position.set(0, baseY + 0.24, 0);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), glowMat);
    mouth.position.set(0, baseY + 0.18, 0.32);
    markNightGlow(mouth, "#FF8A33");
    body.add(base, dome, mouth);
    parts.nightGlowMeshes.push(mouth);
    parts.emissiveMats.push(glowMat);
    parts.baseEmissiveIntensities.push(1.4);
    addChimney(THREE, body, parts, { x: 0.12, y: baseY + 0.44, z: -0.08, height: 0.24, kit });
    return { w: 0.68, d: 0.68, h: 0.56, cx: 0, cz: 0 };
}

function buildPalmHut(THREE, body) {
    const baseY = 0.10;
    const frondMat = new THREE.MeshStandardMaterial({ color: "#9C8454", roughness: 0.98 });
    const darkMat = new THREE.MeshStandardMaterial({ color: "#3D3226", roughness: 0.96 });
    const walls = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.58 * Z_DEPTH_SCALE), frondMat);
    walls.position.set(0, baseY + 0.24, 0);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.78, 3), frondMat);
    roof.rotation.x = Math.PI / 2;
    roof.position.set(0, baseY + 0.56, 0);
    roof.scale.set(1.08, 1.0, 0.52);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.02), darkMat);
    door.position.set(0, baseY + 0.13, 0.30 * Z_DEPTH_SCALE);
    body.add(walls, roof, door);
    return { w: 0.72, d: 0.62 * Z_DEPTH_SCALE, h: 0.68, cx: 0, cz: 0 };
}

function buildThreshingFloor(THREE, body) {
    const baseY = 0.10;
    const ringMat = new THREE.MeshStandardMaterial({ color: "#C6AD82", roughness: 0.98 });
    const grainMat = new THREE.MeshStandardMaterial({ color: "#DCBB6A", roughness: 0.96 });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.86, 0.06, 20), ringMat);
    rim.position.set(0, baseY + 0.03, 0);
    const heap = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.26, 12), grainMat);
    heap.position.set(0, baseY + 0.16, 0);
    body.add(rim, heap);
    return { w: 1.66, d: 1.66, h: 0.30, cx: 0, cz: 0 };
}

function buildCaravanInn(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CEBA98", { seed, repeatX: 3, repeatY: 2 });
    const darkMat = new THREE.MeshStandardMaterial({ color: "#2D261F", roughness: 0.96 });
    const h = 1.06;
    // Four perimeter wings enclosing an open courtyard (khan/caravanserai)
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.68, h, 0.56 * Z_DEPTH_SCALE), stoneMat);
    back.position.set(0, baseY + h * 0.5, -1.04 * Z_DEPTH_SCALE);
    const frontL = new THREE.Mesh(new THREE.BoxGeometry(1.02, h, 0.50 * Z_DEPTH_SCALE), stoneMat);
    frontL.position.set(-0.83, baseY + h * 0.5, 1.04 * Z_DEPTH_SCALE);
    const frontR = new THREE.Mesh(new THREE.BoxGeometry(1.02, h, 0.50 * Z_DEPTH_SCALE), stoneMat);
    frontR.position.set(0.83, baseY + h * 0.5, 1.04 * Z_DEPTH_SCALE);
    const gateTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.38, 0.50 * Z_DEPTH_SCALE), stoneMat);
    gateTop.position.set(0, baseY + h - 0.19, 1.04 * Z_DEPTH_SCALE);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.50, h, 1.64 * Z_DEPTH_SCALE), stoneMat);
    sideL.position.set(-1.09, baseY + h * 0.5, 0);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.50, h, 1.64 * Z_DEPTH_SCALE), stoneMat);
    sideR.position.set(1.09, baseY + h * 0.5, 0);
    const gateVoid = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.42 * Z_DEPTH_SCALE), darkMat);
    gateVoid.position.set(0, baseY + 0.34, 1.02 * Z_DEPTH_SCALE);
    body.add(back, frontL, frontR, gateTop, sideL, sideR, gateVoid);
    // Upper courtyard windows along front wings
    for (const wx of [-0.92, -0.62, 0.62, 0.92]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.72, z: 1.29 * Z_DEPTH_SCALE + 0.01, width: 0.18, height: 0.22, kit, withShutters: true });
    }
    addDatePalm(THREE, body, { x: -0.36, y: baseY, z: -0.24 * Z_DEPTH_SCALE, height: 0.96 });
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.76, z: 1.32 * Z_DEPTH_SCALE, color: "#FFD280", scale: 1.0 });
    return { w: 2.68, d: 2.58 * Z_DEPTH_SCALE, h, cx: 0, cz: 0 };
}

function buildDomedTomb(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const whiteMat = createWallMaterial(THREE, "plaster", "#E8E2D6", { seed, repeatX: 1, repeatY: 1 });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.62 * Z_DEPTH_SCALE), whiteMat);
    cube.position.set(0, baseY + 0.31, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), whiteMat);
    dome.position.set(0, baseY + 0.62, 0);
    body.add(cube, dome);
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.18, z: 0.31 * Z_DEPTH_SCALE + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    return { w: 0.68, d: 0.62 * Z_DEPTH_SCALE, h: 0.88, cx: 0, cz: 0 };
}

function buildPoliceFort(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const mudMat = createWallMaterial(THREE, "plaster", "#CCB794", { seed, repeatX: 2, repeatY: 2 });
    const w = 1.56, d = 1.24 * Z_DEPTH_SCALE, h = 1.02, cz = -0.04 * Z_DEPTH_SCALE;
    const keep = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mudMat);
    keep.position.set(0, baseY + h * 0.5, cz);
    body.add(keep);
    // Corner watchtower rising above crenellated parapet
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.58, 0.48), mudMat);
    tower.position.set(0.56, baseY + 0.79, cz - 0.36 * Z_DEPTH_SCALE);
    body.add(tower);
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.24, y: baseY + 0.22, z: fz + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.36, y: baseY + 0.56, z: fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: false });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildRoadsideTeaStall(THREE, body, parts, kit) {
    const baseY = 0.10;
    const woodMat = new THREE.MeshStandardMaterial({ color: "#785838", roughness: 0.92 });
    const clothMat = new THREE.MeshStandardMaterial({ color: "#B89B74", roughness: 0.95 });
    for (const px of [-0.30, 0.30]) {
        for (const pz of [-0.22, 0.22]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.04), woodMat);
            p.position.set(px, baseY + 0.27, pz * Z_DEPTH_SCALE);
            body.add(p);
        }
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 0.56 * Z_DEPTH_SCALE), clothMat);
    awning.position.set(0, baseY + 0.56, 0);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.18), woodMat);
    counter.position.set(0, baseY + 0.09, -0.06 * Z_DEPTH_SCALE);
    body.add(awning, counter);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.48, z: 0.06 * Z_DEPTH_SCALE, color: "#FFD280", scale: 0.8 });
    return { w: 0.72, d: 0.54 * Z_DEPTH_SCALE, h: 0.58, cx: 0, cz: 0 };
}

function buildPetrolDrumStand(THREE, body) {
    const baseY = 0.10;
    const drumColors = ["#7E3B32", "#4E5D52", "#6E6652"];
    const rackMat = new THREE.MeshStandardMaterial({ color: "#684B32", roughness: 0.92 });
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.38 * Z_DEPTH_SCALE), rackMat);
    rack.position.set(0, baseY + 0.03, 0);
    body.add(rack);
    for (let i = 0; i < 3; i++) {
        const drum = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09, 0.09, 0.26, 10),
            new THREE.MeshStandardMaterial({ color: drumColors[i], roughness: 0.65, metalness: 0.42 })
        );
        drum.position.set(-0.20 + i * 0.20, baseY + 0.19, 0);
        body.add(drum);
    }
    return { w: 0.68, d: 0.38 * Z_DEPTH_SCALE, h: 0.36, cx: 0, cz: 0 };
}

function buildGoatTentOpen(THREE, body, parts) {
    const baseY = 0.10;
    const blackMat = new THREE.MeshStandardMaterial({ color: "#2D2926", roughness: 0.98 });
    const rugMat = new THREE.MeshStandardMaterial({ color: "#8C3D34", roughness: 0.96 });
    const glowMat = new THREE.MeshStandardMaterial({ color: "#FFAA44", emissive: "#FF6618", emissiveIntensity: 1.4 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.72 * Z_DEPTH_SCALE), blackMat);
    canopy.position.set(0, baseY + 0.48, -0.06 * Z_DEPTH_SCALE);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 0.06), blackMat);
    backWall.position.set(0, baseY + 0.24, -0.38 * Z_DEPTH_SCALE);
    const rug = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.03, 0.46 * Z_DEPTH_SCALE), rugMat);
    rug.position.set(0, baseY + 0.015, -0.04 * Z_DEPTH_SCALE);
    const hearth = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 6), glowMat);
    hearth.position.set(0.04, baseY + 0.07, 0.22 * Z_DEPTH_SCALE);
    markNightGlow(hearth, "#FF9933");
    body.add(canopy, backWall, rug, hearth);
    parts.nightGlowMeshes.push(hearth);
    parts.emissiveMats.push(glowMat);
    parts.baseEmissiveIntensities.push(1.4);
    addLamp(THREE, body, parts, { x: 0.04, y: baseY + 0.12, z: 0.22 * Z_DEPTH_SCALE, color: "#FF9944", scale: 0.85 });
    return { w: 1.56, d: 0.72 * Z_DEPTH_SCALE, h: 0.52, cx: 0, cz: -0.06 * Z_DEPTH_SCALE };
}

function buildGoatTentClosed(THREE, body) {
    const baseY = 0.10;
    const blackMat = new THREE.MeshStandardMaterial({ color: "#2D2926", roughness: 0.98 });
    const penMat = new THREE.MeshStandardMaterial({ color: "#7C6444", roughness: 0.98 });
    const camelMat = new THREE.MeshStandardMaterial({ color: "#B89A6E", roughness: 0.94 });
    const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.48, 3), blackMat);
    tent.rotation.z = Math.PI / 2;
    tent.position.set(0, baseY + 0.24, -0.44 * Z_DEPTH_SCALE);
    body.add(tent);
    // Low brushwood livestock pen in front w/ two calm camels
    for (const pz of [0.10, 0.78]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.06), penMat);
        rail.position.set(0, baseY + 0.07, pz * Z_DEPTH_SCALE);
        body.add(rail);
    }
    for (const cx of [-0.36, 0.34]) {
        const camel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.14), camelMat);
        camel.position.set(cx, baseY + 0.10, 0.44 * Z_DEPTH_SCALE);
        body.add(camel);
    }
    return { w: 1.56, d: 0.84 * Z_DEPTH_SCALE, h: 0.56, cx: 0, cz: -0.44 * Z_DEPTH_SCALE };
}

const KIND_SPECS = {
    "mudbrick-house-1": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2901, build: (T, b, p, k, s) => buildMudbrickHouse(T, b, p, k, s, 1) },
    "mudbrick-house-2": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2902, build: (T, b, p, k, s) => buildMudbrickHouse(T, b, p, k, s, 2) },
    "mudbrick-house-3": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2903, build: (T, b, p, k, s) => buildMudbrickHouse(T, b, p, k, s, 3) },
    "walled-farm": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2904, build: buildWalledFarm },
    "pigeon-tower": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2905, build: buildPigeonTower },
    "ox-waterwheel": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2906, build: buildOxWaterwheel },
    "shaduf-well": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2907, build: buildShadufWell },
    "village-oven": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2908, build: buildVillageOven },
    "palm-hut": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2909, build: buildPalmHut },
    "threshing-floor": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2910, build: buildThreshingFloor },
    "caravan-inn": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 2911, build: buildCaravanInn },
    "domed-tomb": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2912, build: buildDomedTomb },
    "police-fort": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2913, build: buildPoliceFort },
    "roadside-tea-stall": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2914, build: buildRoadsideTeaStall },
    "petrol-drum-stand": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2915, build: buildPetrolDrumStand },
    "goat-tent-open": { wTiles: 2, hTiles: 1, kitId: "coastal-stone", seed: 2916, build: buildGoatTentOpen },
    "goat-tent-closed": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2917, build: buildGoatTentClosed }
};

export function buildMiddleEastCountryBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV29 Middle Eastern countryside kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["coastal-stone"];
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

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 37 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        if (parts.saqiyaPivot) {
            parts.saqiyaPivot.rotation.y = state === "lit" ? (frameIdx / Math.max(1, totalFrames)) * (Math.PI * 2) : 0.4;
        }
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
