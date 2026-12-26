/**
 * Faction A 1950s UNCC Sector Command Post (GA-W01, sprite id `a-1950-command-post`, 5x5 tiles).
 * Period look (1947-1956 coastal fortress command post): stepped poured-concrete
 * blockhouse with battered buttresses, recessed steel observation shutters, wide
 * south vehicle assembly gate under a riveted overhead crane, tall lattice radio
 * mast with stay wires, and a waving pale-blue UNCC flag. Zero futuristic tech or
 * green crystals.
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

    const concrete = materials.createArmorMaterial("#858884", { seed: 801, seamCount: 4, rivetDensity: 0.22 });
    const concreteDark = materials.createArmorMaterial("#5E615E", { seed: 802, seamCount: 3, rivetDensity: 0.18 });
    const bunkerTrim = materials.createArmorMaterial(pal.armorPrimary || "#A09A7C", { seed: 803, seamCount: 3, rivetDensity: 0.65 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 804, seamCount: 2, rivetDensity: 0.50 });
    const oliveSteel = materials.createMetalMaterial("#565E4E", { seed: 805, roughness: 0.50, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2A2E33", { seed: 806, roughness: 0.56, metalness: 0.66 });
    const railSteel = materials.createMetalMaterial("#9BA3AC", { seed: 807, roughness: 0.36, metalness: 0.82 });
    const sandbag = materials.createArmorMaterial("#9B8C6C", { seed: 808, seamCount: 1, rivetDensity: 0.05 });
    const timber = materials.createArmorMaterial("#6D5538", { seed: 809, seamCount: 2, rivetDensity: 0.10 });
    const flagMat = new THREE.MeshStandardMaterial({
        color: "#6FA8DC",
        roughness: 0.85,
        metalness: 0.05,
        side: THREE.DoubleSide
    });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#24272B");

    const lampAmber = materials.createEmissiveMaterial("#FFB347", 1.35);
    const beaconRed = materials.createEmissiveMaterial("#FF3B30", 1.9);
    const slitGlow = materials.createEmissiveMaterial("#F2D28B", 0.95);
    const emissiveMats = [lampAmber, beaconRed, slitGlow];
    const baseEmissiveIntensities = [1.35, 1.9, 0.95];

    const root = new THREE.Group();

    // Heavy 5x5 concrete compound apron (exact footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#616360",
        curbColor: "#2C2E2B",
        seed: 800
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~7.07

    // Painted south vehicle access apron & hazard border
    const driveApron = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.04, 2.20), concreteDark);
    driveApron.position.set(0.15, 0.07, 1.80);
    body.add(driveApron);
    const hazThreshold = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.045, 0.24), hazardMat);
    hazThreshold.position.set(0.15, 0.08, 0.86);
    body.add(hazThreshold);

    // --- Tier 1: Lower Stepped Fortress Blockhouse Plinth (asymmetric NW-heavy mass) ---
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(4.10, 1.12, 3.30), concrete);
    lowerHull.position.set(-0.22, 0.62, -0.78);
    body.add(lowerHull);

    // Sloped concrete batter buttresses flanking west, north, and east walls
    for (const bx of [-1.72, -0.72, 0.28, 1.28]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.06, 0.34), concreteDark);
        buttress.rotation.x = 0.24;
        buttress.position.set(bx, 0.54, -2.52);
        body.add(buttress);
    }
    for (const bz of [-1.75, -0.75, 0.25]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.06, 0.34), concreteDark);
        buttress.rotation.z = 0.24;
        buttress.position.set(-2.34, 0.54, bz);
        body.add(buttress);
    }

    // Thick parapet cap & team-marked command fascia band
    const lowerCap = new THREE.Mesh(new THREE.BoxGeometry(4.26, 0.18, 3.44), concreteDark);
    lowerCap.position.set(-0.22, 1.24, -0.78);
    body.add(lowerCap);

    const fasciaBand = new THREE.Mesh(new THREE.BoxGeometry(4.28, 0.16, 0.12), bunkerHi);
    fasciaBand.position.set(-0.22, 1.24, 0.90);
    markTeam(fasciaBand);
    body.add(fasciaBand);

    // --- Wide South Vehicle Assembly Gate (fits heavy tanks / crawlers) ---
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.04, 0.38), concreteDark);
    gateFrame.position.set(0.15, 0.58, 0.96);
    body.add(gateFrame);

    const gateBay = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.86, 0.42), darkSteel);
    gateBay.position.set(0.15, 0.48, 0.98);
    body.add(gateBay);

    // Raised ribbed steel shutter slats at top of gate opening
    for (let y = 0.68; y <= 0.88; y += 0.08) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.045, 0.08), oliveSteel);
        slat.position.set(0.15, y, 1.18);
        body.add(slat);
    }

    // --- Riveted Overhead Travelling Crane cantilevered over South Gate ---
    const craneX = 0.15;
    for (const lx of [craneX - 1.12, craneX + 1.12]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.54, 0.18), darkSteel);
        col.position.set(lx, 0.82, 2.38);
        body.add(col);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.62), oliveSteel);
        rail.position.set(lx, 1.52, 1.62);
        body.add(rail);
    }
    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.22, 0.26), bunkerPrimaryOr(bunkerHi, oliveSteel));
    bridgeBeam.position.set(craneX, 1.64, 1.72);
    markTeam(bridgeBeam);
    body.add(bridgeBeam);

    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(craneX, 1.48, 1.72);
    body.add(trolleyGroup);
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.34), darkSteel);
    trolleyGroup.add(trolley);
    const hoistGroup = new THREE.Group();
    trolleyGroup.add(hoistGroup);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.54, 6), railSteel);
    cable.position.set(0, -0.27, 0);
    hoistGroup.add(cable);
    const crateLoad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.36), timber);
    crateLoad.position.set(0, -0.58, 0);
    hoistGroup.add(crateLoad);

    // --- Tier 2: Upper Stepped Command Casemate (offset NW) ---
    const upperBlock = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.92, 1.98), concrete);
    upperBlock.position.set(-0.74, 1.76, -1.04);
    body.add(upperBlock);

    // Thick coastal-fortress eyebrow visor over recessed steel observation shutters
    const visor = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.16, 0.42), concreteDark);
    visor.position.set(-0.74, 2.02, 0.04);
    body.add(visor);

    for (const sx of [-1.52, -0.74, 0.04]) {
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.26, 0.10), darkSteel);
        shutter.position.set(sx, 1.80, -0.02);
        body.add(shutter);
        const glow = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.06), slitGlow);
        glow.position.set(sx, 1.78, 0.02);
        body.add(glow);
    }

    const upperRoof = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 2.12), bunkerTrim);
    upperRoof.position.set(-0.74, 2.28, -1.04);
    body.add(upperRoof);

    // Painted team command identification roof panel
    const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.02), bunkerHi);
    roofPanel.position.set(-0.74, 2.38, -1.04);
    markTeam(roofPanel);
    body.add(roofPanel);

    // --- East Service Yard: Fuel/Exhaust Stacks & Sandbagged Guard Post ---
    for (const [sx, sz] of [[1.38, -1.52], [1.66, -1.52]]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.25, 10), darkSteel);
        stack.position.set(sx, 1.78, sz);
        body.add(stack);
    }

    // Sandbag revetment on SE corner
    for (let i = 0; i < 4; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.22), sandbag);
        bag.position.set(1.52 + (i % 2) * 0.40, 0.14 + Math.floor(i / 2) * 0.18, 2.02);
        body.add(bag);
    }
    const crateStack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.42), timber);
    crateStack.position.set(-1.68, 0.24, 1.94);
    body.add(crateStack);

    // --- Tall Riveted Lattice Radio Mast (NE corner of upper roof) ---
    const mx = 0.28;
    const mz = -1.62;
    for (const [ox, oz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 1.56, 6), oliveSteel);
        leg.position.set(mx + ox, 3.04, mz + oz);
        body.add(leg);
    }
    for (let h = 2.55; h <= 3.65; h += 0.36) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.32), darkSteel);
        brace.position.set(mx, h, mz);
        body.add(brace);
    }
    const mastTop = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.56, 6), railSteel);
    mastTop.position.set(mx, 4.02, mz);
    body.add(mastTop);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), beaconRed);
    beacon.position.set(mx, 4.30, mz);
    body.add(beacon);

    // --- Pale-Blue UNCC Flag on West Rooftop Flagpole ---
    const fx = -1.78;
    const fz = -0.32;
    const flagpole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 1.48, 8), railSteel);
    flagpole.position.set(fx, 2.98, fz);
    body.add(flagpole);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(fx, 3.48, fz);
    body.add(flagPivot);
    const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.04), flagMat);
    flagCloth.position.set(0.40, 0, 0);
    flagPivot.add(flagCloth);

    // Corner gate warning lamps
    const lamps = [];
    for (const lx of [craneX - 0.96, craneX + 0.96]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), lampAmber);
        lamp.position.set(lx, 1.08, 1.18);
        body.add(lamp);
        lamps.push(lamp);
    }

    // Scaffold, damage scorches, rubble (5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.9, 820);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.74, 2.38, -1.04, 0.72, false],
        [0.92, 1.34, -0.42, 0.58, false],
        [0.15, 1.12, 0.98, 0.64, true],
        [-1.30, 1.34, 0.25, 0.56, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 821);
    rubble.scale.set(0.92, 0.90, Math.min(0.90, (fullD - 0.1) / fullD));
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
                            flagPivot.rotation.y = Math.sin(phase) * 0.18;
                            trolleyGroup.position.x = craneX;
                            hoistGroup.position.y = 0.08;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.6;
                        } else if (mode === "active") {
                            flagPivot.rotation.y = Math.sin(phase * 2) * 0.26;
                            trolleyGroup.position.x = craneX + Math.sin(phase) * 0.62;
                            hoistGroup.position.y = 0.04 + Math.cos(phase) * 0.16;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 3.2 : 0.8;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.1;
                        } else {
                            flagPivot.rotation.y = 0;
                            trolleyGroup.position.x = craneX;
                            hoistGroup.position.y = 0.0;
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

function bunkerPrimaryOr(a, b) {
    return a || b;
}
