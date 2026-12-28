/**
 * Shared Three.js HD PBR models for CV04 1950s friendly town buildings:
 * what a town can do for its friends (GM11–GM15).
 *
 * Each of the 6 kinds builds from the same geometry in two architectural kits:
 *   - desert: `coastal-stone`
 *   - green:  `european-brick` (supports `snow = true` in winter)
 *
 * Pure 1947–1956 period look: masonry, brick, timber, canvas, corrugated steel,
 * cast iron, glass oil/electric lamps. Zero team colour, no red cross/crescent
 * (medicine uses pale blue `#7CC4E8` / `#A6E1FA`), no invented real-world brands.
 */
import {
    Z_DEPTH_SCALE,
    CIVILIAN_KITS,
    MEDICINE_FLAG_COLOR,
    MEDICINE_LAMP_COLOR,
    addAwning,
    addChimney,
    addDoor,
    addLamp,
    addMedicineMarker,
    addRearAndSideDetails,
    addRoof,
    addSign,
    addStairs,
    addWashingLine,
    addWaterTank,
    addWindow,
    applyCivilianBuildingState,
    createCivilianGroundPlate,
    createCivilianRubble,
    createDamageOverlays,
    createWallMaterial,
    markNightGlow
} from "/hd/civilian-parts.mjs";

function makeParts() {
    return {
        body: null,
        rubble: null,
        scorch: null,
        cracks: null,
        smokePuffs: [],
        shuttersOpen: [],
        shuttersClosed: [],
        shuttersBroken: [],
        washingIntact: [],
        washingSlack: [],
        nightGlowMeshes: [],
        lampsOn: [],
        lampsOff: [],
        emissiveMats: [],
        baseEmissiveIntensities: [],
        flagPivot: null,
        sparks: [],
        beaconGlow: null
    };
}

function applyFriendlyState(parts, state = "lit", frameIdx = 0, totalFrames = 4) {
    applyCivilianBuildingState(parts, state, frameIdx, totalFrames);
    const isLit = state === "lit";

    for (let i = 0; i < parts.sparks.length; i++) {
        const sp = parts.sparks[i];
        if (!sp) continue;
        // Alternate spark cluster visibility and jitter position across lit frames
        const active = isLit && ((i + frameIdx) % 2 === 0 || (i === 0 && frameIdx === 0));
        sp.visible = active;
        if (active && sp.userData.basePos) {
            const bp = sp.userData.basePos;
            const angle = ((frameIdx * 1.9 + i * 2.3) % (Math.PI * 2));
            const r = 0.04 + ((frameIdx + i) % 3) * 0.04;
            sp.position.set(
                bp.x + Math.cos(angle) * r,
                bp.y + ((frameIdx + i) % 3) * 0.05,
                bp.z + Math.sin(angle) * r * 0.5
            );
            sp.scale.setScalar(0.8 + ((frameIdx + i) % 3) * 0.25);
        }
    }

    if (parts.beaconGlow) {
        parts.beaconGlow.visible = isLit;
        if (isLit && parts.beaconGlow.material) {
            const pulse = 1.8 + Math.sin((frameIdx / Math.max(1, totalFrames)) * Math.PI * 2) * 0.7;
            parts.beaconGlow.material.emissiveIntensity = pulse;
        }
    }
}

