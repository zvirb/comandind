/**
 * Faction A Petrochemical Plant (GA-B19, sprite id `a-petrochem`, 3x3 tiles).
 * DS02 UNCC aesthetic: exact 3x3 industrial concrete apron supporting twin
 * sandy-gold & steel distillation cracking columns, twin spherical polymer
 * storage tanks with `#C084FC` plastics sight-gauges, diesel-to-plastics
 * overhead manifold piping, a team-marked cracking lab bunker, hazard loading
 * apron, and a north-east gas flare stack with animated flame.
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
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 481, seamCount: 3, rivetDensity: 0.72 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 482, seamCount: 3, rivetDensity: 0.62 });
    const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 483, seamCount: 3, rivetDensity: 0.55 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 484, roughness: 0.40, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 485, roughness: 0.54, metalness: 0.62 });
    const tankSteel = materials.createMetalMaterial("#B8BCC2", { seed: 486, roughness: 0.34, metalness: 0.74 });
    const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");

    const plasticsGlow = materials.createEmissiveMaterial("#C084FC", 1.55);
    const flareAmber = materials.createEmissiveMaterial("#FF8818", 2.1);
    const flareCore = materials.createEmissiveMaterial("#FFEE88", 2.6);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.4);
    const emissiveMats = [plasticsGlow, flareAmber, flareCore, beaconAmber];
    const baseEmissiveIntensities = [1.55, 2.1, 2.6, 1.4];

    const root = new THREE.Group();

    // Exact 3x3 concrete apron (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#616468",
        curbColor: "#282C31",
        seed: 480
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~4.242

    // Low concrete foundation pad & hazard perimeter curb
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.14, fullD * 0.84), darkSteel);
    plinth.position.set(0, 0.10, 0.0);
    body.add(plinth);

    const hazardApron = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.04, fullD * 0.86), hazardMat);
    hazardApron.position.set(0, 0.18, 0.0);
    body.add(hazardApron);

    const deckMat = materials.createArmorMaterial("#484C52", { seed: 487, seamCount: 3, rivetDensity: 0.25 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.05, fullD * 0.78), deckMat);
    deck.position.set(0, 0.19, 0.0);
    body.add(deck);

    // --- South-West Cracking Control & Lab Bunker ---
    const bunker = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.78, 1.24), armorPrimary);
    bunker.position.set(-0.62, 0.56, 0.92);
    body.add(bunker);

    const bunkerRoof = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 1.12), armorHighlight);
    bunkerRoof.position.set(-0.62, 1.00, 0.92);
    markTeam(bunkerRoof);
    body.add(bunkerRoof);

    // Front bay shutter & amber control slit
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 0.10), darkSteel);
    door.position.set(-0.62, 0.40, 1.54);
    body.add(door);

    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.08), beaconAmber);
    slit.position.set(-0.62, 0.74, 1.54);
    body.add(slit);

    // --- Twin North-West Tall Distillation Cracking Columns ---
    const towerSpecs = [
        [-0.90, -0.78, 0.28, 1.88],
        [-0.30, -0.96, 0.23, 1.62]
    ];
    for (const [tx, tz, rad, h] of towerSpecs) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.06, h, 14), armorMid);
        col.position.set(tx, 0.20 + h / 2, tz);
        body.add(col);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), armorHighlight);
        cap.position.set(tx, 0.20 + h, tz);
        markTeam(cap);
        body.add(cap);

        // Catwalk collar bands
        for (const frac of [0.35, 0.65, 0.88]) {
            const band = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.08, rad + 0.08, 0.08, 12), darkSteel);
            band.position.set(tx, 0.20 + h * frac, tz);
            body.add(band);
        }
    }

    // Elevated walkway bridge linking the two cracking columns
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.30), metal);
    bridge.position.set(-0.60, 1.56, -0.86);
    body.add(bridge);

    // --- Twin Spherical Polymer Storage Tanks (east side, `#C084FC` plastics gauges) ---
    for (const [sx, sz] of [[0.72, 0.22], [0.72, 1.12]]) {
        // Steel tripod support legs
        for (let l = 0; l < 4; l++) {
            const a = (l / 4) * Math.PI * 2 + Math.PI / 4;
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.56, 6), darkSteel);
            leg.position.set(sx + Math.cos(a) * 0.30, 0.44, sz + Math.sin(a) * 0.30);
            body.add(leg);
        }

        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.40, 16, 12), tankSteel);
        sphere.position.set(sx, 0.78, sz);
        body.add(sphere);

        // Team-colored equatorial tank band
        const eqBand = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.045, 6, 18), armorHighlight);
        eqBand.rotation.x = Math.PI / 2;
        eqBand.position.set(sx, 0.78, sz);
        markTeam(eqBand);
        body.add(eqBand);

        // Glowing purple plastics sight-gauge ring / window on front face
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.10), plasticsGlow);
        gauge.position.set(sx, 0.80, sz + 0.37);
        body.add(gauge);
    }

    // --- Diesel-to-Plastics Overhead Manifold Piping ---
    const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.72, 8), metal);
    mainPipe.rotation.z = Math.PI / 2;
    mainPipe.position.set(-0.08, 0.98, -0.34);
    body.add(mainPipe);

    const dropPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.48, 8), metal);
    dropPipe.rotation.x = Math.PI / 2;
    dropPipe.position.set(0.72, 0.98, 0.38);
    body.add(dropPipe);

    const crossPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.12, 8), metal);
    crossPipe.rotation.x = Math.PI / 2;
    crossPipe.position.set(-0.30, 0.68, 0.02);
    body.add(crossPipe);

    // Subtle polymer glow collar on the main transfer pipe
    const flowRing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 10), plasticsGlow);
    flowRing.rotation.z = Math.PI / 2;
    flowRing.position.set(0.18, 0.98, -0.34);
    body.add(flowRing);

    // --- North-East Gas Flare Stack (comfortably inside headroom 2.6) ---
    const flareX = 0.84;
    const flareZ = -0.98;
    const stackBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 0.28, 8), armorPrimary);
    stackBase.position.set(flareX, 0.30, flareZ);
    body.add(stackBase);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 1.68, 10), darkSteel);
    stack.position.set(flareX, 1.24, flareZ);
    body.add(stack);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.10, 0.14, 10), metal);
    nozzle.position.set(flareX, 2.10, flareZ);
    body.add(nozzle);

    // Animated gas flare flame
    const flameGroup = new THREE.Group();
    flameGroup.position.set(flareX, 2.18, flareZ);
    body.add(flameGroup);

    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 8), flareAmber);
    flameOuter.position.set(0, 0.18, 0);
    flameGroup.add(flameOuter);

    const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), flareCore);
    flameInner.position.set(0, 0.12, 0);
    flameGroup.add(flameInner);

    // Corner safety beacon on SW bunker
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), beaconAmber);
    beacon.position.set(-1.14, 1.14, 1.40);
    body.add(beacon);

    // Scaffold, damage scorches, rubble (safe 3x3 scale)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 488);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.62, 1.12, 0.92, 0.44, false],
        [0.72, 1.16, 0.22, 0.40, false],
        [-0.90, 2.04, -0.78, 0.36, true],
        [0.72, 1.14, 1.12, 0.42, true]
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
                            plasticsGlow.emissiveIntensity = 1.25 + Math.sin(phase) * 0.3;
                            beaconAmber.emissiveIntensity = 1.1 + Math.sin(phase) * 0.35;
                        } else if (mode === "active") {
                            flameGroup.visible = true;
                            const flicker = f % 2 === 0 ? 1.22 : 0.96;
                            flameGroup.scale.set(1.05, flicker, 1.05);
                            flareAmber.emissiveIntensity = f % 2 === 0 ? 2.9 : 2.1;
                            flareCore.emissiveIntensity = f % 2 === 1 ? 3.5 : 2.5;
                            plasticsGlow.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.5;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.9;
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
