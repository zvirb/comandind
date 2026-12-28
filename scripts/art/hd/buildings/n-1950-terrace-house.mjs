/**
 * CV02 — Desert two-storey terrace house (`n-1950-terrace-house`, 2x2).
 * Two-storey coastal stone house with recessed upper roof terrace, exterior
 * stone staircase climbing to the roof terrace, washing line, oil lamps and
 * blue-green shutters. Zero team colour.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addChimney,
    addDoor,
    addRearAndSideDetails,
    addRoof,
    addRoofVents,
    addWashingLine,
    addWaterTank,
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

    root.add(createCivilianGroundPlate(THREE, materials, 2, 2, { kitId: kit.id, seed: 411 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "plaster", "#DFD3BC", { seed: 411, repeatX: 2, repeatY: 1 });
    const ochreMat = createWallMaterial(THREE, "stone", "#C9B08A", { seed: 412, repeatX: 2, repeatY: 1 });
    const stairMat = new THREE.MeshStandardMaterial({ color: "#B8A283", roughness: 0.92 });
    const baseY = 0.10;

    // Ground floor (wide)
    const gfW = 1.66, gfD = 1.68 * Z_DEPTH_SCALE, gfH = 0.58;
    const gf = new THREE.Mesh(new THREE.BoxGeometry(gfW, gfH, gfD), ochreMat);
    gf.position.set(0, baseY + gfH * 0.5, 0);
    body.add(gf);

    // Upper floor recessed on the back-left leaving an open roof terrace on front-right
    const ufW = 1.12, ufD = 1.05 * Z_DEPTH_SCALE, ufH = 0.56;
    const uf = new THREE.Mesh(new THREE.BoxGeometry(ufW, ufH, ufD), wallMat);
    uf.position.set(-0.27, baseY + gfH + ufH * 0.5, -0.32 * Z_DEPTH_SCALE);
    body.add(uf);

    // Low terrace parapet around front edge of ground-floor roof
    const pMat = new THREE.MeshStandardMaterial({ color: "#D4C5AA", roughness: 0.9 });
    const pFront = new THREE.Mesh(new THREE.BoxGeometry(gfW, 0.16, 0.08), pMat);
    pFront.position.set(0, baseY + gfH + 0.08, gfD * 0.5 - 0.04);
    body.add(pFront);
    const pRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, gfD), pMat);
    pRight.position.set(gfW * 0.5 - 0.04, baseY + gfH + 0.08, 0);
    body.add(pRight);

    // Exterior stone staircase climbing along the right side to the roof terrace
    const steps = 6;
    for (let i = 0; i < steps; i++) {
        const sh = ((i + 1) / steps) * gfH;
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.24, sh, 0.22), stairMat);
        step.position.set(gfW * 0.5 - 0.18, baseY + sh * 0.5, gfD * 0.34 - i * 0.22);
        body.add(step);
    }

    // Doors & windows with shutters
    const fz = gfD * 0.5;
    addDoor(THREE, body, parts, { x: -0.45, y: baseY + 0.22, z: fz + 0.01, width: 0.22, height: 0.34, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.0, y: baseY + 0.30, z: fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: true });
    addWindow(THREE, body, parts, { x: 0.42, y: baseY + 0.30, z: fz + 0.01, width: 0.20, height: 0.24, kit, withShutters: true });

    const ufz = -0.32 * Z_DEPTH_SCALE + ufD * 0.5;
    addDoor(THREE, body, parts, { x: -0.05, y: baseY + gfH + 0.21, z: ufz + 0.01, width: 0.20, height: 0.32, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: -0.48, y: baseY + gfH + 0.28, z: ufz + 0.01, width: 0.20, height: 0.22, kit, withShutters: true });

    const { topY } = addRoof(THREE, body, { width: ufW, depth: ufD, baseY: baseY + gfH + ufH, kit, seed: 413 });
    // Reposition upper roof group to align with upper floor
    body.children[body.children.length - 1].position.set(-0.27, baseY + gfH + ufH, -0.32 * Z_DEPTH_SCALE);

    addChimney(THREE, body, parts, { x: -0.64, y: topY - 0.04, z: -0.58 * Z_DEPTH_SCALE, height: 0.30, kit });
    addWaterTank(THREE, body, { x: 0.05, y: topY, z: -0.45 * Z_DEPTH_SCALE, kit });
    addWashingLine(THREE, body, parts, { x: 0.16, y: baseY + gfH, z: 0.36 * Z_DEPTH_SCALE, span: 0.72 });
    addRoofVents(THREE, body, { x: -0.42, y: topY, z: -0.20 * Z_DEPTH_SCALE, kit, count: 1 });

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: 0, w: gfW, d: gfD, h: gfH, kit, sideWindows: 1, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, gfW, gfD, gfH + ufH);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 2, 2, { kitId: kit.id, seed: 419 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