function buildLookoutTower(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const isDesert = kit.id === "coastal-stone";
    const wallMat = createWallMaterial(THREE, kit.wallKind, kit.wallColors[0], { seed, repeatX: 1, repeatY: 2 });
    const upperWallMat = createWallMaterial(
        THREE,
        isDesert ? "plaster" : "timber",
        isDesert ? "#E0D1B5" : "#6B4E35",
        { seed: seed + 5, repeatX: 1, repeatY: 1 }
    );
    const stoneMat = new THREE.MeshStandardMaterial({ color: kit.plinthColor, roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: kit.beamEndColor, roughness: 0.88 });
    const railMat = new THREE.MeshStandardMaterial({ color: "#3A3631", roughness: 0.72, metalness: 0.35 });
    const snowMat = new THREE.MeshStandardMaterial({ color: kit.snowCapColor, roughness: 0.78 });

    // Lower stone/brick base room
    const baseW = 0.66;
    const baseD = 0.62 * Z_DEPTH_SCALE;
    const baseH = 0.72;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(baseW + 0.06, 0.12, baseD + 0.06), stoneMat);
    plinth.position.set(0, baseY + 0.06, 0);
    body.add(plinth);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseD), wallMat);
    lower.position.set(0, baseY + baseH * 0.5, 0);
    body.add(lower);

    addDoor(THREE, body, parts, {
        x: -0.10,
        y: baseY + 0.21,
        z: baseD * 0.5 + 0.01,
        width: 0.18,
        height: 0.32,
        kit,
        withLamp: true
    });
    addWindow(THREE, body, parts, {
        x: 0.18,
        y: baseY + 0.38,
        z: baseD * 0.5 + 0.01,
        width: 0.13,
        height: 0.18,
        kit,
        withShutters: false
    });

    // Tapered mid shaft
    const shaftH = 0.84;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.46, shaftH, 0.46 * Z_DEPTH_SCALE), wallMat);
    shaft.position.set(0, baseY + baseH + shaftH * 0.5, 0);
    body.add(shaft);

    // Timber corner posts & cross-braces on shaft
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, shaftH + 0.08, 0.05), woodMat);
            post.position.set(sx * 0.24, baseY + baseH + shaftH * 0.5, sz * 0.24 * Z_DEPTH_SCALE);
            body.add(post);
        }
    }

    // Overhanging wooden watch gallery deck
    const deckY = baseY + baseH + shaftH;
    const deckW = 0.72;
    const deckD = 0.68 * Z_DEPTH_SCALE;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.08, deckD), woodMat);
    deck.position.set(0, deckY + 0.04, 0);
    body.add(deck);

    // Low wooden parapet railing around gallery
    for (const sz of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.14, 0.04), woodMat);
        rail.position.set(0, deckY + 0.15, sz * (deckD * 0.5 - 0.02));
        body.add(rail);
    }
    for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, deckD), woodMat);
        rail.position.set(sx * (deckW * 0.5 - 0.02), deckY + 0.15, 0);
        body.add(rail);
    }

    // Upper watch lantern cabin (four corner posts + open glowing window band)
    const cabH = 0.44;
    const cabW = 0.48;
    const cabD = 0.44 * Z_DEPTH_SCALE;
    const coreDark = new THREE.Mesh(
        new THREE.BoxGeometry(cabW - 0.08, cabH - 0.06, cabD - 0.08),
        new THREE.MeshStandardMaterial({ color: "#27231E", roughness: 0.7 })
    );
    coreDark.position.set(0, deckY + 0.08 + cabH * 0.5, 0);
    body.add(coreDark);

    // Warm lookout lantern glow (sign of work while town gives GM12 sight)
    const beaconMat = new THREE.MeshStandardMaterial({
        color: "#FFE09A",
        emissive: "#FFB84D",
        emissiveIntensity: 2.2,
        roughness: 0.18
    });
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.04, 0.24, cabD - 0.04), beaconMat);
    beacon.position.set(0, deckY + 0.30, 0);
    markNightGlow(beacon, "#FFC966");
    body.add(beacon);
    parts.beaconGlow = beacon;
    parts.nightGlowMeshes.push(beacon);
    parts.emissiveMats.push(beaconMat);
    parts.baseEmissiveIntensities.push(2.2);

    // Cabin posts & mullions
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.055, cabH, 0.055), upperWallMat);
            p.position.set(sx * (cabW * 0.5 - 0.01), deckY + 0.08 + cabH * 0.5, sz * (cabD * 0.5 - 0.01));
            body.add(p);
        }
    }

    // Small brass spotting scope poking out of the front rail
    const scopeMat = new THREE.MeshStandardMaterial({ color: "#8C6F38", roughness: 0.4, metalness: 0.72 });
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.24, 6), scopeMat);
    scope.rotation.x = Math.PI / 2 - 0.15;
    scope.position.set(0.16, deckY + 0.25, deckD * 0.5 + 0.04);
    body.add(scope);

    // Watchtower cap roof (flat parapet for desert, pitched pyramid for green)
    const roofY = deckY + 0.08 + cabH;
    if (isDesert) {
        const cap = new THREE.Mesh(
            new THREE.BoxGeometry(deckW + 0.04, 0.08, deckD + 0.04),
            snow ? snowMat : new THREE.MeshStandardMaterial({ color: kit.roofColor, roughness: 0.9 })
        );
        cap.position.set(0, roofY + 0.04, 0);
        body.add(cap);
        const rim = new THREE.Mesh(
            new THREE.BoxGeometry(deckW + 0.08, 0.05, deckD + 0.08),
            snow ? snowMat : new THREE.MeshStandardMaterial({ color: kit.parapetColor, roughness: 0.88 })
        );
        rim.position.set(0, roofY + 0.09, 0);
        body.add(rim);
    } else {
        const roofMat = snow
            ? snowMat
            : new THREE.MeshStandardMaterial({ color: kit.roofColor, roughness: 0.84 });
        const pyramid = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.34, 4), roofMat);
        pyramid.rotation.y = Math.PI / 4;
        pyramid.scale.set(1.0, 1.0, Z_DEPTH_SCALE * 0.72);
        pyramid.position.set(0, roofY + 0.17, 0);
        body.add(pyramid);
    }

    // Small lightning/signal finial
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.22, 5), railMat);
    finial.position.set(0, roofY + (isDesert ? 0.20 : 0.42), 0);
    body.add(finial);

    return { w: baseW, d: baseD, h: baseH, cz: 0, cx: 0 };
}

