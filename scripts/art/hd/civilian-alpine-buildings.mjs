/**
 * Shared Three.js HD PBR models for CV06 1950s green and Alpine villages,
 * with snow variants for winter maps and the Front's last mission in the Alps.
 *
 * Uses the `european-brick` kit from `/hd/civilian-parts.mjs` (`team: false`,
 * `nightMask: true`, 4 states: `lit`, `dark`, `damaged`, `ruined`).
 *
 * Period look 1947–1956: stone, brick, timber, cast iron, riveted steel,
 * glass oil/electric lamps. Zero team colour, no red cross/crescent, no brands.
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
    addStairs,
    addTownHallFlag,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial
} from "/hd/civilian-parts.mjs";

const SNOW_HEX = "#E8EEF3";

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

function addSnowCap(THREE, parent, { x = 0, y, z = 0, w, h = 0.055, d, rotX = 0, rotZ = 0 }) {
    const mat = new THREE.MeshStandardMaterial({ color: SNOW_HEX, roughness: 0.78, metalness: 0.02 });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    cap.position.set(x, y, z);
    cap.rotation.x = rotX;
    cap.rotation.z = rotZ;
    parent.add(cap);
    return cap;
}

function addYardSnowDrifts(THREE, parent, wTiles, hTiles, baseY = 0.10) {
    const mat = new THREE.MeshStandardMaterial({ color: "#E2E9F0", roughness: 0.80, metalness: 0.01 });
    const d = hTiles * Z_DEPTH_SCALE;
    // Subtle corner snow patches hugging the ground plate perimeter
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const patch = new THREE.Mesh(
                new THREE.BoxGeometry(wTiles * 0.34, 0.032, d * 0.24),
                mat
            );
            patch.position.set(sx * (wTiles * 0.30), baseY + 0.016, sz * (d * 0.34));
            parent.add(patch);
        }
    }
}

function addFirewoodStack(THREE, parent, { x, y, z, w = 0.28, h = 0.16, d = 0.10, snow = false }) {
    const logMat = new THREE.MeshStandardMaterial({ color: "#6E4F33", roughness: 0.94 });
    const endMat = new THREE.MeshStandardMaterial({ color: "#B89364", roughness: 0.90 });
    const stack = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), logMat);
    stack.position.set(x, y + h * 0.5, z);
    parent.add(stack);
    for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
            const end = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 6), endMat);
            end.rotation.x = Math.PI / 2;
            end.position.set(
                x - w * 0.28 + col * w * 0.28,
                y + 0.045 + row * 0.068,
                z + d * 0.5 + 0.008
            );
            parent.add(end);
        }
    }
    if (snow) {
        addSnowCap(THREE, parent, { x, y: y + h + 0.015, z, w: w + 0.02, h: 0.032, d: d + 0.02 });
    }
}

function createClockFaceMaterial(THREE) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const c = size / 2;

    ctx.fillStyle = "#F4EFE2";
    ctx.beginPath();
    ctx.arc(c, c, c - 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#2E2A25";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(c, c, c - 6, 0, Math.PI * 2);
    ctx.stroke();

    // Hour ticks
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * 40, c + Math.sin(a) * 40);
        ctx.lineTo(c + Math.cos(a) * 51, c + Math.sin(a) * 51);
        ctx.stroke();
    }
    // Clock hands at ~10:10
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c - 22, c - 14);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + 28, c - 20);
    ctx.stroke();

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0.1 });
}

function buildFarmhouse(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#9E978B", { seed, repeatX: 1, repeatY: 1 });
    const timberMat = createWallMaterial(THREE, "timber", "#684A32", { seed: seed + 5, repeatX: 2, repeatY: 1 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: "#5E5B55", roughness: 0.94 });
    const doorMat = new THREE.MeshStandardMaterial({ color: "#4A3422", roughness: 0.88 });

    // Stone living end (left) + timber barn end (right) under one continuous pitched roof
    const w = 1.66;
    const d = 1.18 * Z_DEPTH_SCALE;
    const h = 0.92;
    const cz = -0.06 * Z_DEPTH_SCALE;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.14, d + 0.06), plinthMat);
    plinth.position.set(0, baseY + 0.07, cz);
    body.add(plinth);

    // Living end (x: -0.83 to +0.01)
    const liveW = 0.84;
    const liveX = -0.41;
    const liveShell = new THREE.Mesh(new THREE.BoxGeometry(liveW, h, d), stoneMat);
    liveShell.position.set(liveX, baseY + h * 0.5, cz);
    body.add(liveShell);

    // Barn end (x: +0.01 to +0.83)
    const barnW = 0.82;
    const barnX = 0.42;
    const barnShell = new THREE.Mesh(new THREE.BoxGeometry(barnW, h, d), timberMat);
    barnShell.position.set(barnX, baseY + h * 0.5, cz);
    body.add(barnShell);

    const fz = cz + d * 0.5;
    // Living front: door + warm shuttered windows on 2 levels
    addDoor(THREE, body, parts, { x: -0.58, y: baseY + 0.21, z: fz + 0.01, width: 0.19, height: 0.30, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: -0.22, y: baseY + 0.29, z: fz + 0.01, width: 0.20, height: 0.22, kit, withShutters: true });
    for (const wx of [-0.58, -0.22]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.68, z: fz + 0.01, width: 0.18, height: 0.20, kit, withShutters: true });
    }

    // Barn front: double timber barn doors + upper hayloft shutter
    const barnFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.05), plinthMat);
    barnFrame.position.set(barnX, baseY + 0.26, fz + 0.01);
    body.add(barnFrame);
    const barnLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.04), doorMat);
    barnLeaf.position.set(barnX, baseY + 0.25, fz + 0.03);
    body.add(barnLeaf);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.48, 0.05), plinthMat);
    seam.position.set(barnX, baseY + 0.25, fz + 0.038);
    body.add(seam);
    // Hayloft door above barn door
    const loft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.04), doorMat);
    loft.position.set(barnX, baseY + 0.72, fz + 0.025);
    body.add(loft);
    // Cross-brace bars on barn doors
    for (const sx of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.026, 0.018), new THREE.MeshStandardMaterial({ color: "#7B5B3E", roughness: 0.88 }));
        brace.position.set(barnX + sx * 0.12, baseY + 0.25, fz + 0.056);
        brace.rotation.z = sx * 0.65;
        body.add(brace);
    }

    // Firewood stack against front-left corner
    addFirewoodStack(THREE, body, { x: -0.58, y: baseY, z: fz + 0.16, w: 0.34, h: 0.16, d: 0.11, snow });

    // One continuous pitched roof over both living & barn ends
    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, snow, seed: seed + 9 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.52, y: roof.topY - 0.14, z: cz - 0.18, height: 0.34, kit });
    if (snow) {
        addSnowCap(THREE, body, { x: -0.52, y: roof.topY + 0.23, z: cz - 0.18, w: 0.19, h: 0.04, d: 0.19 });
        addYardSnowDrifts(THREE, body, 2, 2, baseY);
    }

    return { w, d, h, cx: 0, cz };
}

function buildChalet(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#989288", { seed, repeatX: 2, repeatY: 1 });
    const timberMat = createWallMaterial(THREE, "timber", "#5C3F28", { seed: seed + 7, repeatX: 2, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#7E593A", roughness: 0.86 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#4D3421", roughness: 0.90 });

    const w = 1.48;
    const d = 1.24 * Z_DEPTH_SCALE;
    const cz = -0.06 * Z_DEPTH_SCALE;
    const baseH = 0.56;
    const upperH = 0.62;

    // Ground floor in Alpine stone
    const ground = new THREE.Mesh(new THREE.BoxGeometry(w, baseH, d), stoneMat);
    ground.position.set(0, baseY + baseH * 0.5, cz);
    body.add(ground);

    // Upper floor in warm dark timber, slightly overhanging
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, upperH, d + 0.08), timberMat);
    upper.position.set(0, baseY + baseH + upperH * 0.5, cz);
    body.add(upper);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: fz + 0.01, width: 0.22, height: 0.30, kit, withLamp: true });
    for (const wx of [-0.46, 0.46]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.29, z: fz + 0.01, width: 0.20, height: 0.22, kit, withShutters: true });
    }

    // Projecting front wooden balcony rail on upper floor
    const balcZ = fz + 0.20;
    const balcFloor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.055, 0.28), trimMat);
    balcFloor.position.set(0, baseY + baseH + 0.02, balcZ - 0.02);
    body.add(balcFloor);
    const balcRail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.16, 0.045), railMat);
    balcRail.position.set(0, baseY + baseH + 0.125, balcZ + 0.10);
    body.add(balcRail);
    // Decorative balcony pickets
    for (let i = -3; i <= 3; i++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.055), trimMat);
        post.position.set(i * 0.23, baseY + baseH + 0.125, balcZ + 0.10);
        body.add(post);
    }
    for (const wx of [-0.44, 0, 0.44]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + baseH + 0.33, z: fz + 0.05, width: 0.20, height: 0.24, kit, glowColor: "#FFD180", withShutters: true });
    }
    if (snow) {
        addSnowCap(THREE, body, { x: 0, y: baseY + baseH + 0.22, z: balcZ + 0.10, w: w + 0.16, h: 0.04, d: 0.07 });
    }

    // Wide overhanging Alpine roof
    const roof = addRoof(THREE, body, { width: w + 0.24, depth: d + 0.26, baseY: baseY + baseH + upperH, kit, snow, seed: seed + 11 });
    roof.group.position.set(0, baseY + baseH + upperH, cz);
    addChimney(THREE, body, parts, { x: 0.46, y: roof.topY - 0.12, z: cz - 0.16, height: 0.32, kit });
    addFirewoodStack(THREE, body, { x: -0.50, y: baseY, z: fz + 0.16, w: 0.36, h: 0.18, d: 0.12, snow });
    if (snow) {
        addSnowCap(THREE, body, { x: 0.46, y: roof.topY + 0.22, z: cz - 0.16, w: 0.19, h: 0.04, d: 0.19 });
        addYardSnowDrifts(THREE, body, 2, 2, baseY);
    }

    return { w, d, h: baseH + upperH, cx: 0, cz };
}

function buildVillageShop(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, "brick", "#8F5A48", { seed, repeatX: 1, repeatY: 1 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: kit.plinthColor, roughness: 0.92 });

    const w = 0.78;
    const d = 0.72 * Z_DEPTH_SCALE;
    const h = 0.74;
    const cz = -0.02;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.10, d + 0.05), plinthMat);
    plinth.position.set(0, baseY + 0.05, cz);
    body.add(plinth);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addAwning(THREE, body, { x: 0, y: baseY + 0.44, z: fz, width: 0.70, depth: 0.22, kit });
    addDoor(THREE, body, parts, { x: -0.20, y: baseY + 0.19, z: fz + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.14, y: baseY + 0.24, z: fz + 0.01, width: 0.28, height: 0.24, kit, glowColor: "#FFD485", withShutters: false });
    addSign(THREE, body, { x: 0, y: baseY + 0.56, z: fz + 0.05, width: 0.68, height: 0.13, text: "VILLAGE SHOP", kit });

    const roof = addRoof(THREE, body, { width: w + 0.06, depth: d + 0.06, baseY: baseY + h, kit, snow, seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.24, y: roof.topY - 0.10, z: cz - 0.16, height: 0.28, kit });
    if (snow) {
        addSnowCap(THREE, body, { x: 0, y: baseY + 0.48, z: fz + 0.10, w: 0.72, h: 0.032, d: 0.22, rotX: 0.34 });
        addSnowCap(THREE, body, { x: -0.24, y: roof.topY + 0.20, z: cz - 0.16, w: 0.18, h: 0.035, d: 0.18 });
        addYardSnowDrifts(THREE, body, 1, 1, baseY);
    }

    return { w, d, h, cx: 0, cz };
}

function buildInn(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8A503E", { seed, repeatX: 2, repeatY: 1 });
    const plasterMat = createWallMaterial(THREE, "plaster", "#DFD4BF", { seed: seed + 4, repeatX: 2, repeatY: 1 });
    const beamMat = new THREE.MeshStandardMaterial({ color: "#4D3725", roughness: 0.90 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: "#6E4D32", roughness: 0.88 });

    const w = 1.54;
    const d = 1.24 * Z_DEPTH_SCALE;
    const cz = -0.06 * Z_DEPTH_SCALE;
    const groundH = 0.58;
    const upperH = 0.58;

    // Ground floor brick taproom
    const ground = new THREE.Mesh(new THREE.BoxGeometry(w, groundH, d), brickMat);
    ground.position.set(0, baseY + groundH * 0.5, cz);
    body.add(ground);

    // Upper floor half-timbered plaster
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, upperH, d + 0.06), plasterMat);
    upper.position.set(0, baseY + groundH + upperH * 0.5, cz);
    body.add(upper);

    const fz = cz + d * 0.5;
    // Half-timber framing beams on upper facade
    for (const bx of [-0.72, -0.26, 0.26, 0.72]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, upperH, 0.045), beamMat);
        post.position.set(bx, baseY + groundH + upperH * 0.5, fz + 0.035);
        body.add(post);
    }
    for (const by of [baseY + groundH + 0.03, baseY + groundH + upperH - 0.03]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.09, 0.055, 0.05), beamMat);
        beam.position.set(0, by, fz + 0.035);
        body.add(beam);
    }

    addAwning(THREE, body, { x: 0, y: baseY + 0.48, z: fz, width: 0.86, depth: 0.26, kit });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.21, z: fz + 0.01, width: 0.24, height: 0.32, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.48, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.29, z: fz + 0.01, width: 0.22, height: 0.24, kit, glowColor: "#FFC66E", withShutters: true });
    }
    for (const wx of [-0.48, 0, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + groundH + 0.30, z: fz + 0.04, width: 0.20, height: 0.24, kit, glowColor: "#FFD180", withShutters: true });
    }

    // Wooden sign fascia + projecting hanging iron bracket sign
    addSign(THREE, body, { x: 0, y: baseY + 0.62, z: fz + 0.07, width: 0.88, height: 0.14, text: "VILLAGE INN", kit });
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.025), new THREE.MeshStandardMaterial({ color: "#2D3136", metalness: 0.65, roughness: 0.5 }));
    bracket.position.set(0.68, baseY + 0.58, fz + 0.12);
    body.add(bracket);
    const hangSign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.03), new THREE.MeshStandardMaterial({ color: "#3B2F23", roughness: 0.72 }));
    hangSign.position.set(0.70, baseY + 0.48, fz + 0.12);
    body.add(hangSign);

    // Oak beer barrels beside the front porch
    for (const bx of [-0.58, -0.44]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.14, 8), barrelMat);
        barrel.position.set(bx, baseY + 0.07, fz + 0.16);
        body.add(barrel);
    }

    const roof = addRoof(THREE, body, { width: w + 0.12, depth: d + 0.12, baseY: baseY + groundH + upperH, kit, snow, seed: seed + 13 });
    roof.group.position.set(0, baseY + groundH + upperH, cz);
    addChimney(THREE, body, parts, { x: -0.50, y: roof.topY - 0.12, z: cz - 0.18, height: 0.34, kit });
    addChimney(THREE, body, parts, { x: 0.50, y: roof.topY - 0.12, z: cz - 0.18, height: 0.28, kit });
    if (snow) {
        addSnowCap(THREE, body, { x: 0, y: baseY + 0.51, z: fz + 0.11, w: 0.88, h: 0.035, d: 0.26, rotX: 0.34 });
        addYardSnowDrifts(THREE, body, 2, 2, baseY);
    }

    return { w, d, h: groundH + upperH, cx: 0, cz };
}

function buildVillageHall(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#B2A898", { seed, repeatX: 2, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#CFC6B6", roughness: 0.85 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: "#68645D", roughness: 0.92 });

    const w = 1.54;
    const d = 1.24 * Z_DEPTH_SCALE;
    const h = 1.12;
    const cz = -0.08 * Z_DEPTH_SCALE;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.15, d + 0.08), plinthMat);
    plinth.position.set(0, baseY + 0.075, cz);
    body.add(plinth);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);

    const fz = cz + d * 0.5;
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.02, width: 0.78, steps: 3, color: "#9C9488" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.25, z: fz + 0.01, width: 0.28, height: 0.36, kit, doubleDoor: true, withLamp: true });

    for (const wx of [-0.48, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.36, z: fz + 0.01, width: 0.20, height: 0.26, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.82, z: fz + 0.01, width: 0.20, height: 0.26, kit, withShutters: true });
    }
    addWindow(THREE, body, parts, { x: 0, y: baseY + 0.82, z: fz + 0.01, width: 0.22, height: 0.26, kit, withShutters: false });

    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, snow, seed: seed + 17 });
    roof.group.position.set(0, baseY + h, cz);

    // Front gable clock pediment with clear 1950s dial face
    const pedH = 0.42;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.68, pedH, 0.24), trimMat);
    ped.position.set(0, baseY + h + pedH * 0.5, fz - 0.02);
    body.add(ped);
    const pedCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.07, 0.28),
        snow ? new THREE.MeshStandardMaterial({ color: SNOW_HEX, roughness: 0.78 }) : plinthMat
    );
    pedCap.position.set(0, baseY + h + pedH + 0.03, fz - 0.02);
    body.add(pedCap);

    const clockMat = createClockFaceMaterial(THREE);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.035, 16), clockMat);
    clock.rotation.x = Math.PI / 2;
    clock.position.set(0, baseY + h + pedH * 0.52, fz + 0.11);
    body.add(clock);

    // Neutral town hall flag mast (GM06 allegiance slot)
    addTownHallFlag(THREE, body, parts, { x: 0, y: baseY + h + pedH + 0.05, z: fz - 0.02, color: "#D4CFC2" });

    if (snow) {
        addYardSnowDrifts(THREE, body, 2, 2, baseY);
    }

    return { w, d, h, cx: 0, cz };
}

function buildVillageChurch(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#B9B2A6", { seed, repeatX: 2, repeatY: 2 });
    const slateMat = new THREE.MeshStandardMaterial({
        color: snow ? SNOW_HEX : "#3F464D",
        roughness: snow ? 0.78 : 0.70,
        metalness: snow ? 0.02 : 0.14
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: "#9C8146", roughness: 0.42, metalness: 0.65 });

    // Nave pushed back slightly, bell tower in front-center
    const naveW = 1.12;
    const naveD = 1.24 * Z_DEPTH_SCALE;
    const naveH = 0.88;
    const naveZ = -0.14 * Z_DEPTH_SCALE;

    const nave = new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveD), stoneMat);
    nave.position.set(0, baseY + naveH * 0.5, naveZ);
    body.add(nave);

    const naveRoof = addRoof(THREE, body, { width: naveW + 0.06, depth: naveD + 0.06, baseY: baseY + naveH, kit, snow, seed: seed + 19 });
    naveRoof.group.position.set(0, baseY + naveH, naveZ);

    // Side warm stained/amber windows along nave
    for (const side of [-1, 1]) {
        for (const sz of [-0.30, 0.22]) {
            addWindow(THREE, body, parts, {
                x: side * (naveW * 0.5 + 0.01),
                y: baseY + 0.48,
                z: naveZ + sz,
                width: 0.17,
                height: 0.34,
                kit,
                glowColor: "#FFCF78",
                withShutters: false,
                rotY: side > 0 ? Math.PI / 2 : -Math.PI / 2
            });
        }
    }

    // Tall square stone bell tower on front face
    const tw = 0.56;
    const td = 0.46 * Z_DEPTH_SCALE;
    const th = 1.56;
    const tz = 0.46 * Z_DEPTH_SCALE;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), stoneMat);
    tower.position.set(0, baseY + th * 0.5, tz);
    body.add(tower);

    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: tz + td * 0.5 + 0.01, width: 0.24, height: 0.38, kit, doubleDoor: true, withLamp: true });
    addWindow(THREE, body, parts, { x: 0, y: baseY + 1.18, z: tz + td * 0.5 + 0.01, width: 0.18, height: 0.28, kit, glowColor: "#FFD488", withShutters: false });

    // Pointed Alpine spire steeple + small brass finial (kept below headroomTiles 3.2)
    const spireH = 1.02;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, spireH, 4), slateMat);
    spire.rotation.y = Math.PI / 4;
    spire.scale.set(1.0, 1.0, Z_DEPTH_SCALE * 0.65);
    spire.position.set(0, baseY + th + spireH * 0.5, tz);
    body.add(spire);

    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.24, 6), brassMat);
    finial.position.set(0, baseY + th + spireH + 0.10, tz);
    body.add(finial);
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.022), brassMat);
    crossBar.position.set(0, baseY + th + spireH + 0.14, tz);
    body.add(crossBar);

    if (snow) {
        addYardSnowDrifts(THREE, body, 2, 2, baseY);
    }

    return { w: naveW, d: naveD, h: naveH, cx: 0, cz: naveZ };
}

function buildCoveredWell(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "stone", "#9E978B", { seed, repeatX: 1, repeatY: 1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#5C402B", roughness: 0.88 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#2D4C5C", roughness: 0.18, metalness: 0.2 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#363A3E", roughness: 0.55, metalness: 0.65 });

    // Circular stone wellhead
    const curb = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.33, 0.28, 12), stoneMat);
    curb.position.set(0, baseY + 0.14, 0);
    body.add(curb);

    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), waterMat);
    water.position.set(0, baseY + 0.23, 0);
    body.add(water);

    // Timber corner posts supporting pitched cover
    const postH = 0.58;
    for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, postH, 0.055), woodMat);
        post.position.set(sx * 0.32, baseY + 0.12 + postH * 0.5, 0);
        body.add(post);
    }

    // Windlass drum + crank + suspended oak bucket
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.66, 8), woodMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, baseY + 0.44, 0);
    body.add(axle);
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.025), ironMat);
    crank.position.set(0.36, baseY + 0.44, 0.05);
    body.add(crank);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 5), new THREE.MeshStandardMaterial({ color: "#C2AA7B", roughness: 0.94 }));
    rope.position.set(0, baseY + 0.36, 0);
    body.add(rope);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.09, 8), woodMat);
    bucket.position.set(0, baseY + 0.28, 0);
    body.add(bucket);

    // Hanging oil lamp under front eaves
    addLamp(THREE, body, parts, { x: 0.18, y: baseY + 0.64, z: 0.24, color: "#FFD180" });

    // Pitched tiled cover roof
    const roof = addRoof(THREE, body, { width: 0.78, depth: 0.74 * Z_DEPTH_SCALE, baseY: baseY + 0.68, kit, snow, seed: seed + 23 });
    roof.group.position.set(0, baseY + 0.68, 0);
    if (snow) {
        addYardSnowDrifts(THREE, body, 1, 1, baseY);
    }

    return { w: 0.62, d: 0.62 * Z_DEPTH_SCALE, h: 0.68, cx: 0, cz: 0 };
}

function buildTownPowerPlant(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#7E4B3E", { seed, repeatX: 3, repeatY: 2 });
    const concreteMat = createWallMaterial(THREE, "concrete", "#828480", { seed: seed + 7, repeatX: 2, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#3E4347", roughness: 0.56, metalness: 0.68 });
    const coalMat = new THREE.MeshStandardMaterial({ color: "#1C1D1F", roughness: 0.96, metalness: 0.05 });
    const insulatorMat = new THREE.MeshStandardMaterial({ color: "#C8D1D6", roughness: 0.25, metalness: 0.1 });
    const snowMat = new THREE.MeshStandardMaterial({ color: SNOW_HEX, roughness: 0.78 });

    // 3x2 coal-fired town power station — COLD, shut down, chain on gate (panel 4.7)
    const hallW = 1.98;
    const hallD = 1.06 * Z_DEPTH_SCALE;
    const hallH = 1.04;
    const hallX = -0.34;
    const hallZ = -0.22 * Z_DEPTH_SCALE;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.08, 0.16, hallD + 0.08), concreteMat);
    plinth.position.set(hallX, baseY + 0.08, hallZ);
    body.add(plinth);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, hallD), brickMat);
    hall.position.set(hallX, baseY + hallH * 0.5, hallZ);
    body.add(hall);

    // Sawtooth/flat industrial roof with concrete parapet (cold, no steam)
    const roofDeck = new THREE.Mesh(
        new THREE.BoxGeometry(hallW + 0.06, 0.08, hallD + 0.06),
        snow ? snowMat : concreteMat
    );
    roofDeck.position.set(hallX, baseY + hallH + 0.04, hallZ);
    body.add(roofDeck);
    for (const sx of [-0.54, 0.12]) {
        const skylight = new THREE.Mesh(
            new THREE.BoxGeometry(0.48, 0.16, 0.52),
            snow ? snowMat : steelMat
        );
        skylight.position.set(hallX + sx, baseY + hallH + 0.14, hallZ);
        body.add(skylight);
    }

    const fz = hallZ + hallD * 0.5;
    // Tall dark industrial windows (cold — dim unlit interiors except one faint watchman lamp)
    for (const wx of [-0.72, -0.30, 0.12, 0.54]) {
        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.04), steelMat);
        winFrame.position.set(hallX + wx, baseY + 0.58, fz + 0.01);
        body.add(winFrame);
        const glass = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.44, 0.048),
            new THREE.MeshStandardMaterial({ color: "#1A2229", roughness: 0.25, metalness: 0.35 })
        );
        glass.position.set(hallX + wx, baseY + 0.58, fz + 0.015);
        body.add(glass);
    }

    // Tall COLD brick smokestack (no smokePuffs — station is shut down)
    const stackX = 0.96;
    const stackZ = -0.30 * Z_DEPTH_SCALE;
    const stackBase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.44), concreteMat);
    stackBase.position.set(stackX, baseY + 0.21, stackZ);
    body.add(stackBase);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 1.72, 12), brickMat);
    stack.position.set(stackX, baseY + 1.24, stackZ);
    body.add(stack);
    const stackRim = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.15, 0.10, 12), snow ? snowMat : steelMat);
    stackRim.position.set(stackX, baseY + 2.12, stackZ);
    body.add(stackRim);

    // Outdoor ceramic transformer bay (right front yard)
    const tfX = 0.96;
    const tfZ = 0.28 * Z_DEPTH_SCALE;
    const tfBox = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.34), steelMat);
    tfBox.position.set(tfX, baseY + 0.18, tfZ);
    body.add(tfBox);
    for (const ox of [-0.12, 0, 0.12]) {
        const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.036, 0.20, 6), insulatorMat);
        bush.position.set(tfX + ox, baseY + 0.44, tfZ);
        body.add(bush);
    }

    // Cold coal pile in left front yard bunker
    const bunker = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.34), concreteMat);
    bunker.position.set(-0.92, baseY + 0.09, 0.44 * Z_DEPTH_SCALE);
    body.add(bunker);
    const coalHeap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 7), snow ? new THREE.MeshStandardMaterial({ color: "#9BA3AA", roughness: 0.92 }) : coalMat);
    coalHeap.scale.set(1.25, 1.0, 0.8);
    coalHeap.position.set(-0.92, baseY + 0.22, 0.44 * Z_DEPTH_SCALE);
    body.add(coalHeap);

    // Perimeter front steel fence + closed double iron gate with heavy draped CHAIN
    const fenceZ = 0.84 * Z_DEPTH_SCALE;
    for (const seg of [-1.05, 0.96]) {
        const fWall = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.045), steelMat);
        fWall.position.set(seg, baseY + 0.14, fenceZ);
        body.add(fWall);
    }
    for (const px of [-0.56, 0.48]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.14), concreteMat);
        pier.position.set(px, baseY + 0.22, fenceZ);
        body.add(pier);
    }
    // Closed iron gate leaves
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.32, 0.03), steelMat);
    gate.position.set(-0.04, baseY + 0.16, fenceZ);
    body.add(gate);
    // Heavy visible brass/rusted iron padlock chain draped across the closed gate
    const chainMat = new THREE.MeshStandardMaterial({ color: "#B89B5E", roughness: 0.45, metalness: 0.72 });
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.022, 6, 12), chainMat);
    chain.position.set(-0.04, baseY + 0.18, fenceZ + 0.035);
    body.add(chain);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.04), chainMat);
    lock.position.set(-0.04, baseY + 0.12, fenceZ + 0.045);
    body.add(lock);

    // One dim watchman lamp beside the gate pier (only light in `lit`, off in `dark`)
    addLamp(THREE, body, parts, { x: 0.48, y: baseY + 0.48, z: fenceZ + 0.04, color: "#FFD280", scale: 1.15 });
    addSign(THREE, body, { x: hallX, y: baseY + 0.90, z: fz + 0.06, width: 1.10, height: 0.16, text: "POWER STATION", kit });

    if (snow) {
        addYardSnowDrifts(THREE, body, 3, 2, baseY);
    }

    return { w: hallW, d: hallD, h: hallH, cx: hallX, cz: hallZ };
}

const KIND_SPECS = {
    "farmhouse": { wTiles: 2, hTiles: 2, seed: 1101, build: buildFarmhouse },
    "chalet": { wTiles: 2, hTiles: 2, seed: 1111, build: buildChalet },
    "village-shop": { wTiles: 1, hTiles: 1, seed: 1121, build: buildVillageShop },
    "inn": { wTiles: 2, hTiles: 2, seed: 1131, build: buildInn },
    "village-hall": { wTiles: 2, hTiles: 2, seed: 1143, build: buildVillageHall },
    "village-church": { wTiles: 2, hTiles: 2, seed: 1151, build: buildVillageChurch },
    "covered-well": { wTiles: 1, hTiles: 1, seed: 1161, build: buildCoveredWell },
    "town-power-plant": { wTiles: 3, hTiles: 2, seed: 1171, build: buildTownPowerPlant }
};

export function buildAlpineBuilding(THREE, materials, { kind, snow = false } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV06 alpine building kind: ${kind}`);
    const kit = CIVILIAN_KITS["european-brick"];
    const root = new THREE.Group();
    const parts = makeParts();
    const seed = spec.seed + (snow ? 50 : 0);

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0 } = spec.build(THREE, body, parts, kit, snow, seed);

    if (kind !== "covered-well") {
        addRearAndSideDetails(THREE, body, parts, {
            x: cx, y0: 0.10, z: cz, w, d, h, kit,
            sideWindows: spec.wTiles >= 2 ? 2 : 1,
            backDoor: true
        });
    }

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    scorch.position.set(cx, 0.10, cz);
    cracks.position.set(cx, 0.10, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: seed + 19 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
