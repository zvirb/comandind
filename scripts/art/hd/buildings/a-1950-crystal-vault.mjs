/**
 * Faction A 1950s UNCC Lead-Lined Vault (GA-W17, sprite id `a-1950-crystal-vault`, 2x2 tiles).
 * Real-world inspiration: 1947-1956 reinforced earth-covered ammunition bunkers.
 * Stores Cherenkovite safely: no leak when hit.
 * - Exact 2x2 concrete/earth compound pad with a half-buried poured-concrete vault dome
 *   and compacted turf/earth berms sloping around its north, east, and west flanks
 *   (apex <= 0.94 inside `headroomTiles: 1.0`).
 * - Heavy south concrete retaining headwall with angled wing walls and a team-marked
 *   parapet brow band.
 * - Massive circular cast-steel bank-vault door with heavy side hinges, spoked brass
 *   locking wheel, and yellow/black hazard warning stripes on jambs, lintel, and apron.
 * - Small lead-glass inspection port glowing faint GT09 blue (`#0E94F5`, NEVER green)
 *   plus a low mushroom exhaust vent cap and amber warning beacon on the dome crest.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#7D8079", { seed: 3151, seamCount: 4, rivetDensity: 0.14 });
    const concreteDark = materials.createArmorMaterial("#4F534E", { seed: 3152, seamCount: 3, rivetDensity: 0.14 });
    const earth = materials.createArmorMaterial("#6D614B", { seed: 3153, seamCount: 2, rivetDensity: 0.04 });
    const turf = materials.createArmorMaterial("#5D664B", { seed: 3154, seamCount: 2, rivetDensity: 0.03 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 3155, seamCount: 2, rivetDensity: 0.30 });
    const steel = materials.createMetalMaterial("#454C52", { seed: 3156, roughness: 0.44, metalness: 0.76 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 3157, roughness: 0.52, metalness: 0.74 });
    const brass = materials.createMetalMaterial("#C2A04E", { seed: 3158, roughness: 0.30, metalness: 0.84 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#24272B");

    const sightBlue = materials.createEmissiveMaterial("#0E94F5", 1.55);
    const beaconAmber = materials.createEmissiveMaterial("#FFB84D", 1.45);
    const emissiveMats = [sightBlue, beaconAmber];
    const baseEmissiveIntensities = [1.55, 1.45];

    const root = new THREE.Group();

    // Heavy 2x2 concrete/earth compound pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#62655F",
        curbColor: "#2C2E2B",
        seed: 3150
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Half-Buried Poured-Concrete Vault Dome & Sloped Earth/Turf Berms ---
    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.76, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        concrete
    );
    dome.scale.set(1.06, 0.90, 1.24);
    dome.position.set(0, 0.08, -0.26);
    body.add(dome);

    // Earth/turf retaining berm mounds wrapping N, E, W flanks of the dome
    const bermSpecs = [
        [0, 0.18, -0.96, 1.55, 0.44, 0.65, turf],
        [-0.68, 0.18, -0.34, 0.54, 0.46, 1.20, earth],
        [0.68, 0.18, -0.34, 0.54, 0.46, 1.20, earth],
        [-0.56, 0.24, -0.78, 0.66, 0.48, 0.68, turf],
        [0.56, 0.24, -0.78, 0.66, 0.48, 0.68, turf]
    ];
    for (const [bx, by, bz, sx, sy, sz, mat] of bermSpecs) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.50, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
        mound.scale.set(sx, sy, sz);
        mound.position.set(bx, by - 0.12, bz);
        body.add(mound);
    }

    // --- South Concrete Retaining Headwall & Angled Wing Walls ---
    const headZ = 0.54;
    const headWall = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.72, 0.26), concrete);
    headWall.position.set(0, 0.42, headZ);
    body.add(headWall);

    const headCap = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.08, 0.34), concreteDark);
    headCap.position.set(0, 0.80, headZ);
    body.add(headCap);

    // Bold team-marked parapet brow band along concrete headwall
    const teamBrow = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.10, 0.10), bunkerHi);
    teamBrow.position.set(0, 0.86, headZ + 0.10);
    markTeam(teamBrow);
    body.add(teamBrow);

    // Angled retaining wing walls flanking concrete threshold apron
    for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.54), concreteDark);
        wing.position.set(side * 0.70, 0.30, headZ + 0.30);
        wing.rotation.y = side * -0.22;
        body.add(wing);
    }

    // Yellow/black hazard warning threshold apron & jamb/lintel trim
    const apronStripe = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.03, 0.22), hazardMat);
    apronStripe.position.set(0, 0.085, headZ + 0.28);
    body.add(apronStripe);
    const lintelStripe = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.09, 0.05), hazardMat);
    lintelStripe.position.set(0, 0.71, headZ + 0.135);
    body.add(lintelStripe);
    for (const side of [-1, 1]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.58, 0.05), hazardMat);
        jamb.position.set(side * 0.38, 0.38, headZ + 0.135);
        body.add(jamb);
    }

    // --- Massive Circular Cast-Steel Bank-Vault Door ---
    const doorFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.08, 22), darkSteel);
    doorFrame.rotation.x = Math.PI * 0.5;
    doorFrame.position.set(0, 0.39, headZ + 0.13);
    body.add(doorFrame);
    const doorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.09, 22), steel);
    doorDisc.rotation.x = Math.PI * 0.5;
    doorDisc.position.set(0, 0.39, headZ + 0.16);
    body.add(doorDisc);
    // Spoked brass locking wheel
    const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 16), brass);
    wheelRing.position.set(0, 0.39, headZ + 0.225);
    body.add(wheelRing);
    for (let i = 0; i < 3; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.02), brass);
        spoke.rotation.z = (i * Math.PI) / 3;
        spoke.position.set(0, 0.39, headZ + 0.225);
        body.add(spoke);
    }
    // Heavy side hinge barrels
    for (const hy of [0.28, 0.50]) {
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 8), darkSteel);
        hinge.position.set(-0.30, hy, headZ + 0.18);
        body.add(hinge);
    }

    // --- GT09 Blue Lead-Glass Inspection Port (NEVER green!) ---
    const portRing = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.05, 12), darkSteel);
    portRing.rotation.x = Math.PI * 0.5;
    portRing.position.set(0.54, 0.46, headZ + 0.13);
    body.add(portRing);
    const portGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.06, 12), sightBlue);
    portGlass.rotation.x = Math.PI * 0.5;
    portGlass.position.set(0.54, 0.46, headZ + 0.135);
    body.add(portGlass);

    // --- Low Mushroom Exhaust Vent Cap & Amber Warning Beacon on Dome Crest ---
    const ventStem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 12), concreteDark);
    ventStem.position.set(-0.18, 0.78, -0.26);
    body.add(ventStem);
    const ventCap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 14), darkSteel);
    ventCap.position.set(-0.18, 0.89, -0.26);
    body.add(ventCap);

    const bStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.16, 8), darkSteel);
    bStem.position.set(0.24, 0.78, -0.18);
    body.add(bStem);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), beaconAmber);
    beacon.position.set(0.24, 0.88, -0.18);
    body.add(beacon);

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.92, 3159);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.26, 0.76, -0.10, 0.34, false],
        [0.34, 0.72, 0.24, 0.30, false],
        [0.06, 0.78, -0.26, 0.38, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3160);
    rubble.scale.set(0.90, 0.84, Math.min(0.88, (fullD - 0.08) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            applyStandardBuildingState(
                {
                    body,
                    scaffold,
                    rubble,
                    lightScorch,
                    heavyScorch,
                    emissiveMats,
                    baseEmissiveIntensities,
                    animateMotion(mode, f, total) {
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "active") {
                            sightBlue.emissiveIntensity = 1.55 + 0.65 * Math.sin(phase);
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.70;
                        } else if (mode === "idle") {
                            sightBlue.emissiveIntensity = 1.55;
                            beaconAmber.emissiveIntensity = 1.45;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
