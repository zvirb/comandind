/**
 * CV39 — Shared Three.js HD PBR builders for 22 1950s town service buildings
 * (`civilian-town-services-catalog.mjs`).
 *
 * Strictly 1947–1956 realistic architecture, zero team colour (`team: false`),
 * invented generic names only, zero red cross / red crescent (first-aid tent
 * uses pale blue `#7CC4E8` + `#A6E1FA` via `addMedicineMarker`), all four sides
 * modelled via `addRearAndSideDetails`.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addMedicineMarker,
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
import { TOWN_SERVICES_BY_ID } from "/hd/civilian-town-services-catalog.mjs";

function makeParts() {
    return {
        body: null, rubble: null, scorch: null, cracks: null,
        smokePuffs: [], shuttersOpen: [], shuttersClosed: [], shuttersBroken: [],
        washingIntact: [], washingSlack: [], nightGlowMeshes: [],
        lampsOn: [], lampsOff: [], emissiveMats: [], baseEmissiveIntensities: [], flagPivot: null
    };
}

function m(THREE, color, roughness = 0.88, metalness = 0.05) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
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

export function buildTownServiceBuilding(THREE, materials, { id }) {
    const spec = TOWN_SERVICES_BY_ID[id];
    if (!spec) throw new Error(`Unknown CV39 building: ${id}`);
    const isDesert = spec.climate === "desert";
    const kit = isDesert ? CIVILIAN_KITS["coastal-stone"] : CIVILIAN_KITS["european-brick"];

    const root = new THREE.Group();
    const parts = makeParts();
    root.add(createCivilianGroundPlate(THREE, materials, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 19 }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;
    const baseY = 0.10;
    const spinArms = [];

    const wallMat = createWallMaterial(THREE, isDesert ? "stone" : "brick", isDesert ? "#D8C6A2" : "#8F5444", { seed: 3901, repeatX: 2, repeatY: 1 });
    const concMat = m(THREE, isDesert ? "#C2AE88" : "#8C8D88", 0.90);
    const woodMat = m(THREE, "#7A5838", 0.90);
    const darkWood = m(THREE, "#4D3724", 0.92);
    const ironMat = m(THREE, "#3E454C", 0.50, 0.65);
    const canvasMat = m(THREE, isDesert ? "#E6DEC8" : "#EFECE4", 0.90);
    const paleBlue = m(THREE, "#7CC4E8", 0.65);
    const waterMat = m(THREE, "#4A7886", 0.28, 0.16);
    const k = spec.kind;

    if (k === "first-aid-tent") {
        // White/sand canvas tent with PALE BLUE markings & flag (ZERO red cross/crescent)
        const halfL = 0.36, halfW = 0.32 * Z_DEPTH_SCALE, hPeak = 0.58;
        const geom = new THREE.BufferGeometry();
        geom.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
            -halfL, baseY, halfW,  halfL, baseY, halfW,  halfL, baseY + hPeak, 0,
            -halfL, baseY, halfW,  halfL, baseY + hPeak, 0, -halfL, baseY + hPeak, 0,
            halfL, baseY, -halfW, -halfL, baseY, -halfW, -halfL, baseY + hPeak, 0,
            halfL, baseY, -halfW, -halfL, baseY + hPeak, 0,  halfL, baseY + hPeak, 0,
            halfL, baseY, halfW,  halfL, baseY, -halfW,  halfL, baseY + hPeak, 0,
            -halfL, baseY, -halfW, -halfL, baseY, halfW, -halfL, baseY + hPeak, 0
        ]), 3));
        geom.computeVertexNormals();
        body.add(new THREE.Mesh(geom, canvasMat));
        // Clean pale-blue medical band across tent slopes (never red)
        box(THREE, body, 0.16, 0.10, 0.04, paleBlue, 0, baseY + 0.32, halfW * 0.48, -0.68, 0, 0);
        box(THREE, body, 0.16, 0.10, 0.04, paleBlue, 0, baseY + 0.32, -halfW * 0.48, 0.68, 0, 0);
        // Compact pale-blue medicine flag & lamp
        box(THREE, body, 0.025, 0.52, 0.025, ironMat, -0.22, baseY + 0.36, 0.18);
        box(THREE, body, 0.22, 0.14, 0.025, paleBlue, -0.11, baseY + 0.56, 0.18);
        addMedicineMarker(THREE, body, parts, { x: -0.02, y: baseY + 0.38, z: -0.06 });
        if (parts.flagPivot) parts.flagPivot.scale.setScalar(0.55);
    } else if (k === "hand-pump-shed") {
        const w = 0.62, d = 0.56 * Z_DEPTH_SCALE, h = 0.60;
        box(THREE, body, w, h, 0.12, woodMat, 0, baseY + h * 0.5, -d * 0.38);
        for (const sx of [-0.26, 0.26]) box(THREE, body, 0.06, h, 0.06, darkWood, sx, baseY + h * 0.5, d * 0.38);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: 3911 });
        cyl(THREE, body, 0.06, 0.08, 0.38, 8, ironMat, 0, baseY + 0.19, 0);
        box(THREE, body, 0.26, 0.04, 0.04, ironMat, 0.12, baseY + 0.30, 0, 0, 0, 0.35);
    } else if (k === "kindergarten") {
        const w = 1.48, d = 0.84 * Z_DEPTH_SCALE, h = 0.78;
        box(THREE, body, w, h, d, isDesert ? wallMat : m(THREE, "#DFC89A", 0.90), 0, baseY + h * 0.5, -0.22 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: 3917 }).group.position.set(0, baseY + h, -0.22 * Z_DEPTH_SCALE);
        const fz = -0.22 * Z_DEPTH_SCALE + d * 0.5 + 0.01;
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz, width: 0.28, height: 0.40, kit, withLamp: true });
        for (const wx of [-0.46, 0.46]) {
            addWindow(THREE, body, parts, { x: wx, y: baseY + 0.44, z: fz, width: 0.28, height: 0.28, kit, withShutters: true });
            // Paper star accent inside window
            box(THREE, body, 0.09, 0.09, 0.02, m(THREE, "#F4DC5E", 0.65), wx, baseY + 0.46, fz + 0.04, 0, 0, Math.PI / 4);
        }
        // Small friendly yard fence
        box(THREE, body, 1.66, 0.26, 0.06, isDesert ? concMat : m(THREE, "#E6DEC8", 0.88), 0, baseY + 0.13, 0.62 * Z_DEPTH_SCALE);
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -0.22 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 1, backDoor: true });
    } else if (k === "old-peoples-home") {
        const w = 1.56, d = 0.86 * Z_DEPTH_SCALE, h = 0.96;
        box(THREE, body, w, h, d, wallMat, 0, baseY + h * 0.5, -0.22 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: 3923 }).group.position.set(0, baseY + h, -0.22 * Z_DEPTH_SCALE);
        const fz = -0.22 * Z_DEPTH_SCALE + d * 0.5 + 0.01;
        // Covered veranda & garden benches
        box(THREE, body, w, 0.08, 0.34 * Z_DEPTH_SCALE, woodMat, 0, baseY + 0.46, fz + 0.16 * Z_DEPTH_SCALE);
        for (const px of [-0.64, -0.22, 0.22, 0.64]) box(THREE, body, 0.06, 0.46, 0.06, darkWood, px, baseY + 0.23, fz + 0.28 * Z_DEPTH_SCALE);
        box(THREE, body, 0.42, 0.12, 0.14 * Z_DEPTH_SCALE, woodMat, -0.44, baseY + 0.10, 0.66 * Z_DEPTH_SCALE);
        box(THREE, body, 0.42, 0.12, 0.14 * Z_DEPTH_SCALE, woodMat, 0.44, baseY + 0.10, 0.66 * Z_DEPTH_SCALE);
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: fz, width: 0.26, height: 0.38, kit, withLamp: true });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -0.22 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 1, backDoor: true });
    } else if (k === "technical-college") {
        // Classroom block + workshop wing with saw-tooth north-light roof
        const w1 = 1.32, d1 = 1.06 * Z_DEPTH_SCALE, h1 = 1.18;
        box(THREE, body, w1, h1, d1, wallMat, -0.66, baseY + h1 * 0.5, -0.10 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: w1 + 0.08, depth: d1 + 0.08, baseY: baseY + h1, kit, seed: 3929 }).group.position.set(-0.66, baseY + h1, -0.10 * Z_DEPTH_SCALE);
        addSign(THREE, body, { x: -0.66, y: baseY + h1 - 0.12, z: -0.10 * Z_DEPTH_SCALE + d1 * 0.5 + 0.02, width: 1.02, height: 0.16, text: "TECH COLLEGE", kit });
        addRearAndSideDetails(THREE, body, parts, { x: -0.66, y0: baseY, z: -0.10 * Z_DEPTH_SCALE, w: w1, d: d1, h: h1, kit, sideWindows: 2, backDoor: true });
        // Saw-tooth workshop wing
        box(THREE, body, 1.24, 0.72, 1.02 * Z_DEPTH_SCALE, concMat, 0.68, baseY + 0.36, -0.10 * Z_DEPTH_SCALE);
        for (let i = 0; i < 3; i++) {
            box(THREE, body, 0.36, 0.24, 0.98 * Z_DEPTH_SCALE, m(THREE, "#9CB8C8", 0.35), 0.28 + i * 0.38, baseY + 0.80, -0.10 * Z_DEPTH_SCALE, 0, 0, 0.44);
        }
    } else if (k === "sewage-works") {
        // Twin round concrete clarifier basins with rotating scraper arms + pump house
        for (const bx of [-0.66, 0.66]) {
            cyl(THREE, body, 0.56, 0.58, 0.34, 16, concMat, bx, baseY + 0.17, -0.32 * Z_DEPTH_SCALE);
            cyl(THREE, body, 0.48, 0.48, 0.36, 16, waterMat, bx, baseY + 0.18, -0.32 * Z_DEPTH_SCALE);
            const arm = new THREE.Group();
            arm.position.set(bx, baseY + 0.40, -0.32 * Z_DEPTH_SCALE);
            box(THREE, arm, 0.92, 0.06, 0.08, ironMat, 0, 0, 0);
            body.add(arm);
            spinArms.push(arm);
        }
        const pw = 1.12, pd = 0.72 * Z_DEPTH_SCALE, ph = 0.76;
        box(THREE, body, pw, ph, pd, wallMat, 0, baseY + ph * 0.5, 0.66 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: pw + 0.08, depth: pd + 0.08, baseY: baseY + ph, kit, seed: 3937 }).group.position.set(0, baseY + ph, 0.66 * Z_DEPTH_SCALE);
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.22, z: 0.66 * Z_DEPTH_SCALE + pd * 0.5 + 0.01, width: 0.28, height: 0.40, kit, withLamp: true });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0.66 * Z_DEPTH_SCALE, w: pw, d: pd, h: ph, kit, sideWindows: 1, backDoor: true });
    } else if (k === "telephone-exchange") {
        const w = 1.48, d = 1.06 * Z_DEPTH_SCALE, h = 1.16;
        box(THREE, body, w, h, d, wallMat, 0, baseY + h * 0.5, 0);
        addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit, seed: 3943 });
        // Roof steel wire-frame derrick where overhead lines fan in
        cyl(THREE, body, 0.05, 0.07, 0.86, 6, ironMat, 0, baseY + h + 0.48, 0);
        box(THREE, body, 0.96, 0.06, 0.06, ironMat, 0, baseY + h + 0.76, 0);
        for (const wx of [-0.40, 0.40]) box(THREE, body, 0.02, 0.02, 0.76 * Z_DEPTH_SCALE, ironMat, wx, baseY + h + 0.70, 0.20 * Z_DEPTH_SCALE, 0.24, 0, 0);
        addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: d * 0.5 + 0.01, width: 0.30, height: 0.42, kit, withLamp: true });
        addSign(THREE, body, { x: 0, y: baseY + h - 0.14, z: d * 0.5 + 0.02, width: 1.08, height: 0.16, text: "TELEPHONE", kit });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 2, backDoor: true });
    } else if (k === "tram-depot") {
        const w = 2.42, d = 1.24 * Z_DEPTH_SCALE, h = 1.18;
        box(THREE, body, w, h, d, wallMat, 0, baseY + h * 0.5, -0.14 * Z_DEPTH_SCALE);
        addRoof(THREE, body, { width: w + 0.10, depth: d + 0.10, baseY: baseY + h, kit, seed: 3947 }).group.position.set(0, baseY + h, -0.14 * Z_DEPTH_SCALE);
        const fz = -0.14 * Z_DEPTH_SCALE + d * 0.5 + 0.01;
        // Two tall arched tram gates & steel rails running onto front apron
        for (const gx of [-0.58, 0.58]) {
            box(THREE, body, 0.76, 0.88, 0.06, darkWood, gx, baseY + 0.44, fz);
            for (const rx of [-0.18, 0.18]) box(THREE, body, 0.04, 0.03, 0.68 * Z_DEPTH_SCALE, ironMat, gx + rx, baseY + 0.02, fz + 0.34 * Z_DEPTH_SCALE);
        }
        addSign(THREE, body, { x: 0, y: baseY + h - 0.12, z: fz + 0.02, width: 1.16, height: 0.16, text: "TRAM DEPOT", kit });
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -0.14 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 2, backDoor: true });
    } else if (k === "travel-kiosk") {
        const w = 0.68, d = 0.60 * Z_DEPTH_SCALE, h = 0.68;
        box(THREE, body, w, h, d, wallMat, 0, baseY + h * 0.5, 0);
        addRoof(THREE, body, { width: w + 0.10, depth: d + 0.10, baseY: baseY + h, kit, seed: 3953 });
        // Colourful 1950s travel posters on side/front
        const pCols = ["#3E78A2", "#D4A034", "#B24838"];
        for (let i = 0; i < 3; i++) box(THREE, body, 0.15, 0.24, 0.03, m(THREE, pCols[i], 0.75), -0.20 + i * 0.20, baseY + 0.36, d * 0.5 + 0.02);
        addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 1, backDoor: true });
    } else if (k === "public-shelter") {
        // Half-sunken concrete shelter mounded with earth/plaster, sandbags & white arrow sign
        box(THREE, body, 1.56, 0.44, 1.12 * Z_DEPTH_SCALE, isDesert ? concMat : m(THREE, "#647A4E", 0.94), 0, baseY + 0.22, -0.14 * Z_DEPTH_SCALE);
        box(THREE, body, 1.38, 0.34, 0.92 * Z_DEPTH_SCALE, concMat, 0, baseY + 0.18, -0.14 * Z_DEPTH_SCALE);
        // Sandbagged stairwell entrance
        box(THREE, body, 0.46, 0.28, 0.36 * Z_DEPTH_SCALE, m(THREE, "#222528", 0.96), 0, baseY + 0.14, 0.52 * Z_DEPTH_SCALE);
        for (const sx of [-0.30, 0.30]) box(THREE, body, 0.16, 0.24, 0.36 * Z_DEPTH_SCALE, m(THREE, "#B4A27E", 0.96), sx, baseY + 0.12, 0.52 * Z_DEPTH_SCALE);
        addSign(THREE, body, { x: 0, y: baseY + 0.46, z: 0.44 * Z_DEPTH_SCALE, width: 0.72, height: 0.15, text: "SHELTER >", kit: { ...kit, signBg: "#26323C", signFg: "#F4F6F8" } });
    } else if (k === "warning-siren") {
        // Steel lattice mast with dual-horn civil warning siren
        for (const sx of [-0.14, 0.14]) {
            for (const sz of [-0.14, 0.14]) box(THREE, body, 0.04, 1.48, 0.04, ironMat, sx, baseY + 0.74, sz * Z_DEPTH_SCALE);
        }
        for (const hy of [0.5, 0.95, 1.38]) box(THREE, body, 0.32, 0.04, 0.32 * Z_DEPTH_SCALE, ironMat, 0, baseY + hy, 0);
        cyl(THREE, body, 0.14, 0.14, 0.18, 10, m(THREE, "#C8A032", 0.45, 0.6), 0, baseY + 1.56, 0);
        cyl(THREE, body, 0.06, 0.16, 0.26, 8, ironMat, -0.18, baseY + 1.56, 0, 0, 0, Math.PI / 2);
        cyl(THREE, body, 0.06, 0.16, 0.26, 8, ironMat, 0.18, baseY + 1.56, 0, 0, 0, -Math.PI / 2);
    }

    const overlays = createDamageOverlays(THREE, spec.width * 0.5, spec.height * 0.5 * Z_DEPTH_SCALE, 0.85);
    overlays.scorch.position.set(0, baseY, 0);
    overlays.cracks.position.set(0, baseY, 0);
    body.add(overlays.scorch, overlays.cracks);
    parts.scorch = overlays.scorch;
    parts.cracks = overlays.cracks;

    const rubble = createCivilianRubble(THREE, spec.width, spec.height, { kitId: kit.id, seed: spec.id.length * 31 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        if (state === "lit") {
            for (const arm of spinArms) arm.rotation.y = phase;
        }
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
