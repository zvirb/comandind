/**
 * CV40 — Shared Three.js HD PBR builders for 27 1950s mine, foundry and
 * railway buildings of a town (`civilian-town-mining-catalog.mjs`).
 *
 * Strictly 1947–1956 realistic architecture (rivets, cast steel, timber, brick,
 * stone, corrugated iron, canvas), zero team colour (`team: false`), invented
 * generic names on signs only. All four sides modelled via
 * `addRearAndSideDetails`. Sheave wheels turn and molten/boiler glow pulses
 * ONLY in `lit` (4 frames); completely still and cold in `dark`.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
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
import { TOWN_MINING_BY_ID } from "/hd/civilian-town-mining-catalog.mjs";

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

/** Add a pair of narrow-gauge or standard steel rails with wooden sleepers. */
function addTrack(THREE, parent, ironMat, sleeperMat, { x = 0, y = 0.12, z = 0, len = 1.6, gauge = 0.24, alongX = true, sleepers = 6 }) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    if (!alongX) grp.rotation.y = Math.PI / 2;
    for (const s of [-1, 1]) {
        box(THREE, grp, len, 0.045, 0.04, ironMat, 0, 0.03, s * gauge * 0.5);
    }
    const span = len * 0.9;
    for (let i = 0; i < sleepers; i++) {
        const sx = sleepers === 1 ? 0 : -span * 0.5 + (span * i) / (sleepers - 1);
        box(THREE, grp, 0.08, 0.03, gauge + 0.16, sleeperMat, sx, 0.005, 0);
    }
    parent.add(grp);
    return grp;
}

/** Add a riveted/spoked sheave wheel rotating around X or Z axis. */
function createSheaveWheel(THREE, radius, rimMat, spokeMat, axis = "z") {
    const wheel = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.11, 8, 18), rimMat);
    if (axis === "x") rim.rotation.y = Math.PI / 2;
    wheel.add(rim);
    cyl(THREE, wheel, radius * 0.19, radius * 0.19, radius * 0.22, 10, rimMat, 0, 0, 0, axis === "z" ? Math.PI / 2 : 0, 0, axis === "x" ? Math.PI / 2 : 0);
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        if (axis === "z") {
            box(THREE, wheel, radius * 1.9, radius * 0.08, radius * 0.06, spokeMat, 0, 0, 0, 0, 0, a);
        } else {
            box(THREE, wheel, radius * 0.06, radius * 1.9, radius * 0.08, spokeMat, 0, 0, 0, a, 0, 0);
        }
    }
    return wheel;
}

/** Add a compact narrow-gauge steel ore tub sitting on rails. */
function addOreTub(THREE, parent, ironMat, oreMat, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    box(THREE, g, 0.34, 0.18, 0.22, ironMat, 0, 0.15, 0);
    box(THREE, g, 0.36, 0.03, 0.24, ironMat, 0, 0.24, 0);
    blob(THREE, g, 0.14, 0.07, 0.09, oreMat, 0, 0.26, 0);
    for (const wx of [-0.11, 0.11]) {
        for (const wz of [-0.11, 0.11]) {
            cyl(THREE, g, 0.055, 0.055, 0.04, 8, ironMat, wx, 0.055, wz, Math.PI / 2, 0, 0);
        }
    }
    parent.add(g);
    return g;
}

/** Add a braced A-frame leg beam between two 3D points. */
function addStrut(THREE, parent, p1, p2, thick, mat) {
    const a = new THREE.Vector3(...p1);
    const b = new THREE.Vector3(...p2);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(thick, len, thick), mat);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
    return mesh;
}

/** Add a small roof smoke puff that animates during `lit`. */
function addSmokePuff(THREE, parent, parts, x, y, z, radius, mat) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), mat);
    puff.position.set(x, y, z);
    puff.userData.baseY = y;
    parent.add(puff);
    parts.smokePuffs.push(puff);
    return puff;
}