function buildDoctorsHouse(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const isDesert = kit.id === "coastal-stone";
    const wallMat = createWallMaterial(
        THREE,
        isDesert ? "plaster" : "brick",
        isDesert ? "#E6DECF" : "#A37E6E",
        { seed, repeatX: 1, repeatY: 1 }
    );
    const plinthMat = new THREE.MeshStandardMaterial({ color: kit.plinthColor, roughness: 0.92 });
    const medMat = new THREE.MeshStandardMaterial({ color: MEDICINE_FLAG_COLOR, roughness: 0.65 });

    const w = 0.78;
    const d = 0.72 * Z_DEPTH_SCALE;
    const h = 0.76;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.11, d + 0.05), plinthMat);
    plinth.position.set(0, baseY + 0.055, -0.04);
    body.add(plinth);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, -0.04);
    body.add(shell);

    const fz = -0.04 + d * 0.5;
    // Pale-blue trim band across front (medicine marker — NO red cross or crescent)
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.06, 0.05), medMat);
    band.position.set(0, baseY + 0.48, fz + 0.015);
    body.add(band);

    // Front porch canopy + waiting bench
    addAwning(THREE, body, {
        x: -0.08,
        y: baseY + 0.44,
        z: fz,
        width: 0.48,
        depth: 0.20,
        kit,
        customColor: MEDICINE_FLAG_COLOR
    });
    addDoor(THREE, body, parts, {
        x: -0.10,
        y: baseY + 0.20,
        z: fz + 0.01,
        width: 0.20,
        height: 0.30,
        kit,
        withLamp: false
    });
    addWindow(THREE, body, parts, {
        x: 0.20,
        y: baseY + 0.28,
        z: fz + 0.01,
        width: 0.19,
        height: 0.22,
        kit,
        glowColor: "#E8F6FF",
        withShutters: true
    });
    // Side window
    addWindow(THREE, body, parts, {
        x: w * 0.5 + 0.01,
        y: baseY + 0.34,
        z: -0.04,
        width: 0.18,
        height: 0.22,
        kit,
        glowColor: "#E8F6FF",
        withShutters: false,
        rotY: Math.PI / 2
    });

    // Small wooden bench under canopy
    const benchMat = new THREE.MeshStandardMaterial({ color: "#6E5239", roughness: 0.88 });
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.08), benchMat);
    bench.position.set(0.24, baseY + 0.06, fz + 0.10);
    body.add(bench);

    // Pale-blue medicine flag and glowing door lamp
    addMedicineMarker(THREE, body, parts, { x: 0.14, y: baseY + 0.62, z: fz - 0.14 });
    // Second explicit door lamp right over the threshold in pale blue
    addLamp(THREE, body, parts, { x: -0.10, y: baseY + 0.42, z: fz + 0.08, color: MEDICINE_LAMP_COLOR, scale: 1.25 });

    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, snow, seed: seed + 3 });
    body.children[body.children.length - 1].position.set(0, baseY + h, -0.04);
    addChimney(THREE, body, parts, { x: -0.24, y: topY - 0.04, z: -0.20, height: 0.26, kit });

    return { w, d, h, cz: -0.04, cx: 0 };
}

