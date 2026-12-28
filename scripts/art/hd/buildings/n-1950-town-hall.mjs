/**
 * CV03 — Desert town hall (`n-1950-town-hall`, 2x2).
 * Two-storey arcaded coastal stone town hall with front stone arches, entrance
 * steps, warm glowing windows, oil lamps, and a flag mast (`addTownHallFlag` —
 * the only building in the town that shows allegiance per GM06).
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addRearAndSideDetails,
    addRoof,
    addStairs,
    addTownHallFlag,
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

    root.add(createCivilianGroundPlate(THREE, materials, 2, 2, { kitId: kit.id, seed: 831 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "plaster", "#E4D7C0", { seed: 831, repeatX: 2, repeatY: 2 });
    const stoneMat = createWallMaterial(THREE, "stone", "#C4AF8E", { seed: 832, repeatX: 2, repeatY: 1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#AC9674", roughness: 0.84 });
    const baseY = 0.10;
    const w = 1.62, d = 1.44 * Z_DEPTH_SCALE, h = 1.24;

    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    hall.position.set(0, baseY + h * 0.5, -0.06 * Z_DEPTH_SCALE);
    body.add(hall);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.16, d + 0.08), stoneMat);
    plinth.position.set(0, baseY + 0.08, -0.06 * Z_DEPTH_SCALE);
    body.add(plinth);

    const fz = -0.06 * Z_DEPTH_SCALE + d * 0.5;
    // Front colonnaded arcade porch
    const porchBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.12, 0.34), stoneMat);
    porchBeam.position.set(0, baseY + 0.60, fz + 0.14);
    body.add(porchBeam);
    for (const px of [-0.66, -0.22, 0.22, 0.66]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.11), trimMat);
        col.position.set(px, baseY + 0.28, fz + 0.24);
        body.add(col);
    }

    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.16, width: 0.88, steps: 3, color: "#B8A283" });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.24, z: fz + 0.01, width: 0.30, height: 0.38, kit, doubleDoor: true, withLamp: true });

    // Second-floor windows with shutters
    for (const wx of [-0.50, 0, 0.50]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.92, z: fz + 0.01, width: 0.22, height: 0.28, kit, glowColor: "#FFD280", withShutters: true });
    }
    for (const sz of [-0.36, 0.36]) {
        addWindow(THREE, body, parts, { x: w * 0.5 + 0.01, y: baseY + 0.92, z: sz - 0.06 * Z_DEPTH_SCALE, width: 0.22, height: 0.26, kit, withShutters: false, rotY: Math.PI / 2 });
        addWindow(THREE, body, parts, { x: -w * 0.5 - 0.01, y: baseY + 0.92, z: sz - 0.06 * Z_DEPTH_SCALE, width: 0.22, height: 0.26, kit, withShutters: false, rotY: -Math.PI / 2 });
    }

    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, seed: 833 });
    body.children[body.children.length - 1].position.set(0, baseY + h, -0.06 * Z_DEPTH_SCALE);

    // Neutral town hall flag mast (GM06 allegiance slot)
    addTownHallFlag(THREE, body, parts, { x: 0.0, y: topY, z: 0.34, color: "#D4CFC2" });

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 2, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 2, 2, { kitId: kit.id, seed: 839 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
