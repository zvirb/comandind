/**
 * CV03 — Desert school (`n-1950-school`, 2x2).
 * L-shaped coastal stone schoolhouse with shaded front verandah, walled yard
 * with wooden benches, stone entrance gate, warm classroom windows and oil lamps.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addAwning,
    addDoor,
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

    root.add(createCivilianGroundPlate(THREE, materials, 2, 2, { kitId: kit.id, seed: 841 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "plaster", "#E1D4BE", { seed: 841, repeatX: 2, repeatY: 1 });
    const stoneMat = createWallMaterial(THREE, "stone", "#C4AF8E", { seed: 842, repeatX: 2, repeatY: 1 });
    const baseY = 0.10;
    const h = 0.68;

    // Back classroom wing (north)
    const nW = 1.66, nD = 0.68 * Z_DEPTH_SCALE;
    const north = new THREE.Mesh(new THREE.BoxGeometry(nW, h, nD), wallMat);
    north.position.set(0, baseY + h * 0.5, -0.44 * Z_DEPTH_SCALE);
    body.add(north);
    const rNorth = addRoof(THREE, body, { width: nW, depth: nD, baseY: baseY + h, kit, seed: 843 });
    rNorth.group.position.set(0, baseY + h, -0.44 * Z_DEPTH_SCALE);

    // Side wing (west)
    const sW = 0.56, sD = 0.72 * Z_DEPTH_SCALE;
    const west = new THREE.Mesh(new THREE.BoxGeometry(sW, h, sD), stoneMat);
    west.position.set(-0.55, baseY + h * 0.5, 0.20 * Z_DEPTH_SCALE);
    body.add(west);
    const rWest = addRoof(THREE, body, { width: sW, depth: sD, baseY: baseY + h, kit, seed: 844 });
    rWest.group.position.set(-0.55, baseY + h, 0.20 * Z_DEPTH_SCALE);

    // Shaded verandah canopy & classroom windows
    const nfZ = -0.44 * Z_DEPTH_SCALE + nD * 0.5;
    addAwning(THREE, body, { x: 0.26, y: baseY + 0.50, z: nfZ, width: 1.02, depth: 0.24, kit, customColor: "#756850" });
    addDoor(THREE, body, parts, { x: -0.02, y: baseY + 0.22, z: nfZ + 0.01, width: 0.22, height: 0.34, kit, withLamp: true });
    for (const wx of [0.32, 0.62]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.32, z: nfZ + 0.01, width: 0.22, height: 0.24, kit, glowColor: "#FFD68A", withShutters: true });
    }
    addWindow(THREE, body, parts, { x: -0.55, y: baseY + 0.32, z: 0.20 * Z_DEPTH_SCALE + sD * 0.5 + 0.01, width: 0.24, height: 0.24, kit, withShutters: true });

    // Low walled school yard with gate posts & wooden benches
    const wallH = 0.24;
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.68, wallH, 0.08), stoneMat);
    frontWall.position.set(0.46, baseY + wallH * 0.5, 0.72 * Z_DEPTH_SCALE);
    body.add(frontWall);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, wallH, 0.86 * Z_DEPTH_SCALE), stoneMat);
    eastWall.position.set(0.79, baseY + wallH * 0.5, 0.30 * Z_DEPTH_SCALE);
    body.add(eastWall);

    const benchMat = new THREE.MeshStandardMaterial({ color: "#76563A", roughness: 0.9 });
    for (const bz of [0.18, 0.44]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.10), benchMat);
        bench.position.set(0.26, baseY + 0.04, bz * Z_DEPTH_SCALE);
        body.add(bench);
    }

    addRoofVents(THREE, body, { x: -0.32, y: rNorth.topY, z: -0.46 * Z_DEPTH_SCALE, kit, count: 2 });

    const { scorch, cracks } = createDamageOverlays(THREE, nW, 1.6 * Z_DEPTH_SCALE, h);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 2, 2, { kitId: kit.id, seed: 849 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
