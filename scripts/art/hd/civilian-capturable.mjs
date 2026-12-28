/**
 * Shared Three.js HD PBR models for CV08 1950s capturable neutral buildings (M13):
 * town-hospital (pale blue flag/lamp, NO red cross), university-lab (red brick
 * w/ tall windows, NO green dome), oil-derrick (wooden & steel lattice),
 * grain-silo, and trade-depot.
 *
 * These are the ONLY civilian buildings with an owner-colour capture flag
 * (`flag.userData.team = true`, `sheet.team.png` kept). All walls/roofs/props
 * remain realistic neutral 1947-1956 colours, no real brands, no red cross/crescent.
 * Walled buildings model all four sides via `addRearAndSideDetails`.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    addChimney,
    addDoor,
    addLamp,
    addMedicineMarker,
    addRearAndSideDetails,
    addRoof,
    addSign,
    addWaterTank,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial
} from "/hd/civilian-parts.mjs";

function makeParts() {
    return {
        body: null,
        rubble: null,
        scorch: null,
        cracks: null,
        smokePuffs: [],
        shuttersOpen: [],
        shuttersClosed: [],
        shuttersBroken: [],
        washingIntact: [],
        washingSlack: [],
        nightGlowMeshes: [],
        lampsOn: [],
        lampsOff: [],
        emissiveMats: [],
        baseEmissiveIntensities: [],
        flagPivot: null
    };
}

/**
 * Tall mast with a single team-tinted cloth capture flag (`userData.team = true`).
 * Base cloth is pale neutral grey-cream so it reads uncaptured when untinted and
 * takes the owner's colour cleanly through `sheet.team.png`.
 */
function addCaptureFlag(THREE, parent, parts, { x, y, z, poleHeight = 0.92, flagWidth = 0.38, flagHeight = 0.22 }) {
    const poleMat = new THREE.MeshStandardMaterial({ color: "#4E5358", roughness: 0.45, metalness: 0.65 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, poleHeight, 6), poleMat);
    pole.position.set(x, y + poleHeight * 0.5, z);
    parent.add(pole);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(x, y + poleHeight - flagHeight * 0.64, z);
    const flag = new THREE.Mesh(
        new THREE.BoxGeometry(flagWidth, flagHeight, 0.028),
        new THREE.MeshStandardMaterial({ color: "#DCD8CE", roughness: 0.78 })
    );
    flag.position.set(flagWidth * 0.5, 0, 0);
    flag.userData.team = true;
    flagPivot.add(flag);
    parent.add(flagPivot);
    parts.flagPivot = flagPivot;
}

