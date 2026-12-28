/**
 * CV03 — Coptic church (`n-1950-coptic-church`, 2x2).
 * Cared-for coastal limestone and plaster church standing in the same town
 * as the mosque (panel 1.4): two low domes, arched timber door, modest belfry
 * arch, warm windows and oil lamps. Zero team colour.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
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

    root.add(createCivilianGroundPlate(THREE, materials, 2, 2, { kitId: kit.id, seed: 811 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "plaster", "#E4D7C1", { seed: 811, repeatX: 2, repeatY: 1 });
    const stoneMat = createWallMaterial(THREE, "stone", "#C7B293", { seed: 812, repeatX: 2, repeatY: 1 });
    const domeMat = new THREE.MeshStandardMaterial({ color: "#D4C8B4", roughness: 0.80, metalness: 0.04 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#9C7B56", roughness: 0.78 });
    const baseY = 0.10;

    const w = 1.54, d = 1.46 * Z_DEPTH_SCALE, h = 0.84;
    const nave = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    nave.position.set(0, baseY + h * 0.5, 0);
    body.add(nave);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), stoneMat);
    plinth.position.set(0, baseY + 0.07, 0);
    body.add(plinth);

    addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, seed: 813 });

    // Two low domes resting on low square/round drums
    for (const dx of [-0.38, 0.38]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.16, 10), stoneMat);
        drum.position.set(dx, baseY + h + 0.14, -0.06);
        body.add(drum);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
        dome.scale.set(1.0, 0.72, 1.0);
        dome.position.set(dx, baseY + h + 0.22, -0.06);
        body.add(dome);
        const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.020, 0.18, 6), trimMat);
        fin.position.set(dx, baseY + h + 0.50, -0.06);
        body.add(fin);
    }

    // Modest central belfry arch above the front facade
    const fz = d * 0.5;
    for (const sx of [-0.14, 0.14]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.14), stoneMat);
        pier.position.set(sx, baseY + h + 0.26, fz - 0.12);
        body.add(pier);
    }
    const bCap = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.08, 0.18), stoneMat);
    bCap.position.set(0, baseY + h + 0.48, fz - 0.12);
    body.add(bCap);
    const bell = new THREE.Mesh(
        new THREE.ConeGeometry(0.065, 0.11, 8),
        new THREE.MeshStandardMaterial({ color: "#7C643B", roughness: 0.42, metalness: 0.65 })
    );
    bell.position.set(0, baseY + h + 0.34, fz - 0.12);
    body.add(bell);

    // Arched timber doorway & warm windows
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.27, z: fz + 0.01, width: 0.30, height: 0.40, kit, doubleDoor: true, withLamp: true });
    for (const wx of [-0.48, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.42, z: fz + 0.01, width: 0.22, height: 0.32, kit, glowColor: "#FFD488", withShutters: false });
    }
    for (const sz of [-0.40, 0.40]) {
        addWindow(THREE, body, parts, { x: w * 0.5 + 0.01, y: baseY + 0.42, z: sz, width: 0.22, height: 0.30, kit, glowColor: "#FFD488", withShutters: false, rotY: Math.PI / 2 });
        addWindow(THREE, body, parts, { x: -w * 0.5 - 0.01, y: baseY + 0.42, z: sz, width: 0.22, height: 0.30, kit, glowColor: "#FFD488", withShutters: false, rotY: -Math.PI / 2 });
    }

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w, d, h, kit, sideWindows: 2, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 2, 2, { kitId: kit.id, seed: 819 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