export function buildTownMiningBuilding(THREE, materials, { id }) {
    const spec = TOWN_MINING_BY_ID[id];
    if (!spec) throw new Error(`Unknown CV40 building: ${id}`);
    const isDesert = spec.climate === "desert";
    const isSnow = spec.climate === "winter";
    const kit = isDesert ? CIVILIAN_KITS["coastal-stone"] : CIVILIAN_KITS["european-brick"];

    const root = new THREE.Group();
    const parts = makeParts();
    root.add(createCivilianGroundPlate(THREE, materials, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 13 }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;
    const baseY = 0.10;
    const spinWheels = [];
    const litOnlyGroups = [];
    const pulseGlowMats = [];

    const wallMat = createWallMaterial(
        THREE,
        isDesert ? "stone" : "brick",
        isDesert ? "#CEB996" : isSnow ? "#7E4E40" : "#8B4D3E",
        { seed: 4001, repeatX: 2, repeatY: 1 }
    );
    const stoneMat = m(THREE, isDesert ? "#BDA880" : "#7E7C74", 0.94);
    const earthMat = m(THREE, isDesert ? "#B89A6D" : isSnow ? "#8C8A84" : "#625341", 0.96);
    const coalMat = m(THREE, "#2B2C2E", 0.92, 0.08);
    const oreMat = m(THREE, isDesert ? "#8F6544" : "#5B4A3E", 0.90, 0.12);
    const timberMat = m(THREE, isDesert ? "#93764D" : "#735032", 0.90);
    const darkWood = m(THREE, "#483321", 0.92);
    const steelMat = m(THREE, "#4C545C", 0.46, 0.72);
    const darkIron = m(THREE, "#33393F", 0.48, 0.68);
    const rustIron = m(THREE, "#5F4334", 0.72, 0.42);
    const brassMat = m(THREE, "#B8934A", 0.34, 0.76);
    const ingotMat = m(THREE, "#C2C6CA", 0.36, 0.80);
    const copperIngot = m(THREE, "#C8763C", 0.32, 0.78);
    const snowMat = m(THREE, "#EDF2F6", 0.88);
    const smokeMat = m(THREE, "#AEB4BA", 0.96);
    const clothBlue = m(THREE, "#3F5D78", 0.90);
    const clothTan = m(THREE, "#9A8460", 0.90);
    const clothGrey = m(THREE, "#6E7378", 0.90);
    const roofMetal = m(THREE, isSnow ? "#DDE4EA" : isDesert ? "#9A886D" : "#5A5F62", 0.66, 0.40);
    const tarMat = m(THREE, "#1F2124", 0.55, 0.20);
    const gravelMat = m(THREE, isDesert ? "#C2B295" : "#96948E", 0.96);
    const moltenMat = m(THREE, "#FF6E14", 0.28, 0.0, 0xe84c04, 1.8);
    const coldMat = m(THREE, "#221E1C", 0.92, 0.04, 0x000000, 0.0);
    const k = spec.kind;

    if (k === "town-mine") {
        // Timber headframe over pit rim, turning sheave wheel, winch house, ore tubs on narrow rails
        const pitX = -0.35, pitZ = -0.18 * Z_DEPTH_SCALE;
        // Raised pit collar & dark shaft
        box(THREE, body, 0.92, 0.16, 0.68 * Z_DEPTH_SCALE, stoneMat, pitX, baseY + 0.08, pitZ);
        box(THREE, body, 0.58, 0.18, 0.42 * Z_DEPTH_SCALE, coalMat, pitX, baseY + 0.09, pitZ);
        // 4 main timber headframe legs + rear angled backstay
        const topY = baseY + 1.98;
        const corners = [[-0.36, -0.26], [0.36, -0.26], [-0.36, 0.26], [0.36, 0.26]];
        for (const [cx, cz] of corners) {
            addStrut(THREE, body, [pitX + cx, baseY + 0.14, pitZ + cz * Z_DEPTH_SCALE], [pitX + cx * 0.44, topY, pitZ + cz * 0.42 * Z_DEPTH_SCALE], 0.085, timberMat);
        }
        // Horizontal cross bracing
        for (const hy of [0.75, 1.35, 1.92]) {
            const t = (hy - 0.14) / 1.84;
            const s = 1 - t * 0.56;
            box(THREE, body, 0.72 * s, 0.06, 0.06, darkWood, pitX, baseY + hy, pitZ + 0.26 * s * Z_DEPTH_SCALE);
            box(THREE, body, 0.72 * s, 0.06, 0.06, darkWood, pitX, baseY + hy, pitZ - 0.26 * s * Z_DEPTH_SCALE);
            box(THREE, body, 0.06, 0.06, 0.52 * s * Z_DEPTH_SCALE, darkWood, pitX - 0.36 * s, baseY + hy, pitZ);
            box(THREE, body, 0.06, 0.06, 0.52 * s * Z_DEPTH_SCALE, darkWood, pitX + 0.36 * s, baseY + hy, pitZ);
        }
        // Backstays running to winch house
        const winchX = 0.68, winchZ = -0.28 * Z_DEPTH_SCALE;
        addStrut(THREE, body, [pitX + 0.16, topY - 0.06, pitZ - 0.10], [winchX - 0.28, baseY + 0.24, winchZ - 0.12], 0.08, timberMat);
        addStrut(THREE, body, [pitX + 0.16, topY - 0.06, pitZ + 0.10], [winchX - 0.28, baseY + 0.24, winchZ + 0.12], 0.08, timberMat);
        // Crown timber cap & turning sheave wheel (lit only)
        box(THREE, body, 0.50, 0.09, 0.36 * Z_DEPTH_SCALE, darkWood, pitX, topY + 0.04, pitZ);
        if (isSnow) box(THREE, body, 0.52, 0.05, 0.38 * Z_DEPTH_SCALE, snowMat, pitX, topY + 0.10, pitZ);
        const sheave = createSheaveWheel(THREE, 0.34, darkIron, rustIron, "z");
        sheave.position.set(pitX, topY + 0.16, pitZ);
        body.add(sheave);
        spinWheels.push({ obj: sheave, axis: "z", dir: 1 });
        // Hoist cables running to winch house
        addStrut(THREE, body, [pitX + 0.08, topY + 0.44, pitZ], [winchX - 0.18, baseY + 0.52, winchZ], 0.025, steelMat);
        // Winch house (all 4 sides modelled)
        const ww = 0.92, wd = 0.72 * Z_DEPTH_SCALE, wh = 0.74;
        box(THREE, body, ww, wh, wd, wallMat, winchX, baseY + wh * 0.5, winchZ);
        addRoof(THREE, body, { width: ww + 0.08, depth: wd + 0.08, baseY: baseY + wh, kit, snow: isSnow, seed: 4007 }).group.position.set(winchX, baseY + wh, winchZ);
        addDoor(THREE, body, parts, { x: winchX, y: baseY + 0.22, z: winchZ + wd * 0.5 + 0.01, width: 0.26, height: 0.40, kit, withLamp: true });
        addSign(THREE, body, { x: winchX, y: baseY + wh - 0.11, z: winchZ + wd * 0.5 + 0.02, width: 0.68, height: 0.13, text: "SHAFT NO. 1", kit });
        addRearAndSideDetails(THREE, body, parts, { x: winchX, y0: baseY, z: winchZ, w: ww, d: wd, h: wh, kit, sideWindows: 1, backDoor: true });
        // Narrow rails + ore tubs in front yard
        addTrack(THREE, body, steelMat, darkWood, { x: -0.05, y: baseY + 0.01, z: 0.68 * Z_DEPTH_SCALE, len: 2.15, gauge: 0.22, sleepers: 8 });
        addOreTub(THREE, body, rustIron, coalMat, -0.62, baseY + 0.04, 0.68 * Z_DEPTH_SCALE);
        addOreTub(THREE, body, rustIron, oreMat, 0.24, baseY + 0.04, 0.68 * Z_DEPTH_SCALE);
        // Small spoil mound
        blob(THREE, body, 0.42, 0.22, 0.30, isSnow ? snowMat : coalMat, -0.78, baseY + 0.12, -0.72 * Z_DEPTH_SCALE);
    } else if (k === "winding-tower") {
        // Steel A-frame winding tower, twin turning wheels, brick engine house, spoil heap
        const tx = -0.32, tz = -0.22 * Z_DEPTH_SCALE;
        box(THREE, body, 1.04, 0.18, 0.74 * Z_DEPTH_SCALE, stoneMat, tx, baseY + 0.09, tz);
        const topY = baseY + 2.28;
        // Twin steel A-frames
        for (const ox of [-0.36, 0.36]) {
            addStrut(THREE, body, [tx + ox, baseY + 0.16, tz + 0.28 * Z_DEPTH_SCALE], [tx + ox * 0.45, topY, tz], 0.085, steelMat);
            addStrut(THREE, body, [tx + ox, baseY + 0.16, tz - 0.28 * Z_DEPTH_SCALE], [tx + ox * 0.45, topY, tz], 0.085, steelMat);
            addStrut(THREE, body, [tx + ox * 0.45, topY - 0.04, tz], [tx + 0.86, baseY + 0.28, tz], 0.08, steelMat);
        }
        // Horizontal girder rings
        for (const hy of [0.78, 1.48, 2.20]) {
            box(THREE, body, 0.72, 0.065, 0.065, darkIron, tx, baseY + hy, tz + 0.08 * (1 - hy / 3));
            box(THREE, body, 0.72, 0.065, 0.065, darkIron, tx, baseY + hy, tz - 0.08 * (1 - hy / 3));
        }
        // Crown deck + twin turning sheave wheels (lit only)
        box(THREE, body, 0.62, 0.08, 0.34 * Z_DEPTH_SCALE, darkIron, tx, topY + 0.02, tz);
        for (const wz of [-0.14, 0.14]) {
            const wh = createSheaveWheel(THREE, 0.36, steelMat, darkIron, "z");
            wh.position.set(tx, topY + 0.16, tz + wz);
            body.add(wh);
            spinWheels.push({ obj: wh, axis: "z", dir: wz < 0 ? 1 : -1 });
        }
        // Engine house
        const ex = 0.68, ez = -0.18 * Z_DEPTH_SCALE, ew = 0.94, ed = 0.82 * Z_DEPTH_SCALE, eh = 0.94;
        box(THREE, body, ew, eh, ed, wallMat, ex, baseY + eh * 0.5, ez);
        addRoof(THREE, body, { width: ew + 0.08, depth: ed + 0.08, baseY: baseY + eh, kit, snow: isSnow, seed: 4013 }).group.position.set(ex, baseY + eh, ez);
        addChimney(THREE, body, parts, { x: ex + 0.28, y: baseY + eh + 0.16, z: ez - 0.18, height: 0.70, kit });
        addSmokePuff(THREE, body, parts, ex + 0.28, baseY + eh + 0.92, ez - 0.18, 0.13, smokeMat);
        addSmokePuff(THREE, body, parts, ex + 0.42, baseY + eh + 1.12, ez - 0.18, 0.17, smokeMat);
        addDoor(THREE, body, parts, { x: ex, y: baseY + 0.26, z: ez + ed * 0.5 + 0.01, width: 0.30, height: 0.46, kit, withLamp: true, doubleDoor: true });
        addWindow(THREE, body, parts, { x: ex - 0.22, y: baseY + 0.66, z: ez + ed * 0.5 + 0.01, width: 0.26, height: 0.26, kit, withShutters: false });
        addWindow(THREE, body, parts, { x: ex + 0.22, y: baseY + 0.66, z: ez + ed * 0.5 + 0.01, width: 0.26, height: 0.26, kit, withShutters: false });
        addSign(THREE, body, { x: ex, y: baseY + eh - 0.10, z: ez + ed * 0.5 + 0.02, width: 0.76, height: 0.12, text: "DEEP PIT WORKS", kit });
        addRearAndSideDetails(THREE, body, parts, { x: ex, y0: baseY, z: ez, w: ew, d: ed, h: eh, kit, sideWindows: 2, backDoor: true });
        // Spoil heap + rails + ore tub
        blob(THREE, body, 0.56, 0.34, 0.42, isSnow ? snowMat : coalMat, -0.70, baseY + 0.18, -0.72 * Z_DEPTH_SCALE);
        blob(THREE, body, 0.36, 0.22, 0.28, coalMat, -0.34, baseY + 0.12, -0.80 * Z_DEPTH_SCALE);
        addTrack(THREE, body, steelMat, darkWood, { x: 0, y: baseY + 0.01, z: 0.74 * Z_DEPTH_SCALE, len: 2.20, gauge: 0.22, sleepers: 8 });
        addOreTub(THREE, body, steelMat, coalMat, -0.30, baseY + 0.04, 0.74 * Z_DEPTH_SCALE);
    } else if (k === "coal-drift") {
        // Hillside bank with timbered drift portal mouth and narrow rails
        blob(THREE, body, 0.88, 0.56, 0.54 * Z_DEPTH_SCALE, earthMat, 0, baseY + 0.30, -0.38 * Z_DEPTH_SCALE);
        blob(THREE, body, 0.62, 0.40, 0.44 * Z_DEPTH_SCALE, isSnow ? snowMat : earthMat, -0.44, baseY + 0.24, -0.34 * Z_DEPTH_SCALE);
        blob(THREE, body, 0.58, 0.38, 0.40 * Z_DEPTH_SCALE, isSnow ? snowMat : earthMat, 0.46, baseY + 0.22, -0.36 * Z_DEPTH_SCALE);
        if (isSnow) box(THREE, body, 1.38, 0.08, 0.48 * Z_DEPTH_SCALE, snowMat, 0, baseY + 0.72, -0.42 * Z_DEPTH_SCALE);
        // Stone retaining wing walls & timber portal frame
        const pz = -0.02 * Z_DEPTH_SCALE;
        box(THREE, body, 0.88, 0.62, 0.20, stoneMat, 0, baseY + 0.31, pz - 0.08);
        box(THREE, body, 0.46, 0.48, 0.32, coalMat, 0, baseY + 0.24, pz - 0.04);
        // Heavy timber portal posts & lintel
        box(THREE, body, 0.10, 0.56, 0.10, timberMat, -0.26, baseY + 0.28, pz + 0.12);
        box(THREE, body, 0.10, 0.56, 0.10, timberMat, 0.26, baseY + 0.28, pz + 0.12);
        box(THREE, body, 0.68, 0.10, 0.12, timberMat, 0, baseY + 0.58, pz + 0.12);
        addSign(THREE, body, { x: 0, y: baseY + 0.70, z: pz + 0.16, width: 0.62, height: 0.12, text: "DRIFT NO. 2", kit });
        addLamp(THREE, body, parts, { x: 0.32, y: baseY + 0.50, z: pz + 0.18, color: "#FFCA7A" });
        // Rear rock backing & timber prop stack
        box(THREE, body, 0.14, 0.44, 0.12, darkWood, -0.58, baseY + 0.22, 0.16 * Z_DEPTH_SCALE, 0, 0, 0.12);
        for (let i = 0; i < 3; i++) cyl(THREE, body, 0.045, 0.045, 0.52, 6, timberMat, 0.58, baseY + 0.05 + i * 0.075, 0.22 * Z_DEPTH_SCALE, 0, 0.25, Math.PI / 2);
        // Narrow rails coming out of drift + coal tub
        addTrack(THREE, body, steelMat, darkWood, { x: 0, y: baseY + 0.01, z: 0.34 * Z_DEPTH_SCALE, len: 0.92, gauge: 0.22, alongX: false, sleepers: 5 });
        addOreTub(THREE, body, rustIron, coalMat, 0, baseY + 0.04, 0.42 * Z_DEPTH_SCALE);
    } else if (k === "ore-bunker") {
        // Elevated riveted steel & timber hopper bunker on braced legs with clear drive-through bay
        const bw = 1.18, bd = 0.76 * Z_DEPTH_SCALE;
        const legH = 0.78;
        // Clear drive-through concrete pad + narrow track underneath
        addTrack(THREE, body, steelMat, darkWood, { x: 0, y: baseY + 0.01, z: 0, len: 1.72, gauge: 0.24, alongX: true, sleepers: 7 });
        // 4 sturdy braced corner legs straddling the track
        for (const lx of [-0.52, 0.52]) {
            for (const lz of [-0.36 * Z_DEPTH_SCALE, 0.36 * Z_DEPTH_SCALE]) {
                box(THREE, body, 0.11, legH, 0.11, steelMat, lx, baseY + legH * 0.5, lz);
                box(THREE, body, 0.18, 0.10, 0.18, stoneMat, lx, baseY + 0.05, lz);
            }
            addStrut(THREE, body, [lx, baseY + 0.14, -0.36 * Z_DEPTH_SCALE], [lx, baseY + legH - 0.06, 0], 0.05, darkIron);
            addStrut(THREE, body, [lx, baseY + 0.14, 0.36 * Z_DEPTH_SCALE], [lx, baseY + legH - 0.06, 0], 0.05, darkIron);
        }
        // Tapered hopper chute underneath
        const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.14, 0.34, 4), darkIron);
        chute.rotation.y = Math.PI / 4;
        chute.position.set(0, baseY + legH - 0.08, 0);
        body.add(chute);
        // Main upper hopper bin
        const binY = baseY + legH + 0.34;
        box(THREE, body, bw, 0.62, bd, rustIron, 0, binY, 0);
        // Vertical steel stiffening ribs around all 4 sides
        for (const rx of [-0.52, -0.18, 0.18, 0.52]) {
            box(THREE, body, 0.05, 0.64, 0.04, steelMat, rx, binY, bd * 0.5 + 0.02);
            box(THREE, body, 0.05, 0.64, 0.04, steelMat, rx, binY, -bd * 0.5 - 0.02);
        }
        for (const rz of [-0.24 * Z_DEPTH_SCALE, 0.24 * Z_DEPTH_SCALE]) {
            box(THREE, body, 0.04, 0.64, 0.05, steelMat, -bw * 0.5 - 0.02, binY, rz);
            box(THREE, body, 0.04, 0.64, 0.05, steelMat, bw * 0.5 + 0.02, binY, rz);
        }
        // Open ore pile on top of bunker + corrugated canopy/walkway
        blob(THREE, body, 0.44, 0.16, 0.26 * Z_DEPTH_SCALE, isSnow ? snowMat : oreMat, 0, binY + 0.36, 0);
        box(THREE, body, bw + 0.14, 0.06, bd + 0.14, roofMetal, 0, binY + 0.52, 0);
        for (const px of [-0.54, 0.54]) {
            for (const pz of [-0.34 * Z_DEPTH_SCALE, 0.34 * Z_DEPTH_SCALE]) {
                box(THREE, body, 0.045, 0.22, 0.045, darkIron, px, binY + 0.41, pz);
            }
        }
        // External steel access ladder on side
        box(THREE, body, 0.04, 1.38, 0.04, darkIron, bw * 0.5 + 0.08, baseY + 0.69, 0.10);
        box(THREE, body, 0.04, 1.38, 0.04, darkIron, bw * 0.5 + 0.08, baseY + 0.69, -0.10);
        addSign(THREE, body, { x: 0, y: binY + 0.10, z: bd * 0.5 + 0.05, width: 0.72, height: 0.14, text: "ORE BUNKER", kit });
        addLamp(THREE, body, parts, { x: 0.46, y: baseY + legH - 0.04, z: bd * 0.5 + 0.03, color: "#FFCA7A" });
    } else if (k === "miners-washhouse") {
        // Long brick washhouse with pitched roof, ridge vents, hanging work clothes rack
        const w = 1.56, d = 0.86 * Z_DEPTH_SCALE, h = 0.82;
        const cz = -0.16 * Z_DEPTH_SCALE;
        box(THREE, body, w, h, d, wallMat, 0, baseY + h * 0.5, cz);
        addRoof(THREE, body, { width: w + 0.10, depth: d + 0.10, baseY: baseY + h, kit, snow: isSnow, seed: 4019 }).group.position.set(0, baseY + h, cz);
        // Three galvanized ridge vents along the roof spine
        for (const vx of [-0.46, 0, 0.46]) {
            box(THREE, body, 0.18, 0.18, 0.16, steelMat, vx, baseY + h + 0.36, cz);
            cyl(THREE, body, 0.13, 0.13, 0.05, 8, darkIron, vx, baseY + h + 0.47, cz);
        }
        addChimney(THREE, body, parts, { x: -0.60, y: baseY + h + 0.24, z: cz - 0.18, height: 0.42, kit });
        addSmokePuff(THREE, body, parts, -0.60, baseY + h + 0.74, cz - 0.18, 0.10, smokeMat);
        const fz = cz + d * 0.5 + 0.01;
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz, width: 0.28, height: 0.40, kit, withLamp: true, doubleDoor: true });
        for (const wx of [-0.46, 0.46]) {
            addWindow(THREE, body, parts, { x: wx, y: baseY + 0.52, z: fz, width: 0.28, height: 0.22, kit, withShutters: false });
        }
        addSign(THREE, body, { x: 0, y: baseY + h - 0.11, z: fz + 0.02, width: 0.90, height: 0.13, text: "PIT WASHHOUSE", kit });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2, backDoor: true });
        // Covered veranda rail with hanging miners' jackets & helmets out front
        const rackZ = 0.56 * Z_DEPTH_SCALE;
        box(THREE, body, 0.05, 0.42, 0.05, darkIron, -0.58, baseY + 0.21, rackZ);
        box(THREE, body, 0.05, 0.42, 0.05, darkIron, 0.58, baseY + 0.21, rackZ);
        box(THREE, body, 1.22, 0.035, 0.035, darkIron, 0, baseY + 0.40, rackZ);
        const shirts = [clothBlue, clothTan, clothGrey, clothBlue, clothTan];
        for (let i = 0; i < shirts.length; i++) {
            const sx = -0.44 + i * 0.22;
            box(THREE, body, 0.13, 0.22, 0.04, shirts[i], sx, baseY + 0.27, rackZ);
            // Miner helmet cap on hook above
            cyl(THREE, body, 0.04, 0.05, 0.04, 8, brassMat, sx, baseY + 0.43, rackZ);
        }
    } else if (k === "foundry") {
        // Heavy brick foundry hall, tall riveted stack, molten orange glow in open doors (lit only), ingot stacks
        const w = 1.98, d = 1.18 * Z_DEPTH_SCALE, h = 1.08;
        const fx = -0.20, fz = -0.18 * Z_DEPTH_SCALE;
        box(THREE, body, w, h, d, wallMat, fx, baseY + h * 0.5, fz);
        // Monitor roof vent skylight
        addRoof(THREE, body, { width: w + 0.10, depth: d + 0.10, baseY: baseY + h, kit, snow: isSnow, seed: 4027 }).group.position.set(fx, baseY + h, fz);
        box(THREE, body, 1.28, 0.20, 0.34 * Z_DEPTH_SCALE, steelMat, fx, baseY + h + 0.44, fz);
        // Tall brick/riveted furnace stack
        const sx = 0.88, sz = -0.62 * Z_DEPTH_SCALE;
        cyl(THREE, body, 0.15, 0.27, 2.38, 12, wallMat, sx, baseY + 1.19, sz);
        cyl(THREE, body, 0.19, 0.18, 0.10, 12, darkIron, sx, baseY + 2.34, sz);
        cyl(THREE, body, 0.22, 0.22, 0.06, 12, darkIron, sx, baseY + 1.55, sz);
        addSmokePuff(THREE, body, parts, sx, baseY + 2.50, sz, 0.15, smokeMat);
        addSmokePuff(THREE, body, parts, sx + 0.18, baseY + 2.74, sz, 0.20, smokeMat);
        // Front arched casting doors — glowing molten orange in `lit`, cold dark in `dark`
        const frontZ = fz + d * 0.5 + 0.01;
        for (const dx of [-0.52, 0.14]) {
            box(THREE, body, 0.48, 0.58, 0.06, darkIron, fx + dx, baseY + 0.29, frontZ);
            // Dark cold backing
            box(THREE, body, 0.38, 0.50, 0.04, coldMat, fx + dx, baseY + 0.25, frontZ + 0.015);
            // Lit molten glow overlay
            const glowGrp = new THREE.Group();
            const gMesh = box(THREE, glowGrp, 0.36, 0.48, 0.03, moltenMat, fx + dx, baseY + 0.25, frontZ + 0.035);
            markNightGlow(gMesh, "#FF8A24");
            body.add(glowGrp);
            litOnlyGroups.push(glowGrp);
            // Furnace glow spill rectangle on apron
            const spillGrp = new THREE.Group();
            const spill = box(THREE, spillGrp, 0.40, 0.018, 0.22 * Z_DEPTH_SCALE, moltenMat, fx + dx, baseY + 0.014, frontZ + 0.14 * Z_DEPTH_SCALE);
            markNightGlow(spill, "#FF6A14");
            body.add(spillGrp);
            litOnlyGroups.push(spillGrp);
        }
        pulseGlowMats.push(moltenMat);
        addSign(THREE, body, { x: fx - 0.18, y: baseY + h - 0.13, z: frontZ + 0.03, width: 1.18, height: 0.16, text: "VALE FOUNDRY", kit });
        addRearAndSideDetails(THREE, body, parts, { x: fx, y0: baseY, z: fz, w, d, h, kit, sideWindows: 2, backDoor: true });
        // Yard stacks of cast steel & copper ingots
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
                box(THREE, body, 0.20, 0.08, 0.10, ingotMat, 0.88, baseY + 0.04 + r * 0.085, (0.18 + c * 0.16) * Z_DEPTH_SCALE);
            }
        }
        for (let r = 0; r < 2; r++) {
            box(THREE, body, 0.22, 0.08, 0.12, copperIngot, 0.88, baseY + 0.04 + r * 0.085, 0.68 * Z_DEPTH_SCALE);
            box(THREE, body, 0.22, 0.08, 0.12, copperIngot, 0.88, baseY + 0.04 + r * 0.085, 0.84 * Z_DEPTH_SCALE);
        }
    } else if (k === "wayside-halt") {
        // 2x1 short raised platform, timber waiting shelter, bench, lamp post, sign
        box(THREE, body, 1.72, 0.20, 0.68 * Z_DEPTH_SCALE, stoneMat, 0, baseY + 0.10, -0.02 * Z_DEPTH_SCALE);
        const py = baseY + 0.20;
        // Waiting shelter open to track side (front)
        const sw = 0.88, sd = 0.34 * Z_DEPTH_SCALE, sh = 0.56;
        box(THREE, body, sw, sh, 0.06, wallMat, -0.22, py + sh * 0.5, -0.22 * Z_DEPTH_SCALE);
        box(THREE, body, 0.06, sh, sd, wallMat, -0.22 - sw * 0.5 + 0.03, py + sh * 0.5, -0.05 * Z_DEPTH_SCALE);
        box(THREE, body, 0.06, sh, sd, wallMat, -0.22 + sw * 0.5 - 0.03, py + sh * 0.5, -0.05 * Z_DEPTH_SCALE);
        box(THREE, body, sw + 0.14, 0.06, sd + 0.20, isSnow ? snowMat : roofMetal, -0.22, py + sh + 0.03, -0.04 * Z_DEPTH_SCALE, 0.10, 0, 0);
        // Wooden bench inside shelter
        box(THREE, body, 0.64, 0.05, 0.14, timberMat, -0.22, py + 0.16, -0.10 * Z_DEPTH_SCALE);
        box(THREE, body, 0.04, 0.16, 0.10, darkIron, -0.48, py + 0.08, -0.10 * Z_DEPTH_SCALE);
        box(THREE, body, 0.04, 0.16, 0.10, darkIron, 0.04, py + 0.08, -0.10 * Z_DEPTH_SCALE);
        addSign(THREE, body, { x: -0.22, y: py + sh + 0.12, z: -0.02 * Z_DEPTH_SCALE + sd * 0.5, width: 0.68, height: 0.13, text: "WAYSIDE HALT", kit });
        addRearAndSideDetails(THREE, body, parts, { x: -0.22, y0: py, z: -0.10 * Z_DEPTH_SCALE, w: sw, d: sd, h: sh, kit, sideWindows: 1, backDoor: false });
        // Cast-iron lamp post (lit in `lit` only)
        cyl(THREE, body, 0.025, 0.04, 0.72, 8, darkIron, 0.58, py + 0.36, 0.02 * Z_DEPTH_SCALE);
        addLamp(THREE, body, parts, { x: 0.58, y: py + 0.74, z: 0.02 * Z_DEPTH_SCALE, color: "#FFD280" });
    } else if (k === "engine-shed") {
        // 3x3 brick locomotive shed with two smoke-hooded gates, twin steel rails, water crane, coal heap
        const w = 1.98, d = 1.32 * Z_DEPTH_SCALE, h = 1.06;
        const ez = -0.34 * Z_DEPTH_SCALE;
        box(THREE, body, w, h, d, wallMat, -0.16, baseY + h * 0.5, ez);
        addRoof(THREE, body, { width: w + 0.10, depth: d + 0.10, baseY: baseY + h, kit, snow: isSnow, seed: 4031 }).group.position.set(-0.16, baseY + h, ez);
        // Two smoke jacks / hoods on roof above bays
        for (const gx of [-0.62, 0.30]) {
            cyl(THREE, body, 0.11, 0.18, 0.44, 8, darkIron, gx, baseY + h + 0.46, ez + 0.18 * Z_DEPTH_SCALE);
            addSmokePuff(THREE, body, parts, gx, baseY + h + 0.76, ez + 0.18 * Z_DEPTH_SCALE, 0.10, smokeMat);
        }
        const fz = ez + d * 0.5 + 0.01;
        // Twin tall locomotive doors + steel rails emerging across apron
        for (const gx of [-0.62, 0.30]) {
            box(THREE, body, 0.62, 0.80, 0.06, darkIron, gx, baseY + 0.40, fz);
            box(THREE, body, 0.50, 0.72, 0.05, coalMat, gx, baseY + 0.36, fz + 0.015);
            addTrack(THREE, body, steelMat, darkWood, { x: gx, y: baseY + 0.01, z: fz + 0.52 * Z_DEPTH_SCALE, len: 1.02, gauge: 0.28, alongX: false, sleepers: 6 });
        }
        addSign(THREE, body, { x: -0.16, y: baseY + h - 0.10, z: fz + 0.03, width: 1.16, height: 0.14, text: "ENGINE SHED", kit });
        addRearAndSideDetails(THREE, body, parts, { x: -0.16, y0: baseY, z: ez, w, d, h, kit, sideWindows: 3, backDoor: true });
        // Water crane standpipe with swinging spout
        const wx = 1.04, wz = 0.22 * Z_DEPTH_SCALE;
        cyl(THREE, body, 0.06, 0.08, 1.04, 8, darkIron, wx, baseY + 0.52, wz);
        box(THREE, body, 0.44, 0.08, 0.08, darkIron, wx - 0.18, baseY + 0.98, wz);
        cyl(THREE, body, 0.05, 0.04, 0.20, 8, steelMat, wx - 0.38, baseY + 0.88, wz);
        // Coal heap beside apron
        blob(THREE, body, 0.36, 0.20, 0.26 * Z_DEPTH_SCALE, isSnow ? snowMat : coalMat, 1.00, baseY + 0.10, -0.44 * Z_DEPTH_SCALE);
    } else if (k === "road-yard") {
        // 2x2 road maintenance yard: crushed-stone heaps, black tar boiler (glow in lit), barrows, steam roller under roof
        // Open lean-to shelter housing a 1950s steam roller
        const sx = -0.34, sz = -0.30 * Z_DEPTH_SCALE;
        box(THREE, body, 1.06, 0.07, 0.68 * Z_DEPTH_SCALE, isSnow ? snowMat : roofMetal, sx, baseY + 0.68, sz, 0.08, 0, 0);
        for (const px of [-0.46, 0.46]) {
            for (const pz of [-0.28 * Z_DEPTH_SCALE, 0.28 * Z_DEPTH_SCALE]) {
                box(THREE, body, 0.06, 0.68, 0.06, timberMat, sx + px, baseY + 0.34, sz + pz);
            }
        }
        // Simple back timber wall for the lean-to
        box(THREE, body, 1.02, 0.66, 0.06, timberMat, sx, baseY + 0.33, sz - 0.30 * Z_DEPTH_SCALE);
        addRearAndSideDetails(THREE, body, parts, { x: sx, y0: baseY, z: sz, w: 1.02, d: 0.62 * Z_DEPTH_SCALE, h: 0.66, kit, sideWindows: 1, backDoor: false });
        // 1950s Steam roller parked under roof
        const rx = sx, rz = sz + 0.04;
        box(THREE, body, 0.56, 0.20, 0.26, m(THREE, "#3F5442", 0.55, 0.35), rx - 0.04, baseY + 0.28, rz);
        cyl(THREE, body, 0.045, 0.05, 0.36, 8, darkIron, rx + 0.14, baseY + 0.48, rz);
        // Front steel drum roller + twin rear wheels
        cyl(THREE, body, 0.15, 0.15, 0.32, 12, steelMat, rx + 0.26, baseY + 0.15, rz, Math.PI / 2, 0, 0);
        for (const wz of [-0.15, 0.15]) {
            cyl(THREE, body, 0.18, 0.18, 0.06, 12, darkIron, rx - 0.20, baseY + 0.18, rz + wz, Math.PI / 2, 0, 0);
        }
        // Black tar boiler with ember firebox glow in `lit` only
        const tx = 0.56, tz = -0.24 * Z_DEPTH_SCALE;
        cyl(THREE, body, 0.18, 0.18, 0.44, 12, tarMat, tx, baseY + 0.22, tz);
        cyl(THREE, body, 0.04, 0.04, 0.30, 8, darkIron, tx + 0.08, baseY + 0.54, tz - 0.06);
        const tarGlowGrp = new THREE.Group();
        const tg = box(THREE, tarGlowGrp, 0.14, 0.10, 0.04, moltenMat, tx, baseY + 0.10, tz + 0.18);
        markNightGlow(tg, "#FF8218");
        body.add(tarGlowGrp);
        litOnlyGroups.push(tarGlowGrp);
        pulseGlowMats.push(moltenMat);
        // Crushed-stone heaps & two wheelbarrows
        blob(THREE, body, 0.36, 0.20, 0.28 * Z_DEPTH_SCALE, isSnow ? snowMat : gravelMat, 0.46, baseY + 0.10, 0.42 * Z_DEPTH_SCALE);
        blob(THREE, body, 0.26, 0.15, 0.22 * Z_DEPTH_SCALE, gravelMat, 0.08, baseY + 0.08, 0.46 * Z_DEPTH_SCALE);
        for (const bx of [-0.52, -0.24]) {
            box(THREE, body, 0.20, 0.10, 0.14, rustIron, bx, baseY + 0.11, 0.44 * Z_DEPTH_SCALE);
            cyl(THREE, body, 0.06, 0.06, 0.03, 8, darkIron, bx + 0.10, baseY + 0.06, 0.44 * Z_DEPTH_SCALE, Math.PI / 2, 0, 0);
        }
        addSign(THREE, body, { x: sx, y: baseY + 0.62, z: sz + 0.32 * Z_DEPTH_SCALE, width: 0.72, height: 0.12, text: "ROAD YARD", kit });
    }

    const overlays = createDamageOverlays(THREE, spec.width * 0.52, spec.height * 0.52 * Z_DEPTH_SCALE, 0.9);
    overlays.scorch.position.set(0, baseY, 0);
    overlays.cracks.position.set(0, baseY, 0);
    body.add(overlays.scorch, overlays.cracks);
    parts.scorch = overlays.scorch;
    parts.cracks = overlays.cracks;

    const rubble = createCivilianRubble(THREE, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 29 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        const isLit = state === "lit";
        for (const g of litOnlyGroups) g.visible = isLit;
        for (const mat of pulseGlowMats) {
            mat.emissiveIntensity = isLit ? 1.55 + 0.45 * Math.sin(phase) : 0;
        }
        for (const w of spinWheels) {
            // Turning wheels animate ONLY in `lit`; still in `dark`/`damaged`/`ruined`
            const angle = isLit ? phase * w.dir : 0;
            if (w.axis === "z") w.obj.rotation.z = angle;
            else w.obj.rotation.x = angle;
        }
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