function buildTownHospital(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const stoneMat = createWallMaterial(THREE, "plaster", "#E4DFD4", { seed, repeatX: 2, repeatY: 2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#B8B2A6", roughness: 0.88 });

    const w = 1.66, d = 1.28 * Z_DEPTH_SCALE, h = 1.24, cz = -0.10 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit: CIVILIAN_KITS["european-brick"], seed: seed + 5 });
    roof.group.position.set(0, baseY + h, cz);

    // Ambulance canopy porch & pale blue medicine marker (NO red cross/crescent)
    const fz = cz + d * 0.5;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.34), trimMat);
    canopy.position.set(-0.24, baseY + 0.44, fz + 0.17);
    body.add(canopy);
    addDoor(THREE, body, parts, { x: -0.24, y: baseY + 0.22, z: fz + 0.01, width: 0.34, height: 0.38, kit, doubleDoor: true, withLamp: false });
    addMedicineMarker(THREE, body, parts, { x: -0.24, y: baseY + 0.58, z: fz + 0.04 });

    for (const wx of [0.38]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.36, z: fz + 0.01, width: 0.30, height: 0.28, kit, withShutters: false });
    }
    for (const wx of [-0.52, 0.02, 0.52]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.86, z: fz + 0.01, width: 0.28, height: 0.28, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0.08, y: baseY + 1.10, z: fz + 0.06, width: 1.24, height: 0.14, text: "TOWN HOSPITAL", kit });
    addWaterTank(THREE, body, { x: -0.52, y: roof.topY - 0.18, z: cz - 0.22, kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    addCaptureFlag(THREE, body, parts, { x: 0.46, y: roof.topY - 0.18, z: cz - 0.10, poleHeight: 0.78 });

    return { w, d, h, cx: 0, cz };
}

function buildUniversityLab(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#8F4E3F", { seed, repeatX: 2, repeatY: 2 });
    const slateMat = new THREE.MeshStandardMaterial({ color: "#444950", roughness: 0.86 });

    // Red-brick university laboratory — pitched slate roof, NO green dome
    const w = 1.62, d = 1.24 * Z_DEPTH_SCALE, h = 1.28, cz = -0.10 * Z_DEPTH_SCALE;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.12, d + 0.12), slateMat);
    roof.position.set(0, baseY + h + 0.06, cz);
    body.add(roof);
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, w + 0.10, 3), slateMat);
    ridge.rotation.z = Math.PI / 2;
    ridge.scale.set(0.55, 1.0, 1.38);
    ridge.position.set(0, baseY + h + 0.24, cz);
    body.add(ridge);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.52, y: baseY + 0.22, z: fz + 0.01, width: 0.26, height: 0.38, kit, withLamp: true });
    // Tall laboratory mullioned windows along front wall
    for (const wx of [-0.04, 0.34, 0.64]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.64, z: fz + 0.01, width: 0.24, height: 0.72, kit, withShutters: false });
    }
    addSign(THREE, body, { x: 0, y: baseY + 1.12, z: fz + 0.05, width: 1.26, height: 0.14, text: "UNIVERSITY LAB", kit });
    addChimney(THREE, body, parts, { x: -0.56, y: baseY + h + 0.24, z: cz - 0.16, height: 0.48, kit });
    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    addCaptureFlag(THREE, body, parts, { x: 0.52, y: baseY + h + 0.14, z: cz - 0.06, poleHeight: 0.78 });

    return { w, d, h, cx: 0, cz };
}

function buildOilDerrick(THREE, body, parts) {
    const baseY = 0.10;
    const timberMat = new THREE.MeshStandardMaterial({ color: "#6E5238", roughness: 0.90 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#484F54", roughness: 0.50, metalness: 0.76 });
    const drumMat = new THREE.MeshStandardMaterial({ color: "#585E62", roughness: 0.56, metalness: 0.65 });

    // Tall wooden/steel lattice A-frame derrick (4 tapered corner legs + cross braces)
    const derrickH = 2.08;
    for (const lx of [-1, 1]) {
        for (const lz of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, derrickH, 0.05), timberMat);
            leg.position.set(lx * 0.19, baseY + derrickH * 0.5, lz * 0.19);
            leg.rotation.z = lx * 0.08;
            leg.rotation.x = -lz * 0.08;
            body.add(leg);
        }
    }
    // Horizontal cross-bracing rings
    for (const by of [0.52, 1.04, 1.56, 2.06]) {
        const s = 0.54 - by * 0.14;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(s, 0.035, s), steelMat);
        brace.position.set(0, baseY + by, 0);
        body.add(brace);
    }
    // Crown block pulley at top
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), steelMat);
    crown.position.set(0, baseY + derrickH + 0.04, 0);
    body.add(crown);
    // Walking beam pumpjack base + small iron oil drum
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.08), steelMat);
    beam.rotation.z = 0.18;
    beam.position.set(0.04, baseY + 0.36, 0.26);
    body.add(beam);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 10), drumMat);
    drum.position.set(-0.28, baseY + 0.11, 0.26);
    body.add(drum);
    addLamp(THREE, body, parts, { x: 0, y: baseY + derrickH + 0.14, z: 0, color: "#FF7744", scale: 0.72 });

    // Owner-colour capture flag kept well inside the 1×1 frame
    addCaptureFlag(THREE, body, parts, { x: 0.0, y: baseY + derrickH + 0.06, z: 0.0, poleHeight: 0.52, flagWidth: 0.28, flagHeight: 0.18 });
    return { w: 0.62, d: 0.62, h: derrickH, cx: 0, cz: 0 };
}