function buildGuestHouse(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, kit.wallKind, kit.wallColors[0], { seed, repeatX: 2, repeatY: 2 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: kit.plinthColor, roughness: 0.92 });
    const trimMat = new THREE.MeshStandardMaterial({ color: kit.trimColor, roughness: 0.85 });
    const woodMat = new THREE.MeshStandardMaterial({ color: kit.beamEndColor, roughness: 0.88 });

    const w = 1.56;
    const d = 1.22 * Z_DEPTH_SCALE;
    const h = 1.18; // Two welcoming storeys
    const cz = -0.14 * Z_DEPTH_SCALE;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.14, d + 0.06), plinthMat);
    plinth.position.set(0, baseY + 0.07, cz);
    body.add(plinth);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(0, baseY + h * 0.5, cz);
    body.add(shell);

    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.07, 0.05, d + 0.07), trimMat);
    band.position.set(0, baseY + 0.58, cz);
    body.add(band);

    const fz = cz + d * 0.5;
    // Wide covered front veranda awning
    addAwning(THREE, body, { x: 0, y: baseY + 0.54, z: fz, width: w - 0.10, depth: 0.34, kit });

    // Entrance stairs and double door
    addStairs(THREE, body, { x: 0, y: baseY, z: fz + 0.08, width: 0.62, steps: 2, color: kit.trimColor });
    addDoor(THREE, body, parts, { x: 0, y: baseY + 0.25, z: fz + 0.01, width: 0.26, height: 0.36, kit, doubleDoor: true, withLamp: true });

    // Ground & upper warm windows
    for (const wx of [-0.50, 0.50]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.31, z: fz + 0.01, width: 0.22, height: 0.24, kit, withShutters: true });
    }
    for (const wx of [-0.48, 0, 0.48]) {
        addWindow(THREE, body, parts, { x: wx, y: baseY + 0.88, z: fz + 0.01, width: 0.21, height: 0.26, kit, withShutters: true });
    }
    for (const side of [-1, 1]) {
        addWindow(THREE, body, parts, {
            x: side * (w * 0.5 + 0.01),
            y: baseY + 0.88,
            z: cz,
            width: 0.22,
            height: 0.25,
            kit,
            withShutters: false,
            rotY: side > 0 ? Math.PI / 2 : -Math.PI / 2
        });
    }

    // Two visible canvas guest cots / beds resting along the covered front porch (GM13 beds cue)
    const sheetMat = new THREE.MeshStandardMaterial({ color: "#EDE6D6", roughness: 0.92 });
    const blanketMat = new THREE.MeshStandardMaterial({ color: "#586E5A", roughness: 0.94 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: "#F4EFE4", roughness: 0.90 });
    for (const bx of [-0.52, 0.52]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.19), woodMat);
        frame.position.set(bx, baseY + 0.06, fz + 0.24);
        body.add(frame);
        const matt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.16), sheetMat);
        matt.position.set(bx, baseY + 0.11, fz + 0.24);
        body.add(matt);
        const quilt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.165), blanketMat);
        quilt.position.set(bx + 0.04, baseY + 0.115, fz + 0.24);
        body.add(quilt);
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.13), pillowMat);
        pillow.position.set(bx - 0.09, baseY + 0.145, fz + 0.24);
        body.add(pillow);
    }

    // Fascia sign ("GUEST HOUSE" — generic, no brand)
    addSign(THREE, body, { x: 0, y: baseY + 0.64, z: fz + 0.09, width: 0.92, height: 0.15, text: "GUEST HOUSE", kit });

    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, snow, seed: seed + 7 });
    body.children[body.children.length - 1].position.set(0, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.52, y: topY - 0.04, z: cz - 0.26, height: 0.30, kit });
    addWaterTank(THREE, body, { x: 0.48, y: topY, z: cz - 0.20, kit });
    if (kit.id === "coastal-stone") {
        addWashingLine(THREE, body, parts, { x: -0.05, y: topY, z: cz + 0.12, span: 0.56 });
    }

    return { w, d, h, cz, cx: 0 };
}

