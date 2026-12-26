/**
 * Faction B 1950s NALF Generator Pit (GB-W02, sprite id `b-1950-generator-pit`, 1x1 tiles).
 * Period look (1947-1956 desert field generator): square sandbagged earthen
 * pit enclosing a heavy riveted diesel generator engine block with an exposed
 * spinning flywheel (rotates & hums in `active`), patchy semi-transparent
 * desert camouflage netting draped across four thin timber corner poles, one
 * thin vertical exhaust pipe poking through the net with faint exhaust puffs,
 * and two weathered steel oil drums beside the pit rim.
 * Zero futuristic tech or green crystals.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const sandbag = materials.createArmorMaterial("#A59270", { seed: 921, seamCount: 2, rivetDensity: 0.04 });
    const pitSoil = materials.createArmorMaterial("#4A3E30", { seed: 922, seamCount: 1, rivetDensity: 0.03 });
    const oliveEngine = materials.createArmorMaterial("#5D6344", { seed: 923, seamCount: 3, rivetDensity: 0.42 });
    const rustSteel = materials.createMetalMaterial("#6E4B38", { seed: 924, roughness: 0.68, metalness: 0.50 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282B30", { seed: 925, roughness: 0.56, metalness: 0.66 });
    const timber = materials.createArmorMaterial("#6D5134", { seed: 926, seamCount: 2, rivetDensity: 0.06 });
    const drumAmber = materials.createMetalMaterial("#A86E2A", { seed: 927, roughness: 0.48, metalness: 0.55 });
    const teamAccent = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 928, seamCount: 2, rivetDensity: 0.25 });
    const netMat = new THREE.MeshStandardMaterial({
        color: "#7E744F",
        roughness: 0.94,
        metalness: 0.03,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide
    });
    const exhaustMat = new THREE.MeshStandardMaterial({
        color: "#52504C",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.44
    });

    const pilotLamp = materials.createEmissiveMaterial("#FFB347", 1.35);
    const emissiveMats = [pilotLamp];
    const baseEmissiveIntensities = [1.35];

    const root = new THREE.Group();

    // Scrappy packed-earth 1x1 footprint plate (no concrete slab)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#8A785C",
        curbColor: "#4D4030",
        seed: 920
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Dark recessed earthen pit floor
    const pitFloor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.03, 0.78), pitSoil);
    pitFloor.position.set(-0.08, 0.11, -0.04);
    body.add(pitFloor);

    // Square sandbagged earthen parapet around the pit
    function addBagRow(x, z, rotY, count, layers) {
        for (let l = 0; l < layers; l++) {
            for (let i = 0; i < count; i++) {
                const off = (i - (count - 1) * 0.5) * 0.20 + (l % 2) * 0.04;
                const bag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.13), sandbag);
                if (rotY === 0) {
                    bag.position.set(x + off, 0.15 + l * 0.09, z);
                } else {
                    bag.position.set(x, 0.15 + l * 0.09, z + off);
                }
                bag.rotation.y = rotY;
                body.add(bag);
            }
        }
    }
    addBagRow(-0.08, -0.44, 0, 4, 2); // North wall
    addBagRow(-0.08, 0.36, 0, 4, 2);  // South wall
    addBagRow(-0.42, -0.04, Math.PI / 2, 4, 2); // West wall
    addBagRow(0.26, -0.04, Math.PI / 2, 3, 2);  // East wall (shortened slightly for drums)

    // --- Riveted Diesel Generator Engine Block ---
    const genGroup = new THREE.Group();
    genGroup.position.set(-0.10, 0.12, -0.04);
    body.add(genGroup);

    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.38), darkSteel);
    skid.position.set(0, 0.03, 0);
    genGroup.add(skid);

    const block = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.28), oliveEngine);
    block.position.set(-0.02, 0.18, 0);
    genGroup.add(block);

    // Team-marked painted identification hood stripe
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.30), teamAccent);
    hoodStripe.position.set(-0.02, 0.31, 0);
    markTeam(hoodStripe);
    genGroup.add(hoodStripe);

    // Dynamo drum attached to engine block
    const dynamo = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 12), rustSteel);
    dynamo.rotation.z = Math.PI / 2;
    dynamo.position.set(0.20, 0.17, 0);
    genGroup.add(dynamo);

    // Exposed cast-iron spinning flywheel (animates in idle/active)
    const flywheelPivot = new THREE.Group();
    flywheelPivot.position.set(-0.22, 0.17, 0);
    genGroup.add(flywheelPivot);
    const wheelRim = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), darkSteel);
    wheelRim.rotation.z = Math.PI / 2;
    flywheelPivot.add(wheelRim);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.03), rustSteel);
    flywheelPivot.add(spoke);

    // Tiny glowing amber power pilot lamp on control box
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), pilotLamp);
    lamp.position.set(0.18, 0.30, 0.12);
    genGroup.add(lamp);

    // --- Four Thin Timber Corner Poles & Draped Camo Netting ---
    const netCorners = [
        [-0.44, -0.46],
        [0.26, -0.46],
        [-0.44, 0.38],
        [0.26, 0.38]
    ];
    for (const [px, pz] of netCorners) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.56, 6), timber);
        pole.position.set(px, 0.36, pz);
        body.add(pole);
    }
    const netRoof = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.02, 0.90), netMat);
    netRoof.position.set(-0.09, 0.62, -0.04);
    netRoof.rotation.z = 0.06;
    netRoof.rotation.x = -0.04;
    body.add(netRoof);

    // Team-marked canvas corner flap on the net roof for 50% zoom readability
    const teamFlap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.026, 0.22), teamAccent);
    teamFlap.position.set(-0.22, 0.64, 0.16);
    teamFlap.rotation.z = 0.06;
    markTeam(teamFlap);
    body.add(teamFlap);

    // --- One Thin Vertical Exhaust Pipe Poking Through the Net ---
    const exX = 0.02;
    const exZ = -0.22;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.60, 8), rustSteel);
    pipe.position.set(exX, 0.58, exZ);
    body.add(pipe);
    const pipeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 8), darkSteel);
    pipeCap.position.set(exX, 0.90, exZ);
    body.add(pipeCap);

    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 5), exhaustMat);
    puff.position.set(exX, 0.96, exZ);
    body.add(puff);

    // --- Two Weathered Steel Oil Drums Beside the Pit ---
    for (const [dx, dz, mat, band] of [
        [0.34, 0.34, drumAmber, false],
        [0.36, 0.08, rustSteel, true]
    ]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 10), mat);
        drum.position.set(dx, 0.23, dz);
        body.add(drum);
        if (band) {
            const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.06, 10), teamAccent);
            stripe.position.set(dx, 0.25, dz);
            markTeam(stripe);
            body.add(stripe);
        }
    }

    // Scaffold, damage scorches, rubble (1x1 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.72, 930);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.10, 0.42, -0.04, 0.24, false],
        [0.32, 0.28, 0.20, 0.20, false],
        [0.02, 0.64, -0.18, 0.26, true],
        [-0.28, 0.32, 0.24, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 931);
    rubble.scale.set(0.88, 0.85, Math.min(0.88, (fullD - 0.1) / fullD));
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
                        const t = f / Math.max(1, total);
                        const phase = t * Math.PI * 2;
                        if (mode === "active") {
                            flywheelPivot.rotation.x = phase * 2;
                            genGroup.position.y = 0.12 + (f % 2 === 0 ? 0.012 : -0.004);
                            puff.visible = true;
                            puff.position.set(exX + t * 0.12, 0.94 + t * 0.16, exZ - t * 0.04);
                            const sc = 0.7 + t * 0.6;
                            puff.scale.set(sc, sc * 0.75, sc);
                            pilotLamp.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.0;
                        } else if (mode === "idle") {
                            flywheelPivot.rotation.x = phase;
                            genGroup.position.y = 0.12;
                            puff.visible = true;
                            puff.position.set(exX + t * 0.06, 0.93 + t * 0.08, exZ);
                            puff.scale.set(0.65, 0.55, 0.65);
                            pilotLamp.emissiveIntensity = 1.35;
                        } else {
                            flywheelPivot.rotation.x = 0;
                            genGroup.position.y = 0.12;
                            puff.visible = false;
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
