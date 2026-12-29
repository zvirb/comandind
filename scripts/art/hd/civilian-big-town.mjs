/**
 * Shared Three.js HD PBR models for CV22 1950s big town buildings (24 sprites):
 * homes & guests, public buildings (clinic with pale-blue flag, bath house,
 * covered market hall, bandstand), 3 shops matching CV12's 1x2 street block
 * (hardware, bookshop, night-bell chemist), freight & rail buildings, gasworks
 * with rising/sinking gas holder, and work & supply buildings.
 *
 * Rules:
 *   - Strictly 1947–1956 look (brick, timber, cast steel, concrete, corrugated iron).
 *   - Zero team colour (`team: false`, no `sheet.team.png`).
 *   - NO red cross and NO red crescent: clinic & chemist use pale blue
 *     (`#7CC4E8`, `#A6E1FA`, `addMedicineMarker`).
 *   - Every walled building models all four sides via `addRearAndSideDetails`.
 *   - Invented generic names on signs only; no real-world brands or slogans.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    MEDICINE_FLAG_COLOR,
    MEDICINE_LAMP_COLOR,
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
        flagPivot: null,
        burnGroup: null,
        flames: [],
        gasBell: null,
        gasBellBaseY: 0,
        gasHolderPivot: null
    };
}

function addBurnFlames(THREE, body, parts, positions, baseY = 0.25) {
    const burnGroup = new THREE.Group();
    const flames = [];
    const flameColors = ["#FFD844", "#FF8822", "#FF4411"];
    for (let i = 0; i < positions.length; i++) {
        const [fx, fz, radius = 0.14, height = 0.48] = positions[i];
        const fMat = new THREE.MeshStandardMaterial({
            color: flameColors[i % flameColors.length],
            emissive: flameColors[i % flameColors.length],
            emissiveIntensity: 2.0,
            roughness: 0.3
        });
        const flame = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7), fMat);
        flame.position.set(fx, baseY + height * 0.5, fz);
        burnGroup.add(flame);
        flames.push(flame);
    }
    burnGroup.visible = false;
    body.add(burnGroup);
    parts.burnGroup = burnGroup;
    parts.flames = flames;
}

function addDisplayWindowBox(THREE, body, parts, { x, y, z, w = 0.44, h = 0.32, bgHex = "#FFE8B8", frameHex = "#3C332B" }) {
    const frameMat = new THREE.MeshStandardMaterial({ color: frameHex, roughness: 0.72, metalness: 0.14 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.06), frameMat);
    frame.position.set(x, y, z);
    body.add(frame);

    const backDark = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 0.04),
        new THREE.MeshStandardMaterial({ color: "#1C2126", roughness: 0.3 })
    );
    backDark.position.set(x, y, z + 0.015);
    body.add(backDark);

    const backLitMat = new THREE.MeshStandardMaterial({
        color: bgHex,
        emissive: bgHex,
        emissiveIntensity: 1.05,
        roughness: 0.25
    });
    const backLit = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.042), backLitMat);
    backLit.position.set(x, y, z + 0.025);
    markNightGlow(backLit, bgHex);
    body.add(backLit);
    parts.nightGlowMeshes.push(backLit);
    parts.emissiveMats.push(backLitMat);
    parts.baseEmissiveIntensities.push(1.05);
}

/** Shared 1x2 city street block matching CV12 (`w=0.90, d=1.48*Z_DEPTH_SCALE, cz=-0.10*Z_DEPTH_SCALE`). */
function buildMatchingShopBlock(THREE, body, parts, {
    signText,
    upperHex = "#8F5744",
    upperKind = "brick",
    awningColor = "#3B5949",
    accentHex = null,
    winBg = "#FFE8B8",
    floors = 3,
    seed = 2208,
    decorate
}) {
    const kit = CIVILIAN_KITS["european-brick"];
    const baseY = 0.10;
    const w = 0.90;
    const d = 1.48 * Z_DEPTH_SCALE;
    const shopH = 0.64;
    const upperH = floors === 2 ? 0.56 : 1.08;
    const h = shopH + upperH;
    const cz = -0.10 * Z_DEPTH_SCALE;

    const upperMat = createWallMaterial(THREE, upperKind, upperHex, { seed, repeatX: 1, repeatY: 2 });
    const shopBaseMat = createWallMaterial(THREE, "plaster", "#D8CEBC", { seed: seed + 3, repeatX: 1, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C9BDA9", roughness: 0.84 });

    const ground = new THREE.Mesh(new THREE.BoxGeometry(w, shopH, d), shopBaseMat);
    ground.position.set(0, baseY + shopH * 0.5, cz);
    body.add(ground);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), upperMat);
    upper.position.set(0, baseY + shopH + upperH * 0.5, cz);
    body.add(upper);

    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.055, d + 0.05), trimMat);
    band.position.set(0, baseY + shopH, cz);
    body.add(band);

    const fz = cz + d * 0.5;
    const upperYs = floors === 2 ? [baseY + shopH + 0.28] : [baseY + shopH + 0.28, baseY + shopH + 0.78];
    for (const wy of upperYs) {
        for (const wx of [-0.22, 0.22]) {
            addWindow(THREE, body, parts, { x: wx, y: wy, z: fz + 0.01, width: 0.19, height: 0.24, kit, withShutters: true });
        }
    }

    addDoor(THREE, body, parts, { x: -0.26, y: baseY + 0.20, z: fz + 0.01, width: 0.18, height: 0.30, kit, withLamp: false });
    addAwning(THREE, body, { x: 0, y: baseY + 0.48, z: fz, width: w - 0.06, depth: 0.26, kit, customColor: awningColor });
    addSign(THREE, body, { x: 0, y: baseY + 0.59, z: fz + 0.055, width: w - 0.04, height: 0.14, text: signText, kit, accentHex });
    addDisplayWindowBox(THREE, body, parts, { x: 0.14, y: baseY + 0.25, z: fz + 0.005, w: 0.44, h: 0.32, bgHex: winBg });

    if (decorate) decorate(THREE, body, parts, { baseY, fz, cz, topY: baseY + h, kit });

    const roof = addRoof(THREE, body, { width: w + 0.04, depth: d + 0.04, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 11 });
    roof.group.position.set(0, baseY + h, cz);
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Homes & guests (3)                                                         */
/* -------------------------------------------------------------------------- */

