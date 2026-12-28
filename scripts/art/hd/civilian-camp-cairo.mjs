/**
 * Shared Three.js HD PBR models for CV07 1950s refugee camp & street in Cairo:
 * - Refugee camp (poor & tidy, single-tent expansion): family-tent-1/2/3,
 *   camp-kitchen (stove chimney w/ smoke, serving counter, pots), school-tent
 *   (open marquee w/ benches & chalkboard), camp-water-tank (trestle + standpipe).
 * - Cairo street: newspaper-office ("THE CAIRO LANTERN" w/ spinning press reels),
 *   city-cafe (striped awning & sidewalk tables), city-block (4-storey balconies),
 *   tram-stop (refuge island, twin rails, corrugated shelter roof).
 *
 * Realistic 1947-1956 look, zero team colour, no real brands, no red cross/crescent.
 * All walled buildings include back door, side windows & drainpipes for CV34.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addAwning,
    addChimney,
    addDoor,
    addLamp,
    addSign,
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

function addLocalRearAndSideDetails(THREE, body, parts, { x = 0, y0 = 0.10, z = 0, w, d, h, kit, sideWindows = 1, backDoor = true }) {
    const halfW = w * 0.5;
    const halfD = d * 0.5;
    const pipeMat = new THREE.MeshStandardMaterial({ color: "#3A3F44", roughness: 0.52, metalness: 0.72 });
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
        for (const pz of [z - halfD - 0.02, z + halfD + 0.02]) {
            const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 6), pipeMat);
            pipe.position.set(x + side * (halfW - 0.02), y0 + h * 0.5, pz);
            body.add(pipe);
        }
    }
}

function addRidgeTent(THREE, body, { x = 0, y = 0.10, z = 0, radius = 0.34, length = 0.72, color = "#CFC2A4", rotY = 0 }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const canvasMat = new THREE.MeshStandardMaterial({ color, roughness: 0.94 });
    const darkMat = new THREE.MeshStandardMaterial({ color: "#3A3128", roughness: 0.96 });
    const prism = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 3), canvasMat);
    prism.rotation.x = Math.PI / 2;
    prism.position.y = radius * 0.5;
    prism.scale.set(1.05, 1.0, 0.92);
    g.add(prism);
    // Recessed doorway flap
    const door = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.56, radius * 0.62, 0.02), darkMat);
    door.position.set(0, radius * 0.32, length * 0.5 + 0.005);
    g.add(door);
    body.add(g);
    return { w: radius * 1.8, d: length, h: radius * 1.2 };
}

function buildFamilyTent(THREE, body, parts, kit, seed, variant) {
    const baseY = 0.10;
    const palette = ["#CEC0A2", "#BEB49B", "#C6AE8A"];
    const color = palette[(variant - 1) % palette.length];
    const rotY = variant === 2 ? 0.18 : variant === 3 ? -0.14 : 0;
    const dims = addRidgeTent(THREE, body, {
        x: variant === 3 ? -0.06 : 0,
        y: baseY,
        z: -0.06 * Z_DEPTH_SCALE,
        radius: 0.34,
        length: 0.72,
        color,
        rotY
    });
    // Warm oil lantern outside flap in lit state
    addLamp(THREE, body, parts, { x: 0.04, y: baseY + 0.24, z: 0.36 * Z_DEPTH_SCALE, color: "#FFD280", scale: 0.78 });

    if (variant === 1) {
        // Wooden water crate & clay jug
        const crate = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.12, 0.16),
            new THREE.MeshStandardMaterial({ color: "#8C6946", roughness: 0.92 })
        );
        crate.position.set(0.30, baseY + 0.06, 0.26 * Z_DEPTH_SCALE);
        body.add(crate);
    } else if (variant === 2) {
        // Small tidy washing line beside tent
        addWashingLine(THREE, body, parts, { x: -0.02, y: baseY + 0.26, z: 0.42 * Z_DEPTH_SCALE, span: 0.56 });
    } else {
        // Rolled spare canvas tarp & terracotta jar
        const tarp = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, 0.36, 7),
            new THREE.MeshStandardMaterial({ color: "#9C927A", roughness: 0.95 })
        );
        tarp.rotation.x = Math.PI / 2;
        tarp.position.set(0.32, baseY + 0.055, -0.08 * Z_DEPTH_SCALE);
        const jar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.045, 0.06, 0.14, 7),
            new THREE.MeshStandardMaterial({ color: "#A96E4B", roughness: 0.88 })
        );
        jar.position.set(0.28, baseY + 0.07, 0.28 * Z_DEPTH_SCALE);
        body.add(tarp, jar);
    }

    return { w: dims.w, d: dims.d, h: dims.h, cx: 0, cz: -0.06 * Z_DEPTH_SCALE };
}

function buildCampKitchen(THREE, body, parts, kit) {
    const baseY = 0.10;
    const timberMat = new THREE.MeshStandardMaterial({ color: "#7E5D3D", roughness: 0.92 });
    const potMat = new THREE.MeshStandardMaterial({ color: "#BDC3C7", roughness: 0.34, metalness: 0.72 });

    // Large cookhouse canvas ridge tent
    addRidgeTent(THREE, body, { x: -0.08, y: baseY, z: -0.18 * Z_DEPTH_SCALE, radius: 0.62, length: 1.38, color: "#C8B894" });
    // Iron stove chimney pipe with animated cooking smoke puffs in lit
    addChimney(THREE, body, parts, { x: 0.42, y: baseY + 0.46, z: -0.44 * Z_DEPTH_SCALE, height: 0.56, kit });

    // Timber serving counter + 3 aluminium cooking pots out front
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 0.26), timberMat);
    counter.position.set(0, baseY + 0.11, 0.56 * Z_DEPTH_SCALE);
    body.add(counter);
    for (const px of [-0.34, 0, 0.34]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.12, 10), potMat);
        pot.position.set(px, baseY + 0.28, 0.56 * Z_DEPTH_SCALE);
        body.add(pot);
    }
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.48, z: 0.48 * Z_DEPTH_SCALE, color: "#FFD280", scale: 0.95 });
    return { w: 1.24, d: 1.38, h: 0.74, cx: -0.08, cz: -0.18 * Z_DEPTH_SCALE };
}

function buildSchoolTent(THREE, body, parts, kit) {
    const baseY = 0.10;
    const canvasMat = new THREE.MeshStandardMaterial({ color: "#D4C9AC", roughness: 0.94 });
    const postMat = new THREE.MeshStandardMaterial({ color: "#6E5035", roughness: 0.92 });
    const benchMat = new THREE.MeshStandardMaterial({ color: "#8B6946", roughness: 0.90 });
    const boardMat = new THREE.MeshStandardMaterial({ color: "#2D3832", roughness: 0.85 });

    // Open-sided marquee roof over wooden benches & chalkboard
    const w = 1.48, d = 1.22 * Z_DEPTH_SCALE, h = 0.62;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, w, 3), canvasMat);
    roof.rotation.z = Math.PI / 2;
    roof.position.set(0, baseY + h + 0.06, -0.04 * Z_DEPTH_SCALE);
    roof.scale.set(1.0, 1.0, 1.08);
    body.add(roof);
    for (const px of [-0.66, 0.66]) {
        for (const pz of [-0.52, 0.46]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), postMat);
            p.position.set(px, baseY + h * 0.5, pz * Z_DEPTH_SCALE);
            body.add(p);
        }
    }
    // Chalkboard on back wall
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.04), boardMat);
    board.position.set(0, baseY + 0.34, -0.46 * Z_DEPTH_SCALE);
    body.add(board);
    // Rows of wooden school benches
    for (const bz of [-0.14, 0.16, 0.42]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.11, 0.14), benchMat);
        bench.position.set(0, baseY + 0.055, bz * Z_DEPTH_SCALE);
        body.add(bench);
    }
    addSign(THREE, body, { x: 0, y: baseY + h + 0.14, z: 0.52 * Z_DEPTH_SCALE, width: 0.92, height: 0.13, text: "CAMP SCHOOL", kit });
    addLamp(THREE, body, parts, { x: 0, y: baseY + h - 0.04, z: 0.08 * Z_DEPTH_SCALE, color: "#FFE299", scale: 0.95 });
    return { w, d, h, cx: 0, cz: -0.04 * Z_DEPTH_SCALE };
}

function buildCampWaterTank(THREE, body, parts) {
    const baseY = 0.10;
    const steelMat = new THREE.MeshStandardMaterial({ color: "#565D62", roughness: 0.56, metalness: 0.68 });
    const tankMat = new THREE.MeshStandardMaterial({ color: "#7D8588", roughness: 0.52, metalness: 0.64 });
    const canMat = new THREE.MeshStandardMaterial({ color: "#8A7652", roughness: 0.72, metalness: 0.25 });

    // Riveted steel trestle legs
    for (const lx of [-0.26, 0.26]) {
        for (const lz of [-0.26, 0.26]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.86, 0.05), steelMat);
            leg.position.set(lx, baseY + 0.43, lz);
            body.add(leg);
        }
    }
    // Cross-bracing shelf
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.05, 0.58), steelMat);
    shelf.position.set(0, baseY + 0.86, 0);
    body.add(shelf);
    // Cylindrical riveted steel tank on top
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.62, 16), tankMat);
    tank.position.set(0, baseY + 1.19, 0);
    body.add(tank);
    // Tap standpipe & 2 jerrycans below
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 6), steelMat);
    pipe.position.set(0, baseY + 0.43, 0.18);
    body.add(pipe);
    for (const cx of [-0.14, 0.14]) {
        const can = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.07), canMat);
        can.position.set(cx, baseY + 0.08, 0.26);
        body.add(can);
    }
    addLamp(THREE, body, parts, { x: 0, y: baseY + 1.56, z: 0, color: "#FFD280", scale: 0.7 });
    return { w: 0.64, d: 0.64, h: 1.48, cx: 0, cz: 0 };
}

function buildNewspaperOffice(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D6CBB4", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = createWallMaterial(THREE, "plaster", "#8C765E", { seed: seed + 5, repeatX: 2, repeatY: 1 });
    const reelMat = new THREE.MeshStandardMaterial({ color: "#EBE6DC", roughness: 0.82 });
    const pressMat = new THREE.MeshStandardMaterial({ color: "#32373C", roughness: 0.48, metalness: 0.72 });

    const w = 2.48, d = 1.42 * Z_DEPTH_SCALE, h = 1.38, cz = -0.06 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), trimMat);
    parapet.position.set(0, baseY + h + 0.07, cz);
    body.add(parapet);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.92, y: baseY + 0.24, z: fz + 0.01, width: 0.30, height: 0.40, kit, doubleDoor: true, withLamp: true });
    // Tall ground-floor printing press windows with paper reels visible right inside
    const glowGlass = new THREE.MeshStandardMaterial({
        color: "#FFF0C8", emissive: "#FFB84D", emissiveIntensity: 0.85, transparent: true, opacity: 0.42, roughness: 0.2
    });
    for (const wx of [-0.18, 0.58]) {
        const bay = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.06), pressMat);
        bay.position.set(wx, baseY + 0.32, fz - 0.01);
        const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 12), reelMat);
        reel.rotation.z = Math.PI / 2;
        reel.position.set(wx, baseY + 0.30, fz + 0.015);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.50, 0.02), glowGlass);
        glass.position.set(wx, baseY + 0.32, fz + 0.032);
        markNightGlow(glass, "#FFD280");
        body.add(bay, reel, glass);
        parts.nightGlowMeshes.push(glass);
        parts.emissiveMats.push(glowGlass);
        parts.baseEmissiveIntensities.push(0.85);
    }
    // Upper editorial floor windows
    for (const wx of [-0.90, -0.32, 0.28, 0.88]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.98, z: fz + 0.01, width: 0.28, height: 0.28, kit, withShutters: true });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.68, z: fz + 0.05, width: 1.94, height: 0.16, text: "THE CAIRO LANTERN", kit });
    addWaterTank(THREE, body, { x: 0.84, y: baseY + h + 0.14, z: cz - 0.32, kit });
    addLocalRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });

    return { w, d, h, cx: 0, cz };
}

function buildCityCafe(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#DACCB4", { seed, repeatX: 1, repeatY: 1 });
    const tableMat = new THREE.MeshStandardMaterial({ color: "#7C5B3D", roughness: 0.90 });

    const w = 0.78, d = 0.66 * Z_DEPTH_SCALE, h = 0.76, cz = -0.14 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.18, y: baseY + 0.20, z: fz + 0.01, width: 0.18, height: 0.30, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.18, y: baseY + 0.30, z: fz + 0.01, width: 0.22, height: 0.22, kit, withShutters: false });
    addAwning(THREE, body, { x: 0, y: baseY + 0.48, z: fz + 0.01, width: 0.72, depth: 0.24, kit, customColor: "#8A4636" });
    addSign(THREE, body, { x: 0, y: baseY + 0.64, z: fz + 0.04, width: 0.66, height: 0.11, text: "CAFE NILE", kit });

    // Two tiny sidewalk tables
    for (const tx of [-0.22, 0.22]) {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 10), tableMat);
        tbl.position.set(tx, baseY + 0.11, fz + 0.18);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.11, 6), tableMat);
        leg.position.set(tx, baseY + 0.055, fz + 0.18);
        body.add(tbl, leg);
    }
    addLocalRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildCityBlock(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const plasterMat = createWallMaterial(THREE, "plaster", "#DFD3BE", { seed, repeatX: 2, repeatY: 3 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#B8AA92", roughness: 0.88 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#2B2F34", roughness: 0.55, metalness: 0.7 });

    // 4-storey Cairo apartment block with projecting balconies
    const w = 1.56, d = 1.38 * Z_DEPTH_SCALE, h = 2.24, cz = -0.06 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plasterMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08), trimMat);
    parapet.position.set(0, baseY + h + 0.06, cz);
    body.add(parapet);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.30, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (let floor = 1; floor <= 3; floor++) {
        const fy = baseY + 0.26 + floor * 0.52;
        for (const wx of [-0.42, 0.42]) {
            addWindow(THREE, body, parts, { x: wx, y: fy + 0.10, z: fz + 0.01, width: 0.26, height: 0.28, kit, withShutters: true });
            const slab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.18), trimMat);
            slab.position.set(wx, fy - 0.04, fz + 0.09);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.02), railMat);
            rail.position.set(wx, fy + 0.03, fz + 0.17);
            body.add(slab, rail);
        }
    }
    addWaterTank(THREE, body, { x: 0.42, y: baseY + h + 0.12, z: cz - 0.28, kit });
    addChimney(THREE, body, parts, { x: -0.44, y: baseY + h + 0.12, z: cz - 0.28, height: 0.32, kit });
    addLocalRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 3 });

    return { w, d, h, cx: 0, cz };
}

function buildTramStop(THREE, body, parts, kit) {
    const baseY = 0.10;
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#C2B8A6", roughness: 0.90 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#4D5358", roughness: 0.45, metalness: 0.80 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#586266", roughness: 0.62, metalness: 0.40 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#7B5636", roughness: 0.92 });

    // Raised stone passenger refuge island
    const island = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 0.56 * Z_DEPTH_SCALE), stoneMat);
    island.position.set(0, baseY + 0.04, -0.10 * Z_DEPTH_SCALE);
    body.add(island);

    // Twin embedded steel tram rails running along the front
    for (const rz of [0.28, 0.44]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.025, 0.03), railMat);
        rail.position.set(0, baseY + 0.015, rz * Z_DEPTH_SCALE);
        body.add(rail);
    }

    // Cast-iron shelter pillars + corrugated roof + wooden bench
    for (const px of [-0.62, 0, 0.62]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.68, 6), railMat);
        pillar.position.set(px, baseY + 0.42, -0.26 * Z_DEPTH_SCALE);
        body.add(pillar);
    }
    const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.42 * Z_DEPTH_SCALE), roofMat);
    shelterRoof.position.set(0, baseY + 0.78, -0.12 * Z_DEPTH_SCALE);
    body.add(shelterRoof);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.14), woodMat);
    bench.position.set(0, baseY + 0.14, -0.18 * Z_DEPTH_SCALE);
    body.add(bench);
    addSign(THREE, body, { x: 0, y: baseY + 0.80, z: 0.12 * Z_DEPTH_SCALE, width: 0.96, height: 0.12, text: "TRAM STOP", kit });
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.72, z: -0.02 * Z_DEPTH_SCALE, color: "#FFE299", scale: 0.95 });

    return { w: 1.48, d: 0.56 * Z_DEPTH_SCALE, h: 0.78, cx: 0, cz: -0.10 * Z_DEPTH_SCALE };
}

const KIND_SPECS = {
    "family-tent-1": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 701, build: (T, b, p, k, s) => buildFamilyTent(T, b, p, k, s, 1) },
    "family-tent-2": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 702, build: (T, b, p, k, s) => buildFamilyTent(T, b, p, k, s, 2) },
    "family-tent-3": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 703, build: (T, b, p, k, s) => buildFamilyTent(T, b, p, k, s, 3) },
    "camp-kitchen": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 711, build: buildCampKitchen },
    "school-tent": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 721, build: buildSchoolTent },
    "camp-water-tank": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 731, build: buildCampWaterTank },
    "newspaper-office": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 741, build: buildNewspaperOffice },
    "city-cafe": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 751, build: buildCityCafe },
    "city-block": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 761, build: buildCityBlock },
    "tram-stop": { wTiles: 2, hTiles: 1, kitId: "coastal-stone", seed: 771, build: buildTramStop }
};

export function buildCampCairoBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV07 camp/Cairo kind: ${kind}`);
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

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 19 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
