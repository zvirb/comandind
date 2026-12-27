/**
 * Faction A 1950s UNCC Radar Station (GA-W08, sprite id `a-1950-radar-station`, 2x2 tiles).
 * Real-world inspiration: 1947-1956 early-warning radar chain huts.
 * - Low reinforced concrete bunker hut with red-brown brick dado skirt, recessed armored door,
 *   warm observation slit windows, and hollow 4-strip perimeter team-marked parapet trim.
 * - Side olive diesel generator housing with louvered grille, short exhaust muffler stack,
 *   fuel drum, and armored power conduit into the east bunker wall.
 * - Wide curved open-mesh early-warning radar aerial (see-through horizontal/vertical steel
 *   lattice ribs + forward tripod feed horn) rotating 360° on a riveted roof pedestal
 *   (apex <= 2.02 inside `headroomTiles: 2.2`).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#80837B", { seed: 2801, seamCount: 3, rivetDensity: 0.14 });
    const concreteDark = materials.createArmorMaterial("#515550", { seed: 2802, seamCount: 3, rivetDensity: 0.14 });
    const brick = materials.createArmorMaterial("#854C3D", { seed: 2803, seamCount: 4, rivetDensity: 0.08 });
    const olive = materials.createArmorMaterial("#5D634B", { seed: 2804, seamCount: 2, rivetDensity: 0.40 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 2805, seamCount: 2, rivetDensity: 0.34 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 2806, roughness: 0.56, metalness: 0.70 });
    const meshSteel = materials.createMetalMaterial("#A3ACB2", { seed: 2807, roughness: 0.36, metalness: 0.78 });
    const drumBlue = materials.createArmorMaterial("#3C5668", { seed: 2808, seamCount: 1, rivetDensity: 0.0 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2809, roughness: 0.38, metalness: 0.78 });

    const lampWarm = materials.createEmissiveMaterial("#FFDFA0", 1.30);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.55);
    const emissiveMats = [lampWarm, beaconRed];
    const baseEmissiveIntensities = [1.30, 1.55];

    const root = new THREE.Group();

    // Exact 2x2 concrete compound pad
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#62655F",
        curbColor: "#2C2E2B",
        seed: 2800
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Low Concrete Bunker Hut with Brick Dado ---
    const hutX = -0.14;
    const hutZ = -0.10;
    const hutW = 1.40;
    const hutD = 1.72;

    const dado = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.06, 0.30, hutD + 0.06), brick);
    dado.position.set(hutX, 0.21, hutZ);
    body.add(dado);

    const upperWalls = new THREE.Mesh(new THREE.BoxGeometry(hutW, 0.44, hutD), concrete);
    upperWalls.position.set(hutX, 0.58, hutZ);
    body.add(upperWalls);

    // Subtle concrete corner pilasters for riveted 1950s massing
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.76, 0.14), concreteDark);
            pil.position.set(hutX + sx * (hutW * 0.5 - 0.04), 0.44, hutZ + sz * (hutD * 0.5 - 0.04));
            body.add(pil);
        }
    }

    // Recessed armored south entry door + overhang brow + warm bulkhead lamp
    const doorX = hutX - 0.32;
    const doorZ = hutZ + hutD * 0.5 + 0.015;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.05), darkSteel);
    door.position.set(doorX, 0.36, doorZ);
    body.add(door);
    const doorBrow = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.16), concreteDark);
    doorBrow.position.set(doorX, 0.67, doorZ + 0.05);
    body.add(doorBrow);
    const doorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), lampWarm);
    doorLamp.position.set(doorX + 0.24, 0.58, doorZ + 0.02);
    body.add(doorLamp);

    // Warm observation slit windows on south & west walls
    const sSlit = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.04), lampWarm);
    sSlit.position.set(hutX + 0.30, 0.56, doorZ);
    body.add(sSlit);
    const sMullion = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.06), darkSteel);
    sMullion.position.set(hutX + 0.30, 0.56, doorZ + 0.01);
    body.add(sMullion);

    const wSlit = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.64), lampWarm);
    wSlit.position.set(hutX - hutW * 0.5 - 0.01, 0.56, hutZ);
    body.add(wSlit);
    for (const mz of [-0.18, 0.18]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.035), darkSteel);
        m.position.set(hutX - hutW * 0.5 - 0.012, 0.56, hutZ + mz);
        body.add(m);
    }

    // Concrete roof slab & hollow 4-strip perimeter team-marked parapet trim
    const roofY = 0.80;
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.10, 0.09, hutD + 0.10), concreteDark);
    roofSlab.position.set(hutX, roofY + 0.045, hutZ);
    body.add(roofSlab);
    for (const side of [-1, 1]) {
        const pNS = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.14, 0.10, 0.09), bunkerHi);
        pNS.position.set(hutX, roofY + 0.10, hutZ + side * (hutD * 0.5 + 0.03));
        markTeam(pNS);
        body.add(pNS);
        const pEW = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, hutD + 0.06), bunkerHi);
        pEW.position.set(hutX + side * (hutW * 0.5 + 0.03), roofY + 0.10, hutZ);
        markTeam(pEW);
        body.add(pEW);
    }

    // Low concrete roof cable hatch & vent cap
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.30), darkSteel);
    hatch.position.set(hutX - 0.44, roofY + 0.11, hutZ + 0.54);
    body.add(hatch);

    // --- Side Diesel Generator Housing, Exhaust Stack & Fuel Drum ---
    const genX = 0.74;
    const genZ = 0.24;
    const genBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.82), olive);
    genBody.position.set(genX, 0.28, genZ);
    body.add(genBody);
    const genTop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.86), concreteDark);
    genTop.position.set(genX, 0.52, genZ);
    body.add(genTop);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.44), darkSteel);
    grille.position.set(genX + 0.18, 0.30, genZ);
    body.add(grille);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.50, 8), darkSteel);
    exhaust.position.set(genX + 0.08, 0.76, genZ - 0.24);
    body.add(exhaust);
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8), meshSteel);
    muffler.position.set(genX + 0.08, 0.68, genZ - 0.24);
    body.add(muffler);
    // Conduit pipe from generator into bunker east wall
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.26, 8), darkSteel);
    conduit.rotation.z = Math.PI * 0.5;
    conduit.position.set(0.62, 0.34, genZ - 0.14);
    body.add(conduit);
    // Fuel drum on north-east corner
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 12), drumBlue);
    drum.position.set(0.76, 0.24, -0.50);
    body.add(drum);

    // --- Pedestal & Wide Curved Open-Mesh Early-Warning Radar Aerial ---
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.18, 8), concrete);
    pedBase.position.set(hutX, roofY + 0.17, hutZ - 0.08);
    body.add(pedBase);
    const pedCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.20, 12), olive);
    pedCollar.position.set(hutX, roofY + 0.35, hutZ - 0.08);
    body.add(pedCollar);

    const radarGroup = new THREE.Group();
    radarGroup.position.set(hutX, roofY + 0.46, hutZ - 0.08);
    body.add(radarGroup);

    // Azimuth drive housing & counterweight box
    const driveBox = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.22, 0.34), darkSteel);
    driveBox.position.set(0, 0.11, -0.02);
    radarGroup.add(driveBox);
    const counterWt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.18), olive);
    counterWt.position.set(0, 0.14, -0.24);
    radarGroup.add(counterWt);

    // Wide curved open-mesh parabolic aerial frame (genuinely see-through!)
    const meshY = 0.44;
    const meshH = 0.56;
    const segCount = 8;
    const arcHalfSpan = 0.72;
    const arcCurveDepth = 0.22;

    const arcPoint = (t) => {
        // t in [-1, 1]
        const x = t * arcHalfSpan;
        const z = -0.10 + t * t * arcCurveDepth;
        return { x, z };
    };

    // 9 vertical open-mesh ribs
    for (let i = 0; i <= segCount; i++) {
        const t = -1 + (2 * i) / segCount;
        const { x, z } = arcPoint(t);
        const isEdge = i === 0 || i === segCount || i === segCount / 2;
        const rib = new THREE.Mesh(
            new THREE.BoxGeometry(isEdge ? 0.038 : 0.022, meshH, isEdge ? 0.038 : 0.024),
            isEdge ? darkSteel : meshSteel
        );
        rib.position.set(x, meshY, z);
        radarGroup.add(rib);
    }

    // 5 horizontal curved rails (top/bottom heavy, 3 inner lattice wire bars)
    for (const [ry, heavy] of [
        [meshY - meshH * 0.5, true],
        [meshY - meshH * 0.25, false],
        [meshY, true],
        [meshY + meshH * 0.25, false],
        [meshY + meshH * 0.5, true]
    ]) {
        for (let i = 0; i < segCount; i++) {
            const p0 = arcPoint(-1 + (2 * i) / segCount);
            const p1 = arcPoint(-1 + (2 * (i + 1)) / segCount);
            const dx = p1.x - p0.x;
            const dz = p1.z - p0.z;
            const len = Math.hypot(dx, dz) + 0.015;
            const bar = new THREE.Mesh(
                new THREE.BoxGeometry(len, heavy ? 0.036 : 0.018, heavy ? 0.038 : 0.020),
                heavy ? darkSteel : meshSteel
            );
            bar.position.set((p0.x + p1.x) * 0.5, ry, (p0.z + p1.z) * 0.5);
            bar.rotation.y = -Math.atan2(dz, dx);
            radarGroup.add(bar);
        }
    }

    // Diagonal truss struts from drive box to outer curved backframe
    for (const side of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.48), darkSteel);
        strut.position.set(side * 0.24, 0.30, -0.06);
        strut.rotation.y = side * -0.78;
        strut.rotation.x = -0.35;
        radarGroup.add(strut);
    }

    // Forward tripod feed-horn boom
    for (const [fx, fy, rz] of [[-0.14, 0.32, 0.24], [0.14, 0.32, -0.24], [0, 0.58, 0]]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.56), darkSteel);
        arm.position.set(fx * 0.5, (fy + meshY) * 0.5, 0.22);
        arm.rotation.z = rz;
        arm.rotation.x = fx === 0 ? 0.24 : -0.18;
        radarGroup.add(arm);
    }
    const feedHorn = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.11), darkSteel);
    feedHorn.position.set(0, meshY, 0.48);
    radarGroup.add(feedHorn);
    const feedPlate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.03), brass);
    feedPlate.position.set(0, meshY, 0.42);
    radarGroup.add(feedPlate);

    // Subtle vertical beacon whip on aerial centerline (apex <= 2.04)
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 6), darkSteel);
    whip.position.set(0, meshY + meshH * 0.5 + 0.08, -0.09);
    radarGroup.add(whip);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), beaconRed);
    beacon.position.set(0, meshY + meshH * 0.5 + 0.18, -0.09);
    radarGroup.add(beacon);

    // Scaffold, damage scorches, rubble (2x2 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.0, 2810);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hutX - 0.34, roofY + 0.14, hutZ + 0.32, 0.34, false],
        [genX, 0.56, genZ, 0.28, false],
        [hutX + 0.28, roofY + 0.16, hutZ - 0.34, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2811);
    rubble.scale.set(0.90, 0.88, Math.min(0.88, (fullD - 0.08) / fullD));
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
                            radarGroup.rotation.y = phase;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.5 : 0.70;
                        } else if (mode === "idle") {
                            radarGroup.rotation.y = 0.52;
                            beaconRed.emissiveIntensity = 1.55;
                        } else {
                            radarGroup.rotation.y = 0.52;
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