function buildGrainSilo(THREE, body, parts) {
    const baseY = 0.10;
    const concMat = new THREE.MeshStandardMaterial({ color: "#B8B2A2", roughness: 0.86, metalness: 0.10 });
    const capMat = new THREE.MeshStandardMaterial({ color: "#585E64", roughness: 0.56, metalness: 0.62 });

    // Twin riveted concrete/galvanized grain towers
    for (const sx of [-0.18, 0.18]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.38, 14), concMat);
        cyl.position.set(sx, baseY + 0.69, -0.04);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.16, 14), capMat);
        cap.position.set(sx, baseY + 1.46, -0.04);
        body.add(cyl, cap);
    }
    // Top elevator headhouse cupola bridging both silos
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.24), capMat);
    head.position.set(0, baseY + 1.56, -0.04);
    body.add(head);
    // Loading chute on front
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.18), capMat);
    chute.position.set(0, baseY + 0.14, 0.20);
    body.add(chute);
    addLamp(THREE, body, parts, { x: 0, y: baseY + 0.34, z: 0.28, color: "#FFD280", scale: 0.72 });

    addCaptureFlag(THREE, body, parts, { x: 0.08, y: baseY + 1.56, z: -0.04, poleHeight: 0.56, flagWidth: 0.28, flagHeight: 0.18 });
    return { w: 0.72, d: 0.52, h: 1.42, cx: 0, cz: -0.04 };
}

function buildTradeDepot(THREE, body, parts, kit, seed) {
    const baseY = 0.10;
    const brickMat = createWallMaterial(THREE, "brick", "#94624B", { seed, repeatX: 2, repeatY: 1 });
    const deckMat = new THREE.MeshStandardMaterial({ color: "#7E5D3D", roughness: 0.92 });
    const crateMat = new THREE.MeshStandardMaterial({ color: "#A98456", roughness: 0.90 });

    const w = 1.68, d = 1.18 * Z_DEPTH_SCALE, h = 1.06, cz = -0.18 * Z_DEPTH_SCALE;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    hall.position.set(0, baseY + h * 0.5, cz);
    body.add(hall);
    const roof = addRoof(THREE, body, { width: w + 0.08, depth: d + 0.08, baseY: baseY + h, kit: CIVILIAN_KITS["european-brick"], seed: seed + 11 });
    roof.group.position.set(0, baseY + h, cz);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.34, y: baseY + 0.26, z: fz + 0.01, width: 0.42, height: 0.46, kit, doubleDoor: true, withLamp: true });
    addDoor(THREE, body, parts, { x: 0.38, y: baseY + 0.26, z: fz + 0.01, width: 0.42, height: 0.46, kit, doubleDoor: true, withLamp: false });
    addSign(THREE, body, { x: 0, y: baseY + 0.84, z: fz + 0.05, width: 1.24, height: 0.14, text: "TRADE DEPOT", kit });

    // Raised timber loading dock with crates
    const dock = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.12, 0.34), deckMat);
    dock.position.set(0, baseY + 0.06, fz + 0.18);
    body.add(dock);
    for (const [cx, cy, czOff] of [[-0.56, 0.19, 0.18], [-0.40, 0.19, 0.20], [0.56, 0.19, 0.18]]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), crateMat);
        c.position.set(cx, baseY + cy, fz + czOff);
        body.add(c);
    }

    addRearAndSideDetails(THREE, body, parts, { x: 0, y0: baseY, z: cz, w, d, h, kit, sideWindows: 2 });
    addCaptureFlag(THREE, body, parts, { x: 0.54, y: roof.topY - 0.18, z: cz - 0.08, poleHeight: 0.78 });

    return { w, d, h, cx: 0, cz };
}

const KIND_SPECS = {
    "town-hospital": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 801, build: buildTownHospital },
    "university-lab": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 811, build: buildUniversityLab },
    "oil-derrick": { wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 821, build: buildOilDerrick },
    "grain-silo": { wTiles: 1, hTiles: 1, kitId: "plain-concrete", seed: 831, build: buildGrainSilo },
    "trade-depot": { wTiles: 2, hTiles: 2, kitId: "european-brick", seed: 841, build: buildTradeDepot }
};

export function buildCapturableBuilding(THREE, materials, { kind } = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV08 capturable building kind: ${kind}`);
    const kit = CIVILIAN_KITS[spec.kitId] || CIVILIAN_KITS["european-brick"];
    const root = new THREE.Group();
    const parts = makeParts();

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cx = 0, cz = 0 } = spec.build(THREE, body, parts, kit, spec.seed);

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    scorch.position.set(cx, 0.10, cz);
    cracks.position.set(cx, 0.10, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: spec.seed + 23 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
