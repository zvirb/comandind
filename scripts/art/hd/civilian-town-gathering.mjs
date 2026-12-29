/**
 * CV38 — Shared Three.js HD PBR builders for 30 1950s places where a town
 * gathers and makes things (`civilian-town-gathering-catalog.mjs`).
 *
 * Strictly 1947–1956 realistic architecture, zero team colour (`team: false`),
 * invented generic names on signs only, nothing cruel in sight at the abattoir,
 * desert brewery rendered as `"LEMONADE WORKS"`. All four sides modelled via
 * `addRearAndSideDetails`. Busy (`lit` 4f) vs quiet (`dark` 1f) clearly differ.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addChimney,
    addDoor,
    addRearAndSideDetails,
    addRoof,
    addSign,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial
} from "/hd/civilian-parts.mjs";
import { TOWN_GATHERING_BY_ID } from "/hd/civilian-town-gathering-catalog.mjs";

function makeParts() {
    return {
        body: null, rubble: null, scorch: null, cracks: null,
        smokePuffs: [], shuttersOpen: [], shuttersClosed: [], shuttersBroken: [],
        washingIntact: [], washingSlack: [], nightGlowMeshes: [],
        lampsOn: [], lampsOff: [], emissiveMats: [], baseEmissiveIntensities: [], flagPivot: null
    };
}

function m(THREE, color, roughness = 0.88, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function box(THREE, p, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function cyl(THREE, p, rt, rb, h, segs, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function blob(THREE, p, rx, ry, rz, mat, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), mat);
    mesh.scale.set(rx, ry, rz);
    mesh.position.set(x, y, z);
    p.add(mesh);
    return mesh;
}

export function buildTownGatheringBuilding(THREE, materials, { id }) {
    const spec = TOWN_GATHERING_BY_ID[id];
    if (!spec) throw new Error(`Unknown CV38 building: ${id}`);
    const isDesert = spec.climate === "desert";
    const isSnow = spec.climate === "winter";
    const kit = isDesert ? CIVILIAN_KITS["coastal-stone"] : CIVILIAN_KITS["european-brick"];

    const root = new THREE.Group();
    const parts = makeParts();
    root.add(createCivilianGroundPlate(THREE, materials, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 11 }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;
    const baseY = 0.10;
    const busyList = [];
    const glowGroups = [];

    const wallMat = createWallMaterial(THREE, isDesert ? "stone" : "brick", isDesert ? "#D8C6A2" : isSnow ? "#825042" : "#8F5040", { seed: 3801, repeatX: 2, repeatY: 1 });
    const stoneMat = m(THREE, isDesert ? "#C2AE88" : "#8C8A82", 0.92);
    const woodMat = m(THREE, isDesert ? "#9A7E56" : "#7B5939", 0.90);
    const darkWood = m(THREE, "#4D3724", 0.92);
    const ironMat = m(THREE, "#3E454C", 0.52, 0.64);
    const copperMat = m(THREE, "#C87A40", 0.30, 0.78);
    const snowMat = m(THREE, "#EDF2F5", 0.90);
    const soilMat = m(THREE, isDesert ? "#B89A6C" : "#5B4B38", 0.96);
    const leafMat = m(THREE, isDesert ? "#6B8646" : "#4E7838", 0.88);
    const blossomMat = m(THREE, "#EBBAC4", 0.82);
    const fruitMat = m(THREE, "#C84A32", 0.80);
    const glowMat = m(THREE, "#FFAA42", 0.25, 0.0, 0xff6e18, 2.0);
    const k = spec.kind;

    if (k === "woodcutters-hut") {
        const w = 1.05, d = 0.72 * Z_DEPTH_SCALE, h = 0.74;
        box(THREE, body, w, h, d, woodMat, -0.34, baseY + h * 0.5, -0.26 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, snow: isSnow, seed: 3811 }).group.position.set(-0.34, baseY + h, -0.26 * Z_DEPTH_SCALE);
        addDoor(THREE, body, parts, { x: -0.34, y: baseY + 0.22, z: -0.26 * Z_DEPTH_SCALE + d * 0.5 + 0.01, width: 0.26, height: 0.40, kit, withLamp: true });
        addRearAndSideDetails(THREE, body, parts, { x: -0.34, y0: baseY, z: -0.26 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 1, backDoor: true });
        // Stacked log trunks & sawhorse + timber cart
        for (let i = 0; i < 3; i++) cyl(THREE, body, 0.08, 0.08, 0.82, 6, darkWood, 0.46, baseY + 0.08 + i * 0.12, -0.34 * Z_DEPTH_SCALE, 0, 0, Math.PI / 2);
        const saw = box(THREE, body, 0.46, 0.06, 0.04, ironMat, 0.36, baseY + 0.34, 0.24 * Z_DEPTH_SCALE);
        busyList.push({ type: "osc", obj: saw, amp: 0.10 });
        box(THREE, body, 0.52, 0.22, 0.36 * Z_DEPTH_SCALE, woodMat, -0.36, baseY + 0.16, 0.44 * Z_DEPTH_SCALE);
    } else if (k === "tree-nursery") {
        box(THREE, body, 0.62, 0.44, 0.52 * Z_DEPTH_SCALE, woodMat, -0.52, baseY + 0.22, -0.46 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: 0.66, depth: 0.56 * Z_DEPTH_SCALE, baseY: baseY + 0.44, kit, snow: isSnow, seed: 3817 }).group.position.set(-0.52, baseY + 0.44, -0.46 * Z_DEPTH_SCALE);
        addRearAndSideDetails(THREE, body, parts, { x: -0.52, y0: baseY, z: -0.46 * Z_DEPTH_SCALE, w: 0.62, d: 0.52 * Z_DEPTH_SCALE, h: 0.44, kit, sideWindows: 1, backDoor: false });
        for (let r = 0; r < 3; r++) {
            const rz = (-0.28 + r * 0.38) * Z_DEPTH_SCALE;
            box(THREE, body, 1.48, 0.06, 0.18 * Z_DEPTH_SCALE, soilMat, 0.10, baseY + 0.03, rz);
            for (let c = 0; c < 4; c++) {
                const sx = -0.44 + c * 0.36;
                cyl(THREE, body, 0.025, 0.03, 0.24, 5, darkWood, sx, baseY + 0.16, rz);
                blob(THREE, body, 0.11, 0.13, 0.11, isSnow ? snowMat : leafMat, sx, baseY + 0.30, rz);
            }
        }
    } else if (k === "orchard") {
        for (const tx of [-0.95, 0, 0.95]) {
            for (const tz of [-0.46, 0.46]) {
                cyl(THREE, body, 0.055, 0.08, 0.62, 6, darkWood, tx, baseY + 0.31, tz * Z_DEPTH_SCALE);
                if (isDesert) {
                    for (let f = 0; f < 5; f++) {
                        const a = (f / 5) * Math.PI * 2;
                        box(THREE, body, 0.46, 0.04, 0.12, leafMat, tx + Math.cos(a) * 0.20, baseY + 0.66, tz * Z_DEPTH_SCALE + Math.sin(a) * 0.20, 0, -a, -0.32);
                    }
                } else if (isSnow) {
                    blob(THREE, body, 0.24, 0.12, 0.24, snowMat, tx, baseY + 0.66, tz * Z_DEPTH_SCALE);
                } else {
                    blob(THREE, body, 0.30, 0.26, 0.30, (tx + tz) > 0 ? leafMat : blossomMat, tx, baseY + 0.72, tz * Z_DEPTH_SCALE);
                    blob(THREE, body, 0.06, 0.06, 0.06, fruitMat, tx + 0.16, baseY + 0.68, tz * Z_DEPTH_SCALE + 0.16);
                }
            }
        }
        const basketGrp = new THREE.Group();
        box(THREE, basketGrp, 0.22, 0.14, 0.18 * Z_DEPTH_SCALE, woodMat, -0.45, baseY + 0.07, 0);
        blob(THREE, basketGrp, 0.08, 0.07, 0.08, fruitMat, -0.45, baseY + 0.16, 0);
        body.add(basketGrp);
        glowGroups.push(basketGrp);
    } else if (k === "town-garden") {
        for (let r = -1; r <= 1; r++) {
            box(THREE, body, 0.78, 0.07, 0.16 * Z_DEPTH_SCALE, soilMat, -0.04, baseY + 0.035, r * 0.24 * Z_DEPTH_SCALE);
            for (let c = -1; c <= 1; c++) blob(THREE, body, 0.08, 0.06, 0.08, isSnow ? snowMat : leafMat, -0.04 + c * 0.22, baseY + 0.10, r * 0.24 * Z_DEPTH_SCALE);
        }
        cyl(THREE, body, 0.11, 0.11, 0.28, 8, darkWood, 0.32, baseY + 0.14, -0.26 * Z_DEPTH_SCALE);
    } else if (k === "town-pit") {
        // Quarry face, wooden ladders, wheelbarrow, rope hoist turning in `lit`
        box(THREE, body, 1.72, 0.56, 0.56 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.28, -0.46 * Z_DEPTH_SCALE);
        box(THREE, body, 1.72, 0.28, 0.42 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.14, -0.06 * Z_DEPTH_SCALE);
        box(THREE, body, 0.08, 0.66, 0.06, darkWood, -0.52, baseY + 0.33, -0.14 * Z_DEPTH_SCALE, 0.32, 0, 0);
        const hoist = new THREE.Group();
        hoist.position.set(0.46, baseY + 0.72, -0.18 * Z_DEPTH_SCALE);
        cyl(THREE, hoist, 0.18, 0.18, 0.06, 10, ironMat, 0, 0, 0, 0, 0, Math.PI / 2);
        box(THREE, hoist, 0.08, 0.34, 0.04, darkWood, 0, 0, 0);
        body.add(hoist);
        box(THREE, body, 0.08, 0.78, 0.08, darkWood, 0.46, baseY + 0.39, -0.26 * Z_DEPTH_SCALE);
        busyList.push({ type: "spinX", obj: hoist });
        box(THREE, body, 0.34, 0.18, 0.26 * Z_DEPTH_SCALE, ironMat, -0.18, baseY + 0.12, 0.44 * Z_DEPTH_SCALE);
        if (isSnow) box(THREE, body, 1.66, 0.06, 0.48 * Z_DEPTH_SCALE, snowMat, 0, baseY + 0.59, -0.46 * Z_DEPTH_SCALE);
    } else if (k === "lime-kiln") {
        cyl(THREE, body, 0.28, 0.38, 1.08, 10, stoneMat, 0, baseY + 0.54, 0);
        const gGrp = new THREE.Group();
        cyl(THREE, gGrp, 0.18, 0.18, 0.12, 8, glowMat, 0, baseY + 1.12, 0);
        box(THREE, gGrp, 0.22, 0.24, 0.08, glowMat, 0, baseY + 0.22, 0.34);
        body.add(gGrp);
        glowGroups.push(gGrp);
        if (isSnow) cyl(THREE, body, 0.30, 0.32, 0.08, 10, snowMat, 0, baseY + 1.04, 0);
    } else if (k === "brickworks") {
        // Hoffmann ring kiln + tall smoking chimney + drying sheds
        const w = 1.64, d = 1.04 * Z_DEPTH_SCALE, h = 0.76;
        box(THREE, body, w, h, d, wallMat, -0.42, baseY + h * 0.5, -0.34 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: w + 0.10, depth: d + 0.10, baseY: baseY + h, kit, snow: isSnow, seed: 3829 }).group.position.set(-0.42, baseY + h, -0.34 * Z_DEPTH_SCALE);
        cyl(THREE, body, 0.14, 0.24, 2.25, 10, wallMat, 0.82, baseY + 1.12, -0.68 * Z_DEPTH_SCALE);
        addChimney(THREE, body, parts, { x: 0.82, y: baseY + 2.15, z: -0.68 * Z_DEPTH_SCALE, height: 0.18, kit });
        // Long open-sided brick drying shed
        box(THREE, body, 2.34, 0.08, 0.62 * Z_DEPTH_SCALE, isSnow ? snowMat : darkWood, 0, baseY + 0.58, 0.74 * Z_DEPTH_SCALE);
        for (const sx of [-1.05, 0, 1.05]) box(THREE, body, 0.08, 0.56, 0.08, darkWood, sx, baseY + 0.28, 0.94 * Z_DEPTH_SCALE);
        addRearAndSideDetails(THREE, body, parts, { x: -0.42, y0: baseY, z: -0.34 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 2, backDoor: true });
    } else if (k === "slaughterhouse") {
        // Clean municipal abattoir with closed doors & empty livestock pens (nothing cruel)
        const w = 1.38, d = 0.84 * Z_DEPTH_SCALE, h = 0.88;
        box(THREE, body, w, h, d, wallMat, 0, baseY + h * 0.5, -0.30 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, snow: isSnow, seed: 3833 }).group.position.set(0, baseY + h, -0.30 * Z_DEPTH_SCALE);
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: -0.30 * Z_DEPTH_SCALE + d * 0.5 + 0.01, width: 0.36, height: 0.44, kit, withLamp: true, doubleDoor: true });
        addSign(THREE, body, { x: 0, y: baseY + h - 0.12, z: -0.30 * Z_DEPTH_SCALE + d * 0.5 + 0.02, width: 0.96, height: 0.14, text: "ABATTOIR", kit });
        // Fenced holding pens out front
        for (const sx of [-0.62, 0, 0.62]) box(THREE, body, 0.05, 0.34, 0.48 * Z_DEPTH_SCALE, darkWood, sx, baseY + 0.17, 0.54 * Z_DEPTH_SCALE);
        box(THREE, body, 1.30, 0.05, 0.05, darkWood, 0, baseY + 0.30, 0.78 * Z_DEPTH_SCALE);
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -0.30 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 1, backDoor: true });
    } else if (k === "smokehouse") {
        const w = 0.70, d = 0.64 * Z_DEPTH_SCALE, h = 0.78;
        box(THREE, body, w, h, d, wallMat, 0, baseY + h * 0.5, 0);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, snow: isSnow, seed: 3841 });
        addChimney(THREE, body, parts, { x: 0, y: baseY + h + 0.26, z: 0, height: 0.32, kit });
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.20, z: d * 0.5 + 0.01, width: 0.24, height: 0.36, kit, withLamp: false });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1, backDoor: true });
    } else if (k === "brewery") {
        const w = 2.18, d = 1.06 * Z_DEPTH_SCALE, h = 1.18;
        box(THREE, body, w, h, d, wallMat, -0.18, baseY + h * 0.5, -0.18 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: w + 0.10, depth: d + 0.10, baseY: baseY + h, kit, snow: isSnow, seed: 3847 }).group.position.set(-0.18, baseY + h, -0.18 * Z_DEPTH_SCALE);
        const frontZ = -0.18 * Z_DEPTH_SCALE + d * 0.5 + 0.01;
        addSign(THREE, body, {
            x: -0.18, y: baseY + h - 0.14, z: frontZ + 0.02, width: 1.48, height: 0.18,
            text: isDesert ? "LEMONADE WORKS" : "TOWN BREWERY", kit
        });
        for (const wx of [-0.72, 0.34]) {
            addWindow(THREE, body, parts, { x: wx, y: baseY + 0.62, z: frontZ, width: 0.42, height: 0.46, kit, withShutters: false });
            if (!isDesert) cyl(THREE, body, 0.12, 0.14, 0.28, 10, copperMat, wx, baseY + 0.56, frontZ - 0.04);
        }
        // Yard barrels or glass carboys/crates
        for (let i = 0; i < 4; i++) {
            const bx = 1.08, bz = (-0.42 + i * 0.26) * Z_DEPTH_SCALE;
            if (isDesert) box(THREE, body, 0.26, 0.22, 0.22 * Z_DEPTH_SCALE, m(THREE, "#7BB8CE", 0.35), bx, baseY + 0.11, bz);
            else cyl(THREE, body, 0.11, 0.11, 0.28, 8, darkWood, bx, baseY + 0.14, bz);
        }
        addRearAndSideDetails(THREE, body, parts, { x: -0.18, y0: baseY, z: -0.18 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 2, backDoor: true });
    }

    const overlays = createDamageOverlays(THREE, spec.width * 0.52, spec.height * 0.52 * Z_DEPTH_SCALE, 0.9);
    overlays.scorch.position.set(0, baseY, 0);
    overlays.cracks.position.set(0, baseY, 0);
    body.add(overlays.scorch, overlays.cracks);
    parts.scorch = overlays.scorch;
    parts.cracks = overlays.cracks;

    const rubble = createCivilianRubble(THREE, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 23 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        const isLit = state === "lit";
        for (const g of glowGroups) g.visible = isLit;
        for (const b of busyList) {
            if (!isLit) continue;
            if (b.type === "osc") b.obj.position.x = 0.36 + Math.sin(phase) * b.amp;
            if (b.type === "spinX") b.obj.rotation.x = phase;
        }
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