function buildWorkersDormitory(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8B5744", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C8BBA6", roughness: 0.85 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#363B40", roughness: 0.58, metalness: 0.55 });
    const w = 2.48, d = 1.16 * Z_DEPTH_SCALE, h = 1.24, cz = -0.06 * Z_DEPTH_SCALE;

    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    block.position.set(0, baseY + h * 0.5, cz);
    body.add(block);

    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.055, d + 0.06), trimMat);
    band.position.set(0, baseY + 0.62, cz);
    body.add(band);

    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.92, y: roof.topY - 0.10, z: cz - 0.22, height: 0.34, kit });
    addChimney(THREE, body, parts, { x: 0.92, y: roof.topY - 0.10, z: cz - 0.22, height: 0.34, kit });
    addWashingLine(THREE, body, parts, { x: 0, y: roof.topY - 0.06, z: cz + 0.08, span: 0.92 });

    const fz = cz + d * 0.5;
    for (const wx of [-0.90, -0.45, 0, 0.45, 0.90]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.92, z: fz + 0.01, width: 0.21, height: 0.25, kit, withShutters: true });
        if (wx !== 0) {
            addWindow(THREE, body, parts, { x: wx, y: baseY + 0.34, z: fz + 0.01, width: 0.21, height: 0.25, kit, withShutters: true });
        }
    }
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.28, height: 0.36, kit, doubleDoor: true, withLamp: true });

    // External iron fire/access stairs along the right gable
    const stairX = w * 0.5 + 0.12;
    const landing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.32), ironMat);
    landing.position.set(stairX, baseY + 0.62, cz + 0.24);
    body.add(landing);
    for (let s = 0; s < 5; s++) {
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.10), ironMat);
        tread.position.set(stairX, baseY + 0.10 + s * 0.11, cz - 0.22 + s * 0.09);
        body.add(tread);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.72, 0.025), ironMat);
    rail.position.set(stairX + 0.09, baseY + 0.66, cz + 0.36);
    body.add(rail);

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildVilla(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "plaster", "#E4DAC3", { seed, repeatX: 2, repeatY: 2 });
    const gardenWallMat = createWallMaterial(THREE, "stone", "#CBBBA0", { seed: seed + 4, repeatX: 3, repeatY: 1 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: "#68824B", roughness: 0.96 });
    const bushMat = new THREE.MeshStandardMaterial({ color: "#4D6938", roughness: 0.95 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#32373C", roughness: 0.55, metalness: 0.6 });

    // Garden lawn + low perimeter wall
    const dPlate = 1.66 * Z_DEPTH_SCALE;
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.025, dPlate), lawnMat);
    lawn.position.set(0, baseY + 0.012, 0);
    body.add(lawn);
    for (const sx of [-0.88, 0.88]) {
        const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, dPlate), gardenWallMat);
        sideW.position.set(sx, baseY + 0.13, 0);
        body.add(sideW);
    }
    const backW = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.26, 0.08), gardenWallMat);
    backW.position.set(0, baseY + 0.13, -dPlate * 0.5);
    body.add(backW);
    for (const fx of [-0.56, 0.56]) {
        const fw = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.08), gardenWallMat);
        fw.position.set(fx, baseY + 0.13, dPlate * 0.5);
        body.add(fw);
    }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.03), ironMat);
    gate.position.set(0, baseY + 0.14, dPlate * 0.5);
    body.add(gate);

    // Main detached 2-storey house
    const w = 1.18, d = 0.88 * Z_DEPTH_SCALE, h = 1.12, cz = -0.22 * Z_DEPTH_SCALE;
    const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    house.position.set(0, baseY + h * 0.5, cz);
    body.add(house);

    const tileKit = { ...CIVILIAN_KITS["european-brick"], roofColor: "#8C4D3A", parapetColor: "#C8BBA2" };
    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit: tileKit, seed: seed + 7 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: 0.34, y: roof.topY - 0.10, z: cz - 0.16, height: 0.30, kit: tileKit });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.22, height: 0.34, kit, withLamp: true });
    for (const wx of [-0.36, 0.36]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.32, z: fz + 0.01, width: 0.20, height: 0.25, kit, withShutters: true });
    }
    for (const wx of [-0.34, 0, 0.34]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.84, z: fz + 0.01, width: 0.20, height: 0.24, kit, withShutters: true });
    }
    // Small balcony rail over porch
    const balc = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.20), new THREE.MeshStandardMaterial({ color: "#C8BBA2", roughness: 0.85 }));
    balc.position.set(0, baseY + 0.54, fz + 0.10);
    body.add(balc);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.03), ironMat);
    rail.position.set(0, baseY + 0.63, fz + 0.19);
    body.add(rail);

    // Garden shrubs / cypresses
    for (const [bx, bz, r] of [[-0.58, 0.42, 0.14], [0.58, 0.42, 0.14], [-0.62, -0.35, 0.16]]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), bushMat);
        bush.position.set(bx, baseY + r * 0.9, bz * Z_DEPTH_SCALE);
        body.add(bush);
    }
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildRoadsideInn(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const plasterMat = createWallMaterial(THREE, "plaster", "#E2D2B4", { seed, repeatX: 3, repeatY: 2 });
    const timberMat = new THREE.MeshStandardMaterial({ color: "#58402C", roughness: 0.9 });
    const tileKit = { ...CIVILIAN_KITS["european-brick"], roofColor: "#7F4834" };

    const w = 2.48, d = 0.86 * Z_DEPTH_SCALE, h = 1.18, cz = -0.34 * Z_DEPTH_SCALE;
    const main = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plasterMat);
    main.position.set(0, baseY + h * 0.5, cz);
    body.add(main);
    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit: tileKit, seed: seed + 9 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.82, y: roof.topY - 0.10, z: cz - 0.12, height: 0.36, kit: tileKit });

    // Timber side wing forming a small welcoming courtyard
    const wingW = 0.72, wingD = 0.58 * Z_DEPTH_SCALE, wingH = 0.78;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, wingH, wingD), plasterMat);
    wing.position.set(-0.88, baseY + wingH * 0.5, 0.34 * Z_DEPTH_SCALE);
    body.add(wing);
    const wRoof = addRoof(THREE, body, { width: wingW + 0.06, depth: wingD + 0.06, baseY: baseY + wingH, kit: tileKit, seed: seed + 13 });
    wRoof.group.position.set(-0.88, baseY + wingH, 0.34 * Z_DEPTH_SCALE);

    // Courtyard low wall & lanterns
    const cWall = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 0.08), new THREE.MeshStandardMaterial({ color: "#9C8D78", roughness: 0.92 }));
    cWall.position.set(0.38, baseY + 0.08, 0.62 * Z_DEPTH_SCALE);
    body.add(cWall);
    addLamp(THREE, body, parts, { x: 0.04, y: baseY + 0.42, z: 0.58 * Z_DEPTH_SCALE, color: "#FFD080", scale: 1.0 });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0.10, y: baseY + 0.22, z: fz + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.72, -0.30, 0.58, 0.96]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.34, z: fz + 0.01, width: 0.21, height: 0.25, kit, withShutters: true });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.86, z: fz + 0.01, width: 0.21, height: 0.25, kit, withShutters: true });
    }
    addSign(THREE, body, { x: 0.10, y: baseY + 0.62, z: fz + 0.06, width: 1.24, height: 0.16, text: "ROADSIDE INN", kit });

    // Projecting wrought-iron hanging inn sign bracket
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.34), timberMat);
    bracket.position.set(0.56, baseY + 0.72, fz + 0.18);
    const hangBoard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.20, 0.22), new THREE.MeshStandardMaterial({ color: "#4D3928", roughness: 0.75 }));
    hangBoard.position.set(0.56, baseY + 0.59, fz + 0.26);
    body.add(bracket, hangBoard);

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

/* -------------------------------------------------------------------------- */
/* Public buildings (4)                                                       */
/* -------------------------------------------------------------------------- */

