/**
 * Faction A 1950s UNCC Ration Farm (GA-W19, sprite id `a-1950-ration-farm`, 3x3 tiles).
 * Period look (1947-1956 collective ration farm): red-brown curved-roof
 * Dutch barn with double timber doors and team-marked roof ridge stripe, tall
 * cylindrical riveted grain elevator with conical cap and chute, open lean-to
 * tractor shed housing a parked farm tractor, stacked golden hay bales, and
 * neat straight ploughed earth crop rows with gently swaying wheat tufts.
 * Needs no power (`unpowered` keeps the calm idle look).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const barnRed = materials.createArmorMaterial("#8C4435", { seed: 1081, seamCount: 4, rivetDensity: 0.12 });
    const barnRoof = materials.createArmorMaterial("#5D382E", { seed: 1082, seamCount: 4, rivetDensity: 0.18 });
    const concrete = materials.createArmorMaterial("#7A7D78", { seed: 1083, seamCount: 3, rivetDensity: 0.14 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 1084, seamCount: 2, rivetDensity: 0.35 });
    const siloMetal = materials.createMetalMaterial("#9FA5AA", { seed: 1085, roughness: 0.44, metalness: 0.58 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2A2E33", { seed: 1086, roughness: 0.56, metalness: 0.65 });
    const oliveSteel = materials.createMetalMaterial("#566248", { seed: 1087, roughness: 0.52, metalness: 0.58 });
    const soil = materials.createArmorMaterial("#5A4632", { seed: 1088, seamCount: 2, rivetDensity: 0.04 });
    const timber = materials.createArmorMaterial("#7A5C3B", { seed: 1089, seamCount: 2, rivetDensity: 0.08 });
    const hayMat = materials.createArmorMaterial("#C8A852", { seed: 1090, seamCount: 2, rivetDensity: 0.05 });
    const wheatMat = new THREE.MeshStandardMaterial({ color: "#D4B14A", roughness: 0.90, metalness: 0.02 });
    const barnDoorTrim = materials.createArmorMaterial("#D8D2C4", { seed: 1091, seamCount: 1, rivetDensity: 0.08 });

    const lanternGlow = materials.createEmissiveMaterial("#FFD278", 1.55);
    const windowGlow = materials.createEmissiveMaterial("#FFD584", 1.35);
    const shedLampGlow = materials.createEmissiveMaterial("#FFE1A0", 1.15);
    const emissiveMats = [lanternGlow, windowGlow, shedLampGlow];
    const baseEmissiveIntensities = [1.55, 1.35, 1.15];

    const root = new THREE.Group();

    // Compact packed-earth & concrete farmstead apron (exact 3x3 footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#756A54",
        curbColor: "#3F382C",
        seed: 1080
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~4.24

    // --- Red-Brown Curved-Roof Dutch Barn (north-centre) ---
    const barnX = 0.14;
    const barnZ = -0.84;
    const barnPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.18, 1.48), concrete);
    barnPlinth.position.set(barnX, 0.17, barnZ);
    body.add(barnPlinth);

    const barnWalls = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.72, 1.38), barnRed);
    barnWalls.position.set(barnX, 0.62, barnZ);
    body.add(barnWalls);

    // Classic curved Dutch gambrel/barrel roof (`rotateZ(Math.PI / 2)` alone aligns along X)
    const roofGeo = new THREE.CylinderGeometry(0.74, 0.74, 1.80, 18, 1, false, 0, Math.PI);
    roofGeo.rotateZ(Math.PI / 2);
    const curvedRoof = new THREE.Mesh(roofGeo, barnRoof);
    curvedRoof.scale.set(1.0, 0.68, 1.0);
    curvedRoof.position.set(barnX, 0.96, barnZ);
    body.add(curvedRoof);

    // Team-marked ridge band running across the barn roof peak
    const ridgeBand = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.10, 0.34), bunkerHi);
    ridgeBand.position.set(barnX, 1.46, barnZ);
    markTeam(ridgeBand);
    body.add(ridgeBand);

    // White-trimmed double sliding timber barn doors on the south face
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.56, 0.08), barnDoorTrim);
    doorFrame.position.set(barnX, 0.50, barnZ + 0.70);
    body.add(doorFrame);
    const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.48, 0.09), barnRed);
    doorInner.position.set(barnX, 0.48, barnZ + 0.70);
    body.add(doorInner);
    const doorSplit = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.50, 0.10), barnDoorTrim);
    doorSplit.position.set(barnX, 0.48, barnZ + 0.70);
    body.add(doorSplit);

    // Warm gooseneck doorway lantern & soft warm spill over the double barn doors
    const lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.14), darkSteel);
    lanternArm.position.set(barnX + 0.44, 0.80, barnZ + 0.72);
    body.add(lanternArm);
    const lanternHood = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.05, 8), darkSteel);
    lanternHood.position.set(barnX + 0.44, 0.79, barnZ + 0.76);
    body.add(lanternHood);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), lanternGlow);
    lantern.position.set(barnX + 0.44, 0.75, barnZ + 0.76);
    body.add(lantern);

    // Multi-pane warm lit hayloft & flank barn windows (read clearly at night)
    const loftFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.06), barnDoorTrim);
    loftFrame.position.set(barnX, 1.16, barnZ + 0.69);
    body.add(loftFrame);
    const loftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.07), windowGlow);
    loftGlass.position.set(barnX, 1.16, barnZ + 0.695);
    body.add(loftGlass);
    const loftMullionV = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.19, 0.08), barnDoorTrim);
    loftMullionV.position.set(barnX, 1.16, barnZ + 0.70);
    body.add(loftMullionV);
    for (const wx of [-0.56, 0.56]) {
        const sFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.06), barnDoorTrim);
        sFrame.position.set(barnX + wx, 0.68, barnZ + 0.69);
        body.add(sFrame);
        const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.07), windowGlow);
        sGlass.position.set(barnX + wx, 0.68, barnZ + 0.695);
        body.add(sGlass);
    }

    // --- Tall Cylindrical Grain Elevator / Silo (NW corner) ---
    const siloX = -1.00;
    const siloZ = -1.28;
    const siloBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.24, 14), concrete);
    siloBase.position.set(siloX, 0.20, siloZ);
    body.add(siloBase);

    const siloBody = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.42, 16), siloMetal);
    siloBody.position.set(siloX, 1.02, siloZ);
    body.add(siloBody);

    // Team-marked identification collar near top of silo
    const siloBand = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.16, 16), bunkerHi);
    siloBand.position.set(siloX, 1.54, siloZ);
    markTeam(siloBand);
    body.add(siloBand);

    const siloCap = new THREE.Mesh(new THREE.ConeGeometry(0.43, 0.38, 16), darkSteel);
    siloCap.position.set(siloX, 1.92, siloZ);
    body.add(siloCap);

    // Inclined grain elevator auger chute linking silo to Dutch barn
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.14), darkSteel);
    chute.rotation.z = -0.34;
    chute.position.set(-0.56, 1.32, -1.04);
    body.add(chute);

    // --- Compact Lean-to Tractor Shed (east flank) ---
    const shedX = 1.06;
    const shedZ = 0.56;
    for (const [px, pz] of [[shedX - 0.30, shedZ - 0.56], [shedX + 0.30, shedZ - 0.56], [shedX - 0.30, shedZ + 0.56], [shedX + 0.30, shedZ + 0.56]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.72, 0.065), timber);
        post.position.set(px, 0.44, pz);
        body.add(post);
    }
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 1.32), siloMetal);
    shedRoof.rotation.z = -0.14;
    shedRoof.position.set(shedX, 0.80, shedZ);
    body.add(shedRoof);
    const shedLamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 5), shedLampGlow);
    shedLamp.position.set(shedX - 0.18, 0.70, shedZ + 0.44);
    body.add(shedLamp);

    // Parked vintage olive-green farm tractor inside shed
    const tractor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.52), oliveSteel);
    tractor.position.set(shedX, 0.30, shedZ);
    body.add(tractor);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.24), oliveSteel);
    cab.position.set(shedX, 0.46, shedZ - 0.12);
    body.add(cab);
    for (const [wx, wz, r] of [[-0.20, -0.14, 0.14], [0.20, -0.14, 0.14], [-0.18, 0.18, 0.09], [0.18, 0.18, 0.09]]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 10), darkSteel);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(shedX + wx, 0.08 + r, shedZ + wz);
        body.add(wh);
    }

    // --- Stacked Golden Hay Bales beside the Barn ---
    for (const [hx, hy, hz] of [
        [-1.02, 0.22, 0.02],
        [-0.72, 0.22, 0.02],
        [-0.87, 0.40, 0.02]
    ]) {
        const bale = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.36), hayMat);
        bale.position.set(hx, hy, hz);
        body.add(bale);
    }

    // --- South Yard: Fine Ploughed Crop Drills, Conical Bound Sheaves & Wooden Harvest Crates ---
    const fieldPad = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.04, 1.72), soil);
    fieldPad.position.set(-0.42, 0.105, 1.06);
    body.add(fieldPad);

    const wheatDark = new THREE.MeshStandardMaterial({ color: "#9C731C", roughness: 0.92, metalness: 0.02 });
    const wheatRows = [];
    for (let r = 0; r < 6; r++) {
        const rz = 0.40 + r * 0.25;
        const furrow = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.045, 0.13), soil);
        furrow.position.set(-0.42, 0.125, rz);
        body.add(furrow);

        const rowGroup = new THREE.Group();
        rowGroup.position.set(-0.42, 0.145, rz);
        body.add(rowGroup);
        // Fine slender tilted stalk blades instead of blocky cubes
        for (let i = 0; i < 15; i++) {
            const x = -0.84 + i * 0.12 + ((i * 7 + r * 11) % 5 - 2) * 0.012;
            const bladeH = 0.16 + ((i * 3 + r * 5) % 4) * 0.03;
            const stalk = new THREE.Mesh(
                new THREE.CylinderGeometry(0.014, 0.022, bladeH, 5),
                (i + r) % 2 === 0 ? wheatMat : wheatDark
            );
            stalk.position.set(x, bladeH * 0.46, ((i + r) % 3 - 1) * 0.022);
            stalk.rotation.z = ((i + r) % 5 - 2) * 0.06;
            rowGroup.add(stalk);
        }
        wheatRows.push(rowGroup);
    }

    // Two conical bound wheat sheaves resting beside the harvested east margin
    for (const [sx, sz] of [[0.32, 1.24], [0.16, 1.56]]) {
        const sheaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 9), hayMat);
        sheaf.position.set(sx, 0.26, sz);
        body.add(sheaf);
        const twine = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 5, 10), timber);
        twine.rotation.x = Math.PI / 2;
        twine.position.set(sx, 0.27, sz);
        body.add(twine);
    }

    // Stacked timber harvest crates beside the tractor shed apron
    for (const [cx, cy, cz, ry] of [
        [0.44, 0.20, 0.34, 0.18],
        [0.48, 0.20, 0.62, -0.22],
        [0.44, 0.36, 0.46, 0.08]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.20), timber);
        crate.position.set(cx, cy, cz);
        crate.rotation.y = ry;
        body.add(crate);
    }

    // Scaffold, damage scorches, rubble (3x3 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.88, 1092);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [barnX, 1.50, barnZ, 0.48, false],
        [siloX, 1.82, siloZ, 0.38, false],
        [shedX, 0.86, shedZ, 0.42, true],
        [-0.42, 0.34, 1.06, 0.50, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1093);
    rubble.scale.set(0.92, 0.90, Math.min(0.90, (fullD - 0.1) / fullD));
    root.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            const effectiveAnim = anim === "unpowered" ? "idle" : anim;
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
                        for (let i = 0; i < wheatRows.length; i++) {
                            const sway = mode === "active"
                                ? Math.sin(phase + i * 0.6) * 0.12
                                : Math.sin(phase + i * 0.6) * 0.04;
                            wheatRows[i].rotation.x = sway;
                        }
                        if (mode === "active") {
                            lanternGlow.emissiveIntensity = f % 2 === 0 ? 1.85 : 1.35;
                            windowGlow.emissiveIntensity = 1.45;
                            shedLampGlow.emissiveIntensity = 1.25;
                        } else {
                            lanternGlow.emissiveIntensity = 1.55;
                            windowGlow.emissiveIntensity = 1.35;
                            shedLampGlow.emissiveIntensity = 1.15;
                        }
                    }
                },
                effectiveAnim,
                frameIdx,
                totalFrames
            );
        }
    };
}
