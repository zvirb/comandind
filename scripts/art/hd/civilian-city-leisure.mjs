/**
 * Shared Three.js HD PBR models for CV15 1950s city leisure & days out:
 * zoo (modular parts + `empty` state w/ animals led away), cinema (lit marquee
 * canopy), theatre, hotel, sports ground (1 stand + 4 floodlights), swimming
 * pool, park (pond, bandstand & playground), and camp site.
 *
 * Amusement park is a separate modular row (CV36 / TW29).
 * Realistic 1947-1956 look, zero team colour, no real brands, no red cross/crescent,
 * and all four sides modelled (back door, side windows, drainpipes) for CV34.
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
        flagPivot: null,
        animalsGroup: null
    };
}

function addTree(THREE, parent, { x, y = 0.10, z, scale = 1 }) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#5E432C", roughness: 0.94 });
    const leafMat = new THREE.MeshStandardMaterial({ color: "#4D6C3E", roughness: 0.88 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * scale, 0.045 * scale, 0.28 * scale, 6), trunkMat);
    trunk.position.set(x, y + 0.14 * scale, z);
    parent.add(trunk);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.20 * scale, 0), leafMat);
    crown.position.set(x, y + 0.38 * scale, z);
    parent.add(crown);
}

function addBench(THREE, parent, { x, y = 0.10, z, rotY = 0 }) {
    const woodMat = new THREE.MeshStandardMaterial({ color: "#7B5636", roughness: 0.9 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#2D3136", roughness: 0.55, metalness: 0.65 });
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.08), woodMat);
    seat.position.y = 0.06;
    g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.02), woodMat);
    back.position.set(0, 0.11, -0.03);
    g.add(back);
    for (const lx of [-0.10, 0.10]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.07, 0.07), ironMat);
        leg.position.set(lx, 0.035, 0);
        g.add(leg);
    }
    parent.add(g);
}

function buildElephant(THREE, parent, { x, y = 0.10, z, rotY = 0, scale = 1 }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const mat = new THREE.MeshStandardMaterial({ color: "#7E7A76", roughness: 0.92 });
    const ivory = new THREE.MeshStandardMaterial({ color: "#E6DEC8", roughness: 0.65 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32 * scale, 0.22 * scale, 0.20 * scale), mat);
    torso.position.y = 0.21 * scale;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.16 * scale, 0.18 * scale, 0.18 * scale), mat);
    head.position.set(0.19 * scale, 0.24 * scale, 0);
    g.add(head);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * scale, 0.018 * scale, 0.18 * scale, 6), mat);
    trunk.rotation.z = 0.35;
    trunk.position.set(0.28 * scale, 0.14 * scale, 0);
    g.add(trunk);
    for (const tz of [-0.06, 0.06]) {
        const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.012 * scale, 0.09 * scale, 5), ivory);
        tusk.rotation.z = -Math.PI / 2 + 0.2;
        tusk.position.set(0.28 * scale, 0.19 * scale, tz * scale);
        g.add(tusk);
    }
    for (const lx of [-0.10, 0.10]) {
        for (const lz of [-0.06, 0.06]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scale, 0.036 * scale, 0.14 * scale, 6), mat);
            leg.position.set(lx * scale, 0.07 * scale, lz * scale);
            g.add(leg);
        }
    }
    parent.add(g);
}

function buildZoo(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const turfMat = new THREE.MeshStandardMaterial({ color: "#5E7247", roughness: 0.96 });
    const pathMat = new THREE.MeshStandardMaterial({ color: "#B8AA8F", roughness: 0.95 });
    const brickMat = createWallMaterial(THREE, "brick", "#8F5A46", { seed, repeatX: 2, repeatY: 1 });
    const stoneMat = createWallMaterial(THREE, "stone", "#B9AE9A", { seed: seed + 7, repeatX: 2, repeatY: 1 });
    const rockMat = new THREE.MeshStandardMaterial({ color: "#767268", roughness: 0.96 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2D7A8E", roughness: 0.16, metalness: 0.18 });
    const wireMat = new THREE.MeshStandardMaterial({ color: "#4E555A", roughness: 0.55, metalness: 0.72, wireframe: true });
    const fenceMat = new THREE.MeshStandardMaterial({ color: "#3A3F44", roughness: 0.65, metalness: 0.6 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: "#3F5932", roughness: 0.96 });

    // Modular zoo sub-groups (CV15: zoo drawn as parts)
    const groundGrp = new THREE.Group();
    groundGrp.name = "zoo-grounds";
    const turf = new THREE.Mesh(new THREE.BoxGeometry(5.68, 0.03, 4.68 * Z_DEPTH_SCALE), turfMat);
    turf.position.set(0, baseY + 0.015, 0);
    groundGrp.add(turf);
    // Gravel cross-paths
    const pathNS = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.036, 4.48 * Z_DEPTH_SCALE), pathMat);
    pathNS.position.set(0, baseY + 0.018, 0.12 * Z_DEPTH_SCALE);
    const pathEW = new THREE.Mesh(new THREE.BoxGeometry(5.20, 0.036, 0.52 * Z_DEPTH_SCALE), pathMat);
    pathEW.position.set(0, baseY + 0.018, 0.35 * Z_DEPTH_SCALE);
    groundGrp.add(pathNS, pathEW);
    body.add(groundGrp);

    // 1. Stone arch entrance gate ("CITY ZOO")
    const gateGroup = new THREE.Group();
    gateGroup.name = "zoo-gate";
    const gateZ = 2.12 * Z_DEPTH_SCALE;
    for (const px of [-0.62, 0.62]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.78, 0.30), stoneMat);
        pillar.position.set(px, baseY + 0.39, gateZ);
        gateGroup.add(pillar);
        addLamp(THREE, gateGroup, parts, { x: px, y: baseY + 0.84, z: gateZ, color: "#FFD280", scale: 0.95 });
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.22, 0.32), stoneMat);
    lintel.position.set(0, baseY + 0.82, gateZ);
    gateGroup.add(lintel);
    addSign(THREE, gateGroup, { x: 0, y: baseY + 0.82, z: gateZ + 0.18, width: 1.24, height: 0.16, text: "CITY ZOO", kit });
    body.add(gateGroup);

    // 2. Brick elephant house (back-left) with 4-side details
    const elephantHouseGroup = new THREE.Group();
    elephantHouseGroup.name = "zoo-elephant-house";
    const eW = 1.66, eD = 1.12 * Z_DEPTH_SCALE, eH = 0.96;
    const eX = -1.62, eZ = -1.16 * Z_DEPTH_SCALE;
    const eHouse = new THREE.Mesh(new THREE.BoxGeometry(eW, eH, eD), brickMat);
    eHouse.position.set(eX, baseY + eH * 0.5, eZ);
    elephantHouseGroup.add(eHouse);
    const eRoof = addRoof(THREE, elephantHouseGroup, { width: eW + 0.08, depth: eD + 0.08, baseY: baseY + eH, kit: CIVILIAN_KITS["european-brick"], seed: seed + 11 });
    eRoof.group.position.set(eX, baseY + eH, eZ);
    addDoor(THREE, elephantHouseGroup, parts, { x: eX, y: baseY + 0.26, z: eZ + eD * 0.5 + 0.01, width: 0.48, height: 0.50, kit, doubleDoor: true, withLamp: true });
    addRearAndSideDetails(THREE, elephantHouseGroup, parts, { x: eX, y0: baseY, z: eZ, w: eW, d: eD, h: eH, kit, sideWindows: 2 });
    // Paddock rail around elephant yard
    const padFenceF = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.18, 0.04), fenceMat);
    padFenceF.position.set(eX, baseY + 0.11, -0.02 * Z_DEPTH_SCALE);
    elephantHouseGroup.add(padFenceF);
    body.add(elephantHouseGroup);

    // 3. Domed wire-frame aviary (back-right)
    const aviaryGroup = new THREE.Group();
    aviaryGroup.name = "zoo-aviary";
    const avX = 1.56, avZ = -1.04 * Z_DEPTH_SCALE;
    const avBase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.86, 0.14, 16), stoneMat);
    avBase.position.set(avX, baseY + 0.07, avZ);
    aviaryGroup.add(avBase);
    const avDome = new THREE.Mesh(new THREE.SphereGeometry(0.80, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), wireMat);
    avDome.position.set(avX, baseY + 0.14, avZ);
    aviaryGroup.add(avDome);
    addTree(THREE, aviaryGroup, { x: avX - 0.18, y: baseY + 0.12, z: avZ - 0.10, scale: 0.85 });
    body.add(aviaryGroup);

    // 4. Oval seal pool (front-left)
    const sealPoolGroup = new THREE.Group();
    sealPoolGroup.name = "zoo-seal-pool";
    const spX = -1.58, spZ = 1.24 * Z_DEPTH_SCALE;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.92, 0.16, 18), stoneMat);
    rim.scale.set(1.18, 1.0, 0.78);
    rim.position.set(spX, baseY + 0.08, spZ);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.04, 18), waterMat);
    pool.scale.set(1.18, 1.0, 0.78);
    pool.position.set(spX, baseY + 0.15, spZ);
    const sealRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), rockMat);
    sealRock.scale.set(1.2, 0.7, 0.9);
    sealRock.position.set(spX - 0.18, baseY + 0.22, spZ - 0.06);
    sealPoolGroup.add(rim, pool, sealRock);
    body.add(sealPoolGroup);

    // 5. Stepped monkey rock island (front-right)
    const monkeyRockGroup = new THREE.Group();
    monkeyRockGroup.name = "zoo-monkey-rock";
    const mrX = 1.56, mrZ = 1.22 * Z_DEPTH_SCALE;
    const mrMoat = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.88, 0.08, 16), waterMat);
    mrMoat.position.set(mrX, baseY + 0.04, mrZ);
    const mrBase = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), rockMat);
    mrBase.scale.set(1.12, 0.82, 0.92);
    mrBase.position.set(mrX, baseY + 0.30, mrZ);
    const mrTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), rockMat);
    mrTop.position.set(mrX + 0.08, baseY + 0.66, mrZ - 0.04);
    monkeyRockGroup.add(mrMoat, mrBase, mrTop);
    body.add(monkeyRockGroup);

    // 6. Perimeter hedges & iron railings + trees
    const fencesGroup = new THREE.Group();
    fencesGroup.name = "zoo-fences";
    const hedgeBack = new THREE.Mesh(new THREE.BoxGeometry(5.68, 0.28, 0.18), hedgeMat);
    hedgeBack.position.set(0, baseY + 0.14, -2.26 * Z_DEPTH_SCALE);
    fencesGroup.add(hedgeBack);
    for (const sx of [-2.78, 2.78]) {
        const hedgeSide = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 4.56 * Z_DEPTH_SCALE), hedgeMat);
        hedgeSide.position.set(sx, baseY + 0.14, 0);
        fencesGroup.add(hedgeSide);
    }
    for (const fx of [-1.76, 1.76]) {
        const hedgeFront = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.22, 0.14), hedgeMat);
        hedgeFront.position.set(fx, baseY + 0.11, 2.24 * Z_DEPTH_SCALE);
        fencesGroup.add(hedgeFront);
    }
    addTree(THREE, fencesGroup, { x: -0.45, y: baseY, z: -1.60 * Z_DEPTH_SCALE, scale: 1.0 });
    addTree(THREE, fencesGroup, { x: 0.48, y: baseY, z: -1.48 * Z_DEPTH_SCALE, scale: 0.9 });
    addBench(THREE, fencesGroup, { x: -0.52, y: baseY, z: 0.56 * Z_DEPTH_SCALE, rotY: 0 });
    addBench(THREE, fencesGroup, { x: 0.52, y: baseY, z: 0.56 * Z_DEPTH_SCALE, rotY: 0 });
    body.add(fencesGroup);

    // 7. Calm animals group (hidden in `empty` and `ruined` states)
    const animalsGroup = new THREE.Group();
    animalsGroup.name = "zoo-animals";
    // Two calm elephants in front of the elephant house
    buildElephant(THREE, animalsGroup, { x: eX - 0.34, y: baseY + 0.03, z: -0.34 * Z_DEPTH_SCALE, rotY: 0.45, scale: 1.15 });
    buildElephant(THREE, animalsGroup, { x: eX + 0.34, y: baseY + 0.03, z: -0.26 * Z_DEPTH_SCALE, rotY: -0.6, scale: 0.88 });
    // Seals resting on pool rock & swimming
    const sealMat = new THREE.MeshStandardMaterial({ color: "#4D565C", roughness: 0.35 });
    for (const [sx, sy, sz, ry] of [
        [spX + 0.26, baseY + 0.18, spZ + 0.10, 0.8],
        [spX - 0.38, baseY + 0.18, spZ + 0.18, -0.5],
        [spX - 0.14, baseY + 0.36, spZ - 0.04, 1.1]
    ]) {
        const seal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.09), sealMat);
        seal.position.set(sx, sy, sz);
        seal.rotation.y = ry;
        animalsGroup.add(seal);
    }
    // Monkeys perched on stepped monkey rock
    const monkeyMat = new THREE.MeshStandardMaterial({ color: "#6E4A32", roughness: 0.92 });
    for (const [mx, my, mz] of [
        [mrX - 0.22, baseY + 0.56, mrZ + 0.16],
        [mrX + 0.12, baseY + 0.86, mrZ - 0.02],
        [mrX + 0.28, baseY + 0.48, mrZ - 0.14]
    ]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.08), monkeyMat);
        m.position.set(mx, my, mz);
        animalsGroup.add(m);
    }
    // Bright small birds perched inside aviary dome
    for (const [bx, by, bz, c] of [
        [avX + 0.22, baseY + 0.58, avZ + 0.12, "#E8C547"],
        [avX - 0.24, baseY + 0.50, avZ + 0.20, "#6BA8D9"],
        [avX + 0.06, baseY + 0.68, avZ - 0.18, "#E07A5F"]
    ]) {
        const bird = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, 0.06, 0.06),
            new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })
        );
        bird.position.set(bx, by, bz);
        animalsGroup.add(bird);
    }
    body.add(animalsGroup);
    parts.animalsGroup = animalsGroup;

    return { w: eW, d: eD, h: eH, cx: eX, cz: eZ };
}

function buildCinema(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const creamMat = createWallMaterial(THREE, "plaster", "#E4DAC6", { seed, repeatX: 2, repeatY: 1 });
    const brickMat = createWallMaterial(THREE, "brick", "#8C4F3E", { seed: seed + 5, repeatX: 2, repeatY: 1 });
    const marqueeMat = new THREE.MeshStandardMaterial({
        color: "#FFF2CC", emissive: "#FFB84D", emissiveIntensity: 1.35, roughness: 0.22
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#6E2E2B", roughness: 0.55, metalness: 0.25 });

    const w = 1.62, d = 1.34 * Z_DEPTH_SCALE, h = 1.18, cz = -0.14 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), creamMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    // Art-deco stepped brick crown parapet
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.16, d + 0.06), brickMat);
    parapet.position.set(0, baseY + h + 0.08, cz);
    body.add(parapet);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.18), trimMat);
    fin.position.set(0, baseY + h + 0.26, cz + d * 0.5 - 0.12);
    body.add(fin);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.44, height: 0.36, kit, doubleDoor: true, withLamp: false });

    // Projecting lit marquee canopy + warm glowing bulbs
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.38), trimMat);
    canopy.position.set(0, baseY + 0.52, fz + 0.19);
    body.add(canopy);
    const signBand = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.11, 0.04), marqueeMat);
    signBand.position.set(0, baseY + 0.52, fz + 0.38);
    markNightGlow(signBand, "#FFD280");
    body.add(signBand);
    parts.nightGlowMeshes.push(signBand);
    parts.emissiveMats.push(marqueeMat);
    parts.baseEmissiveIntensities.push(1.35);

    for (let i = 0; i < 5; i++) {
        addLamp(THREE, body, parts, { x: -0.44 + i * 0.22, y: baseY + 0.42, z: fz + 0.34, color: "#FFE299", scale: 0.72 });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.90, z: fz + 0.05, width: 1.06, height: 0.16, text: "ASTRA CINEMA", kit });

    // Ticket booth & film posters
    const booth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.16), brickMat);
    booth.position.set(-0.56, baseY + 0.13, fz + 0.10);
    body.add(booth);
    for (const px of [-0.46, 0.46]) {
        const poster = new THREE.Mesh(
            new THREE.BoxGeometry(0.20, 0.28, 0.03),
            new THREE.MeshStandardMaterial({ color: px < 0 ? "#4D718A" : "#A66A43", roughness: 0.7 })
        );
        poster.position.set(px, baseY + 0.24, fz + 0.02);
        body.add(poster);
    }

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildTheatre(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC6B6", { seed, repeatX: 3, repeatY: 1 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#4D5158", roughness: 0.85 });

    const w = 2.48, d = 1.44 * Z_DEPTH_SCALE, h = 1.10, cz = -0.06 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);

    // Rear stage fly-tower rising behind main hall
    const fly = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.56, 0.74 * Z_DEPTH_SCALE), stoneMat);
    fly.position.set(0, baseY + h + 0.28, cz - 0.30 * Z_DEPTH_SCALE);
    body.add(fly);
    const flyCap = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.80 * Z_DEPTH_SCALE), slateMat);
    flyCap.position.set(0, baseY + h + 0.58, cz - 0.30 * Z_DEPTH_SCALE);
    body.add(flyCap);

    // Colonnaded front portico & pediment
    const fz = cz + d * 0.5;
    for (const cx of [-0.72, -0.24, 0.24, 0.72]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.78, 8), stoneMat);
        col.position.set(cx, baseY + 0.39, fz + 0.12);
        body.add(col);
    }
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.18, 0.26), stoneMat);
    ped.position.set(0, baseY + 0.86, fz + 0.10);
    body.add(ped);
    addSign(THREE, body, { x: 0, y: baseY + 0.86, z: fz + 0.24, width: 1.54, height: 0.14, text: "GRAND THEATRE", kit });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.52, height: 0.42, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.94, 0.94]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.54, z: fz + 0.01, width: 0.30, height: 0.38, kit, withShutters: false });
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildHotel(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#98634E", { seed, repeatX: 3, repeatY: 3 });
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC7B8", { seed: seed + 3, repeatX: 3, repeatY: 1 });

    const w = 2.26, d = 1.88 * Z_DEPTH_SCALE, h = 2.28, cz = -0.08 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    // Stone ground-floor band & cornice
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.52, d + 0.06), stoneMat);
    plinth.position.set(0, baseY + 0.26, cz);
    body.add(plinth);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, 0.12, d + 0.10), stoneMat);
    cornice.position.set(0, baseY + h + 0.06, cz);
    body.add(cornice);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.04, width: 0.42, height: 0.38, kit, doubleDoor: true, withLamp: true });
    addAwning(THREE, body, { x: 0, y: baseY + 0.48, z: fz + 0.04, width: 0.72, depth: 0.28, kit, customColor: "#6B2F2F" });
    addSign(THREE, body, { x: 0, y: baseY + 0.62, z: fz + 0.06, width: 1.04, height: 0.15, text: "PALACE HOTEL", kit });

    for (let floor = 1; floor <= 3; floor++) {
        for (const wx of [-0.74, -0.25, 0.25, 0.74]) {
            addWindow(THREE, body, parts, { x: wx, y: baseY + 0.36 + floor * 0.52, z: fz + 0.01, width: 0.26, height: 0.30, kit, withShutters: false });
        }
    }
    addWaterTank(THREE, body, { x: 0.64, y: baseY + h + 0.12, z: cz - 0.38, kit });
    addChimney(THREE, body, parts, { x: -0.72, y: baseY + h + 0.12, z: cz - 0.44, height: 0.42, kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 3 });

    return { w, d, h, cx: 0, cz };
}

function buildSportsGround(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const turfMat = new THREE.MeshStandardMaterial({ color: "#4D7C3E", roughness: 0.94 });
    const lineMat = new THREE.MeshStandardMaterial({ color: "#EAE6DC", roughness: 0.9 });
    const woodMat = createWallMaterial(THREE, "plaster", "#8C7D68", { seed, repeatX: 2, repeatY: 1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#585E64", roughness: 0.68, metalness: 0.35 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4A5157", roughness: 0.5, metalness: 0.72 });
    const floodMat = new THREE.MeshStandardMaterial({
        color: "#FFF4CC", emissive: "#FFE090", emissiveIntensity: 1.5, roughness: 0.18
    });

    // Green turf pitch + white chalk markings + goal frames
    const pitchW = 4.10, pitchD = 1.62 * Z_DEPTH_SCALE;
    const pitchZ = 0.34 * Z_DEPTH_SCALE;
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(pitchW, 0.04, pitchD), turfMat);
    pitch.position.set(0, baseY + 0.02, pitchZ);
    body.add(pitch);

    const midLine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, pitchD - 0.14), lineMat);
    midLine.position.set(0, baseY + 0.022, pitchZ);
    body.add(midLine);
    const circle = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.32, 20), lineMat);
    circle.rotation.x = -Math.PI / 2;
    circle.position.set(0, baseY + 0.046, pitchZ);
    body.add(circle);
    for (const side of [-1, 1]) {
        const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, pitchD - 0.14), lineMat);
        edgeLine.position.set(side * (pitchW * 0.5 - 0.10), baseY + 0.022, pitchZ);
        const goal = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.52), lineMat);
        goal.position.set(side * (pitchW * 0.5 - 0.08), baseY + 0.14, pitchZ);
        body.add(edgeLine, goal);
    }

    // One covered wooden/steel spectator stand on back edge with 4-side details
    const sW = 2.84, sD = 0.68 * Z_DEPTH_SCALE, sH = 0.72, sZ = -0.96 * Z_DEPTH_SCALE;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(sW, sH, sD), woodMat);
    stand.position.set(0, baseY + sH * 0.5, sZ);
    body.add(stand);
    const standRoof = new THREE.Mesh(new THREE.BoxGeometry(sW + 0.14, 0.07, sD + 0.24), roofMat);
    standRoof.position.set(0, baseY + sH + 0.05, sZ + 0.06);
    body.add(standRoof);
    addSign(THREE, body, { x: 0, y: baseY + sH + 0.06, z: sZ + sD * 0.5 + 0.19, width: 1.48, height: 0.14, text: "MUNICIPAL GROUND", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: sZ, w: sW, d: sD, h: sH, kit, sideWindows: 2 });

    // Four tall corner lattice floodlight pylons (lit vs dark contrast)
    for (const fx of [-2.18, 2.18]) {
        for (const fz of [-1.18, 1.18]) {
            const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.88, 0.09), steelMat);
            pylon.position.set(fx, baseY + 0.94, fz * Z_DEPTH_SCALE);
            body.add(pylon);
            const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.08), steelMat);
            housing.position.set(fx, baseY + 1.90, fz * Z_DEPTH_SCALE);
            housing.rotation.y = fx < 0 ? 0.55 : -0.55;
            body.add(housing);
            const bank = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.16, 0.03), floodMat);
            bank.position.set(fx, baseY + 1.90, fz * Z_DEPTH_SCALE + (fz < 0 ? 0.045 : -0.045));
            bank.rotation.y = fx < 0 ? 0.55 : -0.55;
            markNightGlow(bank, "#FFE299");
            body.add(bank);
            parts.nightGlowMeshes.push(bank);
            parts.emissiveMats.push(floodMat);
            parts.baseEmissiveIntensities.push(1.5);
            addLamp(THREE, body, parts, { x: fx, y: baseY + 1.90, z: fz * Z_DEPTH_SCALE, color: "#FFE8AA", scale: 1.35 });
        }
    }

    return { w: sW, d: sD, h: sH, cx: 0, cz: sZ };
}

function buildSwimmingPool(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#A16E5A", { seed, repeatX: 2, repeatY: 1 });
    const tileMat = new THREE.MeshStandardMaterial({ color: "#DED9CC", roughness: 0.72 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2DA4BA", roughness: 0.14, metalness: 0.12 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#D96A4E", roughness: 0.8 });

    // Changing pavilion on back-left with 4-side details
    const pW = 1.04, pD = 0.88 * Z_DEPTH_SCALE, pH = 0.76, pX = -0.84, pZ = -0.22 * Z_DEPTH_SCALE;
    const pav = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, pD), brickMat);
    pav.position.set(pX, baseY + pH * 0.5, pZ);
    body.add(pav);
    const roof = addRoof(THREE, body, { width: pW + 0.08, depth: pD + 0.08, baseY: baseY + pH, kit: CIVILIAN_KITS["european-brick"], seed: seed + 5 });
    roof.group.position.set(pX, baseY + pH, pZ);
    addDoor(THREE, body, parts, { x: pX, y: baseY + 0.22, z: pZ + pD * 0.5 + 0.01, width: 0.26, height: 0.34, kit, withLamp: true });
    addSign(THREE, body, { x: pX, y: baseY + 0.62, z: pZ + pD * 0.5 + 0.05, width: 0.88, height: 0.13, text: "LIDO POOL", kit });
    addRearAndSideDetails(THREE, body, parts, { x: pX, y0: baseY, z: pZ, w: pW, d: pD, h: pH, kit, sideWindows: 1 });

    // Tiled turquoise rectangular lap pool + lane ropes + diving board
    const poolX = 0.58;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 1.38 * Z_DEPTH_SCALE), tileMat);
    deck.position.set(poolX, baseY + 0.03, 0);
    const water = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 1.04 * Z_DEPTH_SCALE), waterMat);
    water.position.set(poolX, baseY + 0.055, 0);
    body.add(deck, water);
    for (const lz of [-0.26, 0.26]) {
        const rope = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.02, 0.02), ropeMat);
        rope.position.set(poolX, baseY + 0.085, lz * Z_DEPTH_SCALE);
        body.add(rope);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.30), tileMat);
    board.position.set(poolX, baseY + 0.20, -0.58 * Z_DEPTH_SCALE);
    body.add(board);

    return { w: pW, d: pD, h: pH, cx: pX, cz: pZ };
}

function buildPark(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const grassMat = new THREE.MeshStandardMaterial({ color: "#527641", roughness: 0.96 });
    const pathMat = new THREE.MeshStandardMaterial({ color: "#C6B99B", roughness: 0.95 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#347F96", roughness: 0.16, metalness: 0.16 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#7B5636", roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#4E6856", roughness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4E555C", roughness: 0.48, metalness: 0.65 });

    const lawn = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.03, 2.78 * Z_DEPTH_SCALE), grassMat);
    lawn.position.set(0, baseY + 0.015, 0);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.036, 0.34 * Z_DEPTH_SCALE), pathMat);
    p1.position.set(0, baseY + 0.018, 0.02 * Z_DEPTH_SCALE);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.036, 2.68 * Z_DEPTH_SCALE), pathMat);
    p2.position.set(0, baseY + 0.018, 0);
    body.add(lawn, p1, p2);

    // Octagonal wooden bandstand in centre
    const bsBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.16, 8), woodMat);
    bsBase.position.set(0, baseY + 0.08, 0);
    const bsRoof = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.34, 8), roofMat);
    bsRoof.position.set(0, baseY + 0.66, 0);
    body.add(bsBase, bsRoof);
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.40, 5), woodMat);
        post.position.set(Math.cos(ang) * 0.34, baseY + 0.34, Math.sin(ang) * 0.34);
        body.add(post);
    }
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.46, z: 0, color: "#FFD280", scale: 1.0 });

    // Blue duck pond (front-left) with tiny wooden footbridge
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.04, 16), waterMat);
    pond.scale.set(1.08, 1.0, 0.82);
    pond.position.set(-0.78, baseY + 0.035, 0.72 * Z_DEPTH_SCALE);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.68), woodMat);
    bridge.position.set(-0.78, baseY + 0.09, 0.72 * Z_DEPTH_SCALE);
    body.add(pond, bridge);

    // Small children's playground (front-right: swing frame + slide)
    const swX = 0.78, swZ = 0.76 * Z_DEPTH_SCALE;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.04), steelMat);
    topBar.position.set(swX, baseY + 0.42, swZ);
    body.add(topBar);
    for (const lx of [-0.26, 0.26]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.04), steelMat);
        leg.position.set(swX + lx, baseY + 0.22, swZ);
        body.add(leg);
    }
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.06), steelMat);
    slide.rotation.x = 0.65;
    slide.position.set(swX + 0.42, baseY + 0.16, swZ + 0.08);
    body.add(slide);

    // Trees & benches
    for (const [tx, tz, sc] of [
        [-0.92, -0.78, 1.15],
        [0.88, -0.74, 1.05],
        [-0.42, -0.96, 0.90],
        [0.44, -0.98, 0.95]
    ]) {
        addTree(THREE, body, { x: tx, y: baseY + 0.02, z: tz * Z_DEPTH_SCALE, scale: sc });
    }
    addBench(THREE, body, { x: -0.62, y: baseY + 0.03, z: -0.26 * Z_DEPTH_SCALE, rotY: 0 });
    addBench(THREE, body, { x: 0.62, y: baseY + 0.03, z: -0.26 * Z_DEPTH_SCALE, rotY: 0 });

    return { w: 0.88, d: 0.88, h: 0.68, cx: 0, cz: 0 };
}

function buildCampSite(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const turfMat = new THREE.MeshStandardMaterial({ color: "#587042", roughness: 0.96 });
    const hutMat = createWallMaterial(THREE, "plaster", "#8C7658", { seed, repeatX: 1, repeatY: 1 });
    const canvasColors = ["#C9BC9A", "#7A8464", "#B8845A"];
    const fireMat = new THREE.MeshStandardMaterial({
        color: "#FFAA44", emissive: "#FF6618", emissiveIntensity: 1.4, roughness: 0.35
    });

    const turf = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.03, 1.88 * Z_DEPTH_SCALE), turfMat);
    turf.position.set(0, baseY + 0.015, 0);
    body.add(turf);

    // Small wooden washblock hut (back-left) with 4-side details
    const hW = 0.72, hD = 0.56 * Z_DEPTH_SCALE, hH = 0.54, hX = -0.44, hZ = -0.46 * Z_DEPTH_SCALE;
    const hut = new THREE.Mesh(new THREE.BoxGeometry(hW, hH, hD), hutMat);
    hut.position.set(hX, baseY + hH * 0.5, hZ);
    body.add(hut);
    const roof = addRoof(THREE, body, { width: hW + 0.06, depth: hD + 0.06, baseY: baseY + hH, kit: CIVILIAN_KITS["european-brick"], seed: seed + 19 });
    roof.group.position.set(hX, baseY + hH, hZ);
    addDoor(THREE, body, parts, { x: hX, y: baseY + 0.16, z: hZ + hD * 0.5 + 0.01, width: 0.16, height: 0.24, kit, withLamp: true });
    addRearAndSideDetails(THREE, body, parts, { x: hX, y0: baseY, z: hZ, w: hW, d: hD, h: hH, kit, sideWindows: 1 });

    // Three classic A-frame canvas ridge tents (flat bottom, crisp top ridge)
    const poleMat = new THREE.MeshStandardMaterial({ color: "#4E3A28", roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
        const tx = i === 0 ? 0.50 : -0.46 + (i - 1) * 0.88;
        const tz = (i === 0 ? -0.34 : 0.44) * Z_DEPTH_SCALE;
        const tentGrp = new THREE.Group();
        tentGrp.position.set(tx, baseY, tz);
        tentGrp.rotation.y = i === 0 ? -0.18 : i === 1 ? 0.12 : -0.12;
        const mat = new THREE.MeshStandardMaterial({ color: canvasColors[i], roughness: 0.92 });
        // Triangular prism lying along Z with ridge on +Y and base flat on y=0
        const bodyTent = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.50, 3), mat);
        bodyTent.rotation.x = Math.PI / 2;
        bodyTent.rotation.y = 0;
        bodyTent.position.y = 0.13;
        bodyTent.scale.set(1.0, 1.0, 0.92);
        // Dark canvas doorway flap on front face
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.02), poleMat);
        flap.position.set(0, 0.09, 0.25);
        tentGrp.add(bodyTent, flap);
        body.add(tentGrp);
    }

    // Campfire ring (warm glow in lit, cold in dark)
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 6), fireMat);
    fire.position.set(0.04, baseY + 0.09, 0.02 * Z_DEPTH_SCALE);
    markNightGlow(fire, "#FF9933");
    body.add(fire);
    parts.nightGlowMeshes.push(fire);
    parts.emissiveMats.push(fireMat);
    parts.baseEmissiveIntensities.push(1.4);
    addLamp(THREE, body, parts, { x: 0.04, y: baseY + 0.14, z: 0.02 * Z_DEPTH_SCALE, color: "#FF9944", scale: 1.0 });

    return { w: hW, d: hD, h: hH, cx: hX, cz: hZ };
}

const KIND_SPECS = {
    "zoo": { wTiles: 6, hTiles: 5, kitId: "coastal-stone", seed: 1501, build: buildZoo },
    "cinema": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 1511, build: buildCinema },
    "theatre": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 1521, build: buildTheatre },
    "hotel": { wTiles: 3, hTiles: 3, kitId: "european-brick", seed: 1531, build: buildHotel },
    "sports-ground": { wTiles: 5, hTiles: 3, kitId: "plain-concrete", seed: 1541, build: buildSportsGround },
    "swimming-pool": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 1551, build: buildSwimmingPool },
    "park": { wTiles: 3, hTiles: 3, kitId: "coastal-stone", seed: 1561, build: buildPark },
    "camp-site": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 1571, build: buildCampSite }
};

export function buildCityLeisureBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV15 city leisure kind: ${kind}`);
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

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 31 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        if (state === "empty") {
            applyCivilianBuildingState(parts, "lit", frameIdx, totalFrames);
            if (parts.animalsGroup) parts.animalsGroup.visible = false;
            return;
        }
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        if (parts.animalsGroup) parts.animalsGroup.visible = state !== "ruined";
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
