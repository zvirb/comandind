/**
 * Faction A 1950s UNCC Concrete Pier (GA-W22, sprite id `a-1950-pier`, 2x6 tiles, 4 shore facings).
 * Real-world inspiration: 1944-1956 Mulberry harbour Phoenix concrete caissons and
 * bolted Bailey steel-truss bridging spans.
 * Built in true isotropic tile units inside `facingPivot` under `zScaleGroup`
 * (`scale.z = Z_DEPTH_SCALE`) so all 4 cardinal shore directions (0=water S,
 * 1=water E, 2=water N, 3=water W) align cleanly with exact 2x6 / 6x2 grid tiles.
 * - Land rows (Z in [-3.0, -1.0]): stepped poured-concrete shore ramphead with
 *   wheel-guard curbs, supply crates and drums, and a riveted olive-steel dispatch
 *   blockhouse on the west flank with hollow UN pale-blue team-marked parapet trim.
 * - Water rows (Z in [-1.0, +3.0]): NO solid water plane (live sea renders beneath!).
 *   Three sunken rectangular compartmentalized concrete Mulberry caissons with open
 *   water gaps between them, a Bailey truss steel roadway deck with targeted side
 *   girder plates, mooring bollards, amber beacons, and a slewing olive-steel
 *   lattice jib crane hoisting a supply crate.
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C89B2E", { seed: 1308, roughness: 0.48, metalness: 0.55 });
    const hw = w * 0.46;
    const hd = d * 0.47;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.09), steel);
            post.position.set(sx, h / 2, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.07, 0.07, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.07, 0.07);
    for (const hy of [0.35, h - 0.12]) {
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, steel);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, steel);
            b.position.set(0, hy, sz);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const concrete = materials.createArmorMaterial("#5D5F5A", { seed, seamCount: 2, rivetDensity: 0.0 });
    const darkConc = materials.createArmorMaterial("#424440", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const steel = materials.createMetalMaterial("#2E332E", { seed: seed + 2, roughness: 0.72, metalness: 0.42 });
    const olive = materials.createMetalMaterial("#454D3D", { seed: seed + 3, roughness: 0.68, metalness: 0.48 });

    const chunks = [
        // Shattered shore abutment & blockhouse
        [-0.36, 0.16, -2.08, 0.96, 0.30, 0.98, 0.18, olive],
        [0.34, 0.12, -1.62, 0.72, 0.22, 0.78, -0.26, concrete],
        [-0.12, 0.10, -2.52, 0.66, 0.18, 0.48, 0.31, darkConc],
        // Broken caisson tops with open water gaps between them
        [-0.22, 0.12, -0.24, 1.05, 0.22, 0.56, 0.08, concrete],
        [0.24, 0.11, 1.08, 0.98, 0.20, 0.52, -0.14, darkConc],
        [-0.10, 0.12, 2.30, 1.18, 0.22, 0.62, 0.12, concrete],
        [0.22, 0.20, 2.22, 0.56, 0.12, 0.68, 0.38, steel]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    // Twisted Bailey truss girders fallen across gaps
    const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.92), steel);
    g1.position.set(-0.34, 0.18, 0.38);
    g1.rotation.set(0.18, 0.24, 0.12);
    g.add(g1);
    const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.98), steel);
    g2.position.set(0.30, 0.16, 1.66);
    g2.rotation.set(-0.14, -0.30, 0.08);
    g.add(g2);
    return g;
}

function buildLatticeBoom(THREE, oliveSteel, darkSteel, length) {
    const boom = new THREE.Group();
    const hw = 0.065;
    const hh = 0.065;
    for (const sx of [-hw, hw]) {
        for (const sy of [-hh, hh]) {
            const chord = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, length), oliveSteel);
            chord.position.set(sx, sy, length * 0.5);
            boom.add(chord);
        }
    }
    const bays = 5;
    const step = length / bays;
    for (let i = 0; i <= bays; i++) {
        const z = i * step;
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.018, 0.018), darkSteel);
        hBar.position.set(0, hh, z);
        boom.add(hBar);
        const lBar = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.018, 0.018), darkSteel);
        lBar.position.set(0, -hh, z);
        boom.add(lBar);
        for (const sx of [-hw, hw]) {
            const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.018, hh * 2, 0.018), darkSteel);
            vBar.position.set(sx, 0, z);
            boom.add(vBar);
        }
        if (i < bays) {
            const diagLen = Math.hypot(step, hh * 2);
            const diagAngle = Math.atan2(hh * 2, step) * (i % 2 === 0 ? 1 : -1);
            for (const sx of [-hw, hw]) {
                const diag = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, diagLen), darkSteel);
                diag.position.set(sx, 0, z + step * 0.5);
                diag.rotation.x = diagAngle;
                boom.add(diag);
            }
        }
    }
    return boom;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 6, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#8C8E84", { seed: 1301, seamCount: 4, rivetDensity: 0.14 });
    const concreteLight = materials.createArmorMaterial("#A3A499", { seed: 1302, seamCount: 3, rivetDensity: 0.08 });
    const concreteWet = materials.createArmorMaterial("#5C6058", { seed: 1303, seamCount: 3, rivetDensity: 0.10 });
    const concreteDark = materials.createArmorMaterial("#484C46", { seed: 1304, seamCount: 2, rivetDensity: 0.08 });
    const oliveSteel = materials.createMetalMaterial("#56604A", { seed: 1305, roughness: 0.50, metalness: 0.62 });
    const baileySteel = materials.createMetalMaterial("#4F5754", { seed: 1306, roughness: 0.48, metalness: 0.68 });
    const deckSteel = materials.createArmorMaterial("#63665E", { seed: 1307, seamCount: 5, rivetDensity: 0.24 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282D2B", { seed: 1309, roughness: 0.56, metalness: 0.68 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 1310, seamCount: 1, rivetDensity: 0.18 });
    const crateWood = materials.createArmorMaterial("#9B7A4B", { seed: 1311, seamCount: 3, rivetDensity: 0.12 });
    const drumOlive = materials.createMetalMaterial("#4B5B40", { seed: 1312, roughness: 0.58, metalness: 0.48 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#22262A");

    const winWarm = materials.createEmissiveMaterial("#F7D488", 1.15);
    const beaconAmber = materials.createEmissiveMaterial("#FFA822", 1.45);
    const beaconGreen = materials.createEmissiveMaterial("#5AD27A", 1.10);
    const emissiveMats = [winWarm, beaconAmber, beaconGreen];
    const baseEmissiveIntensities = [1.15, 1.45, 1.10];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    // --- LAND ROWS (Z in [-3.0, -1.0]): Stepped Poured-Concrete Ramphead & Dispatch Blockhouse ---
    const rampBase = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 1.78), concrete);
    rampBase.position.set(0, 0.11, -1.94);
    body.add(rampBase);

    // Sloping shore approach apron on landward edge
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.30), concreteLight);
    apron.position.set(0.08, 0.08, -2.76);
    apron.rotation.x = -0.32;
    body.add(apron);

    // Raised poured-concrete roadway pad + wheel-guard curbs
    const shoreRoad = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 1.74), deckSteel);
    shoreRoad.position.set(0.30, 0.25, -1.92);
    body.add(shoreRoad);

    const shoreCurbE = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 1.74), concreteLight);
    shoreCurbE.position.set(0.84, 0.28, -1.92);
    body.add(shoreCurbE);

    const shoreHazard = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.05, 0.15), hazardMat);
    shoreHazard.position.set(0, 0.24, -1.11);
    body.add(shoreHazard);

    // West-flank riveted olive-steel dispatch blockhouse on concrete plinth
    const bhX = -0.46;
    const bhZ = -2.04;
    const bhW = 0.78;
    const bhD = 1.24;
    const bhPlinth = new THREE.Mesh(new THREE.BoxGeometry(bhW + 0.08, 0.10, bhD + 0.08), concreteLight);
    bhPlinth.position.set(bhX, 0.27, bhZ);
    body.add(bhPlinth);

    const bhWalls = new THREE.Mesh(new THREE.BoxGeometry(bhW, 0.62, bhD), oliveSteel);
    bhWalls.position.set(bhX, 0.63, bhZ);
    body.add(bhWalls);

    // Riveted corner pilasters on blockhouse
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.08), darkSteel);
            pilaster.position.set(bhX + sx * (bhW * 0.5 - 0.02), 0.63, bhZ + sz * (bhD * 0.5 - 0.02));
            body.add(pilaster);
        }
    }

    // Recessed steel door facing east onto vehicle lane
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.40), darkSteel);
    doorFrame.position.set(bhX + bhW * 0.5 + 0.01, 0.54, bhZ + 0.16);
    body.add(doorFrame);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.28), concreteDark);
    doorPanel.position.set(bhX + bhW * 0.5 + 0.03, 0.54, bhZ + 0.16);
    body.add(doorPanel);

    // Hooded observation window facing seaward (+Z) & lane (+X)
    const obsWinS = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.05), winWarm);
    obsWinS.position.set(bhX, 0.72, bhZ + bhD * 0.5 + 0.01);
    body.add(obsWinS);
    const obsHoodS = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.05, 0.12), darkSteel);
    obsHoodS.position.set(bhX, 0.84, bhZ + bhD * 0.5 + 0.05);
    body.add(obsHoodS);

    const obsWinE = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.32), winWarm);
    obsWinE.position.set(bhX + bhW * 0.5 + 0.01, 0.72, bhZ - 0.28);
    body.add(obsWinE);

    // Concrete roof slab with hollow 4-strip UN pale-blue team-marked parapet trim
    const bhRoof = new THREE.Mesh(new THREE.BoxGeometry(bhW + 0.10, 0.08, bhD + 0.10), concrete);
    bhRoof.position.set(bhX, 0.98, bhZ);
    body.add(bhRoof);

    const pW = bhW + 0.12;
    const pD = bhD + 0.12;
    const pThick = 0.09;
    const pH = 0.08;
    for (const side of [-1, 1]) {
        const stripNS = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, pThick), unBlue);
        stripNS.position.set(bhX, 1.05, bhZ + side * (pD * 0.5 - pThick * 0.5));
        markTeam(stripNS);
        body.add(stripNS);
        const stripEW = new THREE.Mesh(new THREE.BoxGeometry(pThick, pH, pD - pThick * 2), unBlue);
        stripEW.position.set(bhX + side * (pW * 0.5 - pThick * 0.5), 1.05, bhZ);
        markTeam(stripEW);
        body.add(stripEW);
    }

    // Roof vent louver + short harbour signal mast with pale-blue pennant
    const ventBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.34), darkSteel);
    ventBox.position.set(bhX + 0.08, 1.08, bhZ - 0.20);
    body.add(ventBox);

    const mastX = bhX - 0.22;
    const mastZ = bhZ + 0.36;
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.44, 6), darkSteel);
    mastPole.position.set(mastX, 1.22, mastZ);
    body.add(mastPole);
    const mastTip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), beaconGreen);
    mastTip.position.set(mastX, 1.46, mastZ);
    body.add(mastTip);
    const flagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.24), unBlue);
    flagMesh.position.set(mastX, 1.34, mastZ - 0.12);
    markTeam(flagMesh);
    body.add(flagMesh);

    // Supply crates & fuel drums stacked neatly on east shore corner
    const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.30), crateWood);
    crateA.position.set(0.62, 0.33, -2.52);
    crateA.rotation.y = 0.08;
    body.add(crateA);
    const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), crateWood);
    crateB.position.set(0.62, 0.52, -2.52);
    crateB.rotation.y = -0.18;
    body.add(crateB);
    for (const [dx, dz] of [[0.64, -2.14], [0.64, -1.90]]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 10), drumOlive);
        drum.position.set(dx, 0.34, dz);
        body.add(drum);
    }

    // Twin cast-iron bollards on shore corner
    for (const bx of [-0.74, 0.74]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.16, 8), darkSteel);
        b.position.set(bx, 0.30, -1.32);
        body.add(b);
    }

    // --- WATER ROWS (Z in [-1.0, +3.0]): Three Sunken Mulberry Concrete Caissons ---
    // CRITICAL: NO solid water plane — open water clearly shows between caissons!
    const caissons = [
        { z: -0.24, w: 1.66, d: 0.72 },
        { z: 1.08, w: 1.66, d: 0.72 },
        { z: 2.34, w: 1.74, d: 0.88 }
    ];
    for (const c of caissons) {
        // Darker waterline concrete skirt
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(c.w + 0.06, 0.16, c.d + 0.06), concreteWet);
        skirt.position.set(0, 0.08, c.z);
        body.add(skirt);

        // Main poured-concrete caisson monolith
        const block = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.28, c.d), concrete);
        block.position.set(0, 0.26, c.z);
        body.add(block);

        // Concrete buttress ribs along N/S faces + recessed compartment wells on E/W shoulders
        for (const sx of [-1, 1]) {
            const shoulderTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, c.d - 0.08), concreteLight);
            shoulderTop.position.set(sx * (c.w * 0.5 - 0.10), 0.42, c.z);
            body.add(shoulderTop);

            const recess = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, c.d * 0.46), concreteDark);
            recess.position.set(sx * (c.w * 0.5 - 0.10), 0.43, c.z);
            body.add(recess);

            const fender = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.30, 0.14), darkSteel);
            fender.position.set(sx * (c.w * 0.5 + 0.025), 0.24, c.z - c.d * 0.28);
            body.add(fender);
            const fender2 = fender.clone();
            fender2.position.z = c.z + c.d * 0.28;
            body.add(fender2);

            // Mooring bollard seated on outer shoulder
            const bBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.14), darkSteel);
            bBase.position.set(sx * (c.w * 0.5 - 0.12), 0.47, c.z + c.d * 0.28);
            body.add(bBase);
            const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 8), darkSteel);
            bPost.position.set(sx * (c.w * 0.5 - 0.12), 0.55, c.z + c.d * 0.28);
            body.add(bPost);
        }

        // Front/rear vertical concrete stiffener ribs visible over open water gap
        for (const rx of [-0.52, 0, 0.52]) {
            for (const sz of [-1, 1]) {
                const rib = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.26, 0.06), concreteDark);
                rib.position.set(rx, 0.24, c.z + sz * (c.d * 0.5 + 0.02));
                body.add(rib);
            }
        }
    }

    // --- Bailey Truss Steel Roadway Deck Bridging the Three Caissons ---
    const deckStartZ = -1.04;
    const deckEndZ = 2.74;
    const deckLen = deckEndZ - deckStartZ;
    const deckMidZ = (deckStartZ + deckEndZ) * 0.5;
    const deckW = 1.24;
    const deckY = 0.43;

    // Steel under-deck stringers spanning open water gaps
    for (const sx of [-0.48, 0, 0.48]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, deckLen), darkSteel);
        stringer.position.set(sx, deckY - 0.06, deckMidZ);
        body.add(stringer);
    }

    // Roadway steel-and-concrete deck slab (slight elevation flush from shore road ramp)
    const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.08, deckLen), deckSteel);
    deckSlab.position.set(0, deckY, deckMidZ);
    body.add(deckSlab);

    // Dual darker wheel-track wear strips along the roadway + subtle center expansion seam
    for (const tx of [-0.28, 0.28]) {
        const track = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, deckLen - 0.18), concreteDark);
        track.position.set(tx, deckY + 0.045, deckMidZ);
        body.add(track);
    }
    const centerLine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, deckLen - 0.42), concreteLight);
    centerLine.position.set(0, deckY + 0.046, deckMidZ);
    body.add(centerLine);

    // Shore ramp transition plate linking abutment to deck level
    const bridgeRamp = new THREE.Mesh(new THREE.BoxGeometry(deckW - 0.08, 0.06, 0.46), baileySteel);
    bridgeRamp.position.set(0, 0.35, -0.96);
    bridgeRamp.rotation.x = -0.34;
    body.add(bridgeRamp);

    // Side Bailey truss girders (open chords + X-bracing diagonals so deck reads engineered)
    const trussH = 0.26;
    const trussX = deckW * 0.5 - 0.04;
    const bayCount = 6;
    const bayLen = deckLen / bayCount;
    for (const side of [-1, 1]) {
        const tx = side * trussX;
        const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, deckLen), baileySteel);
        botChord.position.set(tx, deckY + 0.05, deckMidZ);
        body.add(botChord);
        const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, deckLen), baileySteel);
        topChord.position.set(tx, deckY + 0.05 + trussH, deckMidZ);
        body.add(topChord);

        for (let i = 0; i <= bayCount; i++) {
            const pz = deckStartZ + i * bayLen;
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, trussH, 0.065), baileySteel);
            post.position.set(tx, deckY + 0.05 + trussH * 0.5, pz);
            body.add(post);

            if (i < bayCount) {
                const diagLen = Math.hypot(bayLen, trussH);
                const diagAng = Math.atan2(trussH, bayLen);
                const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, diagLen), darkSteel);
                d1.position.set(tx, deckY + 0.05 + trussH * 0.5, pz + bayLen * 0.5);
                d1.rotation.x = diagAng;
                body.add(d1);
                const d2 = d1.clone();
                d2.rotation.x = -diagAng;
                body.add(d2);
            }
        }

        // Targeted team-colour girder plates mounted on outer bays over the two water gaps
        for (const gz of [0.42, 1.72]) {
            const plate = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.42), unBlue);
            plate.position.set(tx + side * 0.01, deckY + 0.18, gz);
            markTeam(plate);
            body.add(plate);
        }
    }

    // Seaward tip hazard curb
    const tipHazard = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.05, 0.16), hazardMat);
    tipHazard.position.set(0, deckY + 0.06, 2.66);
    body.add(tipHazard);

    // Amber mooring beacons at seaward caisson corners
    for (const bx of [-0.74, 0.74]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.22, 6), darkSteel);
        post.position.set(bx, 0.58, 2.66);
        body.add(post);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), beaconAmber);
        lamp.position.set(bx, 0.72, 2.66);
        body.add(lamp);
    }

    // --- Slewing Olive-Steel Lattice Jib Crane on Seaward Head Caisson ---
    const craneX = 0.22;
    const craneZ = 2.12;
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 10), concreteLight);
    plinth.position.set(craneX, deckY + 0.10, craneZ);
    body.add(plinth);
    const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.08, 10), darkSteel);
    slewRing.position.set(craneX, deckY + 0.21, craneZ);
    body.add(slewRing);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(craneX, deckY + 0.25, craneZ);
    body.add(cranePivot);

    // Riveted olive-steel machinery house + counterweight
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.40), oliveSteel);
    cab.position.set(0, 0.14, -0.04);
    cranePivot.add(cab);

    const cabTeamBand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.28), unBlue);
    cabTeamBand.position.set(0, 0.22, -0.04);
    markTeam(cabTeamBand);
    cranePivot.add(cabTeamBand);

    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.04), winWarm);
    cabGlass.position.set(0, 0.16, 0.16);
    cranePivot.add(cabGlass);

    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.14), concreteDark);
    counterweight.position.set(0, 0.12, -0.28);
    cranePivot.add(counterweight);

    // Short rear A-frame gantry mast carrying jib guy wires
    const aMastL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.34, 0.035), darkSteel);
    aMastL.position.set(-0.08, 0.38, -0.14);
    cranePivot.add(aMastL);
    const aMastR = aMastL.clone();
    aMastR.position.x = 0.08;
    cranePivot.add(aMastR);
    const aBar = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.035, 0.035), darkSteel);
    aBar.position.set(0, 0.54, -0.14);
    cranePivot.add(aBar);

    // Open lattice jib boom angled up to stay strictly within headroom (1.6) & footprint bounds
    const boomLen = 0.78;
    const boomPitch = -0.68; // ~39 deg up; horiz reach ~0.60, vert rise ~0.49
    const boomGroup = buildLatticeBoom(THREE, oliveSteel, darkSteel, boomLen);
    boomGroup.position.set(0, 0.24, 0.10);
    boomGroup.rotation.x = boomPitch;
    cranePivot.add(boomGroup);

    const tipY = 0.24 + Math.sin(-boomPitch) * boomLen;
    const tipZ = 0.10 + Math.cos(-boomPitch) * boomLen;

    // Guy cables from A-frame gantry apex to jib tip
    for (const sx of [-0.07, 0.07]) {
        const dx = 0;
        const dy = tipY - 0.54;
        const dz = tipZ - (-0.14);
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, len, 6), darkSteel);
        stay.position.set(sx, 0.54 + dy * 0.5, -0.14 + dz * 0.5);
        stay.rotation.x = Math.atan2(dz, dy);
        cranePivot.add(stay);
    }

    // Hoist cable + hoisted wooden supply crate
    const hoistGroup = new THREE.Group();
    hoistGroup.position.set(0, tipY, tipZ);
    cranePivot.add(hoistGroup);

    const cableMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), darkSteel);
    cableMesh.position.set(0, -0.17, 0);
    hoistGroup.add(cableMesh);
    const crateHook = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), crateWood);
    crateHook.position.set(0, -0.40, 0);
    hoistGroup.add(crateHook);

    // Isotropic scaffold, damage scorches, and rubble
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.48);
    facingPivot.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [bhX - 0.02, 1.04, bhZ + 0.18, 0.24, false],
        [0.06, 0.49, 0.42, 0.28, false],
        [-0.08, 0.49, 1.56, 0.32, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 1319);
    facingPivot.add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames, facing = 0) {
            facingPivot.rotation.y = (facing || 0) * (Math.PI / 2);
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
                            cranePivot.rotation.y = -0.35 + Math.sin(phase) * 0.14;
                            hoistGroup.position.y = tipY + Math.sin(phase) * 0.015;
                            beaconAmber.emissiveIntensity = 1.15 + Math.sin(phase) * 0.35;
                            beaconGreen.emissiveIntensity = 0.95 + Math.cos(phase) * 0.25;
                        } else if (mode === "active") {
                            cranePivot.rotation.y = -0.35 + Math.sin(phase) * 0.62;
                            hoistGroup.position.y = tipY + Math.sin(phase * 2) * 0.04;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.5 : 0.85;
                            beaconGreen.emissiveIntensity = f % 2 === 1 ? 1.9 : 0.65;
                        } else {
                            cranePivot.rotation.y = -0.35;
                            hoistGroup.position.y = tipY;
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
