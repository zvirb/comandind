/**
 * Faction B Farmstead (GB-B18, sprite id `b-farm`, 3x3 tiles).
 * DS02 NALF aesthetic: exact 3x3 lightened slate/obsidian fortified agro compound
 * with an armored processing barn & twin vertical nutrient silos on the west/north
 * side, sunlit golden wheat rows under dark-steel glazed greenhouse arches with
 * grow-lamps on the north-east, and a fenced stockyard paddock with feed trough
 * and cattle on the south-east.
 */
import {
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

    const armorPrimary = materials.createArmorMaterial("#484C56", { seed: 621, seamCount: 3, rivetDensity: 0.7 });
    const armorHighlight = materials.createArmorMaterial("#666C78", { seed: 622, seamCount: 3, rivetDensity: 0.6 });
    const armorDark = materials.createArmorMaterial("#2C2F36", { seed: 623, seamCount: 2, rivetDensity: 0.45 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary, { seed: 624, seamCount: 2, rivetDensity: 0.5 });
    const metal = materials.createMetalMaterial(pal.metal, { seed: 625, roughness: 0.42, metalness: 0.7 });
    const darkSteel = materials.createMetalMaterial("#2B2E35", { seed: 626, roughness: 0.54, metalness: 0.58 });
    const soilMat = materials.createArmorMaterial("#3C3128", { seed: 627, seamCount: 1, rivetDensity: 0.0 });
    const wheatMat = materials.createArmorMaterial("#CFA646", { seed: 628, seamCount: 2, rivetDensity: 0.0 });
    const wheatTipMat = materials.createArmorMaterial("#E6C05E", { seed: 629, seamCount: 1, rivetDensity: 0.0 });
    const penMat = materials.createArmorMaterial("#52483C", { seed: 630, seamCount: 1, rivetDensity: 0.0 });
    const waterMat = materials.createGlassMaterial("#3BA4E8");
    const hideLight = materials.createArmorMaterial("#C8C2B8", { seed: 631, seamCount: 0, rivetDensity: 0.0 });
    const hideDark = materials.createArmorMaterial("#594336", { seed: 632, seamCount: 0, rivetDensity: 0.0 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D96626", "#1F2227");

    const growAmber = materials.createEmissiveMaterial("#FFB844", 1.45);
    const growGreen = materials.createEmissiveMaterial("#66EE77", 1.35);
    const beaconRed = materials.createEmissiveMaterial("#FF3322", 1.4);
    const emissiveMats = [growAmber, growGreen, beaconRed];
    const baseEmissiveIntensities = [1.45, 1.35, 1.4];

    const root = new THREE.Group();

    // Exact 3x3 obsidian/slate compound plate (144x144 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#3E4147",
        curbColor: "#1A1C21",
        seed: 620
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // --- West side: Armored agro-processing barn & twin nutrient silos ---
    const barnX = -0.82;
    const barnZ = 0.28;

    const barnPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 2.28), armorDark);
    barnPlinth.position.set(barnX, 0.10, barnZ);
    body.add(barnPlinth);

    const barnBody = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.68, 2.08), armorPrimary);
    barnBody.position.set(barnX, 0.52, barnZ);
    body.add(barnBody);

    // Sloped stealth roof armor panels (team-colored)
    for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.10, 2.16), crimson);
        slope.position.set(barnX + side * 0.25, 0.94, barnZ);
        slope.rotation.z = side * -0.32;
        markTeam(slope);
        body.add(slope);
    }

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 2.20), armorHighlight);
    ridge.position.set(barnX, 1.05, barnZ);
    body.add(ridge);

    // East-facing recessed service door with hazard header
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.84), darkSteel);
    bayDoor.position.set(barnX + 0.49, 0.40, barnZ + 0.24);
    body.add(bayDoor);

    const doorBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.94), hazardMat);
    doorBar.position.set(barnX + 0.49, 0.68, barnZ + 0.24);
    body.add(doorBar);

    const doorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), beaconRed);
    doorLamp.position.set(barnX + 0.54, 0.78, barnZ + 0.24);
    body.add(doorLamp);

    // Twin vertical nutrient silos on north-west corner
    const aeratorPivot = new THREE.Group();
    for (let i = 0; i < 2; i++) {
        const sx = -1.08 + i * 0.54;
        const sz = -1.24;

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.16, 10), armorDark);
        base.position.set(sx, 0.10, sz);
        body.add(base);

        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.08 + i * 0.14, 10), armorHighlight);
        drum.position.set(sx, 0.68 + i * 0.07, sz);
        body.add(drum);

        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 10), crimson);
        collar.position.set(sx, 1.00 + i * 0.12, sz);
        markTeam(collar);
        body.add(collar);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), armorPrimary);
        cap.position.set(sx, 1.22 + i * 0.14, sz);
        body.add(cap);

        if (i === 1) {
            aeratorPivot.position.set(sx, 1.64, sz);
            body.add(aeratorPivot);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.10, 8), darkSteel);
            aeratorPivot.add(hub);
            for (let k = 0; k < 4; k++) {
                const a = (k / 4) * Math.PI * 2;
                const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.07), metal);
                blade.rotation.y = a;
                blade.position.set(Math.cos(a) * 0.16, 0.02, Math.sin(a) * 0.16);
                aeratorPivot.add(blade);
            }
        }
    }

    // --- North-east side: Sunlit wheat rows under dark-steel greenhouse arches ---
    const plotX = 0.56;
    const plotZ = -0.82;

    const soilBed = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.10, 1.68), soilMat);
    soilBed.position.set(plotX, 0.07, plotZ);
    body.add(soilBed);

    for (let r = 0; r < 5; r++) {
        const rz = plotZ - 0.62 + r * 0.31;
        const row = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.18, 0.19), wheatMat);
        row.position.set(plotX, 0.19, rz);
        body.add(row);
        const crest = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 0.13), wheatTipMat);
        crest.position.set(plotX, 0.30, rz);
        body.add(crest);
    }

    // Overhead dark-steel greenhouse rib arches with grow-lamps
    for (const az of [-0.62, 0.0, 0.62]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.70, 0.035, 6, 16, Math.PI), darkSteel);
        arch.position.set(plotX, 0.12, plotZ + az);
        body.add(arch);

        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), az === 0 ? growGreen : growAmber);
        lamp.position.set(plotX, 0.78, plotZ + az);
        body.add(lamp);
    }

    // Overhead central light spine linking the arches
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 1.30), metal);
    spine.position.set(plotX, 0.83, plotZ);
    body.add(spine);

    // --- South-east side: Fortified fenced stockyard paddock & cattle ---
    const penX = 0.56;
    const penZ = 0.94;

    const penFloor = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.48), penMat);
    penFloor.position.set(penX, 0.06, penZ);
    body.add(penFloor);

    const posts = [
        [penX - 0.70, penZ - 0.70], [penX + 0.70, penZ - 0.70],
        [penX - 0.70, penZ + 0.70], [penX + 0.70, penZ + 0.70],
        [penX, penZ + 0.70], [penX + 0.70, penZ]
    ];
    for (const [fx, fz] of posts) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.30, 0.068), darkSteel);
        p.position.set(fx, 0.20, fz);
        body.add(p);
    }
    const rN = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.045), armorHighlight);
    rN.position.set(penX, 0.28, penZ - 0.70);
    body.add(rN);
    const rS = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.045), armorHighlight);
    rS.position.set(penX, 0.28, penZ + 0.70);
    body.add(rS);
    const rE = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.42), armorHighlight);
    rE.position.set(penX + 0.70, 0.28, penZ);
    body.add(rE);
    const rW = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.42), armorHighlight);
    rW.position.set(penX - 0.70, 0.28, penZ);
    body.add(rW);

    // Water & feed trough
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.22), darkSteel);
    trough.position.set(penX + 0.20, 0.16, penZ - 0.44);
    body.add(trough);
    const water = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.16), waterMat);
    water.position.set(penX + 0.20, 0.23, penZ - 0.44);
    body.add(water);

    // Low armored shade shelter
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.48), armorPrimary);
    awning.position.set(penX + 0.40, 0.46, penZ + 0.44);
    body.add(awning);

    // Two stylized cattle figures
    const addCow = (cx, cz, rot, hideMat) => {
        const cow = new THREE.Group();
        cow.position.set(cx, 0.20, cz);
        cow.rotation.y = rot;
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.16), hideMat);
        cow.add(torso);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), hideMat);
        head.position.set(0.20, 0.05, 0);
        cow.add(head);
        body.add(cow);
    };
    addCow(penX - 0.20, penZ + 0.08, 0.35, hideLight);
    addCow(penX + 0.14, penZ + 0.18, -0.55, hideDark);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.90, 638);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.80, 1.05, 0.22, 0.42, false],
        [0.44, 0.38, -0.64, 0.48, true],
        [-0.62, 1.38, -1.20, 0.38, true]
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
                            aeratorPivot.rotation.y = phase;
                            growAmber.emissiveIntensity = 1.15 + Math.sin(phase) * 0.35;
                            growGreen.emissiveIntensity = 1.05 + Math.sin(phase + 1.2) * 0.35;
                        } else if (mode === "active") {
                            aeratorPivot.rotation.y = phase * 2;
                            growAmber.emissiveIntensity = f % 2 === 0 ? 2.5 : 1.3;
                            growGreen.emissiveIntensity = f % 2 === 1 ? 2.5 : 1.3;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.2 : 0.85;
                        } else {
                            aeratorPivot.rotation.y = 0;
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