function buildSmallClinic(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const whiteMat = createWallMaterial(THREE, "plaster", "#ECEAE2", { seed, repeatX: 2, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: MEDICINE_FLAG_COLOR, roughness: 0.62 });
    const w = 1.56, d = 1.18 * Z_DEPTH_SCALE, h = 1.12, cz = -0.06 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), whiteMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 3 });
    roof.group.position.set(0, baseY + h, cz);
    addRoofVents(THREE, body, { x: -0.24, y: roof.topY, z: cz - 0.10, kit: CIVILIAN_KITS["plain-concrete"], count: 2 });

    const fz = cz + d * 0.5;
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.07, 0.06), trimMat);
    band.position.set(0, baseY + 0.56, fz + 0.03);
    body.add(band);

    addAwning(THREE, body, { x: 0, y: baseY + 0.50, z: fz, width: 0.72, depth: 0.26, kit, customColor: MEDICINE_FLAG_COLOR });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz + 0.01, width: 0.28, height: 0.36, kit, doubleDoor: true, withLamp: false });
    addMedicineMarker(THREE, body, parts, { x: 0.36, y: baseY + 0.66, z: fz + 0.02 });
    for (const wx of [-0.48, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.32, z: fz + 0.01, width: 0.24, height: 0.25, kit, glowColor: "#E8F6FF", withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.84, z: fz + 0.01, width: 0.24, height: 0.25, kit, glowColor: "#E8F6FF", withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.68, z: fz + 0.07, width: 0.92, height: 0.15, text: "TOWN CLINIC", kit, accentHex: MEDICINE_FLAG_COLOR });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildBathHouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC4AF", { seed, repeatX: 2, repeatY: 1 });
    const brickMat = createWallMaterial(THREE, "brick", "#8A4E3E", { seed: seed + 5, repeatX: 1, repeatY: 2 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#68827B", roughness: 0.56, metalness: 0.34 });
    const w = 1.54, d = 1.18 * Z_DEPTH_SCALE, h = 0.96, cz = -0.04 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["coastal-stone"], seed: seed + 6 });
    roof.group.position.set(0, baseY + h, cz);

    // Central hemispherical bath dome & drum
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.22, 16), stoneMat);
    drum.position.set(-0.08, roof.topY + 0.11, cz);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(-0.08, roof.topY + 0.20, cz);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.22, 8), domeMat);
    finial.position.set(-0.08, roof.topY + 0.72, cz);
    body.add(drum, dome, finial);

    // Tall brick boiler chimney with steam/smoke
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 1.72, 10), brickMat);
    stack.position.set(0.56, baseY + 0.86, cz - 0.30);
    body.add(stack);
    addChimney(THREE, body, parts, { x: 0.56, y: baseY + 1.56, z: cz - 0.30, height: 0.24, kit });

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.02, width: 0.64, steps: 2, color: "#B5A893" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.30, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.48, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.44, z: fz + 0.01, width: 0.22, height: 0.28, kit, glowColor: "#FFE2B2", withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.76, z: fz + 0.05, width: 1.08, height: 0.14, text: "BATH HOUSE", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 1 });
    return { w, d, h, cx: 0, cz };
}

function buildCoveredMarketHall(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#945C46", { seed, repeatX: 2, repeatY: 1 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#58626A", roughness: 0.55, metalness: 0.48 });
    const crateMat = new THREE.MeshStandardMaterial({ color: "#B28B56", roughness: 0.92 });
    const w = 2.48, d = 1.24 * Z_DEPTH_SCALE, h = 0.76, cz = -0.04 * Z_DEPTH_SCALE;

    // Lower brick end walls & open iron arcade piers
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), brickMat);
    backWall.position.set(0, baseY + h * 0.5, cz - d * 0.5 + 0.06);
    body.add(backWall);
    for (const sx of [-1, 1]) {
        const endWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, d), brickMat);
        endWall.position.set(sx * (w * 0.5 - 0.07), baseY + h * 0.5, cz);
        body.add(endWall);
    }
    for (const px of [-0.62, 0.62]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.12), brickMat);
        pier.position.set(px, baseY + h * 0.5, cz + d * 0.5 - 0.06);
        body.add(pier);
    }

    // Arched corrugated iron barrel roof
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, w + 0.08, 16, 1, false, 0, Math.PI), ironMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.scale.set(1.0, 1.0, (d + 0.12) / 1.36);
    barrel.position.set(0, baseY + h, cz);
    body.add(barrel);

    // Warm skylight ridge strip
    const ridgeMat = new THREE.MeshStandardMaterial({ color: "#FFE8B0", emissive: "#FFD07A", emissiveIntensity: 0.85, roughness: 0.25 });
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w - 0.36, 0.08, 0.30), ridgeMat);
    ridge.position.set(0, baseY + h + 0.66, cz);
    markNightGlow(ridge, "#FFD07A");
    body.add(ridge);
    parts.nightGlowMeshes.push(ridge);
    parts.emissiveMats.push(ridgeMat);
    parts.baseEmissiveIntensities.push(0.85);

    // Visible open market stalls & produce crates inside
    const stallColors = ["#8F4B3C", "#3B6656", "#A4803E"];
    for (let i = 0; i < 3; i++) {
        const sx = -0.78 + i * 0.78;
        const table = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.36), crateMat);
        table.position.set(sx, baseY + 0.09, cz + 0.14);
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.42), new THREE.MeshStandardMaterial({ color: stallColors[i], roughness: 0.9 }));
        cloth.position.set(sx, baseY + 0.38, cz + 0.14);
        body.add(table, cloth);
    }

    const fz = cz + d * 0.5;
    addSign(THREE, body, { x: 0, y: baseY + h + 0.12, z: fz + 0.04, width: 1.46, height: 0.16, text: "MARKET HALL", kit });
    addLamp(THREE, body, parts, { x: 0, y: baseY + h - 0.08, z: fz + 0.08, color: "#FFD280", scale: 1.1 });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildBandstand(THREE, body, parts) {
    const baseY = 0.10;
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#BEB39E", roughness: 0.9 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#323A3E", roughness: 0.52, metalness: 0.62 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#4D695D", roughness: 0.64, metalness: 0.25 });
    const deckR = 0.72;

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(deckR, deckR + 0.05, 0.24, 8), stoneMat);
    plinth.position.set(0, baseY + 0.12, 0);
    body.add(plinth);
    addStairs(THREE, body, { x: 0, y: baseY, z: deckR - 0.06, width: 0.42, steps: 2, color: "#BEB39E" });

    // Open octagonal iron railings & slim columns
    const colH = 0.78;
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const cx = Math.sin(a) * (deckR - 0.08);
        const cz = Math.cos(a) * (deckR - 0.08);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, colH, 6), railMat);
        col.position.set(cx, baseY + 0.24 + colH * 0.5, cz);
        body.add(col);
        if (i !== 0 && i !== 7) {
            const na = ((i + 1) * Math.PI) / 4;
            const mx = (cx + Math.sin(na) * (deckR - 0.08)) * 0.5;
            const mz = (cz + Math.cos(na) * (deckR - 0.08)) * 0.5;
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.03), railMat);
            rail.position.set(mx, baseY + 0.44, mz);
            rail.rotation.y = a + Math.PI / 8;
            body.add(rail);
        }
    }

    const roof = new THREE.Mesh(new THREE.ConeGeometry(deckR + 0.14, 0.52, 8), roofMat);
    roof.position.set(0, baseY + 0.24 + colH + 0.26, 0);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.04, 0.24, 6), railMat);
    finial.position.set(0, baseY + 0.24 + colH + 0.58, 0);
    body.add(roof, finial);

    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.90, z: 0, color: "#FFD688", scale: 1.25 });
    return { w: 1.0, d: 1.0, h: 0.48, cx: 0, cz: 0, flatScorch: true };
}

/* -------------------------------------------------------------------------- */
/* Shops matching CV12 1x2 street block (3)                                   */
/* -------------------------------------------------------------------------- */

