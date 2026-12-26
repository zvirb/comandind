/**
 * Faction A 1950s UNCC Tank Works (GA-W06, sprite id `a-1950-tank-works`, 5x5 tiles).
 * Period look (1947-1956 wartime brick tank factory): long heavy brick
 * assembly hall topped by a classic four-bay sawtooth north-light glass roof,
 * twin brick ventilator stacks, huge tank-sized south rollout door (> 2.4 tiles
 * wide) with raised steel shutter slats and welding glow in `active`, embedded
 * steel assembly floor rails running straight out across the concrete apron,
 * overhead travelling gantry beam, stacked raw armour plates, and spare-parts
 * crates. Zero futuristic tech or green crystals.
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

    const brick = materials.createArmorMaterial("#854C3D", { seed: 1001, seamCount: 5, rivetDensity: 0.08 });
    const concrete = materials.createArmorMaterial("#7A7D78", { seed: 1002, seamCount: 4, rivetDensity: 0.16 });
    const slate = materials.createArmorMaterial("#464C52", { seed: 1003, seamCount: 3, rivetDensity: 0.22 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 1004, seamCount: 2, rivetDensity: 0.45 });
    const oliveSteel = materials.createMetalMaterial("#565E4D", { seed: 1005, roughness: 0.50, metalness: 0.62 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 1006, roughness: 0.56, metalness: 0.66 });
    const railSteel = materials.createMetalMaterial("#A3ABB2", { seed: 1007, roughness: 0.34, metalness: 0.80 });
    const armourPlate = materials.createMetalMaterial("#646D6A", { seed: 1008, roughness: 0.52, metalness: 0.68 });
    const timber = materials.createArmorMaterial("#6D5438", { seed: 1009, seamCount: 2, rivetDensity: 0.08 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#24272B");

    const skylightGlow = materials.createEmissiveMaterial("#DCEAF2", 1.05);
    const windowGlow = materials.createEmissiveMaterial("#F5CF82", 1.05);
    const weldGlow = materials.createEmissiveMaterial("#A0E4FF", 1.65);
    const lampAmber = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const emissiveMats = [skylightGlow, windowGlow, weldGlow, lampAmber];
    const baseEmissiveIntensities = [1.05, 1.05, 1.65, 1.35];

    const root = new THREE.Group();

    // Heavy 5x5 concrete factory compound apron (exact footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#616360",
        curbColor: "#2C2E2B",
        seed: 1000
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Embedded Steel Assembly Floor Rails & South Rollout Apron ---
    const apronX = 0.0;
    const rolloutApron = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.05, 2.58), slate);
    rolloutApron.position.set(apronX, 0.10, 1.88);
    body.add(rolloutApron);

    const hazThreshold = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.055, 0.24), hazardMat);
    hazThreshold.position.set(apronX, 0.11, 2.86);
    body.add(hazThreshold);

    for (const rx of [-0.88, 0.88]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 2.66), railSteel);
        rail.position.set(apronX + rx, 0.135, 1.80);
        body.add(rail);
    }
    for (let z = 0.72; z <= 2.72; z += 0.40) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.03, 0.10), darkSteel);
        tie.position.set(apronX, 0.115, z);
        body.add(tie);
    }

    // --- Long Heavy Brick Assembly Hall (North/Centre mass) ---
    const hallZ = -0.96;
    const hallW = 4.24;
    const hallD = 3.56;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.16, 0.28, hallD + 0.14), concrete);
    plinth.position.set(0, 0.22, hallZ);
    body.add(plinth);

    const hallWalls = new THREE.Mesh(new THREE.BoxGeometry(hallW, 1.38, hallD), brick);
    hallWalls.position.set(0, 1.04, hallZ);
    body.add(hallWalls);

    // Tall industrial steel-mullioned windows on west & east brick walls
    for (const side of [-1, 1]) {
        for (const wz of [-2.12, -1.34, -0.56, 0.22]) {
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 0.46), windowGlow);
            win.position.set(side * (hallW * 0.5 + 0.01), 1.06, wz);
            body.add(win);
            const mul = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.66, 0.04), darkSteel);
            mul.position.set(side * (hallW * 0.5 + 0.01), 1.06, wz);
            body.add(mul);
        }
    }

    // Reinforced cornice cap & team-marked perimeter parapet fascia
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.18, 0.14, hallD + 0.16), slate);
    cornice.position.set(0, 1.78, hallZ);
    body.add(cornice);

    const fasciaBand = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.22, 0.14, 0.18), bunkerHi);
    fasciaBand.position.set(0, 1.80, hallZ + hallD * 0.5 + 0.04);
    markTeam(fasciaBand);
    body.add(fasciaBand);

    // --- Classic Four-Bay Sawtooth North-Light Glass Roof ---
    for (let i = 0; i < 4; i++) {
        const bayZ = -2.26 + i * 0.86;
        // Sloped solid dark steel south face
        const slope = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.18, 0.10, 0.90), slate);
        slope.rotation.x = 0.52;
        slope.position.set(0, 2.08, bayZ + 0.08);
        body.add(slope);

        // Team-marked ridge trim stripe on outer bays for crisp 50% zoom readability
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.14, 0.08, 0.14), bunkerHi);
        ridge.position.set(0, 2.30, bayZ - 0.28);
        if (i === 0 || i === 2) markTeam(ridge);
        body.add(ridge);

        // Vertical glowing frosted glass north-light skylight pane
        const skylight = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.30, 0.44, 0.06), skylightGlow);
        skylight.position.set(0, 2.06, bayZ - 0.32);
        body.add(skylight);

        // Brick gable side triangles / end caps (rectangular stepped shoulder)
        for (const side of [-1, 1]) {
            const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.72), brick);
            cap.position.set(side * (hallW * 0.5 - 0.08), 2.02, bayZ + 0.04);
            body.add(cap);
        }
    }

    // --- Huge Tank-Sized South Rollout Door (> 2.4 tiles wide) ---
    const doorW = 2.48;
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.48, 1.38, 0.34), concrete);
    doorFrame.position.set(apronX, 0.76, hallZ + hallD * 0.5 + 0.12);
    body.add(doorFrame);

    const doorOpening = new THREE.Mesh(new THREE.BoxGeometry(doorW, 1.18, 0.38), darkSteel);
    doorOpening.position.set(apronX, 0.68, hallZ + hallD * 0.5 + 0.14);
    body.add(doorOpening);

    // Raised riveted steel shutter slats near top of tank opening
    for (let y = 0.96; y <= 1.22; y += 0.09) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.04, 0.05, 0.09), oliveSteel);
        slat.position.set(apronX, y, hallZ + hallD * 0.5 + 0.32);
        body.add(slat);
    }

    // Interior electric-arc welding flash visible inside the wide tank bay in `active`
    const weldArc = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), weldGlow);
    weldArc.position.set(0.32, 0.46, hallZ + hallD * 0.5 + 0.34);
    body.add(weldArc);

    // --- Overhead Riveted Steel Rollout Gantry Beam & Travelling Hoist ---
    for (const lx of [-1.42, 1.42]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.56, 0.20), darkSteel);
        col.position.set(lx, 0.86, 2.38);
        body.add(col);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 1.54), oliveSteel);
        rail.position.set(lx, 1.56, 1.66);
        body.add(rail);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), lampAmber);
        lamp.position.set(lx, 1.28, 2.50);
        body.add(lamp);
    }
    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.22, 0.28), oliveSteel);
    bridgeBeam.position.set(0, 1.68, 1.72);
    body.add(bridgeBeam);
    const bridgeStripe = new THREE.Mesh(new THREE.BoxGeometry(3.10, 0.08, 0.30), bunkerHi);
    bridgeStripe.position.set(0, 1.72, 1.72);
    markTeam(bridgeStripe);
    body.add(bridgeStripe);

    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(0, 1.50, 1.72);
    body.add(trolleyGroup);
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.34), darkSteel);
    trolleyGroup.add(trolley);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.56, 6), railSteel);
    cable.position.set(0, -0.28, 0);
    trolleyGroup.add(cable);
    const hookLoad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.38), armourPlate);
    hookLoad.position.set(0, -0.58, 0);
    trolleyGroup.add(hookLoad);

    // --- Side Brick Ventilator Stacks (East & West flanks) ---
    for (const [sx, sz] of [[-1.92, -2.52], [1.92, -2.52]]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.12, 10), brick);
        stack.position.set(sx, 2.16, sz);
        body.add(stack);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.10, 10), darkSteel);
        cap.position.set(sx, 2.74, sz);
        body.add(cap);
    }

    // --- Stacked Raw Steel Armour Plates & Timber Crates (SW/SE corners) ---
    for (let p = 0; p < 3; p++) {
        const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.52), armourPlate);
        plateMesh.position.set(-1.90, 0.15 + p * 0.10, 1.98);
        plateMesh.rotation.y = (p - 1) * 0.06;
        body.add(plateMesh);
    }
    for (const [cx, cy, cz, cw, ch, cd] of [
        [1.92, 0.24, 1.88, 0.54, 0.32, 0.42],
        [1.92, 0.24, 2.38, 0.46, 0.30, 0.40],
        [1.92, 0.54, 2.10, 0.42, 0.28, 0.36]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), timber);
        crate.position.set(cx, cy, cz);
        body.add(crate);
    }

    // Scaffold, damage scorches, rubble (5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.6, 1010);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.86, 2.36, -1.40, 0.72, false],
        [1.06, 2.36, -0.54, 0.64, false],
        [0.0, 1.82, 1.72, 0.68, true],
        [1.42, 1.48, 0.88, 0.58, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1011);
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
                        if (mode === "active") {
                            trolleyGroup.position.x = Math.sin(phase) * 0.78;
                            weldArc.visible = true;
                            weldGlow.emissiveIntensity = f % 2 === 0 ? 3.2 : 0.8;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.05;
                        } else if (mode === "idle") {
                            trolleyGroup.position.x = 0;
                            weldArc.visible = false;
                            lampAmber.emissiveIntensity = 1.35;
                        } else {
                            trolleyGroup.position.x = 0;
                            weldArc.visible = false;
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
