/**
 * CV02 — Corner coffee house (`n-1950-coffee-house`, 1x1).
 * Coastal stone corner café with striped canvas awning, small outdoor tables
 * and wooden chairs, warm glowing storefront windows, oil lamp and smoke.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addAwning,
    addChimney,
    addDoor,
    addRearAndSideDetails,
    addRoof,
    addRoofVents,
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

    root.add(createCivilianGroundPlate(THREE, materials, 1, 1, { kitId: kit.id, seed: 631 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "plaster", "#E0D1B4", { seed: 631, repeatX: 1, repeatY: 1 });
    const w = 0.78, d = 0.56 * Z_DEPTH_SCALE, h = 0.62, baseY = 0.10;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, -0.14 * Z_DEPTH_SCALE);
    body.add(shell);

    const fz = -0.14 * Z_DEPTH_SCALE + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.20, y: baseY + 0.20, z: fz + 0.01, width: 0.18, height: 0.30, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.16, y: baseY + 0.28, z: fz + 0.01, width: 0.26, height: 0.24, kit, glowColor: "#FFC66D", withShutters: true });
    addAwning(THREE, body, { x: 0, y: baseY + 0.44, z: fz, width: w - 0.04, depth: 0.34, kit });

    // Small outdoor café tables & wooden chairs under the awning
    const woodMat = new THREE.MeshStandardMaterial({ color: "#684830", roughness: 0.9 });
    const clothMat = new THREE.MeshStandardMaterial({ color: "#EFE8D8", roughness: 0.92 });
    for (const tx of [-0.18, 0.20]) {
        const tblTop = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.025, 8), clothMat);
        tblTop.position.set(tx, baseY + 0.14, fz + 0.24);
        body.add(tblTop);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.14, 6), woodMat);
        leg.position.set(tx, baseY + 0.07, fz + 0.24);
        body.add(leg);
        for (const cx of [-0.095, 0.095]) {
            const chair = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.055), woodMat);
            chair.position.set(tx + cx, baseY + 0.04, fz + 0.26);
            body.add(chair);
        }
    }

    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, seed: 632 });
    body.children[body.children.length - 1].position.set(0, baseY + h, -0.14 * Z_DEPTH_SCALE);

    addChimney(THREE, body, parts, { x: -0.22, y: topY - 0.04, z: -0.28 * Z_DEPTH_SCALE, height: 0.28, kit });
    addRoofVents(THREE, body, { x: 0.20, y: topY, z: -0.20 * Z_DEPTH_SCALE, kit, count: 1 });

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -0.14 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 1, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 1, 1, { kitId: kit.id, seed: 639 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