function buildHardwareShop(THREE, body, parts, _kit, seed) {
    return buildMatchingShopBlock(THREE, body, parts, {
        signText: "HARDWARE",
        upperHex: "#8B604C",
        awningColor: "#7D4A32",
        winBg: "#FFE2AA",
        floors: 3,
        seed,
        decorate: (T, grp, _p, { baseY, fz }) => {
            const metalMat = new THREE.MeshStandardMaterial({ color: "#767D84", roughness: 0.48, metalness: 0.65 });
            const woodMat = new THREE.MeshStandardMaterial({ color: "#9C7244", roughness: 0.88 });
            // Galvanised buckets & leaning wooden ladder outside shopfront
            const bucket1 = new THREE.Mesh(new T.CylinderGeometry(0.06, 0.048, 0.14, 8), metalMat);
            bucket1.position.set(0.32, baseY + 0.07, fz + 0.18);
            const bucket2 = new THREE.Mesh(new T.CylinderGeometry(0.055, 0.044, 0.12, 8), new T.MeshStandardMaterial({ color: "#A24C3C", roughness: 0.6 }));
            bucket2.position.set(0.20, baseY + 0.06, fz + 0.22);
            const ladder = new THREE.Mesh(new T.BoxGeometry(0.08, 0.56, 0.03), woodMat);
            ladder.position.set(-0.38, baseY + 0.26, fz + 0.12);
            ladder.rotation.x = -0.22;
            grp.add(bucket1, bucket2, ladder);
        }
    });
}

function buildBookshop(THREE, body, parts, _kit, seed) {
    return buildMatchingShopBlock(THREE, body, parts, {
        signText: "BOOKSHOP",
        upperHex: "#B59C7D",
        upperKind: "plaster",
        awningColor: "#2F5140",
        winBg: "#FFF0C2",
        floors: 3,
        seed,
        decorate: (T, grp, _p, { baseY, fz }) => {
            const woodMat = new THREE.MeshStandardMaterial({ color: "#5E432C", roughness: 0.86 });
            const rack = new T.Mesh(new T.BoxGeometry(0.42, 0.18, 0.16), woodMat);
            rack.position.set(0.16, baseY + 0.09, fz + 0.18);
            grp.add(rack);
            const bookColors = ["#8E3E34", "#3B5B78", "#4D6D4A", "#A88438"];
            for (let i = 0; i < 4; i++) {
                const book = new T.Mesh(
                    new T.BoxGeometry(0.08, 0.09, 0.12),
                    new T.MeshStandardMaterial({ color: bookColors[i], roughness: 0.88 })
                );
                book.position.set(0.02 + i * 0.095, baseY + 0.20, fz + 0.18);
                grp.add(book);
            }
        }
    });
}

function buildNightChemist(THREE, body, parts, _kit, seed) {
    return buildMatchingShopBlock(THREE, body, parts, {
        signText: "CHEMIST",
        upperHex: "#D2CDC0",
        upperKind: "plaster",
        awningColor: MEDICINE_FLAG_COLOR,
        accentHex: MEDICINE_FLAG_COLOR,
        winBg: "#E6F5FD",
        floors: 3,
        seed,
        decorate: (T, grp, p, { baseY, fz }) => {
            // Brass & glowing pale-blue night bell beside the door (NO red cross/crescent!)
            const plate = new T.Mesh(
                new T.BoxGeometry(0.11, 0.18, 0.04),
                new T.MeshStandardMaterial({ color: "#C8A85C", roughness: 0.35, metalness: 0.72 })
            );
            plate.position.set(-0.40, baseY + 0.32, fz + 0.03);
            grp.add(plate);
            addLamp(T, grp, p, { x: -0.40, y: baseY + 0.36, z: fz + 0.07, color: MEDICINE_LAMP_COLOR, scale: 0.9 });
            addMedicineMarker(T, grp, p, { x: 0.30, y: baseY + 0.76, z: fz + 0.02 });
        }
    });
}

/* -------------------------------------------------------------------------- */
/* Freight & rail (5)                                                         */
/* -------------------------------------------------------------------------- */

function buildGoodsPlatform(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = new THREE.MeshStandardMaterial({ color: "#9C988E", roughness: 0.92 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: "#586268", roughness: 0.62, metalness: 0.45 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#686E74", roughness: 0.48, metalness: 0.68 });
    const crateMat = new THREE.MeshStandardMaterial({ color: "#B08A54", roughness: 0.92 });
    const boothMat = createWallMaterial(THREE, "brick", "#8C5442", { seed, repeatX: 1, repeatY: 1 });

    // Raised loading deck + back rail siding strip
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.18, 0.88 * Z_DEPTH_SCALE), concMat);
    deck.position.set(0, baseY + 0.09, 0.14 * Z_DEPTH_SCALE);
    body.add(deck);
    for (const rz of [-0.52, -0.34]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.035, 0.035), railMat);
        rail.position.set(0, baseY + 0.02, rz * Z_DEPTH_SCALE);
        body.add(rail);
    }

    // Corrugated steel canopy on posts
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.78 * Z_DEPTH_SCALE), canopyMat);
    canopy.position.set(-0.22, baseY + 0.82, 0.12 * Z_DEPTH_SCALE);
    body.add(canopy);
    for (const px of [-1.14, -0.22, 0.70]) {
        for (const pz of [-0.18, 0.42]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.66, 0.05), railMat);
            post.position.set(px, baseY + 0.49, pz * Z_DEPTH_SCALE);
            body.add(post);
        }
    }

    // Small brick freight clerk booth on right end
    const booth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.68 * Z_DEPTH_SCALE), boothMat);
    booth.position.set(0.98, baseY + 0.52, 0.12 * Z_DEPTH_SCALE);
    body.add(booth);
    addSign(THREE, body, { x: -0.22, y: baseY + 0.90, z: 0.52 * Z_DEPTH_SCALE, width: 1.06, height: 0.14, text: "GOODS YARD", kit });
    addDoor(THREE, body, parts, { x: 0.98, y: baseY + 0.36, z: 0.46 * Z_DEPTH_SCALE + 0.01, width: 0.20, height: 0.32, kit, withLamp: true });

    // Crates & sacks under canopy
    for (const [cx, cz, s] of [[-0.86, 0.08, 0.24], [-0.58, 0.22, 0.18], [-0.10, 0.10, 0.22], [0.24, 0.20, 0.20]]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
        crate.position.set(cx, baseY + 0.18 + s * 0.5, cz * Z_DEPTH_SCALE);
        body.add(crate);
    }
    return { w: 1.2, d: 0.8 * Z_DEPTH_SCALE, h: 0.42, cx: 0, cz: 0.12 * Z_DEPTH_SCALE, flatScorch: true };
}