function buildPackMule(THREE, parent, { x, y, z, rotY = 0, coatHex = "#6E5A47", packHex = "#9C8462" }) {
    const mule = new THREE.Group();
    mule.position.set(x, y, z);
    mule.rotation.y = rotY;
    parent.add(mule);

    const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.92 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: "#2B2520", roughness: 0.9 });
    const packMat = new THREE.MeshStandardMaterial({ color: packHex, roughness: 0.88 });

    // Body barrel
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.09), coatMat);
    barrel.position.set(0, 0.13, 0);
    mule.add(barrel);

    // Pack saddle panniers
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.075, 0.13), packMat);
    pack.position.set(-0.01, 0.165, 0);
    mule.add(pack);

    // Neck + head + long mule ears
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.05), coatMat);
    neck.position.set(0.08, 0.18, 0);
    neck.rotation.z = -0.35;
    mule.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.048, 0.045), coatMat);
    head.position.set(0.12, 0.20, 0);
    mule.add(head);
    for (const sz of [-0.016, 0.016]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.048, 0.012), coatMat);
        ear.position.set(0.10, 0.24, sz);
        ear.rotation.z = 0.2;
        mule.add(ear);
    }

    // Four legs
    for (const lx of [-0.055, 0.055]) {
        for (const lz of [-0.03, 0.03]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.02), hoofMat);
            leg.position.set(lx, 0.045, lz);
            mule.add(leg);
        }
    }
}

function buildGuidesHut(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const wallMat = createWallMaterial(THREE, kit.wallKind, kit.wallColors[1] || kit.wallColors[0], { seed, repeatX: 1, repeatY: 1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: kit.beamEndColor, roughness: 0.90 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#C2AA7B", roughness: 0.94 });
    const crateMat = new THREE.MeshStandardMaterial({ color: "#8B6E4A", roughness: 0.88 });

    // Small hut pushed slightly back to give room for hitching rail, ropes & mules
    const w = 0.68;
    const d = 0.46 * Z_DEPTH_SCALE;
    const h = 0.56;
    const cz = -0.17 * Z_DEPTH_SCALE;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(-0.04, baseY + h * 0.5, cz);
    body.add(shell);

    const fz = cz + d * 0.5;
    addDoor(THREE, body, parts, { x: -0.18, y: baseY + 0.19, z: fz + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.14, y: baseY + 0.27, z: fz + 0.01, width: 0.16, height: 0.18, kit, withShutters: true });

    // Canvas lean-to shelter over entrance
    addAwning(THREE, body, { x: -0.04, y: baseY + 0.44, z: fz, width: 0.66, depth: 0.22, kit });

    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, snow, seed: seed + 9 });
    body.children[body.children.length - 1].position.set(-0.04, baseY + h, cz);
    addChimney(THREE, body, parts, { x: -0.26, y: topY - 0.03, z: cz - 0.10, height: 0.22, kit });

    // Coiled climbing ropes hung on hut side & ground post (GM14 cue)
    for (let i = 0; i < 2; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 6, 12), ropeMat);
        coil.position.set(w * 0.5 - 0.02, baseY + 0.30 - i * 0.13, cz + 0.06);
        coil.rotation.y = Math.PI / 2;
        body.add(coil);
    }

    // Wooden hitching rail in the front yard
    const railZ = 0.26 * Z_DEPTH_SCALE;
    for (const px of [-0.36, 0.20]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.24, 0.036), woodMat);
        post.position.set(px, baseY + 0.12, railZ);
        body.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.03, 0.03), woodMat);
    bar.position.set(-0.08, baseY + 0.20, railZ);
    body.add(bar);

    // Pack crate and spare rope coil by the door
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.12), crateMat);
    crate.position.set(0.32, baseY + 0.055, fz + 0.12);
    body.add(crate);
    const flatRope = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 6, 10), ropeMat);
    flatRope.rotation.x = Math.PI / 2;
    flatRope.position.set(0.32, baseY + 0.125, fz + 0.12);
    body.add(flatRope);

    // Two waiting pack mules beside the rail
    buildPackMule(THREE, body, { x: -0.22, y: baseY, z: railZ + 0.11, rotY: 0.25, coatHex: "#7A634C", packHex: "#A8906B" });
    buildPackMule(THREE, body, { x: 0.08, y: baseY, z: railZ + 0.13, rotY: -0.35, coatHex: "#5D5248", packHex: "#87765B" });

    return { w, d, h, cz, cx: -0.04 };
}

