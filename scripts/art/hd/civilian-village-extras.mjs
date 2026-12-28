/**
 * Shared Three.js HD PBR models for CV21 1950s villages: small trades, faith,
 * water, and edge pieces (21 sprites).
 *
 * Mixes Coastal Stone (desert) and European Brick (green) kits. All walled
 * buildings model all four sides via `addRearAndSideDetails`. Only
 * `checkpoint-booth` carries a team-tinted flag (`team: true`); every other
 * village piece belongs to the village (`team: false`).
 * No real brands, no red cross/crescent.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addAwning,
    addChimney,
    addDoor,
    addLamp,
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
        sailPivot: null
    };
}

function addSmallBuilding(THREE, body, parts, kit, { w, d, h, cx = 0, cz = -0.06 * Z_DEPTH_SCALE, wallKind = "brick", wallHex = "#9A624E", seed, doubleDoor = false, doorX = -0.18, winX = 0.22, signText = null, awningHex = null, withChimney = false, withRoof = true, sideWindows = 1 }) {
    const baseY = 0.10;
    const mat = createWallMaterial(THREE, wallKind, wallHex, { seed, repeatX: Math.max(1, Math.round(w)), repeatY: 1 });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    shell.position.set(cx, baseY + h * 0.5, cz);
    body.add(shell);
    let topY = baseY + h;
    if (withRoof) {
        const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 7 });
        roof.group.position.set(cx, baseY + h, cz);
        topY = roof.topY;
    }
    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: cx + doorX, y: baseY + Math.min(0.22, h * 0.28), z: fz + 0.01, width: doubleDoor ? 0.34 : 0.20, height: Math.min(0.36, h * 0.48), kit, doubleDoor, withLamp: true });
    if (winX !== null) {
        addWindow(THREE, body, parts, { x: cx + winX, y: baseY + Math.min(0.34, h * 0.46), z: fz + 0.01, width: Math.min(0.26, w * 0.3), height: Math.min(0.24, h * 0.34), kit, withShutters: false });
    }
    if (awningHex) {
        addAwning(THREE, body, { x: cx, y: baseY + Math.min(0.46, h * 0.62), z: fz + 0.01, width: w * 0.88, depth: 0.20, kit, customColor: awningHex });
    }
    if (signText) {
        addSign(THREE, body, { x: cx, y: baseY + Math.min(0.62, h * 0.82), z: fz + 0.05, width: Math.min(1.08, w * 0.86), height: 0.12, text: signText, kit });
    }
    if (withChimney) {
        addChimney(THREE, body, parts, { x: cx + w * 0.26, y: topY - 0.10, z: cz - 0.12, height: 0.32, kit });
    }
    addRearAndSideDetails(THREE, body, parts, { x: cx, y0: baseY, z: cz, w, d, h, kit, sideWindows });
    return { w, d, h, cx, cz, topY, fz };
}

function buildSmithy(THREE, body, parts, kit, seed) {
    const dims = addSmallBuilding(THREE, body, parts, kit, {
        w: 1.48, d: 0.68 * Z_DEPTH_SCALE, h: 0.78, cz: -0.06 * Z_DEPTH_SCALE,
        wallKind: "stone", wallHex: "#8C8478", seed, doubleDoor: true, doorX: -0.32, winX: 0.34,
        signText: "SMITHY", withChimney: true, sideWindows: 1
    });
    // Forge coal glow in small open bay + anvil on apron
    const glowMat = new THREE.MeshStandardMaterial({ color: "#FF9B40", emissive: "#FF5A14", emissiveIntensity: 1.35 });
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.04), glowMat);
    glow.position.set(0.06, 0.22, dims.fz + 0.02);
    markNightGlow(glow, "#FF8A33");
    body.add(glow);
    parts.nightGlowMeshes.push(glow);
    parts.emissiveMats.push(glowMat);
    parts.baseEmissiveIntensities.push(1.35);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.08), new THREE.MeshStandardMaterial({ color: "#2D3135", roughness: 0.5, metalness: 0.8 }));
    anvil.position.set(-0.56, 0.16, dims.fz + 0.12);
    body.add(anvil);
    return dims;
}

function buildVillageGrocer(THREE, body, parts, kit, seed) {
    return addSmallBuilding(THREE, body, parts, kit, {
        w: 0.76, d: 0.62 * Z_DEPTH_SCALE, h: 0.76, wallKind: "plaster", wallHex: "#DED6C4",
        seed, doorX: -0.18, winX: 0.18, awningHex: "#4E7052", signText: "GROCER"
    });
}

function buildVillageButcher(THREE, body, parts, kit, seed) {
    return addSmallBuilding(THREE, body, parts, kit, {
        w: 0.76, d: 0.62 * Z_DEPTH_SCALE, h: 0.76, wallKind: "brick", wallHex: "#A46450",
        seed, doorX: -0.18, winX: 0.18, awningHex: "#7A3B36", signText: "BUTCHER"
    });
}

function buildTeaHouse(THREE, body, parts, kit, seed) {
    const dims = addSmallBuilding(THREE, body, parts, kit, {
        w: 0.74, d: 0.58 * Z_DEPTH_SCALE, h: 0.72, wallKind: "stone", wallHex: "#D8C9AC",
        seed, doorX: -0.16, winX: 0.18, awningHex: "#6D543D", signText: "TEA HOUSE"
    });
    const tableMat = new THREE.MeshStandardMaterial({ color: "#6E4F34", roughness: 0.9 });
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 8), tableMat);
    tbl.position.set(0.18, 0.145, dims.fz + 0.14);
    body.add(tbl);
    return dims;
}

function buildFuelKiosk(THREE, body, parts, kit, seed) {
    const dims = addSmallBuilding(THREE, body, parts, kit, {
        w: 0.58, d: 0.46 * Z_DEPTH_SCALE, h: 0.62, cx: -0.10, cz: -0.14 * Z_DEPTH_SCALE,
        wallKind: "concrete", wallHex: "#CAC8BE", seed, doorX: -0.10, winX: 0.12, awningHex: "#8C3D34", signText: "FUEL"
    });
    const pump = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.28, 0.10),
        new THREE.MeshStandardMaterial({ color: "#9E3B32", roughness: 0.48, metalness: 0.28 })
    );
    pump.position.set(0.28, 0.24, 0.16 * Z_DEPTH_SCALE);
    body.add(pump);
    addLamp(THREE, body, parts, { x: 0.28, y: 0.41, z: 0.16 * Z_DEPTH_SCALE, color: "#FFE299", scale: 0.72 });
    return dims;
}

function buildColdStore(THREE, body, parts, kit, seed) {
    return addSmallBuilding(THREE, body, parts, kit, {
        w: 1.56, d: 0.66 * Z_DEPTH_SCALE, h: 0.88, wallKind: "concrete", wallHex: "#B8B8B2",
        seed, doubleDoor: true, doorX: -0.26, winX: 0.40, signText: "COLD STORE", sideWindows: 1
    });
}

function buildVillageBarn(THREE, body, parts, kit, seed) {
    return addSmallBuilding(THREE, body, parts, kit, {
        w: 1.62, d: 1.24 * Z_DEPTH_SCALE, h: 1.06, wallKind: "brick", wallHex: "#8C4C3D",
        seed, doubleDoor: true, doorX: 0, winX: null, signText: null, sideWindows: 2
    });
}

function buildWindmill(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#C4B9A2", { seed, repeatX: 2, repeatY: 2 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#6E4F34", roughness: 0.88 });
    const sailMat = new THREE.MeshStandardMaterial({ color: "#DDD3BC", roughness: 0.90 });

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.50, 1.58, 12), stoneMat);
    tower.position.set(0, baseY + 0.79, 0);
    body.add(tower);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.36, 12), woodMat);
    cap.position.set(0, baseY + 1.72, 0);
    body.add(cap);
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: 0.46, width: 0.22, height: 0.34, kit, withLamp: true });

    // Rotating 4-blade timber lattice sail rotor
    const sailPivot = new THREE.Group();
    sailPivot.position.set(0, baseY + 1.48, 0.40);
    for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.92, 0.03), woodMat);
        spar.position.y = 0.46;
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.015), sailMat);
        cloth.position.set(0.08, 0.52, 0.01);
        arm.add(spar, cloth);
        sailPivot.add(arm);
    }
    body.add(sailPivot);
    parts.sailPivot = sailPivot;
    return { w: 0.88, d: 0.88, h: 1.62, cx: 0, cz: 0 };
}

function buildPumpHouse(THREE, body, parts, kit, seed) {
    return addSmallBuilding(THREE, body, parts, kit, {
        w: 0.74, d: 0.60 * Z_DEPTH_SCALE, h: 0.72, wallKind: "brick", wallHex: "#8F5A46",
        seed, doorX: -0.14, winX: 0.16, signText: "PUMP", withChimney: true
    });
}

function buildWoodenJetty(THREE, body) {
    const baseY = 0.10;
    const woodMat = new THREE.MeshStandardMaterial({ color: "#7B5B3B", roughness: 0.92 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2D7A8E", roughness: 0.16, metalness: 0.16 });
    const water = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.04, 0.86 * Z_DEPTH_SCALE), waterMat);
    water.position.set(0, baseY + 0.02, 0);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.44 * Z_DEPTH_SCALE), woodMat);
    deck.position.set(0, baseY + 0.14, -0.06 * Z_DEPTH_SCALE);
    body.add(water, deck);
    for (const px of [-0.72, -0.24, 0.24, 0.72]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 6), woodMat);
        post.position.set(px, baseY + 0.16, 0.18 * Z_DEPTH_SCALE);
        body.add(post);
    }
    return { w: 1.72, d: 0.44 * Z_DEPTH_SCALE, h: 0.28, cx: 0, cz: 0 };
}

function buildDuplex(THREE, body, parts, kit, seed) {
    const dims = addSmallBuilding(THREE, body, parts, kit, {
        w: 1.62, d: 0.68 * Z_DEPTH_SCALE, h: 0.96, wallKind: "plaster", wallHex: "#D9CBB6",
        seed, doorX: -0.44, winX: -0.14, withChimney: true, sideWindows: 1
    });
    addDoor(THREE, body, parts, { x: 0.44, y: 0.32, z: dims.fz + 0.01, width: 0.20, height: 0.34, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.16, y: 0.44, z: dims.fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: true });
    return dims;
}

function buildOneRoomSchool(THREE, body, parts, kit, seed) {
    return addSmallBuilding(THREE, body, parts, kit, {
        w: 1.56, d: 0.68 * Z_DEPTH_SCALE, h: 0.86, wallKind: "brick", wallHex: "#A4644E",
        seed, doorX: -0.48, winX: 0.18, signText: "SCHOOL", withChimney: true
    });
}

function buildTinyPostOffice(THREE, body, parts, kit, seed) {
    const dims = addSmallBuilding(THREE, body, parts, kit, {
        w: 0.72, d: 0.58 * Z_DEPTH_SCALE, h: 0.72, wallKind: "brick", wallHex: "#8C5A4B",
        seed, doorX: -0.16, winX: 0.18, signText: "POST"
    });
    const box = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: "#9C342B", roughness: 0.55 })
    );
    box.position.set(0.28, 0.19, dims.fz + 0.12);
    body.add(box);
    return dims;
}

function buildRoadsideShrine(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC4B0", { seed, repeatX: 1, repeatY: 1 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.48 * Z_DEPTH_SCALE), stoneMat);
    plinth.position.set(0, baseY + 0.08, 0);
    const bodyBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, 0.32 * Z_DEPTH_SCALE), stoneMat);
    bodyBox.position.set(0, baseY + 0.40, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), stoneMat);
    dome.position.set(0, baseY + 0.66, 0);
    body.add(plinth, bodyBox, dome);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.42, z: 0.24 * Z_DEPTH_SCALE, color: "#FFD280", scale: 0.75 });
    return { w: 0.54, d: 0.48 * Z_DEPTH_SCALE, h: 0.72, cx: 0, cz: 0 };
}

function buildChapel(THREE, body, parts, kit, seed) {
    const dims = addSmallBuilding(THREE, body, parts, kit, {
        w: 1.38, d: 0.66 * Z_DEPTH_SCALE, h: 0.88, wallKind: "stone", wallHex: "#C7BEAC",
        seed, doorX: -0.44, winX: 0.16, sideWindows: 2
    });
    const stoneMat = createWallMaterial(THREE, "stone", "#C7BEAC", { seed: seed + 3, repeatX: 1, repeatY: 1 });
    const belfry = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.54, 0.30), stoneMat);
    belfry.position.set(-0.46, dims.topY + 0.12, -0.06 * Z_DEPTH_SCALE);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.46, 4), new THREE.MeshStandardMaterial({ color: "#4D5158", roughness: 0.85 }));
    spire.position.set(-0.46, dims.topY + 0.60, -0.06 * Z_DEPTH_SCALE);
    spire.rotation.y = Math.PI / 4;
    body.add(belfry, spire);
    return dims;
}

function buildCistern(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#C4B9A2", { seed, repeatX: 1, repeatY: 1 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2D7A8E", roughness: 0.16, metalness: 0.16 });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.66 * Z_DEPTH_SCALE), stoneMat);
    rim.position.set(0, baseY + 0.12, 0);
    const water = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.04, 0.50 * Z_DEPTH_SCALE), waterMat);
    water.position.set(0, baseY + 0.23, 0);
    body.add(rim, water);
    return { w: 0.76, d: 0.66 * Z_DEPTH_SCALE, h: 0.26, cx: 0, cz: 0 };
}

function buildCemeteryWall(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const grassMat = new THREE.MeshStandardMaterial({ color: "#586E42", roughness: 0.96 });
    const wallMat = createWallMaterial(THREE, "stone", "#B2A898", { seed, repeatX: 2, repeatY: 1 });
    const turf = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.03, 1.78 * Z_DEPTH_SCALE), grassMat);
    turf.position.set(0, baseY + 0.015, 0);
    body.add(turf);
    // Perimeter low stone wall
    for (const wz of [-0.84, 0.84]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 0.08), wallMat);
        w.position.set(0, baseY + 0.12, wz * Z_DEPTH_SCALE);
        body.add(w);
    }
    for (const wx of [-0.84, 0.84]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.72 * Z_DEPTH_SCALE), wallMat);
        w.position.set(wx, baseY + 0.12, 0);
        body.add(w);
    }
    // Rows of quiet plain headstones
    for (const gz of [-0.42, 0.02, 0.44]) {
        for (const gx of [-0.52, -0.18, 0.18, 0.52]) {
            const st = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.04), wallMat);
            st.position.set(gx, baseY + 0.11, gz * Z_DEPTH_SCALE);
            body.add(st);
        }
    }
    return { w: 1.72, d: 1.72 * Z_DEPTH_SCALE, h: 0.26, cx: 0, cz: 0 };
}

function buildUtilityPoles(THREE, body, parts) {
    const baseY = 0.10;
    const poleMat = new THREE.MeshStandardMaterial({ color: "#5C432D", roughness: 0.92 });
    const wireMat = new THREE.MeshStandardMaterial({ color: "#2A2D30", roughness: 0.6, metalness: 0.6 });
    for (const px of [-0.26, 0.26]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.48, 6), poleMat);
        pole.position.set(px, baseY + 0.74, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.03), poleMat);
        arm.position.set(px, baseY + 1.38, 0);
        body.add(pole, arm);
    }
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.015, 0.015), wireMat);
    line.position.set(0, baseY + 1.38, 0);
    body.add(line);
    addLamp(THREE, body, parts, { x: 0.26, y: baseY + 1.24, z: 0.06, color: "#FFE299", scale: 0.7 });
    return { w: 0.62, d: 0.32, h: 1.48, cx: 0, cz: 0 };
}

function buildStoneBridge(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#B8AE9A", { seed, repeatX: 2, repeatY: 1 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2D7A8E", roughness: 0.16, metalness: 0.16 });
    const stream = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.92 * Z_DEPTH_SCALE), waterMat);
    stream.position.set(0, baseY + 0.02, 0);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.18, 0.62 * Z_DEPTH_SCALE), stoneMat);
    deck.position.set(0, baseY + 0.14, 0);
    body.add(stream, deck);
    for (const pz of [-0.30, 0.30]) {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.16, 0.06), stoneMat);
        parapet.position.set(0, baseY + 0.30, pz * Z_DEPTH_SCALE);
        body.add(parapet);
    }
    return { w: 1.86, d: 0.66 * Z_DEPTH_SCALE, h: 0.38, cx: 0, cz: 0 };
}

function buildCulvert(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#A9A192", { seed, repeatX: 1, repeatY: 1 });
    const darkMat = new THREE.MeshStandardMaterial({ color: "#1C2024", roughness: 0.98 });
    const bank = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.72 * Z_DEPTH_SCALE), stoneMat);
    bank.position.set(0, baseY + 0.12, 0);
    const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.76 * Z_DEPTH_SCALE, 10), darkMat);
    tunnel.rotation.x = Math.PI / 2;
    tunnel.position.set(0, baseY + 0.10, 0);
    body.add(bank, tunnel);
    return { w: 0.84, d: 0.72 * Z_DEPTH_SCALE, h: 0.26, cx: 0, cz: 0 };
}

function buildCheckpointBooth(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const dims = addSmallBuilding(THREE, body, parts, kit, {
        w: 0.68, d: 0.56 * Z_DEPTH_SCALE, h: 0.76, cx: -0.46, cz: -0.06 * Z_DEPTH_SCALE,
        wallKind: "concrete", wallHex: "#C6C2B8", seed, doorX: -0.10, winX: 0.14, signText: "CHECKPOINT"
    });
    // Lifting barrier bar painted in warning bands
    const barMat = new THREE.MeshStandardMaterial({ color: "#D6CBB4", roughness: 0.6 });
    const redMat = new THREE.MeshStandardMaterial({ color: "#A63A32", roughness: 0.6 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 0.10), barMat);
    post.position.set(0.02, baseY + 0.15, 0.14 * Z_DEPTH_SCALE);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.05), redMat);
    bar.position.set(0.42, baseY + 0.28, 0.14 * Z_DEPTH_SCALE);
    body.add(post, bar);

    // Optional owner-colour flag (`userData.team = true`, CV21 item 4)
    const poleMat = new THREE.MeshStandardMaterial({ color: "#4E5358", roughness: 0.45, metalness: 0.65 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.72, 6), poleMat);
    pole.position.set(-0.46, dims.topY - 0.10 + 0.36, -0.06 * Z_DEPTH_SCALE);
    body.add(pole);
    const flagPivot = new THREE.Group();
    flagPivot.position.set(-0.46, dims.topY - 0.10 + 0.58, -0.06 * Z_DEPTH_SCALE);
    const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.18, 0.028),
        new THREE.MeshStandardMaterial({ color: "#DCD8CE", roughness: 0.78 })
    );
    flag.position.set(0.16, 0, 0);
    flag.userData.team = true;
    flagPivot.add(flag);
    body.add(flagPivot);
    parts.flagPivot = flagPivot;
    return dims;
}

const KIND_SPECS = {
    "smithy": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 2101, build: buildSmithy },
    "village-grocer": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 2102, build: buildVillageGrocer },
    "village-butcher": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 2103, build: buildVillageButcher },
    "tea-house": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2104, build: buildTeaHouse },
    "fuel-kiosk": { wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 2105, build: buildFuelKiosk },
    "cold-store": { wTiles: 2, hTiles: 1, kitId: "plain-concrete", seed: 2106, build: buildColdStore },
    "village-barn": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 2107, build: buildVillageBarn },
    "windmill": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2108, build: buildWindmill },
    "pump-house": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 2109, build: buildPumpHouse },
    "wooden-jetty": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 2110, build: buildWoodenJetty },
    "duplex": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 2111, build: buildDuplex },
    "one-room-school": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 2112, build: buildOneRoomSchool },
    "tiny-post-office": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 2113, build: buildTinyPostOffice },
    "roadside-shrine": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2114, build: buildRoadsideShrine },
    "chapel": { wTiles: 2, hTiles: 1, kitId: "coastal-stone", seed: 2115, build: buildChapel },
    "cistern": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2116, build: buildCistern },
    "cemetery-wall": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2117, build: buildCemeteryWall },
    "utility-poles": { wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 2118, build: buildUtilityPoles },
    "stone-bridge": { wTiles: 2, hTiles: 1, kitId: "coastal-stone", seed: 2119, build: buildStoneBridge },
    "culvert": { wTiles: 1, hTiles: 1, kitId: "coastal-stone", seed: 2120, build: buildCulvert },
    "checkpoint-booth": { wTiles: 2, hTiles: 1, kitId: "plain-concrete", seed: 2121, build: buildCheckpointBooth }
};

export function buildVillageExtrasBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV21 village extras kind: ${kind}`);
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
        if (parts.sailPivot) {
            parts.sailPivot.rotation.z = state === "lit" ? (frameIdx / Math.max(1, totalFrames)) * (Math.PI * 0.5) : 0.25;
        }
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