function buildSignalBoxSiding(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8C5242", { seed, repeatX: 1, repeatY: 1 });
    const timberMat = createWallMaterial(THREE, "timber", "#DDD0B8", { seed: seed + 4, repeatX: 1, repeatY: 1 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#686E74", roughness: 0.48, metalness: 0.68 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: "#584434", roughness: 0.95 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#4D545B", roughness: 0.84 });

    // Rail siding along the front edge
    for (let sx = -1.26; sx <= 1.26; sx += 0.28) {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.34 * Z_DEPTH_SCALE), sleeperMat);
        sleeper.position.set(sx, baseY + 0.01, 0.22 * Z_DEPTH_SCALE);
        body.add(sleeper);
    }
    for (const rz of [0.10, 0.34]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.035, 0.035), railMat);
        rail.position.set(0, baseY + 0.025, rz * Z_DEPTH_SCALE);
        body.add(rail);
    }

    // Two-storey brick base + glazed upper timber cabin
    const bw = 0.98, bd = 0.44 * Z_DEPTH_SCALE, bh = 0.60, bx = -0.34, bz = -0.18 * Z_DEPTH_SCALE;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), brickMat);
    lower.position.set(bx, baseY + bh * 0.5, bz);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.06, 0.48, bd + 0.04), timberMat);
    upper.position.set(bx, baseY + bh + 0.24, bz);
    body.add(lower, upper);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.20, 0.09, bd + 0.16), slateMat);
    roof.position.set(bx, baseY + bh + 0.52, bz);
    body.add(roof);

    // Wide lever-frame windows facing track
    for (const wx of [bx - 0.26, bx + 0.02, bx + 0.30]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + bh + 0.26, z: bz + bd * 0.5 + 0.03, width: 0.22, height: 0.26, kit, glowColor: "#FFD688", withShutters: false });
    }
    addDoor(THREE, body, parts, { x: bx, y: baseY + 0.22, z: bz + bd * 0.5 + 0.01, width: 0.20, height: 0.32, kit, withLamp: true });

    // Semaphore signal post
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.38, 0.055), new THREE.MeshStandardMaterial({ color: "#DFDCD2", roughness: 0.72 }));
    post.position.set(0.82, baseY + 0.69, -0.10 * Z_DEPTH_SCALE);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.025), new THREE.MeshStandardMaterial({ color: "#A23E34", roughness: 0.65 }));
    arm.position.set(0.96, baseY + 1.24, -0.10 * Z_DEPTH_SCALE);
    body.add(post, arm);
    addRearAndSideDetails(THREE, body, parts, { x: bx, y0: baseY, z: bz, w: bw, d: bd, h: bh, kit, sideWindows: 1 });
    return { w: bw, d: bd, h: bh + 0.48, cx: bx, cz: bz };
}

function buildLorryWarehouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#96968F", { seed, repeatX: 3, repeatY: 1 });
    const corrMat = new THREE.MeshStandardMaterial({ color: "#586066", roughness: 0.62, metalness: 0.42 });
    const dockMat = new THREE.MeshStandardMaterial({ color: "#767067", roughness: 0.92 });
    const w = 2.52, d = 1.22 * Z_DEPTH_SCALE, h = 1.16, cz = -0.10 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.09, d + 0.14), corrMat);
    roof.position.set(0, baseY + h + 0.045, cz);
    body.add(roof);
    addRoofVents(THREE, body, { x: 0, y: baseY + h + 0.09, z: cz, kit: CIVILIAN_KITS["plain-concrete"], count: 3 });

    const fz = cz + d * 0.5;
    const dock = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.34), dockMat);
    dock.position.set(0, baseY + 0.07, fz + 0.17);
    body.add(dock);

    for (const bx of [-0.78, 0, 0.78]) {
        addDoor(THREE, body, parts, { x: bx, y: baseY + 0.36, z: fz + 0.01, width: 0.50, height: 0.52, kit, doubleDoor: true, withLamp: bx === 0 });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.92, z: fz + 0.05, width: 1.56, height: 0.16, text: "FREIGHT DEPOT", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildTownWeighbridge(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8F5444", { seed, repeatX: 1, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#586066", roughness: 0.58, metalness: 0.45 });
    const curbMat = new THREE.MeshStandardMaterial({ color: "#C8B876", roughness: 0.75 });

    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.58 * Z_DEPTH_SCALE), steelMat);
    plate.position.set(0.28, baseY + 0.03, 0);
    body.add(plate);
    for (const ez of [-0.28, 0.28]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.07, 0.035), curbMat);
        curb.position.set(0.28, baseY + 0.035, ez * Z_DEPTH_SCALE);
        body.add(curb);
    }

    const hw = 0.58, hd = 0.54 * Z_DEPTH_SCALE, hh = 0.66, hx = -0.58;
    const hut = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), brickMat);
    hut.position.set(hx, baseY + hh * 0.5, 0);
    body.add(hut);
    const roof = addRoof(THREE, body, { width: hw + 0.06, depth: hd + 0.06, baseY: baseY + hh, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 3 });
    roof.group.position.set(hx, baseY + hh, 0);
    addDoor(THREE, body, parts, { x: hx, y: baseY + 0.20, z: hd * 0.5 + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addSign(THREE, body, { x: hx, y: baseY + 0.54, z: hd * 0.5 + 0.04, width: 0.56, height: 0.11, text: "WEIGH", kit });
    addRearAndSideDetails(THREE, body, parts, { x: hx, y0: baseY, z: 0, w: hw, d: hd, h: hh, kit, sideWindows: 1 });
    return { w: hw, d: hd, h: hh, cx: hx, cz: 0 };
}

function buildConcreteRoadBridge(THREE, body, parts) {
    const baseY = 0.10;
    const concMat = new THREE.MeshStandardMaterial({ color: "#A2A098", roughness: 0.88 });
    const deckMat = new THREE.MeshStandardMaterial({ color: "#4D5054", roughness: 0.94 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#4B6F84", roughness: 0.22, metalness: 0.25 });
    const lineMat = new THREE.MeshStandardMaterial({ color: "#DFDCD0", roughness: 0.8 });

    // Shallow recessed canal/stream bed beneath the span
    const water = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 1.84 * Z_DEPTH_SCALE), waterMat);
    water.position.set(0, baseY + 0.02, 0);
    body.add(water);

    // Concrete abutments + arched span deck
    for (const sx of [-0.94, 0.94]) {
        const abut = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 1.38 * Z_DEPTH_SCALE), concMat);
        abut.position.set(sx, baseY + 0.18, 0);
        body.add(abut);
    }
    const span = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.16, 1.38 * Z_DEPTH_SCALE), concMat);
    span.position.set(0, baseY + 0.44, 0);
    body.add(span);

    const road = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.04, 1.12 * Z_DEPTH_SCALE), deckMat);
    road.position.set(0, baseY + 0.54, 0);
    body.add(road);
    for (const lx of [-0.90, -0.30, 0.30, 0.90]) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.05), lineMat);
        dash.position.set(lx, baseY + 0.565, 0);
        body.add(dash);
    }

    // Solid poured-concrete parapets + corner lamp bollards
    for (const pz of [-0.62, 0.62]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.24, 0.14), concMat);
        wall.position.set(0, baseY + 0.62, pz * Z_DEPTH_SCALE);
        body.add(wall);
    }
    for (const lx of [-1.22, 1.22]) {
        addLamp(THREE, body, parts, { x: lx, y: baseY + 0.78, z: 0.62 * Z_DEPTH_SCALE, color: "#FFD588", scale: 0.85 });
    }
    return { w: 2.2, d: 1.0 * Z_DEPTH_SCALE, h: 0.62, cx: 0, cz: 0, flatScorch: true };
}

/* -------------------------------------------------------------------------- */
/* Gasworks (1) — 4x3 with rising/sinking gas holder & burning flames         */
/* -------------------------------------------------------------------------- */

