/**
 * CV03 — Desert market (`n-1950-market`, 3x2).
 * Stone-backed market square with colourful muted canvas awnings, timber stalls,
 * produce crates, burlap sacks, clay jars and hanging oil lamps.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addAwning,
    addDoor,
    addLamp,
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

    root.add(createCivilianGroundPlate(THREE, materials, 3, 2, { kitId: kit.id, seed: 821 }));
    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const wallMat = createWallMaterial(THREE, "plaster", "#DFD0B5", { seed: 821, repeatX: 3, repeatY: 1 });
    const baseY = 0.10;
    const w = 2.66, d = 0.72 * Z_DEPTH_SCALE, h = 0.62;

    // Back arcade row of small shops
    const backRow = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    backRow.position.set(0, baseY + h * 0.5, -0.46 * Z_DEPTH_SCALE);
    body.add(backRow);
    const roof = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, seed: 822 });
    roof.group.position.set(0, baseY + h, -0.46 * Z_DEPTH_SCALE);

    const fz = -0.46 * Z_DEPTH_SCALE + d * 0.5;
    for (const sx of [-0.88, 0, 0.88]) {
        addDoor(THREE, body, parts, { x: sx - 0.14, y: baseY + 0.21, z: fz + 0.01, width: 0.20, height: 0.32, kit, withLamp: true });
        addWindow(THREE, body, parts, { x: sx + 0.18, y: baseY + 0.29, z: fz + 0.01, width: 0.24, height: 0.24, kit, withShutters: true });
    }

    // Three rows of muted canvas awnings & market stalls across the front square
    const stallColors = ["#8F5642", "#4B7478", "#9B7B42"];
    const woodMat = new THREE.MeshStandardMaterial({ color: "#76563A", roughness: 0.92 });
    const sackMat = new THREE.MeshStandardMaterial({ color: "#B8A480", roughness: 0.95 });
    const jarMat = new THREE.MeshStandardMaterial({ color: "#A96E4B", roughness: 0.88 });
    const fruitMats = [
        new THREE.MeshStandardMaterial({ color: "#C88732", roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: "#748C48", roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: "#A64F38", roughness: 0.85 })
    ];

    [-0.90, 0, 0.90].forEach((sx, i) => {
        addAwning(THREE, body, { x: sx, y: baseY + 0.45, z: 0.26 * Z_DEPTH_SCALE, width: 0.72, depth: 0.58, kit, customColor: stallColors[i] });
        const table = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.28), woodMat);
        table.position.set(sx, baseY + 0.08, 0.42 * Z_DEPTH_SCALE);
        body.add(table);

        // Produce crates on each stall
        for (let k = -1; k <= 1; k++) {
            const crate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), fruitMats[(i + k + 3) % 3]);
            crate.position.set(sx + k * 0.19, baseY + 0.20, 0.42 * Z_DEPTH_SCALE);
            body.add(crate);
        }

        // Clay jars and grain sacks beside stalls
        const sack = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 6), sackMat);
        sack.scale.set(1.0, 0.75, 1.25);
        sack.position.set(sx + 0.28, baseY + 0.06, 0.14 * Z_DEPTH_SCALE);
        body.add(sack);

        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.14, 7), jarMat);
        jar.position.set(sx - 0.26, baseY + 0.07, 0.12 * Z_DEPTH_SCALE);
        body.add(jar);

        addLamp(THREE, body, parts, { x: sx, y: baseY + 0.40, z: 0.62 * Z_DEPTH_SCALE, color: "#FFD078" });
    });

    const { scorch, cracks } = createDamageOverlays(THREE, w, 1.7 * Z_DEPTH_SCALE, h);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, 3, 2, { kitId: kit.id, seed: 829 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
