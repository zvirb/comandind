/**
 * Faction A 1950s UNCC River Power Station (GA-W26, sprite id `a-1950-river-station`, 5x3 tiles, headroom 2.0).
 * Real-world inspiration: dams and hydroelectric powerhouses of the Tennessee Valley Authority (1940s-1950s).
 * - West half: poured-concrete spillway weir with 4 heavy tapered buttress piers, 3 vertical ribbed
 *   steel sluice gates (slightly raised in `active`, lowered in `unpowered`), steel catwalk bridge
 *   with hazard-yellow railings, dark upstream reservoir channel, and foaming white-water tailrace
 *   chutes animating downstream.
 * - Center-East: monumental TVA poured-concrete turbine hall with dark-brick lower base course,
 *   tall vertical industrial mullioned windows glowing warm amber, flat concrete roof carrying a
 *   travelling steel gantry crane on parallel rails, and hollow pale UN blue (`#7AA8D4`) `markTeam`
 *   fascia strips & yard curb bands.
 * - East flank: compact outdoor switchgear yard with 2 ribbed steel transformers, glazed porcelain
 *   bushings, overhead galvanised gantry portal frame, and perimeter wire-rail posts.
 * - Clean hydroelectric power: zero smoke, zero bare copper, zero Cherenkovite glow.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#878981", { seed: 2601, seamCount: 3, rivetDensity: 0.12, wear: 0.42 });
    const concreteLight = materials.createArmorMaterial("#9B9C94", { seed: 2602, seamCount: 2, rivetDensity: 0.08, wear: 0.34 });
    const concreteDark = materials.createArmorMaterial("#5A5D57", { seed: 2603, seamCount: 2, rivetDensity: 0.12, wear: 0.50 });
    const brickPlinth = materials.createArmorMaterial("#6B5146", { seed: 2604, seamCount: 3, rivetDensity: 0.0, wear: 0.48 });
    const olive = materials.createArmorMaterial("#63694D", { seed: 2605, seamCount: 2, rivetDensity: 0.55, wear: 0.42 });
    const galvSteel = materials.createMetalMaterial("#9FA6AA", { seed: 2606, roughness: 0.44, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2B3036", { seed: 2607, roughness: 0.54, metalness: 0.72 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2608, seamCount: 1, rivetDensity: 0.08, wear: 0.22 });
    const hazardYellow = materials.createArmorMaterial("#D9A626", { seed: 2609, seamCount: 0, rivetDensity: 0.0, wear: 0.36 });
    const porcelain = new THREE.MeshStandardMaterial({ color: "#E6E3D8", roughness: 0.28, metalness: 0.06 });
    const waterDark = new THREE.MeshStandardMaterial({ color: "#2D5268", roughness: 0.22, metalness: 0.18 });
    const waterTail = new THREE.MeshStandardMaterial({ color: "#3B6880", roughness: 0.26, metalness: 0.16 });
    const foamMat = new THREE.MeshStandardMaterial({ color: "#E4F2F8", roughness: 0.35, metalness: 0.02, transparent: true, opacity: 0.78 });
    const foamSoft = new THREE.MeshStandardMaterial({ color: "#B8DCEB", roughness: 0.32, metalness: 0.04, transparent: true, opacity: 0.62 });

    const windowWarm = materials.createEmissiveMaterial("#FFE8A6", 1.35);
    const beaconAmber = materials.createEmissiveMaterial("#FFB840", 1.65);
    const emissiveMats = [windowWarm, beaconAmber];
    const baseEmissiveIntensities = [1.35, 1.65];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6B6D66",
        curbColor: "#323530",
        seed: 2600
    });
    plate.scale.set(0.94, 1.0, 0.94);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Hollow Perimeter UN Blue `markTeam` Curb Border ---
    const rimW = 4.46;
    const rimD = 3.74;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.08, 0.045, 0.07), unBlue);
        curbNS.position.set(0, 0.135, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, rimD - 0.08), unBlue);
        curbEW.position.set(side * (rimW * 0.5), 0.135, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. West Side: Concrete River Weir, 3 Steel Sluice Gates & Tailrace White Water ---
    const weirCenterX = -1.26;

    // Recessed upstream headpond basin (-Z) and tailrace discharge channel (+Z)
    const headWater = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 1.12), waterDark);
    headWater.position.set(weirCenterX, 0.15, -1.22);
    body.add(headWater);

    const tailWater = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.05, 1.88), waterTail);
    tailWater.position.set(weirCenterX, 0.11, 0.88);
    body.add(tailWater);

    // Concrete retaining wing walls along west rim & between spillway and turbine hall
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, 3.60), concrete);
    westWall.position.set(-2.18, 0.54, 0.0);
    body.add(westWall);

    const dividerWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.04, 3.60), concrete);
    dividerWall.position.set(-0.34, 0.60, 0.0);
    body.add(dividerWall);

    // Low concrete apron weir sill running east-west
    const sillBlock = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.58, 0.48), concreteDark);
    sillBlock.position.set(weirCenterX, 0.36, -0.52);
    body.add(sillBlock);

    // Sloped spillway chute concrete glacis
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.48, 0.62), concreteDark);
    glacis.rotation.x = 0.62;
    glacis.position.set(weirCenterX, 0.32, -0.14);
    body.add(glacis);

    // 4 tapered concrete spillway buttress piers + 3 animated vertical steel sluice gates
    const pierXs = [-2.06, -1.52, -0.98, -0.44];
    for (const px of pierXs) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.12, 1.24), concreteLight);
        pier.position.set(px, 0.66, -0.32);
        body.add(pier);

        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.28), concrete);
        nose.position.set(px, 0.46, 0.36);
        body.add(nose);
    }

    const sluiceGates = [];
    const foamStrips = [];
    for (let i = 0; i < 3; i++) {
        const gx = (pierXs[i] + pierXs[i + 1]) * 0.5;

        // Vertical steel lifting gate plate + hoist rods
        const gateGroup = new THREE.Group();
        gateGroup.position.set(gx, 0.58, -0.48);
        body.add(gateGroup);

        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.56, 0.08), darkSteel);
        gateGroup.add(leaf);
        for (const ry of [-0.18, 0.0, 0.18]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.05, 0.12), galvSteel);
            rib.position.set(0, ry, 0.02);
            gateGroup.add(rib);
        }
        for (const rx of [-0.12, 0.12]) {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.54, 6), galvSteel);
            rod.position.set(rx, 0.42, 0);
            gateGroup.add(rod);
        }
        sluiceGates.push(gateGroup);

        // Sleek water-hugging foaming chute & downstream white-water wake streaks
        const plume = new THREE.Group();
        plume.position.set(gx, 0.145, 0.22);
        body.add(plume);

        // Foamy boil right at the spillway toe
        const boil = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.028, 0.22), foamMat);
        boil.position.set(0, 0.03, 0.0);
        plume.add(boil);

        // Narrow trailing current ribbons hugging the water surface
        for (const [ox, oz, len, w] of [
            [-0.10, 0.34, 0.44, 0.075],
            [0.09, 0.54, 0.52, 0.068],
            [-0.01, 0.86, 0.60, 0.058]
        ]) {
            const streak = new THREE.Mesh(new THREE.BoxGeometry(w, 0.018, len), foamSoft);
            streak.position.set(ox, 0.0, oz);
            plume.add(streak);
        }
        foamStrips.push(plume);
    }

    // Steel footbridge deck & hoist winches spanning across top of the 4 weir piers
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 0.46), concreteLight);
    bridgeDeck.position.set(weirCenterX, 1.24, -0.52);
    body.add(bridgeDeck);

    const bridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.05, 0.035), unBlue);
    bridgeTrim.position.set(weirCenterX, 1.24, -0.275);
    markTeam(bridgeTrim);
    body.add(bridgeTrim);

    const railF = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.032, 0.032), hazardYellow);
    railF.position.set(weirCenterX, 1.38, -0.31);
    body.add(railF);
    const railB = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.032, 0.032), hazardYellow);
    railB.position.set(weirCenterX, 1.38, -0.73);
    body.add(railB);

    for (let i = 0; i < 3; i++) {
        const hx = (pierXs[i] + pierXs[i + 1]) * 0.5;
        const winch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), olive);
        winch.position.set(hx, 1.36, -0.52);
        body.add(winch);
    }

    // --- 3. Center-East: Long TVA Turbine Hall with Tall Windows & Roof Gantry Crane ---
    const hallX = 0.48;
    const hallZ = -0.12;
    const hallW = 1.46;
    const hallH = 1.18;
    const hallD = 2.98;

    // Dark brick base course
    const hallPlinth = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.06, 0.30, hallD + 0.06), brickPlinth);
    hallPlinth.position.set(hallX, 0.25, hallZ);
    body.add(hallPlinth);

    // Poured concrete upper turbine hall body
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, hallD), concrete);
    hallBody.position.set(hallX, 0.88, hallZ);
    body.add(hallBody);

    // Flat overhanging roof slab & parapet lip
    const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.12, 0.10, hallD + 0.12), concreteDark);
    hallRoof.position.set(hallX, 1.50, hallZ);
    body.add(hallRoof);

    // Targeted UN blue `markTeam` cornice fascia bands (hollow trim, not whole roof)
    for (const side of [-1, 1]) {
        const fasciaEW = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.10, hallD + 0.04), unBlue);
        fasciaEW.position.set(hallX + side * (hallW * 0.5 + 0.025), 1.38, hallZ);
        markTeam(fasciaEW);
        body.add(fasciaEW);

        const fasciaNS = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.04, 0.10, 0.036), unBlue);
        fasciaNS.position.set(hallX, 1.38, hallZ + side * (hallD * 0.5 + 0.025));
        markTeam(fasciaNS);
        body.add(fasciaNS);
    }

    // Tall vertical industrial windows along East & South faces + concrete pilasters
    for (let i = 0; i < 4; i++) {
        const wz = hallZ - 0.96 + i * 0.64;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.78, 0.34), darkSteel);
        frame.position.set(hallX + hallW * 0.5 + 0.015, 0.86, wz);
        body.add(frame);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.70, 0.26), windowWarm);
        glass.position.set(hallX + hallW * 0.5 + 0.018, 0.86, wz);
        body.add(glass);

        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.18, 0.14), concreteLight);
        pilaster.position.set(hallX + hallW * 0.5 + 0.02, 0.88, wz + 0.32);
        body.add(pilaster);
    }

    // South entrance rolling steel equipment door + tall flanking clerestory windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.05), darkSteel);
    door.position.set(hallX, 0.44, hallZ + hallD * 0.5 + 0.02);
    body.add(door);
    for (const wx of [-0.46, 0.46]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.66, 0.048), windowWarm);
        sw.position.set(hallX + wx, 0.88, hallZ + hallD * 0.5 + 0.02);
        body.add(sw);
    }

    // Parallel gantry crane rails running the length of the powerhouse roof
    for (const rx of [-0.56, 0.56]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, hallD - 0.16), darkSteel);
        rail.position.set(hallX + rx, 1.57, hallZ);
        body.add(rail);
    }

    // Iconic TVA travelling roof gantry crane (slides along hallZ between idle & active)
    const gantry = new THREE.Group();
    gantry.position.set(hallX, 1.58, hallZ - 0.20);
    body.add(gantry);

    for (const lx of [-0.56, 0.56]) {
        for (const lz of [-0.22, 0.22]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.08), hazardYellow);
            leg.position.set(lx, 0.24, lz);
            gantry.add(leg);
        }
        const truck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.62), darkSteel);
        truck.position.set(lx, 0.04, 0);
        gantry.add(truck);
    }
    const gBridge = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.16, 0.46), olive);
    gBridge.position.set(0, 0.52, 0);
    gantry.add(gBridge);
    const gCab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.30), unBlue);
    gCab.position.set(0.28, 0.68, 0);
    markTeam(gCab);
    gantry.add(gCab);
    const gBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), beaconAmber);
    gBeacon.position.set(-0.46, 0.64, 0);
    gantry.add(gBeacon);

    // 3 draft-tube access hatches on south powerhouse forecourt apron
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.62), concreteLight);
    apron.position.set(hallX, 0.12, 1.56);
    body.add(apron);

    // --- 4. East Flank: Compact Outdoor Transformer Switchyard ---
    const yardX = 1.72;
    const yardPad = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 2.70), concreteDark);
    yardPad.position.set(yardX, 0.14, 0.0);
    body.add(yardPad);

    for (const tz of [-0.68, 0.58]) {
        // Ribbed oil-cooled steel power transformer tank
        const tx = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.62), darkSteel);
        tx.position.set(yardX, 0.40, tz);
        body.add(tx);
        for (const rOff of [-0.20, 0.0, 0.20]) {
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.06), galvSteel);
            fin.position.set(yardX, 0.38, tz + rOff);
            body.add(fin);
        }
        // Ceramic HV bushings on transformer lid
        for (const bz of [-0.18, 0.0, 0.18]) {
            const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.26, 7), porcelain);
            bush.position.set(yardX, 0.74, tz + bz);
            body.add(bush);
        }
        // Heavy insulated bus connector back to powerhouse wall
        const lead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.06), darkSteel);
        lead.position.set(yardX - 0.32, 0.72, tz);
        body.add(lead);
    }

    // Galvanised steel overhead switchyard portal gantry frame
    for (const pz of [-1.06, 0.0, 1.06]) {
        for (const px of [-0.36, 0.36]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 1.04, 6), galvSteel);
            post.position.set(yardX + px, 0.66, pz);
            body.add(post);
        }
        const xArm = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.048, 0.048), galvSteel);
        xArm.position.set(yardX, 1.16, pz);
        body.add(xArm);
    }
    for (const lx of [-0.20, 0.20]) {
        const busWire = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 2.16, 5), darkSteel);
        busWire.rotation.x = Math.PI / 2;
        busWire.position.set(yardX + lx, 1.12, 0);
        body.add(busWire);
    }

    // --- 5. Standard Build Scaffold, Damage Scorch & Destroyed Rubble ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 2.05, 2615);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.42, 1.32, 0.45, 0.60, false],
        [-0.95, 0.88, -0.30, 0.72, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2616);
    rubble.scale.set(0.88, 0.84, Math.min(0.88, (fullD - 0.14) / fullD));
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
                        const phase = total > 0 ? f / total : 0;
                        if (mode === "unpowered") {
                            for (const g of sluiceGates) g.position.y = 0.44;
                            for (const p of foamStrips) p.visible = false;
                            gantry.position.z = hallZ - 0.35;
                            windowWarm.emissiveIntensity = 0.0;
                            beaconAmber.emissiveIntensity = 0.0;
                        } else if (mode === "active") {
                            for (let i = 0; i < sluiceGates.length; i++) {
                                sluiceGates[i].position.y = 0.72 + Math.sin(phase * Math.PI * 2 + i) * 0.03;
                            }
                            for (let i = 0; i < foamStrips.length; i++) {
                                foamStrips[i].visible = true;
                                foamStrips[i].position.z = 0.14 + ((f + i) % 3) * 0.08;
                                foamStrips[i].scale.y = 1.25;
                            }
                            gantry.position.z = hallZ + Math.sin(phase * Math.PI * 2) * 0.58;
                            windowWarm.emissiveIntensity = 1.65;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.5 : 1.0;
                        } else if (mode === "idle") {
                            for (const g of sluiceGates) g.position.y = 0.58;
                            for (let i = 0; i < foamStrips.length; i++) {
                                foamStrips[i].visible = true;
                                foamStrips[i].position.z = 0.14 + ((f + i) % 2) * 0.05;
                                foamStrips[i].scale.y = 0.9;
                            }
                            gantry.position.z = hallZ - 0.15 + Math.sin(phase * Math.PI * 2) * 0.12;
                            windowWarm.emissiveIntensity = 1.35;
                            beaconAmber.emissiveIntensity = 1.65;
                        } else {
                            for (const g of sluiceGates) g.position.y = 0.58;
                            for (const p of foamStrips) p.visible = mode !== "build" || (total > 0 && f / total >= 0.86);
                            gantry.position.z = hallZ - 0.20;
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
