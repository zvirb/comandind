/**
 * Faction B Petrochemical Plant (GB-B19, sprite id `b-petrochem`, 3x3 tiles).
 * DS02 NALF aesthetic: exact 3x3 obsidian apron with perimeter hazard curb,
 * mirrored layout vs `a-petrochem`: angled slate-charcoal cracking bunker (SE),
 * twin faceted hexagonal distillation cracking columns (NE), twin pressurized
 * polymer spheres with `#C084FC` plastics gauges (W), crimson-accented manifold
 * piping, and an armored north-west gas flare stack with animated flame.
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

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 681, seamCount: 3, rivetDensity: 0.72 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 682, seamCount: 3, rivetDensity: 0.62 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 683, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 684, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 685, roughness: 0.36, metalness: 0.76 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 686, roughness: 0.52, metalness: 0.64 });
    const deckMat = materials.createArmorMaterial("#353941", { seed: 687, seamCount: 3, rivetDensity: 0.25 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    const plasticsGlow = materials.createEmissiveMaterial("#C084FC", 1.6);
    const flareRed = materials.createEmissiveMaterial("#FF5518", 2.2);
    const flareCore = materials.createEmissiveMaterial("#FFDD88", 2.7);
    const laserRed = materials.createEmissiveMaterial("#FF3322", 1.45);
    const emissiveMats = [plasticsGlow, flareRed, flareCore, laserRed];
    const baseEmissiveIntensities = [1.6, 2.2, 2.7, 1.45];

    const root = new THREE.Group();

    // Exact 3x3 obsidian ground plate (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 680
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~4.242

    // Foundation plinth, perimeter hazard curb, and clean dark deck inset
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.14, fullD * 0.84), armorDark);
    plinth.position.set(0, 0.10, 0.0);
    body.add(plinth);

    const hazardApron = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.04, fullD * 0.86), hazardMat);
    hazardApron.position.set(0, 0.18, 0.0);
    body.add(hazardApron);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.05, fullD * 0.78), deckMat);
    deck.position.set(0, 0.19, 0.0);
    body.add(deck);

    // --- South-East Angled Cracking Control Bunker ---
    const bunker = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.72, 1.24), armorPrimary);
    bunker.position.set(0.62, 0.54, 0.92);
    body.add(bunker);

    const bunkerBevel = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.16, 1.08), armorHighlight);
    bunkerBevel.position.set(0.62, 0.96, 0.92);
    body.add(bunkerBevel);

    const bunkerStripe = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.10, 0.86), crimson);
    bunkerStripe.position.set(0.62, 1.06, 0.92);
    markTeam(bunkerStripe);
    body.add(bunkerStripe);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.10), darkSteel);
    door.position.set(0.62, 0.38, 1.54);
    body.add(door);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.08), laserRed);
    visor.position.set(0.62, 0.72, 1.54);
    body.add(visor);

    // --- North-East Twin Faceted Hexagonal Distillation Columns ---
    const towerSpecs = [
        [0.90, -0.78, 0.28, 1.88],
        [0.28, -0.96, 0.23, 1.62]
    ];
    for (const [tx, tz, rad, h] of towerSpecs) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.92, rad * 1.10, h, 6), armorPrimary);
        col.position.set(tx, 0.20 + h / 2, tz);
        body.add(col);

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.45, rad * 0.92, 0.26, 6), crimson);
        cap.position.set(tx, 0.20 + h + 0.12, tz);
        markTeam(cap);
        body.add(cap);

        for (const frac of [0.35, 0.65, 0.88]) {
            const band = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.08, rad + 0.08, 0.08, 6), darkSteel);
            band.position.set(tx, 0.20 + h * frac, tz);
            body.add(band);
        }
    }

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.30), metal);
    bridge.position.set(0.60, 1.56, -0.86);
    body.add(bridge);

    // --- West Twin Pressurized Polymer Storage Spheres (`#C084FC` plastics gauges) ---
    for (const [sx, sz] of [[-0.72, 0.22], [-0.72, 1.12]]) {
        for (let l = 0; l < 4; l++) {
            const a = (l / 4) * Math.PI * 2 + Math.PI / 4;
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.56, 6), darkSteel);
            leg.position.set(sx + Math.cos(a) * 0.30, 0.44, sz + Math.sin(a) * 0.30);
            body.add(leg);
        }

        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.40, 16, 12), armorHighlight);
        sphere.position.set(sx, 0.78, sz);
        body.add(sphere);

        // Team-colored equatorial collar ring
        const eqBand = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.046, 6, 18), crimson);
        eqBand.rotation.x = Math.PI / 2;
        eqBand.position.set(sx, 0.78, sz);
        markTeam(eqBand);
        body.add(eqBand);

        // Glowing purple plastics sight-gauge window
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.10), plasticsGlow);
        gauge.position.set(sx, 0.80, sz + 0.37);
        body.add(gauge);
    }

    // --- Overhead Catalytic Manifold Piping ---
    const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.72, 8), metal);
    mainPipe.rotation.z = Math.PI / 2;
    mainPipe.position.set(0.08, 0.98, -0.34);
    body.add(mainPipe);

    const dropPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.48, 8), metal);
    dropPipe.rotation.x = Math.PI / 2;
    dropPipe.position.set(-0.72, 0.98, 0.38);
    body.add(dropPipe);

    const crossPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.12, 8), darkSteel);
    crossPipe.rotation.x = Math.PI / 2;
    crossPipe.position.set(0.30, 0.68, 0.02);
    body.add(crossPipe);

    const flowRing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 10), plasticsGlow);
    flowRing.rotation.z = Math.PI / 2;
    flowRing.position.set(-0.18, 0.98, -0.34);
    body.add(flowRing);

    // --- North-West Armored Gas Flare Stack (comfortably inside headroom 2.6) ---
    const flareX = -0.84;
    const flareZ = -0.98;
    const stackBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.28, 6), armorPrimary);
    stackBase.position.set(flareX, 0.30, flareZ);
    body.add(stackBase);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.68, 6), darkSteel);
    stack.position.set(flareX, 1.24, flareZ);
    body.add(stack);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.10, 0.14, 8), metal);
    nozzle.position.set(flareX, 2.10, flareZ);
    body.add(nozzle);

    const flameGroup = new THREE.Group();
    flameGroup.position.set(flareX, 2.18, flareZ);
    body.add(flameGroup);

    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 8), flareRed);
    flameOuter.position.set(0, 0.18, 0);
    flameGroup.add(flameOuter);

    const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), flareCore);
    flameInner.position.set(0, 0.12, 0);
    flameGroup.add(flameInner);

    // Corner siren beacon on SE bunker
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), laserRed);
    beacon.position.set(1.14, 1.12, 1.40);
    body.add(beacon);

    // Scaffold, damage scorches, rubble (safe 3x3 scale)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 688);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.62, 1.14, 0.92, 0.44, false],
        [-0.72, 1.16, 0.22, 0.40, false],
        [0.90, 2.08, -0.78, 0.36, true],
        [-0.72, 1.14, 1.12, 0.42, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 449);
    rubble.scale.set(0.92, 0.92, 0.90);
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
                        if (mode === "idle") {
                            flameGroup.visible = true;
                            flameGroup.scale.set(0.75, 0.72 + Math.sin(phase) * 0.14, 0.75);
                            plasticsGlow.emissiveIntensity = 1.3 + Math.sin(phase) * 0.3;
                            laserRed.emissiveIntensity = 1.15 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            flameGroup.visible = true;
                            const flicker = f % 2 === 0 ? 1.24 : 0.96;
                            flameGroup.scale.set(1.06, flicker, 1.06);
                            flareRed.emissiveIntensity = f % 2 === 0 ? 3.0 : 2.1;
                            flareCore.emissiveIntensity = f % 2 === 1 ? 3.6 : 2.5;
                            plasticsGlow.emissiveIntensity = f % 2 === 0 ? 2.5 : 1.5;
                            laserRed.emissiveIntensity = f % 2 === 0 ? 2.5 : 0.9;
                        } else {
                            flameGroup.visible = false;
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