function buildGasworks(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#864D3E", { seed, repeatX: 3, repeatY: 2 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4C545B", roughness: 0.52, metalness: 0.58 });
    const holderMat = new THREE.MeshStandardMaterial({ color: "#6E797E", roughness: 0.55, metalness: 0.48 });
    const coalMat = new THREE.MeshStandardMaterial({ color: "#2D3136", roughness: 0.92, metalness: 0.08 });

    // Brick retort house on left side
    const rw = 1.62, rd = 1.38 * Z_DEPTH_SCALE, rh = 1.18, rx = -0.96, rz = -0.18 * Z_DEPTH_SCALE;
    const retort = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), brickMat);
    retort.position.set(rx, baseY + rh * 0.5, rz);
    body.add(retort);
    const roof = addRoof(THREE, body, { width: rw + 0.08, depth: rd + 0.08, baseY: baseY + rh, kit, seed: seed + 4 });
    roof.group.position.set(rx, baseY + rh, rz);

    for (const cx of [-1.42, -0.58]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.12, 10), brickMat);
        stack.position.set(cx, roof.topY + 0.56, rz - 0.30);
        body.add(stack);
        addChimney(THREE, body, parts, { x: cx, y: roof.topY + 0.96, z: rz - 0.30, height: 0.24, kit });
    }

    const fz = rz + rd * 0.5;
    addDoor(THREE, body, parts, { x: rx, y: baseY + 0.26, z: fz + 0.01, width: 0.36, height: 0.42, kit, doubleDoor: true, withLamp: true });
    addSign(THREE, body, { x: rx, y: baseY + 0.88, z: fz + 0.05, width: 1.18, height: 0.16, text: "GASWORKS", kit });
    addRearAndSideDetails(THREE, body, parts, { x: rx, y0: baseY, z: rz, w: rw, d: rd, h: rh, kit, sideWindows: 2 });

    // Coal heap at front-left yard
    const coal = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.34, 9), coalMat);
    coal.position.set(-1.12, baseY + 0.17, 0.86 * Z_DEPTH_SCALE);
    body.add(coal);

    // Connecting overhead steel gas pipe
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.18, 8), steelMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0.18, baseY + 0.62, -0.22 * Z_DEPTH_SCALE);
    body.add(pipe);

    // Round gas holder in lattice guide-frame on right side (animated height!)
    const gx = 0.88, gz = -0.10 * Z_DEPTH_SCALE;
    const tankBase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.86, 0.22, 18), steelMat);
    tankBase.position.set(gx, baseY + 0.11, gz);
    body.add(tankBase);

    const frameH = 1.68;
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const px = gx + Math.sin(a) * 0.80;
        const pz = gz + Math.cos(a) * 0.80;
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.055, frameH, 0.055), steelMat);
        col.position.set(px, baseY + 0.22 + frameH * 0.5, pz);
        body.add(col);
    }
    for (const ringY of [0.82, 1.38, 1.88]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.80, 0.03, 6, 16), steelMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(gx, baseY + ringY, gz);
        body.add(ring);
    }

    const gasBell = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.02, 18), holderMat);
    const gasBellBaseY = baseY + 0.68;
    gasBell.position.set(gx, gasBellBaseY, gz);
    body.add(gasBell);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.22), holderMat);
    crown.position.set(0, 0.34, 0);
    gasBell.add(crown);
    parts.gasBell = gasBell;
    parts.gasBellBaseY = gasBellBaseY;

    addBurnFlames(THREE, body, parts, [
        [gx - 0.18, gz + 0.12, 0.22, 0.78],
        [gx + 0.20, gz - 0.14, 0.20, 0.90],
        [gx, gz, 0.26, 1.02],
        [-0.96, 0.12, 0.18, 0.68]
    ], baseY + 0.98);

    return { w: 2.8, d: 1.6 * Z_DEPTH_SCALE, h: 1.24, cx: 0, cz: -0.10 * Z_DEPTH_SCALE };
}

/* -------------------------------------------------------------------------- */
/* Work & supply (8)                                                          */
/* -------------------------------------------------------------------------- */

function buildCannery(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#945E4A", { seed, repeatX: 3, repeatY: 1 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#4E555B", roughness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#FFE8B0", emissive: "#FFB84D", emissiveIntensity: 0.9, roughness: 0.2 });
    const w = 2.48, d = 1.18 * Z_DEPTH_SCALE, h = 1.04, cz = -0.06 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);

    for (let i = 0; i < 3; i++) {
        const bx = -0.82 + i * 0.82;
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, d + 0.04), slateMat);
        slope.rotation.z = 0.30;
        slope.position.set(bx, baseY + h + 0.16, cz);
        const sky = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, d - 0.08), glassMat);
        sky.position.set(bx + 0.36, baseY + h + 0.16, cz);
        markNightGlow(sky, "#FFD280");
        body.add(slope, sky);
        parts.nightGlowMeshes.push(sky);
        parts.emissiveMats.push(glassMat);
        parts.baseEmissiveIntensities.push(0.9);
    }

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.76, y: baseY + 0.24, z: fz + 0.01, width: 0.38, height: 0.42, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.04, 0.42, 0.86]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.44, z: fz + 0.01, width: 0.30, height: 0.28, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.82, z: fz + 0.05, width: 1.32, height: 0.15, text: "CANNERY", kit });
    addChimney(THREE, body, parts, { x: 0.94, y: baseY + h + 0.16, z: cz - 0.22, height: 0.38, kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildTextileMill(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8B4D3E", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#C6B9A4", roughness: 0.85 });
    const w = 2.48, d = 1.18 * Z_DEPTH_SCALE, h = 1.48, cz = -0.06 * Z_DEPTH_SCALE;

    const mill = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    mill.position.set(0, baseY + h * 0.5, cz);
    body.add(mill);
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.055, d + 0.06), trimMat);
    band.position.set(0, baseY + 0.74, cz);
    body.add(band);

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 12 });
    roof.group.position.set(0, baseY + h, cz);

    // Tall tapered brick mill chimney (fits comfortably inside headroomTiles: 3.0)
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 2.02, 10), brickMat);
    stack.position.set(0.98, baseY + 1.01, cz - 0.30);
    body.add(stack);
    addChimney(THREE, body, parts, { x: 0.98, y: baseY + 1.84, z: cz - 0.30, height: 0.24, kit });

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.82, y: baseY + 0.24, z: fz + 0.01, width: 0.34, height: 0.42, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.24, 0.24, 0.72]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.42, z: fz + 0.01, width: 0.32, height: 0.32, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 1.08, z: fz + 0.01, width: 0.32, height: 0.32, kit, withShutters: false });
    }
    addSign(THREE, body, { x: -0.10, y: baseY + 0.80, z: fz + 0.05, width: 1.38, height: 0.15, text: "TEXTILE MILL", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    return { w, d, h, cx: 0, cz };
}

function buildTimberYard(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8F5A46", { seed, repeatX: 1, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#5C6368", roughness: 0.56, metalness: 0.5 });

    // Small yard office shed
    const sw = 0.92, sd = 0.68 * Z_DEPTH_SCALE, sh = 0.72, sx = -0.78, sz = -0.32 * Z_DEPTH_SCALE;
    const shed = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), brickMat);
    shed.position.set(sx, baseY + sh * 0.5, sz);
    body.add(shed);
    addDoor(THREE, body, parts, { x: sx, y: baseY + 0.20, z: sz + sd * 0.5 + 0.01, width: 0.22, height: 0.32, kit, withLamp: true });
    addSign(THREE, body, { x: sx, y: baseY + 0.56, z: sz + sd * 0.5 + 0.04, width: 0.84, height: 0.12, text: "TIMBER YARD", kit });
    addRearAndSideDetails(THREE, body, parts, { x: sx, y0: baseY, z: sz, w: sw, d: sd, h: sh, kit, sideWindows: 1 });

    // Neat stacks of sawn timber planks
    const plankColors = ["#B68E58", "#9D7644", "#C29C68"];
    for (let s = 0; s < 3; s++) {
        const px = 0.38 + (s === 2 ? -0.58 : s * 0.58);
        const pz = (s === 2 ? 0.36 : -0.18) * Z_DEPTH_SCALE;
        for (let r = 0; r < 4; r++) {
            const p = new THREE.Mesh(
                new THREE.BoxGeometry(0.46, 0.065, 0.72),
                new THREE.MeshStandardMaterial({ color: plankColors[(s + r) % 3], roughness: 0.92 })
            );
            p.position.set(px, baseY + 0.035 + r * 0.072, pz);
            body.add(p);
        }
    }

    // Simple steel overhead yard gantry beam
    for (const gx of [-0.02, 1.12]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.96, 0.055), steelMat);
        leg.position.set(gx, baseY + 0.48, -0.22 * Z_DEPTH_SCALE);
        body.add(leg);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.07, 0.07), steelMat);
    beam.position.set(0.55, baseY + 0.96, -0.22 * Z_DEPTH_SCALE);
    body.add(beam);
    return { w: 1.4, d: 0.8 * Z_DEPTH_SCALE, h: 0.5, cx: 0.1, cz: 0, flatScorch: true };
}

