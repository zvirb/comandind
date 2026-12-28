/**
 * CV02 — Desert courtyard house (`n-1950-courtyard-house`, 2x2).
 * Ochre and whitewashed plaster wings surrounding an inner sunlit courtyard
 * with a living palm/olive tree, arched entrance gate, shutters and oil lamps.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addChimney,
    addDoor,
    addRearAndSideDetails,
    addRoof,
    addWashingLine,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial
} from "/hd/civilian-parts.mjs";

export function buildBuilding(THREE, materials) {
    const kit = CIVILIAN_KITS["coastal-stone"];
    const root = new THREE.Group();
    const parts = {
        body: null, rubble: null, scorch: null, cracks: null,
        smokePuffs: [], shuttersOpen: [], shuttersClosed: [], shuttersBroken: [],
        washingIntact: [], washingSlack: [], nightGlowMeshes: [],
        lampsOn: [], lampsOff: [], emissiveMats: [], baseEmissiveIntensities: [], flagPivot: null
    };

    root.add(createCivilianGroundPlate(THREE, materials, 2, 2, { kitId: kit.id, seed: 521 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "plaster", "#DFD2B8", { seed: 521, repeatX: 2, repeatY: 1 });
    const ochreMat = createWallMaterial(THREE, "stone", "#C8AC84", { seed: 522, repeatX: 1, repeatY: 1 });
    const baseY = 0.10;
    const outerW = 1.72, outerD = 1.72 * Z_DEPTH_SCALE;
    const wingH = 0.62;

    // Back north wing
    const nW = outerW, nD = 0.56 * Z_DEPTH_SCALE;
    const northWing = new THREE.Mesh(new THREE.BoxGeometry(nW, wingH, nD), wallMat);
    northWing.position.set(0, baseY + wingH * 0.5, -outerD * 0.5 + nD * 0.5);
    body.add(northWing);

    // West & East side wings
    const sW = 0.44, sD = outerD - nD;
    for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(sW, wingH * 0.92, sD), sx < 0 ? ochreMat : wallMat);
        wing.position.set(sx * (outerW * 0.5 - sW * 0.5), baseY + wingH * 0.46, nD * 0.5);
        body.add(wing);
    }

    // Low front courtyard wall with arched central gate
    const gateWallH = 0.34;
    for (const sx of [-1, 1]) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.42, gateWallH, 0.12), ochreMat);
        seg.position.set(sx * 0.30, baseY + gateWallH * 0.5, outerD * 0.5 - 0.06);
        body.add(seg);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.14), wallMat);
    lintel.position.set(0, baseY + gateWallH + 0.04, outerD * 0.5 - 0.06);
    body.add(lintel);

    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.18, z: outerD * 0.5 - 0.04, width: 0.24, height: 0.30, kit, doubleDoor: true, withLamp: true });

    // Courtyard interior windows facing the tree
    addWindow(THREE, body, parts, { x: -0.38, y: baseY + 0.34, z: -outerD * 0.5 + nD + 0.01, width: 0.20, height: 0.22, kit, withShutters: true });
    addWindow(THREE, body, parts, { x: 0.38, y: baseY + 0.34, z: -outerD * 0.5 + nD + 0.01, width: 0.20, height: 0.22, kit, withShutters: true });
    // Street-facing small side windows
    addWindow(THREE, body, parts, { x: -outerW * 0.5 + sW * 0.5, y: baseY + 0.30, z: outerD * 0.5 + 0.01, width: 0.18, height: 0.20, kit, withShutters: true });
    addWindow(THREE, body, parts, { x: outerW * 0.5 - sW * 0.5, y: baseY + 0.30, z: outerD * 0.5 + 0.01, width: 0.18, height: 0.20, kit, withShutters: true });

    // Central sunlit courtyard olive/palm tree
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#684E36", roughness: 0.94 });
    const leafMat = new THREE.MeshStandardMaterial({ color: "#5D7A4A", roughness: 0.88 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.72, 7), trunkMat);
    trunk.position.set(0.02, baseY + 0.36, 0.16 * Z_DEPTH_SCALE);
    body.add(trunk);
    for (let i = 0; i < 4; i++) {
        const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 - i * 0.02, 0), leafMat);
        canopy.position.set(0.02 + Math.cos(i * 1.57) * 0.16, baseY + 0.76 + (i % 2) * 0.10, 0.16 * Z_DEPTH_SCALE + Math.sin(i * 1.57) * 0.14);
        body.add(canopy);
    }

    // Small terracotta planter rim around tree
    const planter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.20, 0.22, 0.09, 8),
        new THREE.MeshStandardMaterial({ color: "#A77454", roughness: 0.9 })
    );
    planter.position.set(0.02, baseY + 0.045, 0.16 * Z_DEPTH_SCALE);
    body.add(planter);

    // North wing flat roof
    const { topY } = addRoof(THREE, body, { width: nW, depth: nD, baseY: baseY + wingH, kit, seed: 523 });
    body.children[body.children.length - 1].position.set(0, baseY + wingH, -outerD * 0.5 + nD * 0.5);

    addChimney(THREE, body, parts, { x: -0.58, y: topY - 0.04, z: -outerD * 0.5 + 0.24, height: 0.28, kit });
    addWashingLine(THREE, body, parts, { x: 0.28, y: topY, z: -outerD * 0.5 + 0.30, span: 0.54 });

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w: outerW, d: outerD, h: wingH, kit, sideWindows: 1, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, outerW, outerD, wingH);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 2, 2, { kitId: kit.id, seed: 529 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
