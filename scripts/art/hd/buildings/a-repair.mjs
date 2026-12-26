/**
 * Faction A Repair Facility (GA-B08, sprite id `a-repair`, 5x5 tiles per Q56).
 * DS02 UNCC aesthetic: massive 5x5 concrete apron (`240x240 px`) with a wide open
 * central recessed armored vehicle repair platform sized for a 4-tile MCV/builder,
 * framed by hazard stripes, hydraulic lift rails, a floor repair-cross emblem,
 * a sandy-gold control workshop bay on the north-west flank, an overhead steel
 * gantry arch, and twin articulated welding/crane arms.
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
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 451, seamCount: 4, rivetDensity: 0.85 });
    const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 452, seamCount: 3, rivetDensity: 0.65 });
    const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 453, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 454, roughness: 0.40, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 455, roughness: 0.54, metalness: 0.60 });
    const platformMat = materials.createArmorMaterial("#3B3F46", { seed: 456, seamCount: 3, rivetDensity: 0.25 });
    const markYellow = materials.createArmorMaterial("#E5B82E", { seed: 457, seamCount: 1, rivetDensity: 0.0 });
    const glass = materials.createGlassMaterial(pal.accent || "#3BA4E8");
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#292D32");

    const weldWhite = materials.createEmissiveMaterial("#C8F2FF", 2.8);
    const weldCyan = materials.createEmissiveMaterial("#48C8FF", 1.9);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.65);
    const emissiveMats = [weldWhite, weldCyan, beaconAmber];
    const baseEmissiveIntensities = [2.8, 1.9, 1.65];

    const root = new THREE.Group();

    // Exact 5x5 concrete apron (240x240 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#65686D",
        curbColor: "#2B2E33",
        seed: 450
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~7.071

    // --- Open central recessed vehicle repair platform (fits a 4-tile MCV/builder) ---
    const padX = 0.44;
    const padZ = 0.28;
    const padW = 3.16;
    const padD = 4.92;

    const padDeck = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.14, padD), platformMat);
    padDeck.position.set(padX, 0.09, padZ);
    body.add(padDeck);

    // Bold hazard perimeter curbs flanking east, south & north edges of the repair bay
    const hazSouth = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.16, 0.10, 0.22), hazardMat);
    hazSouth.position.set(padX, 0.16, padZ + padD * 0.5 + 0.08);
    body.add(hazSouth);

    const hazNorth = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.16, 0.10, 0.22), hazardMat);
    hazNorth.position.set(padX, 0.16, padZ - padD * 0.5 - 0.08);
    body.add(hazNorth);

    const hazEast = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, padD), hazardMat);
    hazEast.position.set(padX + padW * 0.5 + 0.08, 0.16, padZ);
    body.add(hazEast);

    // Recessed hydraulic lift guide rails along the pad
    for (const rx of [-0.94, 0.94]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, padD - 0.72), metal);
        rail.position.set(padX + rx, 0.175, padZ);
        body.add(rail);
    }

    // Crisp yellow repair cross emblem centered on the open pad floor
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.035, 0.34), markYellow);
    crossH.position.set(padX, 0.172, padZ);
    body.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 1.38), markYellow);
    crossV.position.set(padX, 0.172, padZ);
    body.add(crossV);

    // Subtle team-colored bumper curbs on east flank of the repair pad
    for (const sz of [-1.42, 1.42]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 1.32), armorHighlight);
        trim.position.set(padX + padW * 0.5 + 0.18, 0.16, padZ + sz);
        markTeam(trim);
        body.add(trim);
    }

    // --- North-west flank: Fortified sandy-gold workshop & control bay ---
    const shopX = -1.66;
    const shopZ = -0.30;

    const shopPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.20, fullD * 0.76), armorDark);
    shopPlinth.position.set(shopX, 0.12, shopZ);
    body.add(shopPlinth);

    const shopBody = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.06, fullD * 0.68), armorPrimary);
    shopBody.position.set(shopX, 0.72, shopZ);
    body.add(shopBody);

    // Recessed tool-bay door & glass telemetry strip facing east toward the repair pad
    const toolDoor = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.68, 1.48), darkSteel);
    toolDoor.position.set(shopX + 0.54, 0.54, shopZ + 0.42);
    body.add(toolDoor);

    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.62), hazardMat);
    doorHeader.position.set(shopX + 0.54, 0.94, shopZ + 0.42);
    body.add(doorHeader);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 1.66), glass);
    visor.position.set(shopX + 0.54, 0.88, shopZ - 1.18);
    body.add(visor);

    // Team-colored workshop roof plates
    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, fullD * 0.60), armorHighlight);
    roofPlate.position.set(shopX, 1.30, shopZ);
    markTeam(roofPlate);
    body.add(roofPlate);

    // Structural roof ribs & elevated control cab on NW corner
    for (const rz of [-1.62, -0.54, 0.54, 1.62]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.10, 0.18), metal);
        rib.position.set(shopX, 1.32, shopZ + rz);
        body.add(rib);
    }

    const ctrlCab = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 1.08), armorPrimary);
    ctrlCab.position.set(shopX - 0.04, 1.62, -1.68);
    body.add(ctrlCab);

    const ctrlVisor = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 0.86), glass);
    ctrlVisor.position.set(shopX - 0.02, 1.66, -1.68);
    body.add(ctrlVisor);

    const ctrlRoof = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.98), armorHighlight);
    ctrlRoof.position.set(shopX - 0.04, 1.92, -1.68);
    markTeam(ctrlRoof);
    body.add(ctrlRoof);

    // --- Overhead gantry bridge spanning north side of repair bay ---
    const gantryZ = -0.82;
    const eastLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.02, 0.48), darkSteel);
    eastLeg.position.set(padX + padW * 0.5 + 0.14, 1.08, gantryZ);
    body.add(eastLeg);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.30, 0.52), metal);
    beam.position.set(0.18, 2.08, gantryZ);
    body.add(beam);

    const archShield = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.18, 0.58), armorHighlight);
    archShield.position.set(0.38, 2.24, gantryZ);
    markTeam(archShield);
    body.add(archShield);

    // Twin articulated overhead welding / crane arms reaching out over the pad
    const armPivots = [];
    const sparkMeshes = [];
    for (let i = 0; i < 2; i++) {
        const ax = -0.34 + i * 1.44;
        const pivot = new THREE.Group();
        pivot.position.set(ax, 1.92, gantryZ + 0.16);
        body.add(pivot);

        const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 10), darkSteel);
        pivot.add(joint);

        const boom = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.24), armorPrimary);
        boom.position.set(0, -0.22, 0.58);
        boom.rotation.x = 0.28;
        pivot.add(boom);

        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.24, 8), darkSteel);
        head.position.set(0, -0.46, 1.12);
        pivot.add(head);

        const nozzleGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), weldCyan);
        nozzleGlow.position.set(0, -0.58, 1.12);
        pivot.add(nozzleGlow);

        const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), weldWhite);
        spark.position.set(0, -0.74, 1.12);
        spark.visible = false;
        pivot.add(spark);

        armPivots.push(pivot);
        sparkMeshes.push(spark);
    }

    // Corner caution beacon bollards
    for (const [bx, bz] of [[2.16, 2.94], [2.16, -2.56], [-2.12, 2.94], [-1.70, -2.30]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.58, 8), darkSteel);
        post.position.set(bx, 0.36, bz);
        body.add(post);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), beaconAmber);
        beacon.position.set(bx, 0.72, bz);
        body.add(beacon);
    }

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 458);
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
                            beaconAmber.emissiveIntensity = 1.2 + Math.sin(phase) * 0.4;
                        } else if (mode === "active") {
                            armPivots[0].rotation.y = Math.sin(phase) * 0.34;
                            armPivots[1].rotation.y = -Math.sin(phase + 0.8) * 0.34;
                            sparkMeshes[0].visible = f % 2 === 0;
                            sparkMeshes[1].visible = f % 2 === 1;
                            weldWhite.emissiveIntensity = 3.6;
                            weldCyan.emissiveIntensity = 2.8;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.85;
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