function buildSmallWaterWorks(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8B5846", { seed, repeatX: 1, repeatY: 1 });
    const concMat = new THREE.MeshStandardMaterial({ color: "#9C9B94", roughness: 0.9 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#4D829E", roughness: 0.2, metalness: 0.22 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: "#565E64", roughness: 0.52, metalness: 0.58 });

    // Compact brick pump house
    const pw = 0.86, pd = 0.72 * Z_DEPTH_SCALE, ph = 0.78, px = -0.38, pz = -0.22 * Z_DEPTH_SCALE;
    const house = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), brickMat);
    house.position.set(px, baseY + ph * 0.5, pz);
    body.add(house);
    const roof = addRoof(THREE, body, { width: pw + 0.06, depth: pd + 0.06, baseY: baseY + ph, kit: CIVILIAN_KITS["plain-concrete"], seed: seed + 5 });
    roof.group.position.set(px, baseY + ph, pz);
    addDoor(THREE, body, parts, { x: px, y: baseY + 0.22, z: pz + pd * 0.5 + 0.01, width: 0.22, height: 0.34, kit, withLamp: true });
    addSign(THREE, body, { x: px, y: baseY + 0.62, z: pz + pd * 0.5 + 0.04, width: 0.78, height: 0.12, text: "WATER WORKS", kit });
    addRearAndSideDetails(THREE, body, parts, { x: px, y0: baseY, z: pz, w: pw, d: pd, h: ph, kit, sideWindows: 1 });

    // Circular concrete settling basin + water
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.26, 16), concMat);
    basin.position.set(0.38, baseY + 0.13, 0.20 * Z_DEPTH_SCALE);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.04, 16), waterMat);
    water.position.set(0.38, baseY + 0.26, 0.20 * Z_DEPTH_SCALE);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.56, 8), pipeMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0.04, baseY + 0.24, -0.02 * Z_DEPTH_SCALE);
    body.add(basin, water, pipe);
    return { w: pw, d: pd, h: ph, cx: px, cz: pz };
}

function buildTownSubstation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = createWallMaterial(THREE, "concrete", "#969792", { seed, repeatX: 2, repeatY: 1 });
    const tankMat = new THREE.MeshStandardMaterial({ color: "#586066", roughness: 0.52, metalness: 0.54 });
    const insMat = new THREE.MeshStandardMaterial({ color: "#DCE2E6", roughness: 0.3 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#687076", roughness: 0.5, metalness: 0.62 });

    // Plainer switch house (zero team colour)
    const hw = 1.46, hd = 0.56 * Z_DEPTH_SCALE, hh = 0.78, hz = -0.36 * Z_DEPTH_SCALE;
    const house = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), concMat);
    house.position.set(0, baseY + hh * 0.5, hz);
    body.add(house);
    addDoor(THREE, body, parts, { x: -0.38, y: baseY + 0.22, z: hz + hd * 0.5 + 0.01, width: 0.22, height: 0.34, kit, withLamp: true });
    addSign(THREE, body, { x: 0.16, y: baseY + 0.60, z: hz + hd * 0.5 + 0.04, width: 0.92, height: 0.12, text: "SUBSTATION", kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: hz, w: hw, d: hd, h: hh, kit, sideWindows: 1 });

    // Oil-cooled transformer tanks & ceramic insulator bushings
    for (const tx of [-0.36, 0.36]) {
        const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.38 * Z_DEPTH_SCALE), tankMat);
        tank.position.set(tx, baseY + 0.22, 0.22 * Z_DEPTH_SCALE);
        body.add(tank);
        for (const ix of [-0.14, 0, 0.14]) {
            const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.036, 0.28, 8), insMat);
            bush.position.set(tx + ix, baseY + 0.58, 0.22 * Z_DEPTH_SCALE);
            body.add(bush);
        }
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.04), steelMat);
    bar.position.set(0, baseY + 0.86, 0.22 * Z_DEPTH_SCALE);
    body.add(bar);
    for (const px of [-0.58, 0.58]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.86, 0.045), steelMat);
        pole.position.set(px, baseY + 0.43, 0.22 * Z_DEPTH_SCALE);
        body.add(pole);
    }
    return { w: hw, d: hd, h: hh, cx: 0, cz: hz };
}

function buildTownFuelDepot(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const concMat = new THREE.MeshStandardMaterial({ color: "#9C9B95", roughness: 0.92 });
    const tankMat = new THREE.MeshStandardMaterial({ color: "#C8CCD0", roughness: 0.52, metalness: 0.28 });
    const bandMat = new THREE.MeshStandardMaterial({ color: "#687076", roughness: 0.56, metalness: 0.45 });

    // Concrete bund wall enclosing round storage tanks (plainer than military)
    const bw = 2.48, bd = 1.24 * Z_DEPTH_SCALE, bz = -0.06 * Z_DEPTH_SCALE;
    for (const pz of [-bd * 0.5, bd * 0.5]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.20, 0.08), concMat);
        w.position.set(0, baseY + 0.10, bz + pz);
        body.add(w);
    }
    for (const px of [-bw * 0.5, bw * 0.5]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, bd), concMat);
        w.position.set(px, baseY + 0.10, bz);
        body.add(w);
    }

    for (const tx of [-0.62, 0.34]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.72, 16), tankMat);
        tank.position.set(tx, baseY + 0.36, bz);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.43, 0.12, 16), bandMat);
        cap.position.set(tx, baseY + 0.78, bz);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.05, 16), bandMat);
        band.position.set(tx, baseY + 0.54, bz);
        body.add(tank, cap, band);
    }

    // Small pump shed on right end
    const shed = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.56, 0.54 * Z_DEPTH_SCALE), createWallMaterial(THREE, "brick", "#8C5442", { seed, repeatX: 1, repeatY: 1 }));
    shed.position.set(0.96, baseY + 0.28, bz + 0.18 * Z_DEPTH_SCALE);
    body.add(shed);
    addDoor(THREE, body, parts, { x: 0.96, y: baseY + 0.18, z: bz + 0.45 * Z_DEPTH_SCALE + 0.01, width: 0.16, height: 0.26, kit, withLamp: true });
    addSign(THREE, body, { x: 0, y: baseY + 0.28, z: bz + bd * 0.5 + 0.05, width: 1.12, height: 0.13, text: "FUEL DEPOT", kit });

    addBurnFlames(THREE, body, parts, [
        [-0.62, bz, 0.24, 0.86],
        [-0.50, bz + 0.12, 0.16, 0.68],
        [0.34, bz, 0.26, 0.94],
        [0.44, bz - 0.10, 0.18, 0.72]
    ], baseY + 0.68);
    return { w: 1.8, d: 0.88 * Z_DEPTH_SCALE, h: 0.72, cx: -0.14, cz: bz };
}

