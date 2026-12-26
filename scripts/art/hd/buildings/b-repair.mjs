/**
 * Faction B Repair Facility (GB-B08, sprite id `b-repair`, 5x5 tiles per Q56).
 * DS02 NALF aesthetic: exact 5x5 lightened slate/obsidian armored apron (`240x240 px`)
 * with a huge open central octagonal-bordered vehicle servicing pad, hazard stripes,
 * hydraulic lift rails, angled stealth workshop bay on the north-west flank, heavy
 * servicing gantry arch, and twin articulated hydraulic welding arms with bright
 * orange plasma sparks when active.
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

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 651, seamCount: 3, rivetDensity: 0.72 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 652, seamCount: 3, rivetDensity: 0.6 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 653, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 654, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 655, roughness: 0.40, metalness: 0.74 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 656, roughness: 0.54, metalness: 0.62 });
    const platformMat = materials.createArmorMaterial("#33373E", { seed: 657, seamCount: 3, rivetDensity: 0.2 });
    const glass = materials.createGlassMaterial("#E03B2E");
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    const weldOrange = materials.createEmissiveMaterial("#FF8822", 2.8);
    const weldCore = materials.createEmissiveMaterial("#FFE088", 3.2);
    const beaconRed = materials.createEmissiveMaterial("#FF3322", 1.65);
    const emissiveMats = [weldOrange, weldCore, beaconRed];
    const baseEmissiveIntensities = [2.8, 3.2, 1.65];

    const root = new THREE.Group();

    // Exact 5x5 obsidian/slate concrete apron (240x240 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 650
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~7.071

    // --- Open central recessed vehicle servicing pad (fits a 4-tile MCV/builder) ---
    const padX = 0.44;
    const padZ = 0.28;
    const padW = 3.16;
    const padD = 4.92;

    const padDeck = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.14, padD), platformMat);
    padDeck.position.set(padX, 0.09, padZ);
    body.add(padDeck);

    // Hazard perimeter curbs framing east, south & north edges
    const hazSouth = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.16, 0.10, 0.22), hazardMat);
    hazSouth.position.set(padX, 0.16, padZ + padD * 0.5 + 0.08);
    body.add(hazSouth);

    const hazNorth = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.16, 0.10, 0.22), hazardMat);
    hazNorth.position.set(padX, 0.16, padZ - padD * 0.5 - 0.08);
    body.add(hazNorth);

    const hazEast = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, padD), hazardMat);
    hazEast.position.set(padX + padW * 0.5 + 0.08, 0.16, padZ);
    body.add(hazEast);

    // Recessed hydraulic lift rails
    for (const rx of [-0.94, 0.94]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, padD - 0.72), metal);
        rail.position.set(padX + rx, 0.175, padZ);
        body.add(rail);
    }

    // Brushed octagonal centering ring + ember repair cross on the open deck
    const centerRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.055, 6, 8), armorHighlight);
    centerRing.rotation.x = Math.PI / 2;
    centerRing.rotation.z = Math.PI / 8;
    centerRing.position.set(padX, 0.175, padZ);
    body.add(centerRing);

    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.035, 0.28), weldOrange);
    crossH.position.set(padX, 0.172, padZ);
    body.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 1.24), weldOrange);
    crossV.position.set(padX, 0.172, padZ);
    body.add(crossV);

    // Team-colored bumper trims along east flank of the pad
    for (const sz of [-1.42, 1.42]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 1.32), crimson);
        trim.position.set(padX + padW * 0.5 + 0.18, 0.16, padZ + sz);
        markTeam(trim);
        body.add(trim);
    }

    // --- North-west flank: Angled stealth workshop bay ---
    const shopX = -1.66;
    const shopZ = -0.30;

    const shopPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.20, fullD * 0.76), armorDark);
    shopPlinth.position.set(shopX, 0.12, shopZ);
    body.add(shopPlinth);

    const shopBody = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.02, fullD * 0.68), armorPrimary);
    shopBody.position.set(shopX, 0.70, shopZ);
    body.add(shopBody);

    // Sloped stealth upper armor shoulder
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.24, fullD * 0.64), armorHighlight);
    shoulder.position.set(shopX - 0.04, 1.18, shopZ);
    body.add(shoulder);

    // East-facing recessed tool-bay door & crimson glass visor
    const toolDoor = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.64, 1.46), darkSteel);
    toolDoor.position.set(shopX + 0.54, 0.52, shopZ + 0.42);
    body.add(toolDoor);

    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.60), hazardMat);
    doorHeader.position.set(shopX + 0.54, 0.90, shopZ + 0.42);
    body.add(doorHeader);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 1.62), glass);
    visor.position.set(shopX + 0.54, 0.86, shopZ - 1.18);
    body.add(visor);

    // Team-colored workshop roof plates
    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, fullD * 0.58), crimson);
    roofPlate.position.set(shopX, 1.34, shopZ);
    markTeam(roofPlate);
    body.add(roofPlate);

    // Elevated hexagonal stealth control pod on NW corner
    const ctrlPod = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.54, 6), armorPrimary);
    ctrlPod.position.set(shopX - 0.04, 1.64, -1.68);
    body.add(ctrlPod);

    const ctrlVisor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.56), glass);
    ctrlVisor.position.set(shopX + 0.02, 1.68, -1.68);
    body.add(ctrlVisor);

    const ctrlCap = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.46, 0.10, 6), crimson);
    ctrlCap.position.set(shopX - 0.04, 1.94, -1.68);
    markTeam(ctrlCap);
    body.add(ctrlCap);

    // --- Overhead heavy servicing gantry bridge ---
    const gantryZ = -0.82;
    const eastLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.02, 0.48), darkSteel);
    eastLeg.position.set(padX + padW * 0.5 + 0.14, 1.08, gantryZ);
    body.add(eastLeg);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.30, 0.52), metal);
    beam.position.set(0.18, 2.08, gantryZ);
    body.add(beam);

    const archShield = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.18, 0.58), crimson);
    archShield.position.set(0.38, 2.24, gantryZ);
    markTeam(archShield);
    body.add(archShield);

    // Twin articulated hydraulic welding arms reaching over the open bay
    const armPivots = [];
    const sparkMeshes = [];
    for (let i = 0; i < 2; i++) {
        const ax = -0.34 + i * 1.44;
        const pivot = new THREE.Group();
        pivot.position.set(ax, 1.92, gantryZ + 0.16);
        body.add(pivot);

        const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 10), darkSteel);
        pivot.add(joint);

        const boom = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.24), armorHighlight);
        boom.position.set(0, -0.22, 0.58);
        boom.rotation.x = 0.28;
        pivot.add(boom);

        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.24, 8), darkSteel);
        head.position.set(0, -0.46, 1.12);
        pivot.add(head);

        const nozzleGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), weldOrange);
        nozzleGlow.position.set(0, -0.58, 1.12);
        pivot.add(nozzleGlow);

        const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), weldCore);
        spark.position.set(0, -0.74, 1.12);
        spark.visible = false;
        pivot.add(spark);

        armPivots.push(pivot);
        sparkMeshes.push(spark);
    }

    // Corner warning beacon bollards
    for (const [bx, bz] of [[2.16, 2.94], [2.16, -2.56], [-2.12, 2.94], [-1.70, -2.30]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.58, 8), darkSteel);
        post.position.set(bx, 0.36, bz);
        body.add(post);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), beaconRed);
        beacon.position.set(bx, 0.72, bz);
        body.add(beacon);
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 658);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-1.56, 1.48, 0.22, 0.62, false],
        [0.42, 0.28, 0.56, 0.78, true],
        [0.36, 2.34, -0.76, 0.52, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 459);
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
                            armPivots[0].rotation.y = Math.sin(phase) * 0.18;
                            armPivots[1].rotation.y = -Math.sin(phase) * 0.18;
                            sparkMeshes[0].visible = false;
                            sparkMeshes[1].visible = false;
                            weldOrange.emissiveIntensity = 1.0 + Math.sin(phase) * 0.35;
                            beaconRed.emissiveIntensity = 1.2 + Math.sin(phase) * 0.45;
                        } else if (mode === "active") {
                            armPivots[0].rotation.y = Math.sin(phase) * 0.34;
                            armPivots[1].rotation.y = -Math.sin(phase + 0.8) * 0.34;
                            sparkMeshes[0].visible = f % 2 === 0;
                            sparkMeshes[1].visible = f % 2 === 1;
                            weldOrange.emissiveIntensity = 2.9;
                            weldCore.emissiveIntensity = 3.6;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.85;
                        } else {
                            armPivots[0].rotation.y = 0;
                            armPivots[1].rotation.y = 0;
                            sparkMeshes[0].visible = false;
                            sparkMeshes[1].visible = false;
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
