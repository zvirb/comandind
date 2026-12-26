/**
 * Faction B SAM Site (GB-B11, sprite id `b-aa-site`, 1x1 tile).
 * DS02 NALF aesthetic: low-profile octagonal obsidian/slate pop-up surface-to-air
 * missile bunker with split armored blast-door hatch petals, team-colored skirt
 * collar & hatch stripes, side targeting sensor mast, and a retractable twin-rail
 * SAM launcher that elevates with compact exhaust flashes when active.
 */
import {
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 591, seamCount: 3, rivetDensity: 0.7 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 592, seamCount: 3, rivetDensity: 0.6 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 593, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 594, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 595, roughness: 0.4, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 596, roughness: 0.52, metalness: 0.6 });

    const flashMat = materials.createEmissiveMaterial("#FFAA33", 2.5);
    const beaconMat = materials.createEmissiveMaterial("#FF2D22", 1.65);
    const seamMat = materials.createEmissiveMaterial("#E03324", 1.15);
    const emissiveMats = [flashMat, beaconMat, seamMat];
    const baseEmissiveIntensities = [2.5, 1.65, 1.15];

    const root = new THREE.Group();

    // Exact 1x1 obsidian ground plate (48x48 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 590
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Low-profile octagonal armored bunker walls
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.53, 0.34, 8), armorPrimary);
    base.rotation.y = Math.PI / 8;
    base.position.set(0, 0.23, 0.0);
    body.add(base);

    // Team-colored octagonal armor collar band
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.49, 0.09, 8), crimson);
    collar.rotation.y = Math.PI / 8;
    collar.position.set(0, 0.40, 0.0);
    markTeam(collar);
    body.add(collar);

    // Upper bunker deck rim surrounding the missile bay
    const deckRim = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.45, 0.10, 8), armorHighlight);
    deckRim.rotation.y = Math.PI / 8;
    deckRim.position.set(0, 0.48, 0.0);
    body.add(deckRim);

    // Dark recessed missile silo pit visible when hatches open
    const siloPit = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.56), armorDark);
    siloPit.position.set(0, 0.52, 0.0);
    body.add(siloPit);

    // Subtle crimson seam strip along blast-door split
    const seamGlow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.52), seamMat);
    seamGlow.position.set(0, 0.54, 0.0);
    body.add(seamGlow);

    // Split armored blast-door hatch petals (hinged on left/right edges)
    const leftHatchPivot = new THREE.Group();
    leftHatchPivot.position.set(-0.29, 0.53, 0.0);
    body.add(leftHatchPivot);

    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.54), armorHighlight);
    leftDoor.position.set(0.14, 0.02, 0.0);
    leftHatchPivot.add(leftDoor);

    const leftStripe = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.03, 0.44), crimson);
    leftStripe.position.set(0.14, 0.065, 0.0);
    markTeam(leftStripe);
    leftHatchPivot.add(leftStripe);

    const rightHatchPivot = new THREE.Group();
    rightHatchPivot.position.set(0.29, 0.53, 0.0);
    body.add(rightHatchPivot);

    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.54), armorHighlight);
    rightDoor.position.set(-0.14, 0.02, 0.0);
    rightHatchPivot.add(rightDoor);

    const rightStripe = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.03, 0.44), crimson);
    rightStripe.position.set(-0.14, 0.065, 0.0);
    markTeam(rightStripe);
    rightHatchPivot.add(rightStripe);

    // Corner targeting sensor mast & crimson warning beacon
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.40, 6), darkSteel);
    mast.position.set(-0.34, 0.68, -0.28);
    body.add(mast);

    const sensorDish = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.06), armorHighlight);
    sensorDish.position.set(-0.34, 0.88, -0.28);
    body.add(sensorDish);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), beaconMat);
    beacon.position.set(-0.34, 0.96, -0.28);
    body.add(beacon);

    // Pop-up twin-rail SAM launcher assembly (rises during active state)
    const launcherLift = new THREE.Group();
    launcherLift.position.set(0, 0.14, 0.0); // retracted inside bunker by default
    body.add(launcherLift);

    const turretPivot = new THREE.Group();
    launcherLift.add(turretPivot);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.34, 8), darkSteel);
    pedestal.position.set(0, 0.16, 0.0);
    turretPivot.add(pedestal);

    const railYoke = new THREE.Group();
    railYoke.position.set(0, 0.36, 0.0);
    railYoke.rotation.x = -0.58; // pitched skyward for SAM launch
    turretPivot.add(railYoke);

    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.14), metal);
    railYoke.add(crossBar);

    const flashes = [];
    for (const sx of [-0.16, 0.16]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.50), darkSteel);
        rail.position.set(sx, 0.05, 0.06);
        railYoke.add(rail);

        // Sleek white-grey SAM missile body on rail
        const missileBody = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.44, 8), armorHighlight);
        missileBody.rotation.x = Math.PI / 2;
        missileBody.position.set(sx, 0.12, 0.08);
        railYoke.add(missileBody);

        const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 8), crimson);
        noseCone.rotation.x = Math.PI / 2;
        noseCone.position.set(sx, 0.12, 0.34);
        railYoke.add(noseCone);

        // Compact rear exhaust ignition flash
        const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), flashMat);
        flash.position.set(sx, 0.12, -0.18);
        flash.visible = false;
        railYoke.add(flash);
        flashes.push(flash);
    }

    // Scaffold, damage scorches, rubble (safe scale inside 1x1 frame)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.05, 598);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.14, 0.58, 0.08, 0.22, false],
        [-0.18, 0.56, -0.06, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 409);
    rubble.scale.set(0.86, 0.92, 0.88);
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
                            leftHatchPivot.rotation.z = 0;
                            rightHatchPivot.rotation.z = 0;
                            launcherLift.position.y = 0.06;
                            launcherLift.visible = false;
                            turretPivot.rotation.y = 0;
                            sensorDish.rotation.y = Math.sin(phase) * 0.55;
                            seamMat.emissiveIntensity = 0.95 + Math.sin(phase) * 0.4;
                            beaconMat.emissiveIntensity = 1.45 + Math.sin(phase) * 0.5;
                            flashes[0].visible = false;
                            flashes[1].visible = false;
                        } else if (mode === "active") {
                            leftHatchPivot.rotation.z = 1.25;
                            rightHatchPivot.rotation.z = -1.25;
                            launcherLift.visible = true;
                            launcherLift.position.y = 0.62;
                            turretPivot.rotation.y = Math.sin(phase) * 0.45;
                            sensorDish.rotation.y = phase;
                            seamMat.emissiveIntensity = 1.9;
                            beaconMat.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.9;
                            flashes[0].visible = f % 2 === 0;
                            flashes[1].visible = f % 2 === 1;
                        } else {
                            leftHatchPivot.rotation.z = 0;
                            rightHatchPivot.rotation.z = 0;
                            launcherLift.visible = false;
                            launcherLift.position.y = 0.06;
                            turretPivot.rotation.y = 0;
                            sensorDish.rotation.y = 0;
                            flashes[0].visible = false;
                            flashes[1].visible = false;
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
