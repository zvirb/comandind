/**
 * CV02 — Desert store shed (`n-1950-store-shed`, 1x1).
 * Low weathered plaster-and-timber store shed with wide double wooden doors,
 * corrugated eaves, stacked wooden crates and grain sacks, oil lamp and flat roof.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addDoor,
    addRearAndSideDetails,
    addRoof,
    addRoofVents,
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

    root.add(createCivilianGroundPlate(THREE, materials, 1, 1, { kitId: kit.id, seed: 741 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "stone", "#CBB596", { seed: 741, repeatX: 1, repeatY: 1 });
    const w = 0.74, d = 0.62 * Z_DEPTH_SCALE, h = 0.48, baseY = 0.10;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, -0.06 * Z_DEPTH_SCALE);
    body.add(shell);

    const fz = -0.06 * Z_DEPTH_SCALE + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.08, y: baseY + 0.19, z: fz + 0.01, width: 0.30, height: 0.30, kit, doubleDoor: true, withLamp: true });

    // Stacked wooden supply crates & burlap grain sacks beside door
    const crateMat = new THREE.MeshStandardMaterial({ color: "#8C6B43", roughness: 0.92 });
    const sackMat = new THREE.MeshStandardMaterial({ color: "#B8A582", roughness: 0.96 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), crateMat);
    c1.position.set(0.24, baseY + 0.07, fz + 0.12);
    body.add(c1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.12), crateMat);
    c2.position.set(0.23, baseY + 0.19, fz + 0.11);
    c2.rotation.y = 0.25;
    body.add(c2);
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 6), sackMat);
    sack.scale.set(1.0, 0.72, 1.3);
    sack.position.set(-0.28, baseY + 0.06, fz + 0.13);
    body.add(sack);

    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, seed: 742 });
    body.children[body.children.length - 1].position.set(0, baseY + h, -0.06 * Z_DEPTH_SCALE);
    addRoofVents(THREE, body, { x: 0.18, y: topY, z: -0.10 * Z_DEPTH_SCALE, kit, count: 1 });

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: -0.06 * Z_DEPTH_SCALE, w, d, h, kit, sideWindows: 1, backDoor: true });

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 1, 1, { kitId: kit.id, seed: 749 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
