/**
 * Faction A 1950s UNCC Field Workshop (GA-W07, sprite id `a-1950-field-workshop`, 5x5 tiles).
 * Real-world inspiration: 1947-1956 Army base workshops (Q56 repair bay).
 * - Heavy 5x5 concrete repair compound apron with wide open south vehicle entry (> 2.5 tiles wide).
 * - Open-sided steel truss shed over the north-west/centre bay (corrugated slate roof,
 *   hollow team-marked fascia beam, apex <= 2.02 inside `headroomTiles: 2.2`).
 * - Overhead travelling olive/hazard gantry crane running above both bays carrying a lifted
 *   engine/transmission block (traverses smoothly in `active`).
 * - Two sunken concrete service inspection pits with dark grates, hazard borders, and warm
 *   under-chassis worklamps (off in `unpowered`).
 * - East apron features a spare olive tank turret on a welded steel repair stand, stacked
 *   tank road wheels, timber spare-parts crates, welding cylinders, and an active welding
 *   arc flash near the west pit.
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

    const concrete = materials.createArmorMaterial("#7A7D76", { seed: 2651, seamCount: 4, rivetDensity: 0.14 });
    const concreteDark = materials.createArmorMaterial("#4E524E", { seed: 2652, seamCount: 3, rivetDensity: 0.14 });
    const brick = materials.createArmorMaterial("#854C3D", { seed: 2653, seamCount: 4, rivetDensity: 0.08 });
    const slate = materials.createArmorMaterial("#454B50", { seed: 2654, seamCount: 3, rivetDensity: 0.20 });
    const olive = materials.createArmorMaterial("#5D634B", { seed: 2655, seamCount: 2, rivetDensity: 0.45 });
    const oliveDark = materials.createArmorMaterial("#424735", { seed: 2656, seamCount: 2, rivetDensity: 0.40 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 2657, seamCount: 2, rivetDensity: 0.36 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 2658, roughness: 0.56, metalness: 0.70 });
    const railSteel = materials.createMetalMaterial("#9FA8B0", { seed: 2659, roughness: 0.32, metalness: 0.80 });
    const timber = materials.createArmorMaterial("#6D5337", { seed: 2660, seamCount: 2, rivetDensity: 0.05 });
    const pitMat = materials.createArmorMaterial("#1A1D20", { seed: 2661, seamCount: 0, rivetDensity: 0.0 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#24272B");

    const lampWarm = materials.createEmissiveMaterial("#FFDFA0", 1.35);
    const weldCore = materials.createEmissiveMaterial("#FFF6CE", 3.4);
    const weldBlue = materials.createEmissiveMaterial("#8ED8FF", 2.2);
    const beaconAmber = materials.createEmissiveMaterial("#FFB84D", 1.45);
    const emissiveMats = [lampWarm, weldCore, weldBlue, beaconAmber];
    const baseEmissiveIntensities = [1.35, 3.4, 2.2, 1.45];

    const root = new THREE.Group();

    // Heavy 5x5 concrete repair compound apron
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#61645E",
        curbColor: "#2C2E2B",
        seed: 2650
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Open-Sided Steel Truss Shed (North Bay, leaves repair pits open to overhead view!) ---
    const shedX = -0.34;
    const shedZ = -1.24;
    const shedW = 3.68;
    const shedD = 1.66;
    const shedH = 1.72;

    // Low brick tool-room rear back wall & west windbreak half-wall
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(shedW, 0.96, 0.22), brick);
    backWall.position.set(shedX, 0.56, shedZ - shedD * 0.5 + 0.11);
    body.add(backWall);

    const westToolRoom = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.08, shedD - 0.18), brick);
    westToolRoom.position.set(shedX - shedW * 0.5 + 0.46, 0.62, shedZ);
    body.add(westToolRoom);
    const trWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.72), lampWarm);
    trWin.position.set(shedX - shedW * 0.5 + 0.93, 0.78, shedZ);
    body.add(trWin);

    // Structural dark-steel I-beam stanchions around open shed bay
    for (const sx of [-1.74, -0.58, 0.58, 1.74]) {
        for (const sz of [shedZ - shedD * 0.5 + 0.12, shedZ + shedD * 0.5 - 0.12]) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, shedH, 0.14), darkSteel);
            col.position.set(shedX + sx, shedH * 0.5 + 0.08, sz);
            body.add(col);
        }
    }

    // Sloped corrugated slate shed roof + team-marked south fascia beam
    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(shedW + 0.24, 0.10, shedD + 0.22), slate);
    roofPlate.position.set(shedX, shedH + 0.12, shedZ);
    roofPlate.rotation.x = 0.08;
    body.add(roofPlate);

    const fasciaS = new THREE.Mesh(new THREE.BoxGeometry(shedW + 0.26, 0.14, 0.12), bunkerHi);
    fasciaS.position.set(shedX, shedH + 0.10, shedZ + shedD * 0.5 + 0.08);
    markTeam(fasciaS);
    body.add(fasciaS);

    const roofRidge = new THREE.Mesh(new THREE.BoxGeometry(shedW + 0.26, 0.08, 0.24), bunkerHi);
    roofRidge.position.set(shedX, shedH + 0.22, shedZ - 0.24);
    body.add(roofRidge);

    // Low rooftop exhaust vents & amber safety beacon
    for (const vx of [-1.22, 0.14, 1.06]) {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8), concreteDark);
        vent.position.set(shedX + vx, shedH + 0.30, shedZ - 0.36);
        body.add(vent);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), beaconAmber);
    beacon.position.set(shedX + 1.72, shedH + 0.26, shedZ + shedD * 0.5 + 0.06);
    body.add(beacon);

    // --- Two Sunken Concrete Service Inspection Pits (South-Centre Repair Apron) ---
    const pitPositions = [-1.04, 0.30];
    const pitZ = 0.84;
    for (const px of pitPositions) {
        // Raised concrete wheel curb framing each pit
        const curb = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.07, 1.96), concrete);
        curb.position.set(px, 0.095, pitZ);
        body.add(curb);

        // Hazard stripe drive-in threshold at south end
        const haz = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.075, 0.18), hazardMat);
        haz.position.set(px, 0.10, pitZ + 0.96);
        body.add(haz);

        // Dark recessed service pit trench
        const trench = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.082, 1.56), pitMat);
        trench.position.set(px, 0.10, pitZ - 0.04);
        body.add(trench);

        // Steel crossing slats across pit & warm under-chassis worklamp glow
        for (let gz = pitZ - 0.56; gz <= pitZ + 0.44; gz += 0.34) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.03, 0.06), darkSteel);
            slat.position.set(px, 0.13, gz);
            body.add(slat);
        }
        const pitGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.28), lampWarm);
        pitGlow.position.set(px - 0.22, 0.13, pitZ + 0.10);
        body.add(pitGlow);
    }

    // --- Overhead Travelling Gantry Crane Spanning Both Service Pits ---
    const gSpan = 2.86;
    const gCenterX = -0.37;
    const gTopY = 1.66;
    for (const side of [-1, 1]) {
        const gx = gCenterX + side * (gSpan * 0.5);
        for (const gz of [-0.08, 1.66]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, gTopY - 0.08, 0.16), darkSteel);
            leg.position.set(gx, gTopY * 0.5 + 0.04, gz);
            body.add(leg);
        }
        const runway = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 1.98), oliveDark);
        runway.position.set(gx, gTopY, 0.78);
        body.add(runway);
    }

    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(gCenterX, gTopY + 0.10, 0.78);
    body.add(bridgeGroup);

    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(gSpan + 0.20, 0.18, 0.24), olive);
    bridgeGroup.add(bridgeBeam);
    const bridgeHaz = new THREE.Mesh(new THREE.BoxGeometry(gSpan + 0.22, 0.075, 0.26), hazardMat);
    bridgeHaz.position.set(0, -0.02, 0);
    bridgeGroup.add(bridgeHaz);

    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(0, -0.14, 0);
    bridgeGroup.add(trolleyGroup);
    trolleyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.28), darkSteel));
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), railSteel);
    cable.position.set(0, -0.34, 0);
    trolleyGroup.add(cable);
    // Suspended cast-steel engine/transmission block load
    const engineLoad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.34), oliveDark);
    engineLoad.position.set(0, -0.68, 0);
    trolleyGroup.add(engineLoad);

    // --- East Apron: Spare Olive Tank Turret on Welded Steel Repair Stand ---
    const turX = 1.72;
    const turZ = 0.26;
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.92), darkSteel);
    standBase.position.set(turX, 0.14, turZ);
    body.add(standBase);
    for (const [lx, lz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), darkSteel);
        leg.position.set(turX + lx, 0.38, turZ + lz);
        body.add(leg);
    }
    const spareTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.34, 14), olive);
    spareTurret.position.set(turX, 0.72, turZ);
    body.add(spareTurret);
    const turBand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.47, 0.10, 14, 1, true), bunkerHi);
    turBand.position.set(turX, 0.66, turZ);
    markTeam(turBand);
    body.add(turBand);
    const turBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.92, 8), darkSteel);
    turBarrel.rotation.x = Math.PI / 2;
    turBarrel.position.set(turX, 0.72, turZ + 0.68);
    body.add(turBarrel);
    const turCupola = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.10, 10), oliveDark);
    turCupola.position.set(turX + 0.12, 0.92, turZ - 0.06);
    body.add(turCupola);

    // --- Stacked Tank Road Wheels (West Apron) & Timber Spare-Parts Crates (SE) ---
    for (const [wx, wy, wz] of [
        [-1.98, 0.18, 1.38],
        [-1.98, 0.34, 1.38],
        [-1.98, 0.50, 1.38],
        [-1.98, 0.18, 1.88],
        [-1.98, 0.34, 1.88]
    ]) {
        const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), oliveDark);
        rw.position.set(wx, wy, wz);
        body.add(rw);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 10), darkSteel);
        rim.position.set(wx, wy, wz);
        body.add(rim);
    }

    for (const [cx, cy, cz, cw, ch, cd] of [
        [1.82, 0.24, 1.56, 0.58, 0.32, 0.44],
        [1.82, 0.24, 2.06, 0.46, 0.28, 0.38],
        [1.82, 0.52, 1.72, 0.42, 0.26, 0.36]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), timber);
        crate.position.set(cx, cy, cz);
        body.add(crate);
    }

    // Active electric-arc welding spark near west service pit
    const weldSparks = new THREE.Group();
    weldSparks.position.set(-0.98, 0.42, 0.62);
    weldSparks.visible = false;
    body.add(weldSparks);
    weldSparks.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), weldCore));
    const weldHalo = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), weldBlue);
    weldHalo.position.set(0.08, 0.08, -0.06);
    weldSparks.add(weldHalo);

    // Scaffold, damage scorches, rubble (5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.2, 2662);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [shedX - 0.80, 1.92, shedZ, 0.58, false],
        [turX, 0.96, turZ, 0.48, false],
        [pitPositions[1], 0.24, pitZ, 0.52, true],
        [shedX + 0.92, 1.92, shedZ, 0.52, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2663);
    rubble.scale.set(0.92, 0.90, Math.min(0.90, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            weldSparks.visible = false;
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
                            trolleyGroup.position.x = Math.sin(phase) * 0.84;
                            bridgeGroup.position.z = 0.78 + Math.cos(phase) * 0.36;
                            weldSparks.visible = true;
                            weldSparks.scale.setScalar(f % 2 === 0 ? 1.25 : 0.78);
                            weldCore.emissiveIntensity = f % 2 === 0 ? 4.2 : 2.0;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.95;
                        } else if (mode === "idle") {
                            trolleyGroup.position.x = -0.35;
                            bridgeGroup.position.z = 0.78;
                            weldSparks.visible = false;
                            beaconAmber.emissiveIntensity = 1.45;
                        } else {
                            trolleyGroup.position.x = -0.35;
                            bridgeGroup.position.z = 0.78;
                            weldSparks.visible = false;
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
