/**
 * CV03 — Desert street tap and well (`n-1950-street-tap`, 1x1).
 * Cobbled public well and cast-iron street tap set against a low plaster
 * shade arch with water jars, wooden buckets, pergola and overhead oil lamp.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addLamp,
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

    root.add(createCivilianGroundPlate(THREE, materials, 1, 1, { kitId: kit.id, seed: 851 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const stoneMat = createWallMaterial(THREE, "stone", "#C8B393", { seed: 851, repeatX: 1, repeatY: 1 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#3B6B82", roughness: 0.18, metalness: 0.2 });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#3C4044", roughness: 0.52, metalness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#6E4F34", roughness: 0.90 });
    const jarMat = new THREE.MeshStandardMaterial({ color: "#A96F4B", roughness: 0.86 });
    const baseY = 0.10;

    // Low stone well kerb + dark water disc
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 10), stoneMat);
    well.position.set(0, baseY + 0.11, -0.04);
    body.add(well);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.23, 10), waterMat);
    water.position.set(0, baseY + 0.115, -0.04);
    body.add(water);

    // Timber shade frame over well + pulley crossbar
    for (const sx of [-0.28, 0.28]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.66, 0.055), woodMat);
        post.position.set(sx, baseY + 0.33, -0.04);
        body.add(post);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.08), woodMat);
    cross.position.set(0, baseY + 0.65, -0.04);
    body.add(cross);
    for (let i = -2; i <= 2; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.52), woodMat);
        slat.position.set(i * 0.14, baseY + 0.69, -0.04);
        body.add(slat);
    }

    // Cast-iron street tap & stone trough
    const standpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.34, 8), ironMat);
    standpipe.position.set(-0.22, baseY + 0.17, 0.24 * Z_DEPTH_SCALE);
    body.add(standpipe);
    const spout = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.03), ironMat);
    spout.position.set(-0.17, baseY + 0.28, 0.24 * Z_DEPTH_SCALE);
    body.add(spout);
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.16), stoneMat);
    trough.position.set(-0.10, baseY + 0.045, 0.24 * Z_DEPTH_SCALE);
    body.add(trough);

    // Terracotta water jars & wooden bucket
    const jar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.16, 8), jarMat);
    jar1.position.set(0.22, baseY + 0.08, 0.22 * Z_DEPTH_SCALE);
    body.add(jar1);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.11, 8), woodMat);
    bucket.position.set(0.20, baseY + 0.055, -0.22 * Z_DEPTH_SCALE);
    body.add(bucket);

    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.60, z: 0.08, color: "#FFD07A" });

    const { scorch, cracks } = createDamageOverlays(THREE, 0.72, 0.72 * Z_DEPTH_SCALE, 0.56);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 1, 1, { kitId: kit.id, seed: 859 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
