/**
 * Faction C 1950s GEC Precision Ordnance Hall (GC-W06, sprite id `c-1950-ordnance-hall`, 5x5 tiles).
 * Real-world inspiration: Swiss Federal Construction Works (K+W Thun), 1947-1956.
 * Layout (distinct from UNCC sawtooth brick factory & NALF desert hangar):
 * - West-centre main assembly hall topped by twin shallow curved poured-concrete
 *   thin-shell barrel vaults separated by a central recessed glazed skylight lantern,
 *   with crisp concrete arch ribs and team-marked gable eaves (distinct from UNCC's
 *   sawtooth brick roof and NALF's single corrugated Quonset shed).
 * - Wide south tank rollout doors (> 2.4 tiles wide) with retracted panelled steel
 *   leaves, cantilevered concrete canopy, embedded steel floor rails across the
 *   clean alpine granite apron, and warm interior shop light + electric welding arc
 *   in `active`.
 * - Exterior overhead precision portal gantry crane running along the south apron
 *   whose brass-trimmed hoist trolley traverses smoothly carrying a machined turret
 *   ring load in `active`.
 * - East-flank elevated optical bore-sighting tunnel with circular brass-bezelled
 *   collimator hood, coated blue-grey optical lens, and glowing inspection portholes.
 * - West yard annex with machined steel ring billets, calibration dial box, and
 *   wooden precision-instrument crates.
 * Tier-1 GEC rules: alpine slate-ivory, Gotthard granite, slate roof, stainless,
 * dark steel, brass accents, optical blue-grey glass. NO bare copper and NO
 * Cherenkovite cyan glow.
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
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 1201, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 1202, seamCount: 2, rivetDensity: 0.10 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 1203, seamCount: 4, rivetDensity: 0.14 });
    const graniteDark = materials.createArmorMaterial("#5D6367", { seed: 1204, seamCount: 3, rivetDensity: 0.16 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 1205, seamCount: 3, rivetDensity: 0.18 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 1206, roughness: 0.42, metalness: 0.58 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 1207, roughness: 0.50, metalness: 0.68 });
    const railSteel = materials.createMetalMaterial("#AAB4BC", { seed: 1208, roughness: 0.30, metalness: 0.82 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 1209, roughness: 0.36, metalness: 0.78 });
    const timber = materials.createArmorMaterial("#7A6144", { seed: 1210, seamCount: 2, rivetDensity: 0.08 });
    const opticalGlass = new THREE.MeshStandardMaterial({
        color: "#6B93AB",
        roughness: 0.16,
        metalness: 0.42
    });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9AE38", "#2B3137");

    const shopWarm = materials.createEmissiveMaterial("#FFDFA0", 1.15);
    const clericalGlow = materials.createEmissiveMaterial("#D8E6EE", 1.05);
    const weldCore = materials.createEmissiveMaterial("#FFF4C8", 2.8);
    const lampAmber = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const tunnelBeacon = materials.createEmissiveMaterial("#E85A4A", 1.35);
    const emissiveMats = [shopWarm, clericalGlow, weldCore, lampAmber, tunnelBeacon];
    const baseEmissiveIntensities = [1.15, 1.05, 2.8, 1.35, 1.35];

    const root = new THREE.Group();

    // Clean alpine granite-concrete compound apron (exact 5x5 footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#808480",
        curbColor: "#3D4347",
        seed: 1200
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Main Precision Assembly Hall (West-Centre, under curved barrel shell) ---
    const hallX = -0.58;
    const hallZ = -0.78;
    const hallW = 3.16;
    const hallD = 3.36;
    const wallTopY = 1.44;

    // Dressed granite plinth base
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.18, 0.28, hallD + 0.14), granite);
    plinth.position.set(hallX, 0.20, hallZ);
    body.add(plinth);

    // Poured-concrete ivory side & back walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, wallTopY - 0.30, 0.24), ivory);
    backWall.position.set(hallX, 0.87, hallZ - hallD * 0.5 + 0.12);
    body.add(backWall);

    for (const side of [-1, 1]) {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallTopY - 0.30, hallD), ivory);
        sideWall.position.set(hallX + side * (hallW * 0.5 - 0.12), 0.87, hallZ);
        body.add(sideWall);

        // Tall horizontal modernist ribbon clerestory windows along upper side walls
        const ribbonBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, hallD - 0.44), clericalGlow);
        ribbonBack.position.set(hallX + side * (hallW * 0.5 + 0.01), 1.14, hallZ);
        body.add(ribbonBack);
        for (let wz = hallZ - 1.24; wz <= hallZ + 1.28; wz += 0.62) {
            const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.40, 0.055), darkSteel);
            mullion.position.set(hallX + side * (hallW * 0.5 + 0.015), 1.14, wz);
            body.add(mullion);
        }

        // Exterior concrete buttress piers supporting the barrel-shell spring-line
        for (const bz of [-1.24, -0.42, 0.42, 1.24]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallTopY - 0.20, 0.16), graniteDark);
            pier.position.set(hallX + side * (hallW * 0.5 + 0.08), 0.80, hallZ + bz);
            body.add(pier);
        }
    }

    // Thin horizontal granite eave cornice beams supporting the concrete shell
    for (const side of [-1, 1]) {
        const eave = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, hallD + 0.28), graniteDark);
        eave.position.set(hallX + side * (hallW * 0.5 + 0.08), wallTopY, hallZ);
        body.add(eave);
    }

    // --- Twin-Bay Shallow Curved Concrete Thin-Shell Roof (distinct from NALF's single Quonset shed) ---
    const bayW = (hallW - 0.14) * 0.5;
    const bayRadius = bayW * 0.56;
    const baySquash = 0.52; // shallow graceful Swiss modernist concrete shell
    const shellDepth = hallD + 0.24;

    const shellOuterMat = slateRoof.clone();
    shellOuterMat.side = THREE.DoubleSide;

    const bayShellGeo = new THREE.CylinderGeometry(
        bayRadius,
        bayRadius,
        shellDepth,
        20,
        1,
        true,
        -Math.PI * 0.5,
        Math.PI
    );
    bayShellGeo.rotateX(-Math.PI * 0.5);
    bayShellGeo.scale(1.0, baySquash, 1.0);

    const bayRibGeo = new THREE.TorusGeometry(bayRadius + 0.04, 0.055, 8, 22, Math.PI);
    bayRibGeo.scale(1.0, baySquash, 1.0);

    const bayFasciaGeo = new THREE.TorusGeometry(bayRadius + 0.035, 0.056, 8, 22, Math.PI);
    bayFasciaGeo.scale(1.0, baySquash, 1.0);

    const bayTympShape = new THREE.Shape();
    bayTympShape.moveTo(-bayRadius + 0.02, 0);
    for (let i = 0; i <= 18; i++) {
        const a = Math.PI - (i / 18) * Math.PI;
        bayTympShape.lineTo(Math.cos(a) * (bayRadius - 0.02), Math.sin(a) * bayRadius * baySquash);
    }
    bayTympShape.closePath();
    const bayTympGeo = new THREE.ExtrudeGeometry(bayTympShape, { depth: 0.16, bevelEnabled: false });

    const bayOffsets = [-bayW * 0.52, bayW * 0.52];
    for (const bxOff of bayOffsets) {
        const bx = hallX + bxOff;

        const shellMesh = new THREE.Mesh(bayShellGeo, shellOuterMat);
        shellMesh.position.set(bx, wallTopY - 0.02, hallZ);
        body.add(shellMesh);

        // Crisp concrete transverse arch ribs across each shallow vault
        for (const rz of [-1.52, -0.76, 0.0, 0.76, 1.52]) {
            const rib = new THREE.Mesh(bayRibGeo, ivory);
            rib.position.set(bx, wallTopY - 0.02, hallZ + rz);
            body.add(rib);
        }

        // Clean ivory-white outer shell crown strip (NO NALF-style wide central red/blue tunnel stripe)
        const crown = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, shellDepth - 0.14), ivoryHi);
        crown.position.set(bx, wallTopY + bayRadius * baySquash - 0.01, hallZ);
        body.add(crown);

        // Subtle team-marked arch rim on south & north gable ends
        for (const gz of [hallZ - shellDepth * 0.5 + 0.02, hallZ + shellDepth * 0.5 - 0.02]) {
            const fasciaArc = new THREE.Mesh(bayFasciaGeo, ivoryHi);
            fasciaArc.position.set(bx, wallTopY - 0.02, gz);
            markTeam(fasciaArc);
            body.add(fasciaArc);
        }

        // Closed curved gable tympanums
        const tympN = new THREE.Mesh(bayTympGeo, ivory);
        tympN.position.set(bx, wallTopY - 0.02, hallZ - hallD * 0.5);
        body.add(tympN);
        const tympS = new THREE.Mesh(bayTympGeo, ivory);
        tympS.position.set(bx, wallTopY - 0.02, hallZ + hallD * 0.5 - 0.16);
        body.add(tympS);

        // Optical glass eyebrow lunette above the south rollout canopy on each bay
        const lunette = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16, 0, Math.PI), opticalGlass);
        lunette.scale.set(1.25, 0.52, 1);
        lunette.position.set(bx, wallTopY + 0.06, hallZ + hallD * 0.5 + 0.02);
        body.add(lunette);
    }

    // Recessed glazed skylight lantern running down the central valley between the twin shells
    const valleyGutter = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, shellDepth - 0.24), graniteDark);
    valleyGutter.position.set(hallX, wallTopY + 0.08, hallZ);
    body.add(valleyGutter);
    const valleyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, shellDepth - 0.34), clericalGlow);
    valleyGlass.position.set(hallX, wallTopY + 0.20, hallZ);
    body.add(valleyGlass);
    const valleyCap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, shellDepth - 0.26), ivoryHi);
    valleyCap.position.set(hallX, wallTopY + 0.33, hallZ);
    markTeam(valleyCap);
    body.add(valleyCap);
    for (let mz = hallZ - 1.28; mz <= hallZ + 1.28; mz += 0.64) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.055), darkSteel);
        bar.position.set(hallX, wallTopY + 0.20, mz);
        body.add(bar);
    }

    // --- Wide South Tank Rollout Doors (> 2.4 tiles wide) & Embedded Floor Rails ---
    const doorW = 2.52;
    const southZ = hallZ + hallD * 0.5;
    const rolloutApron = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.05, 1.98), graniteDark);
    rolloutApron.position.set(hallX, 0.095, southZ + 0.94);
    body.add(rolloutApron);

    const hazThreshold = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.056, 0.20), hazardMat);
    hazThreshold.position.set(hallX, 0.105, southZ + 1.84);
    body.add(hazThreshold);

    // Precision embedded steel rollout rails running cleanly out from inside the hall
    for (const rx of [-0.90, 0.90]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.058, 2.12), railSteel);
        rail.position.set(hallX + rx, 0.128, southZ + 0.86);
        body.add(rail);
    }
    for (let rz = southZ + 0.22; rz <= southZ + 1.72; rz += 0.36) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.03, 0.085), darkSteel);
        tie.position.set(hallX, 0.108, rz);
        body.add(tie);
    }

    // Cantilevered modernist concrete door canopy & dark interior bay
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.06, 0.14, 0.52), granite);
    canopy.position.set(hallX, 1.38, southZ + 0.22);
    body.add(canopy);
    const canopyStripe = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.08, 0.07, 0.08), brass);
    canopyStripe.position.set(hallX, 1.40, southZ + 0.49);
    body.add(canopyStripe);

    const doorOpening = new THREE.Mesh(new THREE.BoxGeometry(doorW, 1.18, 0.28), darkSteel);
    doorOpening.position.set(hallX, 0.68, southZ - 0.02);
    body.add(doorOpening);

    // Warm interior assembly shop backlight visible through open south doors
    const bayBackGlow = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.24, 0.88, 0.06), shopWarm);
    bayBackGlow.position.set(hallX, 0.72, southZ - 0.14);
    body.add(bayBackGlow);

    // Retracted panelled stainless-steel sliding hangar doors flanking the mouth
    for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.14, 0.14), stainless);
        leaf.position.set(hallX + side * (doorW * 0.5 + 0.12), 0.68, southZ + 0.06);
        body.add(leaf);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.16), ivoryHi);
        trim.position.set(hallX + side * (doorW * 0.5 + 0.12), 1.02, southZ + 0.06);
        markTeam(trim);
        body.add(trim);
    }

    // Active electric-arc precision welding flash inside the wide tank bay
    const weldArc = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), weldCore);
    weldArc.position.set(hallX + 0.36, 0.44, southZ + 0.26);
    weldArc.visible = false;
    body.add(weldArc);

    // --- Exterior Overhead Precision Portal Gantry Crane (South Apron) ---
    const gantryFrontZ = southZ + 1.56;
    const gantryBackZ = southZ + 0.58;
    const gantrySpan = 3.22;
    const gantryTopY = 1.62;

    for (const side of [-1, 1]) {
        const gx = hallX + side * (gantrySpan * 0.5);
        // Ground-mounted steel gantry rail
        const groundRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.48), railSteel);
        groundRail.position.set(gx, 0.12, (gantryFrontZ + gantryBackZ) * 0.5);
        body.add(groundRail);

        // Front and rear portal A-legs
        for (const gz of [gantryBackZ, gantryFrontZ]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, gantryTopY - 0.14, 0.16), darkSteel);
            leg.position.set(gx, gantryTopY * 0.5 + 0.06, gz);
            body.add(leg);
        }
        // Longitudinal runway girder
        const runway = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, gantryFrontZ - gantryBackZ + 0.26), graniteDark);
        runway.position.set(gx, gantryTopY, (gantryFrontZ + gantryBackZ) * 0.5);
        body.add(runway);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), lampAmber);
        lamp.position.set(gx, 1.24, gantryFrontZ + 0.12);
        body.add(lamp);
    }

    // Traversing overhead bridge beam (moves smoothly in Z slightly or trolley in X)
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(hallX, gantryTopY + 0.12, (gantryFrontZ + gantryBackZ) * 0.5);
    body.add(bridgeGroup);

    const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(gantrySpan + 0.24, 0.18, 0.26), stainless);
    bridgeGroup.add(bridgeBeam);
    const bridgeBand = new THREE.Mesh(new THREE.BoxGeometry(gantrySpan + 0.26, 0.075, 0.28), ivoryHi);
    bridgeBand.position.set(0, 0.04, 0);
    markTeam(bridgeBand);
    bridgeGroup.add(bridgeBand);

    // Brass-trimmed precision hoist trolley with suspended machined turret ring
    const trolleyGroup = new THREE.Group();
    trolleyGroup.position.set(0, -0.14, 0);
    bridgeGroup.add(trolleyGroup);

    const trolleyBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.34), brass);
    trolleyGroup.add(trolleyBox);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 6), darkSteel);
    cable.position.set(0, -0.32, 0);
    trolleyGroup.add(cable);
    const turretRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.065, 8, 18), stainless);
    turretRing.rotation.x = Math.PI * 0.5;
    turretRing.position.set(0, -0.62, 0);
    trolleyGroup.add(turretRing);

    // --- East-Flank Elevated Optical Bore-Sighting Tunnel ---
    const tunX = 1.66;
    const tunZ = -0.34;
    const tunW = 1.04;
    const tunD = 3.84;

    const tunPlinth = new THREE.Mesh(new THREE.BoxGeometry(tunW + 0.16, 0.26, tunD + 0.14), granite);
    tunPlinth.position.set(tunX, 0.19, tunZ);
    body.add(tunPlinth);

    const tunBody = new THREE.Mesh(new THREE.BoxGeometry(tunW, 0.88, tunD), ivory);
    tunBody.position.set(tunX, 0.74, tunZ);
    body.add(tunBody);

    const tunRoof = new THREE.Mesh(new THREE.BoxGeometry(tunW + 0.18, 0.14, tunD + 0.16), slateRoof);
    tunRoof.position.set(tunX, 1.24, tunZ);
    body.add(tunRoof);

    const tunStripe = new THREE.Mesh(new THREE.BoxGeometry(tunW + 0.20, 0.09, 0.42), ivoryHi);
    tunStripe.position.set(tunX, 1.26, tunZ + tunD * 0.5 - 0.34);
    markTeam(tunStripe);
    body.add(tunStripe);

    // Small raised calibration instrument cupola atop tunnel mid-section
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.34, 14), graniteDark);
    cupola.position.set(tunX, 1.46, tunZ - 0.62);
    body.add(cupola);
    const cupolaRing = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.08, 14), ivoryHi);
    cupolaRing.position.set(tunX, 1.62, tunZ - 0.62);
    markTeam(cupolaRing);
    body.add(cupolaRing);
    const cupolaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 14), stainless);
    cupolaCap.position.set(tunX, 1.69, tunZ - 0.62);
    body.add(cupolaCap);
    const cupolaBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), tunnelBeacon);
    cupolaBeacon.position.set(tunX, 1.80, tunZ - 0.62);
    body.add(cupolaBeacon);

    // Evenly spaced warm-lit calibration inspection portholes along east wall
    for (const pz of [-1.42, -0.72, -0.02, 0.68]) {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), brass);
        bezel.rotation.z = Math.PI * 0.5;
        bezel.position.set(tunX + tunW * 0.5 + 0.02, 0.80, tunZ + pz);
        body.add(bezel);
        const port = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.09, 12), shopWarm);
        port.rotation.z = Math.PI * 0.5;
        port.position.set(tunX + tunW * 0.5 + 0.025, 0.80, tunZ + pz);
        body.add(port);
    }

    // Projecting circular optical collimator hood at south end of bore-sighting tunnel
    const colZ = tunZ + tunD * 0.5 + 0.28;
    const colHood = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.56, 16), darkSteel);
    colHood.rotation.x = Math.PI * 0.5;
    colHood.position.set(tunX, 0.78, colZ);
    body.add(colHood);
    const colBrassRing = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.042, 8, 18), brass);
    colBrassRing.position.set(tunX, 0.78, colZ + 0.28);
    body.add(colBrassRing);
    const colLens = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18), opticalGlass);
    colLens.position.set(tunX, 0.78, colZ + 0.27);
    body.add(colLens);

    // Subtle brass calibration rail & target bench immediately south of collimator
    const benchBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.74), graniteDark);
    benchBase.position.set(tunX, 0.18, 2.28);
    body.add(benchBase);
    const targetDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 16), ivoryHi);
    targetDisc.rotation.x = Math.PI * 0.5;
    targetDisc.position.set(tunX, 0.54, 2.38);
    body.add(targetDisc);
    const targetPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), darkSteel);
    targetPost.position.set(tunX, 0.36, 2.38);
    body.add(targetPost);
    const targetBull = new THREE.Mesh(new THREE.CircleGeometry(0.11, 14), brass);
    targetBull.position.set(tunX, 0.54, 2.33);
    body.add(targetBull);

    // --- Compact West Yard Annex (Machined Billets & Precision Crates) ---
    for (let i = 0; i < 2; i++) {
        const billet = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.44, 14), stainless);
        billet.position.set(-2.12, 0.30, 1.30 + i * 0.50);
        body.add(billet);
    }
    for (const [cx, cy, cz, cw, ch, cd] of [
        [-2.08, 0.24, 2.18, 0.50, 0.30, 0.44],
        [-2.06, 0.50, 2.18, 0.38, 0.22, 0.34]
    ]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), timber);
        crate.position.set(cx, cy, cz);
        body.add(crate);
    }

    // Scaffold, damage scorches, rubble (5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.6, 1211);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hallX - 0.78, 1.88, hallZ - 0.42, 0.56, false],
        [tunX, 1.34, tunZ - 0.10, 0.48, false],
        [hallX + 0.78, 1.88, hallZ + 0.24, 0.56, true],
        [tunX, 1.32, tunZ + 1.24, 0.52, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1212);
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
                            trolleyGroup.position.x = Math.sin(phase) * 0.86;
                            weldArc.visible = true;
                            weldCore.emissiveIntensity = f % 2 === 0 ? 3.5 : 0.85;
                            lampAmber.emissiveIntensity = f % 2 === 0 ? 2.2 : 1.05;
                            tunnelBeacon.emissiveIntensity = f % 2 === 1 ? 2.3 : 0.7;
                        } else if (mode === "idle") {
                            trolleyGroup.position.x = 0;
                            weldArc.visible = false;
                            lampAmber.emissiveIntensity = 1.35;
                            tunnelBeacon.emissiveIntensity = 1.05 + Math.sin(phase) * 0.3;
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