function buildRepairYard(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const isDesert = kit.id === "coastal-stone";
    const wallMat = createWallMaterial(THREE, kit.wallKind, kit.wallColors[0], { seed, repeatX: 2, repeatY: 1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: "#4D5459", roughness: 0.56, metalness: 0.65 });
    const rustSteelMat = new THREE.MeshStandardMaterial({ color: "#765341", roughness: 0.72, metalness: 0.48 });
    const woodMat = new THREE.MeshStandardMaterial({ color: "#6E5238", roughness: 0.90 });
    const drumMat = new THREE.MeshStandardMaterial({ color: "#4E5D52", roughness: 0.68, metalness: 0.35 });
    const snowMat = new THREE.MeshStandardMaterial({ color: kit.snowCapColor, roughness: 0.78 });

    // Workshop shed on the back half of the 2x2 yard
    const shedW = 1.62;
    const shedD = 0.74 * Z_DEPTH_SCALE;
    const shedH = 0.88;
    const shedZ = -0.38 * Z_DEPTH_SCALE;

    const shed = new THREE.Mesh(new THREE.BoxGeometry(shedW, shedH, shedD), wallMat);
    shed.position.set(0, baseY + shedH * 0.5, shedZ);
    body.add(shed);

    // Corrugated steel workshop roof
    const roofMat = snow
        ? snowMat
        : new THREE.MeshStandardMaterial({ color: isDesert ? "#6E6A63" : "#51585D", roughness: 0.60, metalness: 0.45 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(shedW + 0.12, 0.08, shedD + 0.16), roofMat);
    roof.position.set(0, baseY + shedH + 0.04, shedZ + 0.04);
    roof.rotation.x = 0.08;
    body.add(roof);

    // Tall forge chimney with animated smoke
    addChimney(THREE, body, parts, { x: -0.58, y: baseY + shedH + 0.04, z: shedZ - 0.14, height: 0.44, kit });

    const fz = shedZ + shedD * 0.5;
    // Wide open repair bay door with warm forge interior glow
    const bayDark = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.54, 0.08),
        new THREE.MeshStandardMaterial({ color: "#1A1715", roughness: 0.8 })
    );
    bayDark.position.set(-0.20, baseY + 0.27, fz + 0.01);
    body.add(bayDark);

    const forgeGlowMat = new THREE.MeshStandardMaterial({
        color: "#FFAE42",
        emissive: "#FF7B1C",
        emissiveIntensity: 1.9,
        roughness: 0.3
    });
    const forgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.04), forgeGlowMat);
    forgeGlow.position.set(-0.20, baseY + 0.22, fz + 0.048);
    markNightGlow(forgeGlow, "#FF9A3C");
    body.add(forgeGlow);
    parts.nightGlowMeshes.push(forgeGlow);
    parts.emissiveMats.push(forgeGlowMat);
    parts.baseEmissiveIntensities.push(1.9);

    addLamp(THREE, body, parts, { x: -0.20, y: baseY + 0.62, z: fz + 0.09, color: "#FFCE7A" });
    addDoor(THREE, body, parts, { x: 0.48, y: baseY + 0.21, z: fz + 0.01, width: 0.20, height: 0.32, kit, withLamp: true });
    addSign(THREE, body, { x: 0.04, y: baseY + 0.72, z: fz + 0.08, width: 0.96, height: 0.16, text: "REPAIR YARD", kit });

    // Low perimeter yard wall posts at the front corners (quiet civilian boundary)
    const wallPostMat = new THREE.MeshStandardMaterial({ color: kit.plinthColor, roughness: 0.92 });
    for (const sx of [-1, 1]) {
        const cornerWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.62), wallPostMat);
        cornerWall.position.set(sx * 0.84, baseY + 0.11, 0.42 * Z_DEPTH_SCALE);
        body.add(cornerWall);
    }

    // Stacked steel railway rails (GM15 cue)
    const skidMat = new THREE.MeshStandardMaterial({ color: "#4E3D2D", roughness: 0.94 });
    const railBaseZ = 0.22 * Z_DEPTH_SCALE;
    for (const sx of [-0.62, -0.28]) {
        const skid = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.36), skidMat);
        skid.position.set(sx, baseY + 0.025, railBaseZ);
        body.add(skid);
    }
    for (let r = 0; r < 4; r++) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.045), r % 2 === 0 ? steelMat : rustSteelMat);
        rail.position.set(-0.45, baseY + 0.075, railBaseZ - 0.11 + r * 0.072);
        body.add(rail);
    }
    for (let r = 0; r < 3; r++) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.045), steelMat);
        rail.position.set(-0.45, baseY + 0.125, railBaseZ - 0.07 + r * 0.072);
        body.add(rail);
    }

    // Stacked iron pipes (GM15 cue)
    const pipeBaseZ = 0.56 * Z_DEPTH_SCALE;
    for (let row = 0; row < 2; row++) {
        const count = row === 0 ? 3 : 2;
        for (let i = 0; i < count; i++) {
            const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.62, 8), i % 2 === 0 ? rustSteelMat : steelMat);
            pipe.rotation.z = Math.PI / 2;
            pipe.position.set(0.36, baseY + 0.05 + row * 0.085, pipeBaseZ - 0.09 + (i + row * 0.5) * 0.105);
            body.add(pipe);
        }
    }

    // Stacked wooden utility / telegraph poles (GM15 cue)
    const poleBaseZ = 0.18 * Z_DEPTH_SCALE;
    for (let i = 0; i < 3; i++) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.72, 7), woodMat);
        pole.rotation.z = Math.PI / 2;
        pole.position.set(0.36, baseY + 0.042 + (i === 2 ? 0.068 : 0), poleBaseZ + (i === 2 ? 0.05 : i * 0.095));
        body.add(pole);
    }

    // Oil drum & workbench beside the repair bay
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.19, 8), drumMat);
    drum.position.set(0.68, baseY + 0.095, fz + 0.18);
    body.add(drum);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.16), woodMat);
    bench.position.set(-0.20, baseY + 0.07, fz + 0.24);
    body.add(bench);

    // Animated welding / forge sparks at the workbench (sign of work while lit)
    const sparkColors = ["#FFF1A8", "#FFC247", "#FF8C24"];
    for (let i = 0; i < 4; i++) {
        const spMat = new THREE.MeshStandardMaterial({
            color: sparkColors[i % sparkColors.length],
            emissive: sparkColors[i % sparkColors.length],
            emissiveIntensity: 3.0,
            roughness: 0.1
        });
        const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), spMat);
        const bp = {
            x: -0.20 + (i - 1.5) * 0.07,
            y: baseY + 0.20 + (i % 2) * 0.08,
            z: fz + 0.24
        };
        sp.position.set(bp.x, bp.y, bp.z);
        sp.userData.basePos = bp;
        markNightGlow(sp, "#FFCC55");
        body.add(sp);
        parts.sparks.push(sp);
        parts.nightGlowMeshes.push(sp);
        parts.emissiveMats.push(spMat);
        parts.baseEmissiveIntensities.push(3.0);
    }

    return { w: shedW, d: shedD, h: shedH, cz: shedZ, cx: 0 };
}

