/**
 * Faction B 1950s NALF Crushing Yard (GB-W04, sprite id `b-1950-crushing-yard`, 4x4 tiles).
 * Period look (1947-1956 small quarries and gold washeries): open-air sandy
 * yard behind corrugated iron windbreak screens, exposed bolted-steel jaw
 * crusher with spinning flywheel & oscillating jaw plate, rattling inclined
 * open conveyor belt carrying blue Cherenkovite chunks up to stepped timber
 * washing troughs, heaps of blue-glowing Cherenkovite gravel (GT09, never green),
 * patchy canvas shade canopy, and a wide open south unloading bay (visibly fits
 * harvesters and dump trucks).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 4, heightTiles = 4, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const corrIron = materials.createArmorMaterial("#7A7972", { seed: 981, seamCount: 6, rivetDensity: 0.25 });
    const rustIron = materials.createMetalMaterial("#744E39", { seed: 982, roughness: 0.68, metalness: 0.48 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282B30", { seed: 983, roughness: 0.56, metalness: 0.65 });
    const timber = materials.createArmorMaterial("#705336", { seed: 984, seamCount: 3, rivetDensity: 0.06 });
    const canvasTan = materials.createArmorMaterial("#AE976E", { seed: 985, seamCount: 2, rivetDensity: 0.08 });
    const teamAccent = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 986, seamCount: 2, rivetDensity: 0.22 });
    const drumAmber = materials.createMetalMaterial("#A86E2A", { seed: 987, roughness: 0.50, metalness: 0.54 });
    const beltMat = new THREE.MeshStandardMaterial({ color: "#232528", roughness: 0.90, metalness: 0.08 });
    const gravelMat = new THREE.MeshStandardMaterial({ color: "#367BA8", roughness: 0.85, metalness: 0.14 });

    // Cherenkovite ALWAYS glows blue (GT09, never green)
    const cherenkovGlow = materials.createEmissiveMaterial("#1CA8FF", 1.25);
    const cherenkovSlurry = materials.createEmissiveMaterial("#3BBFFF", 1.10);
    const yardLamp = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const emissiveMats = [cherenkovGlow, cherenkovSlurry, yardLamp];
    const baseEmissiveIntensities = [1.25, 1.10, 1.35];

    const root = new THREE.Group();

    // Open packed-earth desert quarry yard (exact 4x4 footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#8C7B5E",
        curbColor: "#4E4130",
        seed: 980
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Corrugated Iron Windbreak Screens (North & West perimeter) ---
    function addScreen(x, z, len, rotY) {
        const g = new THREE.Group();
        g.position.set(x, 0.08, z);
        g.rotation.y = rotY;
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(len, 0.94, 0.08), corrIron);
        sheet.position.set(0, 0.47, 0);
        g.add(sheet);
        // Timber brace posts
        for (let px = -len * 0.44; px <= len * 0.45; px += len * 0.44) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.06, 0.12), timber);
            post.position.set(px, 0.53, 0.06);
            g.add(post);
        }
        body.add(g);
    }
    addScreen(-0.32, -2.54, 3.10, 0);
    addScreen(-1.76, -1.04, 2.98, Math.PI / 2);
    addScreen(1.76, -1.42, 2.18, Math.PI / 2);

    // Painted team identification banner hung on the north corrugated screen
    const teamBanner = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.10), teamAccent);
    teamBanner.position.set(-0.22, 0.68, -2.47);
    markTeam(teamBanner);
    body.add(teamBanner);

    // --- Patchy Canvas Shade Canopy over NW Crusher Operator Post ---
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.05, 1.38), canvasTan);
    canopy.position.set(-1.02, 1.54, -1.58);
    canopy.rotation.z = -0.06;
    canopy.rotation.x = 0.04;
    body.add(canopy);
    const canopyStripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.44), teamAccent);
    canopyStripe.position.set(-1.02, 1.56, -1.58);
    canopyStripe.rotation.z = -0.06;
    markTeam(canopyStripe);
    body.add(canopyStripe);
    for (const [px, pz] of [[-1.68, -2.18], [-0.36, -2.18], [-1.68, -0.96], [-0.36, -0.96]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.48, 6), timber);
        pole.position.set(px, 0.80, pz);
        body.add(pole);
    }

    // --- Exposed Mechanical Jaw Crusher (west-centre) ---
    const crusherX = -0.98;
    const crusherZ = -1.16;
    const crusherFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.64, 0.88), darkSteel);
    crusherFrame.position.set(crusherX, 0.40, crusherZ);
    body.add(crusherFrame);

    // Cast-iron feed chute hopper
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 0.72), rustIron);
    chute.position.set(crusherX, 0.88, crusherZ);
    body.add(chute);
    const chuteOre = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.52), cherenkovGlow);
    chuteOre.position.set(crusherX, 1.02, crusherZ);
    body.add(chuteOre);

    // Oscillating jaw plate (animates in active)
    const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.08), rustIron);
    jawPlate.position.set(crusherX, 0.66, crusherZ + 0.46);
    body.add(jawPlate);

    // Exposed spinning flywheel
    const flywheelPivot = new THREE.Group();
    flywheelPivot.position.set(crusherX - 0.52, 0.58, crusherZ);
    body.add(flywheelPivot);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 14), darkSteel);
    rim.rotation.z = Math.PI / 2;
    flywheelPivot.add(rim);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 0.05), rustIron);
    flywheelPivot.add(spoke);

    // --- Rattling Inclined Open Conveyor Belt (crusher -> east washing troughs) ---
    const convGroup = new THREE.Group();
    convGroup.position.set(0.06, 0.86, -1.04);
    convGroup.rotation.z = 0.24;
    body.add(convGroup);

    const convRails = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.10, 0.42), rustIron);
    convGroup.add(convRails);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.05, 0.32), beltMat);
    belt.position.set(0, 0.06, 0);
    convGroup.add(belt);

    // Moving blue Cherenkovite chunks riding up the belt
    const beltChunks = [];
    for (let c = 0; c < 4; c++) {
        const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), cherenkovGlow);
        chunk.scale.set(1.0, 0.72, 1.0);
        convGroup.add(chunk);
        beltChunks.push({ mesh: chunk, base: -0.72 + c * 0.46 });
    }

    // Conveyor timber trestle support
    const trestle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.40), timber);
    trestle.position.set(0.14, 0.46, -1.04);
    body.add(trestle);

    // --- Stepped Timber & Steel Washing Troughs (east flank) ---
    for (let t = 0; t < 2; t++) {
        const tx = 1.08;
        const tz = -0.82 + t * 0.92;
        const ty = 0.74 - t * 0.26;
        const troughBox = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.28, 0.70), timber);
        troughBox.position.set(tx, ty, tz);
        body.add(troughBox);

        const slurry = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.56), cherenkovSlurry);
        slurry.position.set(tx, ty + 0.12, tz);
        body.add(slurry);

        // Timber legs under upper trough
        for (const lx of [-0.42, 0.42]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, ty - 0.08, 0.08), timber);
            leg.position.set(tx + lx, (ty - 0.08) * 0.5 + 0.08, tz + 0.26);
            body.add(leg);
        }
    }

    // --- Heaps of Blue-Glowing Cherenkovite Gravel (NE & E corners) ---
    for (const [gx, gz, r, h] of [
        [0.42, -1.96, 0.54, 0.62],
        [1.14, -1.86, 0.46, 0.52],
        [1.06, 0.88, 0.48, 0.48],
        [1.42, 1.48, 0.36, 0.38]
    ]) {
        const baseHeap = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), gravelMat);
        baseHeap.position.set(gx, 0.08 + h * 0.5, gz);
        body.add(baseHeap);
        const capCrystal = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.32, 0), cherenkovGlow);
        capCrystal.scale.set(1.1, 0.68, 0.95);
        capCrystal.position.set(gx, 0.08 + h * 0.65, gz);
        body.add(capCrystal);
    }

    // --- Wide Open Sand-Packed South Unloading Bay (fits harvesters & dump trucks) ---
    // Low timber wheel guide rails & ground dumping pit
    for (const rx of [-1.42, 0.52]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.62), timber);
        rail.position.set(rx, 0.15, 1.54);
        body.add(rail);
    }
    const dumpPit = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.92), darkSteel);
    dumpPit.position.set(-0.45, 0.10, 1.06);
    body.add(dumpPit);
    const pitOre = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.68), cherenkovGlow);
    pitOre.position.set(-0.45, 0.12, 1.06);
    body.add(pitOre);

    // Oil drums & amber work lantern pole beside unloading lane
    for (const [dx, dz, mat] of [[-1.56, 0.68, drumAmber], [-1.56, 0.98, rustIron], [0.68, 1.98, drumAmber]]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.34, 10), mat);
        drum.position.set(dx, 0.25, dz);
        body.add(drum);
    }
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.38, 6), timber);
    lampPole.position.set(0.68, 0.76, 0.92);
    body.add(lampPole);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), yardLamp);
    lamp.position.set(0.68, 1.48, 0.92);
    body.add(lamp);

    // Scaffold, damage scorches, rubble (4x4 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.78, 990);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [crusherX, 1.12, crusherZ, 0.56, false],
        [1.08, 0.92, -0.82, 0.50, false],
        [-0.45, 0.28, 1.06, 0.58, true],
        [0.06, 1.04, -1.04, 0.48, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 991);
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
                        const t = f / Math.max(1, total);
                        const phase = t * Math.PI * 2;
                        for (const bc of beltChunks) {
                            const shift = mode === "active" ? (t * 0.6) % 0.46 : 0;
                            bc.mesh.position.set(bc.base + shift, 0.15, 0);
                        }
                        if (mode === "active") {
                            flywheelPivot.rotation.x = phase * 2;
                            jawPlate.position.y = 0.66 + Math.sin(phase * 2) * 0.05;
                            convGroup.position.y = 0.86 + (f % 2 === 0 ? 0.015 : -0.01);
                            cherenkovGlow.emissiveIntensity = 1.4 + Math.sin(phase) * 0.25;
                            yardLamp.emissiveIntensity = f % 2 === 0 ? 2.1 : 1.05;
                        } else if (mode === "idle") {
                            flywheelPivot.rotation.x = phase;
                            jawPlate.position.y = 0.66;
                            convGroup.position.y = 0.86;
                            cherenkovGlow.emissiveIntensity = 1.15;
                            yardLamp.emissiveIntensity = 1.35;
                        } else {
                            flywheelPivot.rotation.x = 0;
                            jawPlate.position.y = 0.66;
                            convGroup.position.y = 0.86;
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
