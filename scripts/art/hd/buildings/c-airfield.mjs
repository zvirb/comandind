/**
 * Faction C Gyro Pad / Helipad (GC-B13, sprite id `c-airfield`, 3x2 tiles).
 * DS02 Voltaic / GEC aesthetic: exact 3x2 warm stone apron with a circular
 * copper-ringed electromagnetic stabilizer landing pad & pulsing cyan induction
 * nodes on the east side, and a domed porcelain & ivory control pavilion with
 * copper arch ribs and an arc charging pylon on the west side.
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

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DBD4BF", { seed: 701, seamCount: 3, rivetDensity: 0.4 });
    const ivoryHi = materials.createArmorMaterial(pal.armorHighlight || "#EDE8D8", { seed: 702, seamCount: 2, rivetDensity: 0.35 });
    const porcelain = materials.createArmorMaterial(pal.porcelain || "#E8ECEF", { seed: 703, seamCount: 2, rivetDensity: 0.15 });
    const copper = materials.createMetalMaterial(pal.copper || "#C87643", { seed: 704, roughness: 0.32, metalness: 0.8 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#3D444C", { seed: 705, roughness: 0.52, metalness: 0.62 });
    const deckMat = materials.createArmorMaterial("#4C4F52", { seed: 706, seamCount: 2, rivetDensity: 0.15 });
    const glass = materials.createGlassMaterial(pal.accent || "#38BDF8");
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#2C2F36");

    const arcCyan = materials.createEmissiveMaterial(pal.accent || "#38BDF8", 1.5);
    const arcBright = materials.createEmissiveMaterial("#C4F2FF", 2.3);
    const nodeMats = [];
    const emissiveMats = [arcCyan, arcBright];
    const baseEmissiveIntensities = [1.5, 2.3];

    const root = new THREE.Group();

    // Exact 3x2 warm stone/parchment ground plate (144x96 px)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#7E7B71",
        curbColor: "#45423C",
        seed: 700
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE; // ~2.828

    // --- East half: Circular copper-ringed electromagnetic stabilizer pad ---
    const padX = 0.50;
    const padZ = 0.04;

    const padBase = new THREE.Mesh(new THREE.CylinderGeometry(0.90, 0.96, 0.14, 24), ivory);
    padBase.position.set(padX, 0.10, padZ);
    body.add(padBase);

    const padDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.81, 0.06, 24), deckMat);
    padDeck.position.set(padX, 0.18, padZ);
    body.add(padDeck);

    // Outer fixed burnished copper stabilizer rim
    const outerCopperRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 6, 28), copper);
    outerCopperRing.rotation.x = Math.PI / 2;
    outerCopperRing.position.set(padX, 0.21, padZ);
    body.add(outerCopperRing);

    // Central electromagnetic cyan stabilizer core
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 6, 20), copper);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.set(padX, 0.215, padZ);
    body.add(coreRing);

    const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.035, 16), arcCyan);
    coreGlow.position.set(padX, 0.205, padZ);
    body.add(coreGlow);

    // Spinning copper induction ring with 4 cyan coils
    const inductionPivot = new THREE.Group();
    inductionPivot.position.set(padX, 0.225, padZ);
    body.add(inductionPivot);

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.032, 6, 24), copper);
    innerRing.rotation.x = Math.PI / 2;
    inductionPivot.add(innerRing);

    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.05), copper);
        spoke.rotation.y = a;
        spoke.position.set(Math.cos(a) * 0.54, 0.0, -Math.sin(a) * 0.54);
        inductionPivot.add(spoke);

        const coil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), arcBright);
        coil.position.set(Math.cos(a) * 0.54, 0.03, Math.sin(a) * 0.54);
        inductionPivot.add(coil);
    }

    // Team-colored bumper trim shields north & south of the landing pad
    for (const sz of [-0.96, 0.96]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.16), copper);
        trim.position.set(padX, 0.15, padZ + sz);
        markTeam(trim);
        body.add(trim);
    }

    // 6 pulsing cyan perimeter induction nodes
    for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const m = materials.createEmissiveMaterial("#5CD6FF", 1.3);
        nodeMats.push(m);
        emissiveMats.push(m);
        baseEmissiveIntensities.push(1.3);

        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.085, 0.14, 8), copper);
        pedestal.position.set(padX + Math.cos(ang) * 0.85, 0.18, padZ + Math.sin(ang) * 0.85);
        body.add(pedestal);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), m);
        bulb.position.set(padX + Math.cos(ang) * 0.85, 0.27, padZ + Math.sin(ang) * 0.85);
        body.add(bulb);
    }

    // Hazard strip dividing control pavilion from Gyro Pad
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.44), hazardMat);
    divider.position.set(-0.44, 0.08, padZ);
    body.add(divider);

    // --- West half: Domed porcelain & ivory control pavilion + arc charging pylon ---
    const bayX = -0.96;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.18, fullD * 0.80), ivory);
    plinth.position.set(bayX, 0.12, 0.0);
    body.add(plinth);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, fullD * 0.72), ivoryHi);
    hall.position.set(bayX, 0.54, 0.0);
    body.add(hall);

    // East-facing recessed bay door with hazard bar
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.82), darkSteel);
    bayDoor.position.set(bayX + 0.42, 0.42, 0.18);
    body.add(bayDoor);

    const doorBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.92), hazardMat);
    doorBar.position.set(bayX + 0.42, 0.68, 0.18);
    body.add(doorBar);

    // Team-colored roof terrace bands flanking the pavilion dome
    for (const tz of [-0.66, 0.66]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.42), copper);
        band.position.set(bayX, 0.93, tz);
        markTeam(band);
        body.add(band);
    }

    // Domed porcelain control cupola on north-west roof
    const domeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.12, 12), copper);
    domeCollar.position.set(bayX - 0.04, 0.94, -0.34);
    markTeam(domeCollar);
    body.add(domeCollar);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), porcelain);
    dome.position.set(bayX - 0.04, 1.00, -0.34);
    body.add(dome);

    // Copper arch ribs across the dome
    for (let i = 0; i < 2; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.025, 6, 18, Math.PI), copper);
        rib.position.set(bayX - 0.04, 1.00, -0.34);
        rib.rotation.y = (i * Math.PI) / 2;
        body.add(rib);
    }

    const viewport = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.12), glass);
    viewport.position.set(bayX + 0.24, 1.12, -0.34);
    body.add(viewport);

    // Elevated Faraday arc-charging pylon on SW corner of pavilion
    const pylonBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.22, 8), darkSteel);
    pylonBase.position.set(bayX - 0.02, 1.06, 0.56);
    body.add(pylonBase);

    const pylonStem = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 0.54, 8), copper);
    pylonStem.position.set(bayX - 0.02, 1.40, 0.56);
    body.add(pylonStem);

    for (const iy of [1.28, 1.48]) {
        const ins = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.026, 6, 12), porcelain);
        ins.rotation.x = Math.PI / 2;
        ins.position.set(bayX - 0.02, iy, 0.56);
        body.add(ins);
    }

    const pylonOrb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), arcBright);
    pylonOrb.position.set(bayX - 0.02, 1.74, 0.56);
    body.add(pylonOrb);

    // Scaffold, damage scorches, rubble
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.85, 708);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.86, 1.05, 0.10, 0.40, false],
        [0.44, 0.26, 0.18, 0.52, true],
        [-0.92, 1.48, -0.44, 0.36, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 439);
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
                            inductionPivot.rotation.y = phase * 0.5;
                            arcCyan.emissiveIntensity = 1.25 + Math.sin(phase) * 0.4;
                            arcBright.emissiveIntensity = 1.9 + Math.sin(phase) * 0.45;
                            for (let i = 0; i < nodeMats.length; i++) {
                                nodeMats[i].emissiveIntensity = 0.9 + Math.sin(phase + i * 0.9) * 0.3;
                            }
                        } else if (mode === "active") {
                            inductionPivot.rotation.y = phase * 2.0;
                            arcCyan.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.5;
                            arcBright.emissiveIntensity = f % 2 === 1 ? 3.2 : 1.8;
                            for (let i = 0; i < nodeMats.length; i++) {
                                const lit = (i % 3) === (f % 3);
                                nodeMats[i].emissiveIntensity = lit ? 2.8 : 0.55;
                            }
                        } else {
                            inductionPivot.rotation.y = 0;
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