function buildBakery(THREE, body, parts, kit, snow, seed) {
    const baseY = 0.10;
    const isDesert = kit.id === "coastal-stone";
    const wallMat = createWallMaterial(
        THREE,
        kit.wallKind,
        isDesert ? "#DFCEB2" : "#965C47",
        { seed, repeatX: 1, repeatY: 1 }
    );
    const brickOvenMat = createWallMaterial(THREE, "brick", "#8F4F3C", { seed: seed + 13, repeatX: 1, repeatY: 1 });
    const sackMat = new THREE.MeshStandardMaterial({ color: "#C8B58E", roughness: 0.94 });
    const breadMat = new THREE.MeshStandardMaterial({ color: "#C78E4A", roughness: 0.85 });
    const woodMat = new THREE.MeshStandardMaterial({ color: kit.beamEndColor, roughness: 0.9 });

    const w = 0.68;
    const d = 0.64 * Z_DEPTH_SCALE;
    const h = 0.64;

    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    shell.position.set(-0.08, baseY + h * 0.5, 0);
    body.add(shell);

    const fz = d * 0.5;
    // Front bakery awning, door, glowing display window with bread loaves
    addAwning(THREE, body, { x: -0.08, y: baseY + 0.44, z: fz, width: 0.64, depth: 0.22, kit });
    addDoor(THREE, body, parts, { x: -0.24, y: baseY + 0.19, z: fz + 0.01, width: 0.18, height: 0.28, kit, withLamp: true });
    addWindow(THREE, body, parts, { x: 0.08, y: baseY + 0.24, z: fz + 0.01, width: 0.22, height: 0.20, kit, glowColor: "#FFD485", withShutters: false });

    // Bread display tray on counter
    for (let i = 0; i < 3; i++) {
        const loaf = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.036, 0.045), breadMat);
        loaf.position.set(0.01 + i * 0.065, baseY + 0.15, fz + 0.09);
        body.add(loaf);
    }

    // Painted fascia sign
    addSign(THREE, body, { x: -0.08, y: baseY + 0.55, z: fz + 0.05, width: 0.56, height: 0.12, text: "BAKERY", kit });

    // Projecting brick dome oven on the right side (unmistakable silhouette)
    const ovenX = 0.30;
    const ovenZ = -0.06;
    const ovenBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.34), brickOvenMat);
    ovenBase.position.set(ovenX, baseY + 0.13, ovenZ);
    body.add(ovenBase);
    const ovenDome = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), brickOvenMat);
    ovenDome.position.set(ovenX, baseY + 0.26, ovenZ);
    body.add(ovenDome);

    // Tall bakery chimney rising from oven with animated woodsmoke puffs
    addChimney(THREE, body, parts, { x: ovenX, y: baseY + 0.34, z: ovenZ - 0.04, height: 0.44, kit });

    // Small wooden grain-store bin + burlap flour sacks beside front-right
    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.16), woodMat);
    bin.position.set(0.28, baseY + 0.075, fz - 0.08);
    body.add(bin);
    for (let s = 0; s < 2; s++) {
        const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.10, 7), sackMat);
        sack.position.set(0.26 + s * 0.08, baseY + 0.05, fz + 0.10);
        body.add(sack);
    }

    const { topY } = addRoof(THREE, body, { width: w, depth: d, baseY: baseY + h, kit, snow, seed: seed + 15 });
    body.children[body.children.length - 1].position.set(-0.08, baseY + h, 0);

    return { w, d, h: Math.max(h, topY - baseY), cz: 0, cx: -0.08 };
}