function buildRadioMast(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const redMat = new THREE.MeshStandardMaterial({ color: "#B8473C", roughness: 0.55, metalness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: "#E6E4DC", roughness: 0.55, metalness: 0.3 });
    const wireMat = new THREE.MeshStandardMaterial({ color: "#363A40", roughness: 0.6, metalness: 0.7 });
    const hutMat = createWallMaterial(THREE, "brick", "#8C5442", { seed, repeatX: 1, repeatY: 1 });

    // Small base transmitter hut
    const hut = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.36 * Z_DEPTH_SCALE), hutMat);
    hut.position.set(0, baseY + 0.18, 0.22 * Z_DEPTH_SCALE);
    body.add(hut);
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.12, z: 0.40 * Z_DEPTH_SCALE + 0.01, width: 0.14, height: 0.22, kit, withLamp: false });

    // Tall red/white aviation-marked steel lattice mast (top ~3.1 world units inside headroomTiles: 4.5)
    const segs = 6;
    const segH = 0.46;
    for (let s = 0; s < segs; s++) {
        const y0 = baseY + 0.04 + s * segH;
        const rBot = 0.20 * (1 - s / (segs + 1.5));
        const rTop = 0.20 * (1 - (s + 1) / (segs + 1.5));
        const mat = s % 2 === 0 ? redMat : whiteMat;
        const core = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 4, 1, true), mat);
        core.position.set(0, y0 + segH * 0.5, -0.06 * Z_DEPTH_SCALE);
        body.add(core);
        const ring = new THREE.Mesh(new THREE.BoxGeometry(rBot * 1.9, 0.03, rBot * 1.9), mat);
        ring.position.set(0, y0 + segH, -0.06 * Z_DEPTH_SCALE);
        body.add(ring);
    }

    const topY = baseY + 0.04 + segs * segH;
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.025, 0.42, 6), whiteMat);
    needle.position.set(0, topY + 0.21, -0.06 * Z_DEPTH_SCALE);
    body.add(needle);
    addLamp(THREE, body, parts, { x: 0, y: topY + 0.44, z: -0.06 * Z_DEPTH_SCALE, color: "#FF5544", scale: 0.9 });

    // Diagonal guy wires anchored within the 1x1 plate
    for (const [ax, az] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.34], [0.38, 0.34]]) {
        const dy = 2.0;
        const dx = ax;
        const dz = az * Z_DEPTH_SCALE + 0.06 * Z_DEPTH_SCALE;
        const len = Math.hypot(dx, dy, dz);
        const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 4), wireMat);
        wire.position.set(ax * 0.5, baseY + dy * 0.5, -0.06 * Z_DEPTH_SCALE + dz * 0.5);
        wire.lookAt(ax, baseY, az * Z_DEPTH_SCALE);
        wire.rotateX(Math.PI / 2);
        body.add(wire);
    }
    return { w: 0.48, d: 0.48 * Z_DEPTH_SCALE, h: 0.56, cx: 0, cz: 0, flatScorch: true };
}

function buildWaterReservoir(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const bankMat = new THREE.MeshStandardMaterial({ color: "#6F8254", roughness: 0.96 });
    const concMat = new THREE.MeshStandardMaterial({ color: "#A9A69C", roughness: 0.88 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#3D7796", roughness: 0.18, metalness: 0.25 });
    const hutMat = createWallMaterial(THREE, "brick", "#8C5442", { seed, repeatX: 1, repeatY: 1 });

    const rw = 2.68, rd = 2.58 * Z_DEPTH_SCALE;
    const bank = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.22, rd), bankMat);
    bank.position.set(0, baseY + 0.11, 0);
    body.add(bank);

    const lip = new THREE.Mesh(new THREE.BoxGeometry(rw - 0.36, 0.26, rd - 0.48), concMat);
    lip.position.set(0, baseY + 0.13, 0);
    body.add(lip);

    const water = new THREE.Mesh(new THREE.BoxGeometry(rw - 0.62, 0.05, rd - 0.78), waterMat);
    water.position.set(0, baseY + 0.25, 0);
    body.add(water);

    // Corner brick valve house
    const vh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.42 * Z_DEPTH_SCALE), hutMat);
    vh.position.set(rw * 0.5 - 0.34, baseY + 0.45, rd * 0.5 - 0.36);
    body.add(vh);
    addDoor(THREE, body, parts, { x: rw * 0.5 - 0.34, y: baseY + 0.36, z: rd * 0.5 - 0.36 + 0.21 * Z_DEPTH_SCALE + 0.01, width: 0.14, height: 0.22, kit, withLamp: true });
    return { w: 2.0, d: 1.8 * Z_DEPTH_SCALE, h: 0.30, cx: 0, cz: 0, flatScorch: true };
}

const KIND_SPECS = {
    "workers-dormitory": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 2201, build: buildWorkersDormitory },
    "villa": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2202, build: buildVilla },
    "roadside-inn": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 2203, build: buildRoadsideInn },
    "small-clinic": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 2204, build: buildSmallClinic },
    "bath-house": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 2205, build: buildBathHouse },
    "covered-market-hall": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 2206, build: buildCoveredMarketHall },
    "bandstand": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 2207, build: buildBandstand },
    "hardware-shop": { wTiles: 1, hTiles: 2, kitId: "european-brick", seed: 2208, build: buildHardwareShop },
    "bookshop": { wTiles: 1, hTiles: 2, kitId: "european-brick", seed: 2209, build: buildBookshop },
    "night-chemist": { wTiles: 1, hTiles: 2, kitId: "european-brick", seed: 2210, build: buildNightChemist },
    "goods-platform": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2211, build: buildGoodsPlatform },
    "signal-box-siding": { wTiles: 3, hTiles: 1, kitId: "european-brick", seed: 2212, build: buildSignalBoxSiding },
    "lorry-warehouse": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2213, build: buildLorryWarehouse },
    "town-weighbridge": { wTiles: 2, hTiles: 1, kitId: "european-brick", seed: 2214, build: buildTownWeighbridge },
    "concrete-road-bridge": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2215, build: buildConcreteRoadBridge },
    "gasworks": { wTiles: 4, hTiles: 3, kitId: "european-brick", seed: 2216, build: buildGasworks },
    "cannery": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 2217, build: buildCannery },
    "textile-mill": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 2218, build: buildTextileMill },
    "timber-yard": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 2219, build: buildTimberYard },
    "small-water-works": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 2220, build: buildSmallWaterWorks },
    "town-substation": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 2221, build: buildTownSubstation },
    "town-fuel-depot": { wTiles: 3, hTiles: 2, kitId: "plain-concrete", seed: 2222, build: buildTownFuelDepot },
    "radio-mast": { wTiles: 1, hTiles: 1, kitId: "european-brick", seed: 2223, build: buildRadioMast },
    "water-reservoir": { wTiles: 3, hTiles: 3, kitId: "plain-concrete", seed: 2224, build: buildWaterReservoir }
};

export function buildBigTownBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV22 big town kind: ${kind}`);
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
        if (parts.gasBell) {
            const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
            parts.gasBell.position.y = state === "lit"
                ? parts.gasBellBaseY + 0.34 * (0.5 + 0.5 * Math.sin(phase))
                : state === "dark"
                    ? parts.gasBellBaseY + 0.04
                    : parts.gasBellBaseY + 0.18;
        }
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
