/**
 * Shared Three.js HD PBR models for CV13 1950s city offices, police, fire station
 * and public buildings.
 *
 * Uses `/hd/civilian-parts.mjs` (`team: false`, `nightMask: true`, 4 states:
 * `lit`, `dark`, `damaged`, `ruined`).
 *
 * Period look 1947–1956: limestone, red brick, steel-mullion windows, cast iron,
 * copper roofs, invented generic signs only. Zero team colour, no real brands,
 * no red cross or red crescent.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addAwning,
    addDoor,
    addLamp,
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

function addColumnRow(THREE, parent, { xs, y, z, h, rTop = 0.055, rBot = 0.068, color = "#CFC6B6" }) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.80, metalness: 0.05 });
    for (const x of xs) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 8), mat);
        col.position.set(x, y + h * 0.5, z);
        parent.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(rBot * 2.5, 0.06, rBot * 2.5), mat);
        cap.position.set(x, y + h + 0.02, z);
        parent.add(cap);
    }
}

function addWindowGrid(THREE, parent, parts, {
    xs, ys, z, winW = 0.22, winH = 0.21, kit, glowColor = "#FFD38A", rotY = 0, xFixed = null
}) {
    for (const wy of ys) {
        for (const coord of xs) {
            // Deterministic varied office occupancy (about 70% lit at night)
            const hash = Math.abs(Math.sin(coord * 17.3 + wy * 31.7));
            if (hash > 0.22) {
                addWindow(THREE, parent, parts, {
                    x: xFixed === null ? coord : xFixed,
                    y: wy,
                    z: xFixed === null ? z : coord,
                    width: winW,
                    height: winH,
                    kit,
                    glowColor,
                    withShutters: false,
                    rotY
                });
            } else {
                const darkMat = new THREE.MeshStandardMaterial({ color: "#1F262D", roughness: 0.25, metalness: 0.35 });
                const frameMat = new THREE.MeshStandardMaterial({ color: kit.windowFrameColor, roughness: 0.7 });
                const g = new THREE.Group();
                g.position.set(xFixed === null ? coord : xFixed, wy, xFixed === null ? z : coord);
                g.rotation.y = rotY;
                g.add(new THREE.Mesh(new THREE.BoxGeometry(winW + 0.04, winH + 0.04, 0.04), frameMat));
                const pane = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.05), darkMat);
                g.add(pane);
                parent.add(g);
            }
        }
    }
}

function buildOfficeBuilding(THREE, body, parts, kit, seed, variant = 1) {
    const baseY = 0.10;
    const isWarmBrick = variant === 2;
    const wallMat = createWallMaterial(
        THREE,
        isWarmBrick ? "brick" : "stone",
        isWarmBrick ? "#9C6952" : "#B8B2A5",
        { seed, repeatX: 3, repeatY: 6 }
    );
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC7B8", { seed: seed + 5, repeatX: 2, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#3A4046", roughness: 0.56, metalness: 0.62 });
    const darkRoofMat = new THREE.MeshStandardMaterial({ color: "#4A4D50", roughness: 0.90 });

    // 8-storey 1950s office tower (tallest building in the city, 3x3 base)
    const w = 2.08;
    const d = 1.62 * Z_DEPTH_SCALE;
    const cz = -0.10 * Z_DEPTH_SCALE;
    const lobbyH = 0.52;
    const upperFloors = 7;
    const floorH = 0.38;
    const mainH = lobbyH + upperFloors * floorH; // 3.18 world units

    // Stone podium / ground lobby
    const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, lobbyH, d + 0.10), stoneMat);
    podium.position.set(0, baseY + lobbyH * 0.5, cz);
    body.add(podium);

    // Main shaft
    const shaftW = isWarmBrick ? w - 0.14 : w;
    const shaftD = isWarmBrick ? d - 0.14 : d;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(shaftW, mainH - lobbyH, shaftD), wallMat);
    shaft.position.set(0, baseY + lobbyH + (mainH - lobbyH) * 0.5, cz);
    body.add(shaft);

    // Horizontal stone stringcourses & deep cornice
    for (const bandY of [lobbyH, lobbyH + 3 * floorH, mainH - 0.06]) {
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 0.14, 0.08, shaftD + 0.14), stoneMat);
        cornice.position.set(0, baseY + bandY, cz);
        body.add(cornice);
    }

    // Art-moderne vertical piers on variant 2
    if (isWarmBrick) {
        for (const px of [-0.82, -0.28, 0.28, 0.82]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.11, mainH - lobbyH, shaftD + 0.08), stoneMat);
            pier.position.set(px, baseY + lobbyH + (mainH - lobbyH) * 0.5, cz);
            body.add(pier);
        }
    }

    const fz = cz + shaftD * 0.5;
    const podFz = cz + (d + 0.10) * 0.5;

    // Lobby canopy, revolving/double entrance doors & broad ground windows
    addAwning(THREE, body, { x: 0, y: baseY + 0.44, z: podFz, width: 1.04, depth: 0.28, kit, customColor: "#394047" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: podFz + 0.01, width: 0.34, height: 0.36, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.66, 0.66]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.26, z: podFz + 0.01, width: 0.36, height: 0.28, kit, glowColor: "#FFE2A6", withShutters: false });
    }
    addSign(THREE, body, {
        x: 0,
        y: baseY + lobbyH + 0.02,
        z: podFz + 0.06,
        width: 1.24,
        height: 0.16,
        text: isWarmBrick ? "COMMERCE HOUSE" : "CIVIC OFFICES",
        kit
    });

    // 7 upper floors of steel-mullioned office windows
    const xs = isWarmBrick ? [-0.55, 0, 0.55] : [-0.74, -0.37, 0, 0.37, 0.74];
    const ys = [];
    for (let f = 0; f < upperFloors; f++) {
        ys.push(baseY + lobbyH + 0.20 + f * floorH);
    }
    addWindowGrid(THREE, body, parts, {
        xs,
        ys,
        z: fz + 0.015,
        winW: isWarmBrick ? 0.28 : 0.22,
        winH: 0.21,
        kit,
        glowColor: isWarmBrick ? "#FFD48C" : "#FFF0C2"
    });
    // Side windows
    const szs = [cz - 0.58, cz, cz + 0.58];
    addWindowGrid(THREE, body, parts, {
        xs: szs,
        ys,
        z: 0,
        xFixed: shaftW * 0.5 + 0.015,
        winW: 0.24,
        winH: 0.21,
        kit,
        rotY: Math.PI / 2
    });

    // Flat roof deck, elevator penthouse, water tank & vents (stayed well inside headroom 4.0)
    const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(shaftW - 0.06, 0.08, shaftD - 0.06), darkRoofMat);
    roofDeck.position.set(0, baseY + mainH + 0.04, cz);
    body.add(roofDeck);
    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.58 * Z_DEPTH_SCALE), stoneMat);
    penthouse.position.set(isWarmBrick ? 0 : -0.30, baseY + mainH + 0.22, cz - 0.16);
    body.add(penthouse);
    const phTop = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.05, 0.62 * Z_DEPTH_SCALE), steelMat);
    phTop.position.set(isWarmBrick ? 0 : -0.30, baseY + mainH + 0.40, cz - 0.16);
    body.add(phTop);
    if (!isWarmBrick) {
        addWaterTank(THREE, body, { x: 0.56, y: baseY + mainH + 0.08, z: cz - 0.18, kit });
    } else {
        addRoofVents(THREE, body, { x: 0.58, y: baseY + mainH + 0.08, z: cz - 0.12, kit, count: 2 });
    }

    return { w: shaftW, d: shaftD, h: mainH, cx: 0, cz };
}

function buildBank(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC7B6", { seed, repeatX: 2, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#DFD7C8", roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#6E7370", roughness: 0.86 });

    const w = 1.62;
    const d = 1.32 * Z_DEPTH_SCALE;
    const h = 1.24;
    const cz = -0.10 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.10, d + 0.08), roofMat);
    roofCap.position.set(0, baseY + h + 0.05, cz);
    body.add(roofCap);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.06, width: 1.24, steps: 3, color: "#BDB5A4" });
    addColumnRow(THREE, body, { xs: [-0.58, -0.22, 0.22, 0.58], y: baseY + 0.14, z: fz + 0.22, h: 0.90, rTop: 0.06, rBot: 0.072 });

    // Classical entablature & triangular pediment
    const ent = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.34), trimMat);
    ent.position.set(0, baseY + 1.12, fz + 0.16);
    body.add(ent);
    const ped = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.28, 3), trimMat);
    ped.scale.set(1.0, 0.95, 0.22);
    ped.rotation.z = Math.PI;
    ped.rotation.x = Math.PI;
    ped.position.set(0, baseY + 1.32, fz + 0.18);
    body.add(ped);

    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.34, z: fz + 0.01, width: 0.32, height: 0.44, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.50, 0.50]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.58, z: fz + 0.01, width: 0.22, height: 0.46, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 1.12, z: fz + 0.34, width: 1.14, height: 0.16, text: "MERIDIAN BANK", kit });

    return { w, d, h, cx: 0, cz };
}

function buildPostOffice(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#945746", { seed, repeatX: 2, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#D1C8B6", roughness: 0.82 });
    const boxMat = new THREE.MeshStandardMaterial({ color: "#8C3328", roughness: 0.52, metalness: 0.22 });

    const w = 1.56;
    const d = 1.24 * Z_DEPTH_SCALE;
    const h = 1.12;
    const cz = -0.08 * Z_DEPTH_SCALE;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.16, d + 0.08), trimMat);
    plinth.position.set(0, baseY + 0.08, cz);
    body.add(plinth);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.04, width: 0.82, steps: 2, color: "#B8B0A0" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.27, z: fz + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.50, 0.50]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.38, z: fz + 0.01, width: 0.24, height: 0.32, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.82, z: fz + 0.01, width: 0.22, height: 0.26, kit, withShutters: false });
    }
    addWindow(THREE, body, parts, { x: 0, y: baseY + 0.82, z: fz + 0.01, width: 0.24, height: 0.26, kit, withShutters: false });
    addSign(THREE, body, { x: 0, y: baseY + 0.62, z: fz + 0.06, width: 1.04, height: 0.16, text: "POST OFFICE", kit });

    // Two classic 1950s cast-iron pillar post boxes outside entrance
    for (const bx of [-0.56, 0.56]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.24, 8), boxMat);
        pillar.position.set(bx, baseY + 0.12, fz + 0.24);
        body.add(pillar);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), boxMat);
        cap.position.set(bx, baseY + 0.24, fz + 0.24);
        body.add(cap);
    }

    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: seed + 7 });
    roof.group.position.set(0, baseY + h, cz);

    return { w, d, h, cx: 0, cz };
}

function buildPoliceStation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#9E9B92", { seed, repeatX: 2, repeatY: 2 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: "#5E6266", roughness: 0.90 });

    const w = 1.56;
    const d = 1.24 * Z_DEPTH_SCALE;
    const h = 1.16;
    const cz = -0.08 * Z_DEPTH_SCALE;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.18, d + 0.08), plinthMat);
    plinth.position.set(0, baseY + 0.09, cz);
    body.add(plinth);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    // Entrance portico & prominent cobalt-blue police lamp
    const portico = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.30), plinthMat);
    portico.position.set(0, baseY + 0.58, fz + 0.14);
    body.add(portico);
    addColumnRow(THREE, body, { xs: [-0.32, 0.32], y: baseY + 0.06, z: fz + 0.22, h: 0.48, rTop: 0.045, rBot: 0.052, color: "#767A7E" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.26, height: 0.36, kit, doubleDoor: true, withLamp: false });

    // Glowing cobalt-blue police lamps (iconic civic cue, NOT team colour)
    addLamp(THREE, body, parts, { x: -0.34, y: baseY + 0.42, z: fz + 0.28, color: "#4AA3FF", scale: 1.75 });
    addLamp(THREE, body, parts, { x: 0.34, y: baseY + 0.42, z: fz + 0.28, color: "#4AA3FF", scale: 1.75 });
    const beaconMat = new THREE.MeshStandardMaterial({
        color: "#78BEFF",
        emissive: "#2D7CE8",
        emissiveIntensity: 2.3,
        roughness: 0.15
    });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), beaconMat);
    globe.position.set(0, baseY + 0.72, fz + 0.24);
    markNightGlow(globe, "#4AA3FF");
    body.add(globe);
    parts.nightGlowMeshes.push(globe);
    parts.lampsOn.push(globe);
    parts.emissiveMats.push(beaconMat);
    parts.baseEmissiveIntensities.push(2.3);

    for (const wx of [-0.52, 0.52]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.36, z: fz + 0.01, width: 0.22, height: 0.26, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.86, z: fz + 0.01, width: 0.22, height: 0.26, kit, withShutters: false });
    }
    addWindow(THREE, body, parts, { x: 0, y: baseY + 0.86, z: fz + 0.01, width: 0.22, height: 0.26, kit, withShutters: false });
    addSign(THREE, body, { x: 0, y: baseY + 0.58, z: fz + 0.30, width: 0.84, height: 0.15, text: "POLICE", kit, accentHex: "#4AA3FF" });

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, seed: seed + 9 });
    roof.group.position.set(0, baseY + h, cz);
    addRoofVents(THREE, body, { x: 0.28, y: roof.topY, z: cz - 0.12, kit, count: 2 });

    return { w, d, h, cx: 0, cz };
}

function buildFireStation(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#944A3D", { seed, repeatX: 3, repeatY: 2 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#CFC6B6", roughness: 0.84 });
    const redDoorMat = new THREE.MeshStandardMaterial({ color: "#9C2F26", roughness: 0.56, metalness: 0.14 });
    const frameMat = new THREE.MeshStandardMaterial({ color: "#E4DDD0", roughness: 0.72 });

    const hallW = 1.98;
    const hallD = 1.18 * Z_DEPTH_SCALE;
    const hallH = 1.24;
    const hallX = -0.26;
    const hallZ = -0.06 * Z_DEPTH_SCALE;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, hallD), brickMat);
    hall.position.set(hallX, baseY + hallH * 0.5, hallZ);
    body.add(hall);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.08, 0.09, hallD + 0.08), stoneMat);
    trim.position.set(hallX, baseY + hallH - 0.04, hallZ);
    body.add(trim);

    const fz = hallZ + hallD * 0.5;
    // Two wide painted RED appliance bay doors
    for (const dx of [-0.52, 0.34]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.06), frameMat);
        frame.position.set(hallX + dx, baseY + 0.31, fz + 0.01);
        body.add(frame);
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.56, 0.065), redDoorMat);
        door.position.set(hallX + dx, baseY + 0.28, fz + 0.025);
        body.add(door);
        // Horizontal panel ribs & small door windows
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.56, 0.075), frameMat);
        seam.position.set(hallX + dx, baseY + 0.28, fz + 0.03);
        body.add(seam);
        for (const wx of [-0.14, 0.14]) {
            const wPane = new THREE.Mesh(
                new THREE.BoxGeometry(0.14, 0.10, 0.08),
                new THREE.MeshStandardMaterial({ color: "#FFD994", emissive: "#FFB84D", emissiveIntensity: 1.1 })
            );
            wPane.position.set(hallX + dx + wx, baseY + 0.44, fz + 0.032);
            markNightGlow(wPane, "#FFCC66");
            body.add(wPane);
            parts.nightGlowMeshes.push(wPane);
            parts.emissiveMats.push(wPane.material);
            parts.baseEmissiveIntensities.push(1.1);
        }
    }

    // Upper crew dormitory windows
    for (const wx of [-0.72, -0.24, 0.24, 0.72]) {
        addWindow(THREE, body, parts, { x: hallX + wx, y: baseY + 0.94, z: fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: false });
    }
    addSign(THREE, body, { x: hallX, y: baseY + 0.70, z: fz + 0.06, width: 1.32, height: 0.16, text: "FIRE STATION", kit, accentHex: "#D4483B" });
    addLamp(THREE, body, parts, { x: hallX - 0.09, y: baseY + 0.62, z: fz + 0.08, color: "#FF6655", scale: 1.25 });

    // Tall brick hose-drying tower on back-right corner (well inside headroom 3.2)
    const tx = 0.98;
    const tz = -0.34 * Z_DEPTH_SCALE;
    const th = 2.66;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.46, th, 0.46 * Z_DEPTH_SCALE), brickMat);
    tower.position.set(tx, baseY + th * 0.5, tz);
    body.add(tower);
    const tCap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.54 * Z_DEPTH_SCALE), stoneMat);
    tCap.position.set(tx, baseY + th + 0.05, tz);
    body.add(tCap);
    for (const wy of [1.1, 1.8, 2.32]) {
        addWindow(THREE, body, parts, { x: tx, y: baseY + wy, z: tz + 0.23 * Z_DEPTH_SCALE + 0.01, width: 0.16, height: 0.24, kit, withShutters: false });
    }

    const roof = addRoof(THREE, body, { width: hallW + 0.06, depth: hallD + 0.06, baseY: baseY + hallH, kit, seed: seed + 11 });
    roof.group.position.set(hallX, baseY + hallH, hallZ);

    return { w: hallW, d: hallD, h: hallH, cx: hallX, cz: hallZ };
}

function buildCourthouse(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#D4CDBE", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#E3DDD0", roughness: 0.78 });
    const copperMat = new THREE.MeshStandardMaterial({ color: "#5F8A7E", roughness: 0.58, metalness: 0.28 });

    const w = 2.34;
    const d = 1.24 * Z_DEPTH_SCALE;
    const h = 1.24;
    const cz = -0.10 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.06, width: 1.82, steps: 3, color: "#C5BEB0" });
    addColumnRow(THREE, body, { xs: [-0.80, -0.48, -0.16, 0.16, 0.48, 0.80], y: baseY + 0.14, z: fz + 0.24, h: 0.90, rTop: 0.055, rBot: 0.066 });

    const ent = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 0.36), trimMat);
    ent.position.set(0, baseY + 1.12, fz + 0.18);
    body.add(ent);
    addSign(THREE, body, { x: 0, y: baseY + 1.12, z: fz + 0.37, width: 1.38, height: 0.16, text: "COURTHOUSE", kit });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.34, z: fz + 0.01, width: 0.36, height: 0.44, kit, doubleDoor: true, withLamp: true });

    for (const wx of [-0.94, 0.94]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.46, z: fz + 0.01, width: 0.22, height: 0.36, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.90, z: fz + 0.01, width: 0.22, height: 0.28, kit, withShutters: false });
    }

    // Low verdigris copper civic cupola on roof center
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.26, 8), trimMat);
    drum.position.set(0, baseY + h + 0.18, cz);
    body.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), copperMat);
    dome.position.set(0, baseY + h + 0.30, cz);
    body.add(dome);
    const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.09, d + 0.08), copperMat);
    roofDeck.position.set(0, baseY + h + 0.04, cz);
    body.add(roofDeck);

    return { w, d, h, cx: 0, cz };
}

function buildLibrary(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#C9B99F", { seed, repeatX: 2, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#DFD5C2", roughness: 0.80 });

    const w = 1.62;
    const d = 1.24 * Z_DEPTH_SCALE;
    const h = 1.08;
    const cz = -0.08 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.04, width: 0.88, steps: 2, color: "#B8AA93" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.27, z: fz + 0.01, width: 0.28, height: 0.38, kit, doubleDoor: true, withLamp: true });

    // Tall warm reading-room windows flanking entrance
    for (const wx of [-0.54, 0.54]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.52, z: fz + 0.01, width: 0.30, height: 0.54, kit, glowColor: "#FFD792", withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 0.88, z: fz + 0.05, width: 1.24, height: 0.16, text: "PUBLIC LIBRARY", kit });

    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: seed + 13 });
    roof.group.position.set(0, baseY + h, cz);
    // Warm glazed reading skylight along ridge
    const sky = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.14, 0.36),
        new THREE.MeshStandardMaterial({ color: "#FFE3A8", emissive: "#FFB84D", emissiveIntensity: 0.7, roughness: 0.2 })
    );
    sky.position.set(0, roof.topY + 0.06, cz);
    markNightGlow(sky, "#FFD180");
    body.add(sky);
    parts.nightGlowMeshes.push(sky);
    parts.emissiveMats.push(sky.material);
    parts.baseEmissiveIntensities.push(0.7);

    // Subtle limestone parapet band
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, 0.07, d + 0.10), trimMat);
    band.position.set(0, baseY + h - 0.03, cz);
    body.add(band);

    return { w, d, h, cx: 0, cz };
}

function buildMuseum(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#CFC7BA", { seed, repeatX: 3, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#E2DBD0", roughness: 0.78 });
    const copperMat = new THREE.MeshStandardMaterial({ color: "#588276", roughness: 0.56, metalness: 0.28 });

    const w = 2.40;
    const d = 1.22 * Z_DEPTH_SCALE;
    const h = 1.08;
    const cz = -0.10 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.09, d + 0.08), trimMat);
    roof.position.set(0, baseY + h + 0.04, cz);
    body.add(roof);

    // Prominent central verdigris copper museum dome
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.54, 0.28, 12), trimMat);
    drum.position.set(0, baseY + h + 0.22, cz);
    body.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.50, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2), copperMat);
    dome.position.set(0, baseY + h + 0.36, cz);
    body.add(dome);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.06, width: 1.50, steps: 3, color: "#BFB7A8" });
    addColumnRow(THREE, body, { xs: [-0.66, -0.34, 0.34, 0.66], y: baseY + 0.14, z: fz + 0.24, h: 0.80, rTop: 0.055, rBot: 0.066 });
    const ent = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.34), trimMat);
    ent.position.set(0, baseY + 1.00, fz + 0.16);
    body.add(ent);
    addSign(THREE, body, { x: 0, y: baseY + 1.00, z: fz + 0.34, width: 1.24, height: 0.15, text: "CITY MUSEUM", kit });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.32, z: fz + 0.01, width: 0.34, height: 0.42, kit, doubleDoor: true, withLamp: true });

    // Side gallery display windows
    for (const wx of [-0.94, 0.94]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.52, z: fz + 0.01, width: 0.28, height: 0.44, kit, withShutters: false });
    }

    return { w, d, h, cx: 0, cz };
}

function buildSecondarySchool(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8F5040", { seed, repeatX: 3, repeatY: 2 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#D4CBB8", roughness: 0.84 });

    const w = 2.42;
    const d = 1.18 * Z_DEPTH_SCALE;
    const h = 1.18;
    const cz = -0.10 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: seed + 17 });
    roof.group.position.set(0, baseY + h, cz);

    const fz = cz + d * 0.5;
    // Central limestone entrance block
    const center = new THREE.Mesh(new THREE.BoxGeometry(0.68, h + 0.18, d + 0.12), stoneMat);
    center.position.set(0, baseY + (h + 0.18) * 0.5, cz + 0.04);
    body.add(center);
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.08, width: 0.72, steps: 2, color: "#B9B09E" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.25, z: fz + 0.11, width: 0.28, height: 0.36, kit, doubleDoor: true, withLamp: true });
    addWindow(THREE, body, parts, { x: 0, y: baseY + 0.86, z: fz + 0.11, width: 0.24, height: 0.28, kit, withShutters: false });
    addSign(THREE, body, { x: 0, y: baseY + 1.24, z: fz + 0.12, width: 0.96, height: 0.15, text: "HIGH SCHOOL", kit });

    // Symmetrical multi-pane classroom windows
    for (const wx of [-0.94, -0.58, 0.58, 0.94]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.38, z: fz + 0.01, width: 0.26, height: 0.28, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.86, z: fz + 0.01, width: 0.26, height: 0.28, kit, withShutters: false });
    }

    // Low brick front boundary yard wall
    const wallZ = 0.78 * Z_DEPTH_SCALE;
    for (const sx of [-0.82, 0.82]) {
        const yWall = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.18, 0.06), stoneMat);
        yWall.position.set(sx, baseY + 0.09, wallZ);
        body.add(yWall);
    }

    return { w, d, h, cx: 0, cz };
}

const KIND_SPECS = {
    "office-building": { wTiles: 3, hTiles: 3, kitId: "plain-concrete", seed: 1301, build: (T, b, p, k, s) => buildOfficeBuilding(T, b, p, k, s, 1) },
    "office-building-2": { wTiles: 3, hTiles: 3, kitId: "european-brick", seed: 1311, build: (T, b, p, k, s) => buildOfficeBuilding(T, b, p, k, s, 2) },
    "bank": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 1321, build: buildBank },
    "post-office": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 1331, build: buildPostOffice },
    "police-station": { wTiles: 2, hTiles: 2, kitId: "plain-concrete", seed: 1341, build: buildPoliceStation },
    "fire-station": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 1351, build: buildFireStation },
    "courthouse": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 1361, build: buildCourthouse },
    "library": { wTiles: 2, hTiles: 2, kitId: "coastal-stone", seed: 1371, build: buildLibrary },
    "museum": { wTiles: 3, hTiles: 2, kitId: "coastal-stone", seed: 1381, build: buildMuseum },
    "secondary-school": { wTiles: 3, hTiles: 2, kitId: "european-brick", seed: 1391, build: buildSecondarySchool }
};

export function buildCityPublicBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV13 city public building kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["european-brick"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0 } = spec.build(THREE, body, parts, kit, spec.seed);

    addRearAndSideDetails(THREE, body, parts, {
        x: cx, y0: 0.10, z: cz, w, d, h, kit,
        sideWindows: spec.wTiles >= 3 ? 2 : 1,
        backDoor: true
    });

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
