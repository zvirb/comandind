/**
 * CV03 — Desert mosque (`n-1950-mosque`, 2x2).
 * Cared-for coastal limestone and plaster mosque with central dome, one slender
 * minaret with balcony and finial, arched entrance porch, warm glowing windows
 * and oil lamps. Zero team colour, zero red crescent.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addLamp,
    addRearAndSideDetails,
    addRoof,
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

    root.add(createCivilianGroundPlate(THREE, materials, 2, 2, { kitId: kit.id, seed: 801 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "plaster", "#E8DFCE", { seed: 801, repeatX: 2, repeatY: 1 });
    const stoneMat = createWallMaterial(THREE, "stone", "#CDBB9C", { seed: 802, repeatX: 2, repeatY: 1 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#DFD7C4", roughness: 0.78, metalness: 0.04 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#B89D6D", roughness: 0.72, metalness: 0.14 });
    const baseY = 0.10;

    // Main prayer hall
    const w = 1.50, d = 1.38 * Z_DEPTH_SCALE, h = 0.86;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    hall.position.set(-0.08, baseY + h * 0.5, 0.04 * Z_DEPTH_SCALE);
    body.add(hall);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), stoneMat);
    plinth.position.set(-0.08, baseY + 0.07, 0.04 * Z_DEPTH_SCALE);
    body.add(plinth);

    const roof = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, seed: 803 });
    roof.group.position.set(-0.08, baseY + h, 0.04 * Z_DEPTH_SCALE);

    // Central octagonal drum & main dome
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.50, 0.24, 8), stoneMat);
    drum.position.set(-0.08, baseY + h + 0.18, 0.0);
    body.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.47, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(-0.08, baseY + h + 0.30, 0.0);
    body.add(dome);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.28, 6), trimMat);
    spire.position.set(-0.08, baseY + h + 0.88, 0.0);
    body.add(spire);

    // One slender minaret on the back-right corner
    const mx = 0.62, mz = -0.58 * Z_DEPTH_SCALE;
    const minBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.90, 0.32), stoneMat);
    minBase.position.set(mx, baseY + 0.45, mz);
    body.add(minBase);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.35, 10), wallMat);
    shaft.position.set(mx, baseY + 1.56, mz);
    body.add(shaft);
    const balc = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.14, 0.12, 10), trimMat);
    balc.position.set(mx, baseY + 2.18, mz);
    body.add(balc);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.36, 10), domeMat);
    cap.position.set(mx, baseY + 2.44, mz);
    body.add(cap);
    const mFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.18, 6), trimMat);
    mFinial.position.set(mx, baseY + 2.68, mz);
    body.add(mFinial);
    addLamp(THREE, body, parts, { x: mx, y: baseY + 2.26, z: mz + 0.16, color: "#FFD280" });

    // Entrance porch & warm windows
    const fz = 0.04 * Z_DEPTH_SCALE + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.08, y: baseY + 0.28, z: fz + 0.01, width: 0.32, height: 0.42, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.50, 0.34]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.44, z: fz + 0.01, width: 0.22, height: 0.34, kit, glowColor: "#FFD488", withShutters: false });
    }
    for (const sz of [-0.36, 0.36]) {
        addWindow(THREE, body, parts, { x: -0.08 - w * 0.5 - 0.01, y: baseY + 0.44, z: sz, width: 0.22, height: 0.32, kit, glowColor: "#FFD488", withShutters: false, rotY: -Math.PI / 2 });
    }

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 2, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 2, 2, { kitId: kit.id, seed: 809 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