const KIND_SPECS = {
    "lookout-tower": { wTiles: 1, hTiles: 1, seed: 901, build: buildLookoutTower },
    "doctors-house": { wTiles: 1, hTiles: 1, seed: 911, build: buildDoctorsHouse },
    "guest-house": { wTiles: 2, hTiles: 2, seed: 921, build: buildGuestHouse },
    "guides-hut": { wTiles: 1, hTiles: 1, seed: 931, build: buildGuidesHut },
    "repair-yard": { wTiles: 2, hTiles: 2, seed: 941, build: buildRepairYard },
    "bakery": { wTiles: 1, hTiles: 1, seed: 951, build: buildBakery }
};

export function buildFriendlyBuilding(THREE, materials, {
    kind,
    kitId = "coastal-stone",
    snow = false
} = {}) {
    const spec = KIND_SPECS[kind];
    if (!spec) throw new Error(`Unknown CV04 friendly building kind: ${kind}`);
    const kit = CIVILIAN_KITS[kitId] || CIVILIAN_KITS["coastal-stone"];
    const root = new THREE.Group();
    const parts = makeParts();
    const seed = spec.seed + (kitId === "european-brick" ? 100 : 0);

    root.add(createCivilianGroundPlate(THREE, materials, spec.wTiles, spec.hTiles, { kitId: kit.id, seed }));

    const body = new THREE.Group();
    root.add(body);
    parts.body = body;

    const { w, d, h, cz = 0, cx = 0 } = spec.build(THREE, body, parts, kit, snow, seed);

    if (kind !== "lookout-tower" && kind !== "repair-yard") {
        addRearAndSideDetails(THREE, body, parts, {
            x: cx, y0: 0.10, z: cz, w, d, h, kit,
            sideWindows: spec.wTiles >= 2 ? 2 : 1,
            backDoor: true
        });
    }

    const { scorch, cracks } = createDamageOverlays(THREE, w, d, h);
    scorch.position.set(cx, 0.10, cz);
    cracks.position.set(cx, 0.10, cz);
    body.add(scorch, cracks);
    parts.scorch = scorch;
    parts.cracks = cracks;

    const rubble = createCivilianRubble(THREE, spec.wTiles, spec.hTiles, { kitId: kit.id, seed: seed + 19 });
    root.add(rubble);
    parts.rubble = rubble;

    const applyPose = (state = "lit", frameIdx = 0, totalFrames = 4) => {
        applyFriendlyState(parts, state, frameIdx, totalFrames);
    };
    applyPose("lit", 0, 4);
    return { root, parts, applyPose };
}
