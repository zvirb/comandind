/**
 * Faction B 1950s NALF Street Speaker (GB-V23, sprite id `b-1950-street-speaker`, like `engineer`).
 * Period look (street speakers and poster crews of 1950s independence movements; unarmed):
 * - Vintage dark tweed flat cap with subtle brim over warm desert skin.
 * - Dusty sand-brown 1950s suit jacket over a longer cream shirt tail.
 * - Crimson team-marked scarf neckerchief & left armband (no faith symbols).
 * - Rolled white posters with crimson headers strapped diagonally on the back.
 * - Galvanized tin paste bucket with wooden brush peeking out in left hand.
 * - Conical tin speaking trumpet (megaphone) in right hand.
 * - Stands atop a slatted wooden soapbox crate while addressing the crowd (cols 7..10).
 * Strictly unarmed (zero weapons, zero muzzle flashes).
 * Facing North (-Z), +Y up, +X East.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyWalkPose,
    applyFirePose,
    applyDiePose
} from "/lib/infantry-rig.mjs";

export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#A89474",
        vestColor: "#9D8868",
        helmetColor: "#6B5D4A",
        bootsColor: "#3D2E22",
        skinColor: "#C89570",
        accentColor: pal.accent,
        bulkScale: 0.94,
        seed: 1931
    });

    // Hide default sci-fi visor mesh on headGroup
    for (const ch of rig.headGroup.children) {
        if (ch.isMesh && ch.position.z < -0.2) ch.visible = false;
    }

    // Remove armored vest shoulder pads so torso reads as a dusty 1950s suit jacket
    for (const ch of rig.torso.children) {
        if (ch.isMesh && ch.userData.team) ch.visible = false;
    }

    const jacket = materials.createArmorMaterial("#A89474", { seed: 1932, seamCount: 1, rivetDensity: 0, wear: 0.36 });
    const shirt = materials.createArmorMaterial("#EAE2CE", { seed: 1933, seamCount: 1, rivetDensity: 0, wear: 0.25 });
    const trousers = materials.createArmorMaterial("#6D6250", { seed: 1934, seamCount: 1, rivetDensity: 0, wear: 0.38 });
    const capWool = materials.createArmorMaterial("#6B5D4A", { seed: 1935, seamCount: 1, rivetDensity: 0, wear: 0.32 });
    const hairMat = new THREE.MeshStandardMaterial({ color: "#2C241E", roughness: 0.88, metalness: 0.0 });
    const teamCrimson = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1936, seamCount: 1, rivetDensity: 0, wear: 0.24 });
    const leather = materials.createArmorMaterial("#5D3E26", { seed: 1937, seamCount: 1, rivetDensity: 0, wear: 0.40 });
    const tin = materials.createMetalMaterial("#BDC5C8", { seed: 1938, roughness: 0.34, metalness: 0.72 });
    tin.side = THREE.DoubleSide;
    const tinDark = materials.createMetalMaterial("#2E3336", { seed: 1939, roughness: 0.65, metalness: 0.55 });
    const brass = materials.createMetalMaterial("#CFA952", { seed: 1940, roughness: 0.34, metalness: 0.78 });
    const paper = new THREE.MeshStandardMaterial({ color: "#F2EFE6", roughness: 0.90, metalness: 0.0 });
    const pasteMat = new THREE.MeshStandardMaterial({ color: "#EDE7D6", roughness: 0.50, metalness: 0.0 });
    const wood = materials.createArmorMaterial("#996B3D", { seed: 1941, seamCount: 2, rivetDensity: 0.12, wear: 0.38 });
    const woodDark = materials.createArmorMaterial("#6A4726", { seed: 1942, seamCount: 1, rivetDensity: 0.15, wear: 0.45 });

    // Override leg trousers material (keep dark boots)
    for (const leg of [rig.leftLeg, rig.rightLeg]) {
        leg.hip.traverse((obj) => {
            if (obj.isMesh && obj.position.y > -0.6) {
                obj.material = trousers;
            }
        });
    }

    // --- Long Cream Shirt Tail peeking beneath the dusty suit jacket ---
    const shirtTail = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.28, 0.68), shirt);
    shirtTail.position.set(0, -0.02, 0.02);
    rig.torso.add(shirtTail);

    // Jacket hem & front lapels
    const jacketHem = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.20, 0.74), jacket);
    jacketHem.position.set(0, 0.16, 0.01);
    rig.torso.add(jacketHem);

    for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.40, 0.08), jacket);
        lapel.position.set(side * 0.22, 0.78, -0.39);
        lapel.rotation.z = side * -0.22;
        rig.torso.add(lapel);
    }

    // Open cream shirt front visible between jacket lapels
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.60, 0.07), shirt);
    shirtFront.position.set(0, 0.66, -0.38);
    rig.torso.add(shirtFront);

    // Crimson team-marked scarf neckerchief tucked around collar
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.07, 6, 12), teamCrimson);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.set(0, 1.00, 0.0);
    markTeam(scarfRing);
    rig.torso.add(scarfRing);

    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.07), teamCrimson);
    scarfTail.position.set(0.10, 0.84, -0.41);
    scarfTail.rotation.z = 0.14;
    markTeam(scarfTail);
    rig.torso.add(scarfTail);

    // Crimson left armband
    const armband = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.16, 10, 1, true), teamCrimson);
    armband.position.set(0, -0.18, 0);
    markTeam(armband);
    rig.leftArm.shoulder.add(armband);

    // --- Vintage 1950s Flat Cap (distinct from UNCC beret and GEC fedora) ---
    rig.helmetMount.clear();
    const cap = new THREE.Group();
    cap.position.set(0, 0.03, 0);
    rig.helmetMount.add(cap);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.36), hairMat);
    hairBack.position.set(0, -0.02, 0.12);
    cap.add(hairBack);
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.32, 0.16, 12), capWool);
    capCrown.scale.set(1.06, 0.88, 1.24);
    capCrown.position.set(0, 0.12, -0.04);
    capCrown.rotation.x = 0.08;
    cap.add(capCrown);
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.26), capWool);
    capBrim.position.set(0, 0.05, -0.34);
    capBrim.rotation.x = 0.04;
    cap.add(capBrim);
    const capBand = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.028, 6, 14), teamCrimson);
    capBand.rotation.x = Math.PI / 2;
    capBand.scale.set(1.05, 1.18, 1.0);
    capBand.position.set(0, 0.10, -0.04);
    markTeam(capBand);
    cap.add(capBand);

    // --- Rolled Posters Strapped Diagonally Across Back ---
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.94, 0.64), leather);
    strap.position.set(0, 0.56, 0.0);
    strap.rotation.z = 0.56;
    rig.torso.add(strap);

    const posterBundle = new THREE.Group();
    posterBundle.position.set(0, 0.10, 0.14);
    posterBundle.rotation.z = 0.52;
    rig.backpackMount.add(posterBundle);

    const rollOffsets = [-0.14, 0.0, 0.14];
    for (let i = 0; i < rollOffsets.length; i++) {
        const rx = rollOffsets[i];
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.88 + (i === 1 ? 0.14 : 0), 10), paper);
        roll.position.set(rx, i === 1 ? 0.04 : 0, (i % 2) * 0.05);
        posterBundle.add(roll);
        const hollow = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.90 + (i === 1 ? 0.14 : 0), 8), tinDark);
        hollow.position.copy(roll.position);
        posterBundle.add(hollow);
        // Crimson poster header band near top of each roll
        const header = new THREE.Mesh(new THREE.CylinderGeometry(0.089, 0.089, 0.14, 10, 1, true), teamCrimson);
        header.position.set(rx, (i === 1 ? 0.28 : 0.22), (i % 2) * 0.05);
        markTeam(header);
        posterBundle.add(header);
    }
    const tieBand = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.24), leather);
    tieBand.position.set(0, -0.06, 0.02);
    posterBundle.add(tieBand);

    // --- Tin Paste Bucket with Brush (left hand) ---
    const bucket = new THREE.Group();
    bucket.position.set(-0.02, -0.22, -0.02);
    rig.leftHandMount.add(bucket);
    const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.15, 0.34, 10), tin);
    bucket.add(pail);
    const pasteSurface = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 10), pasteMat);
    pasteSurface.position.set(0, 0.15, 0);
    bucket.add(pasteSurface);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.024, 6, 12, Math.PI), tinDark);
    bail.position.set(0, 0.14, 0);
    bucket.add(bail);
    // Wooden paste brush peeking out of bucket
    const brushHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.26, 6), wood);
    brushHandle.position.set(0.08, 0.24, -0.03);
    brushHandle.rotation.z = -0.45;
    bucket.add(brushHandle);
    const brushBristle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.05), shirt);
    brushBristle.position.set(0.02, 0.16, -0.03);
    bucket.add(brushBristle);

    // --- Conical Tin Speaking Trumpet / Megaphone (right hand) ---
    const trumpet = new THREE.Group();
    rig.weaponMount.add(trumpet);
    const hornStripeMat = teamCrimson.clone();
    hornStripeMat.side = THREE.DoubleSide;
    // Closed solid tin cone with recessed dark mouth face so it reads clearly from every facing
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.23, 0.62, 12, 1, false), tin);
    cone.position.set(0, -0.04, -0.34);
    cone.rotation.x = Math.PI * 0.5;
    trumpet.add(cone);
    const bellRecess = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 12), tinDark);
    bellRecess.position.set(0, -0.04, -0.645);
    bellRecess.rotation.x = Math.PI * 0.5;
    trumpet.add(bellRecess);
    const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.024, 6, 14), brass);
    bellRim.position.set(0, -0.04, -0.65);
    trumpet.add(bellRim);
    const mouthCone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.046, 0.09, 10), tinDark);
    mouthCone.position.set(0, -0.04, -0.02);
    mouthCone.rotation.x = Math.PI * 0.5;
    trumpet.add(mouthCone);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), brass);
    handle.position.set(0, -0.10, -0.14);
    trumpet.add(handle);
    const hornStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.185, 0.13, 12, 1, true), hornStripeMat);
    hornStripe.position.set(0, -0.04, -0.44);
    hornStripe.rotation.x = Math.PI * 0.5;
    markTeam(hornStripe);
    trumpet.add(hornStripe);

    // --- Wooden Soapbox Crate (grounded at y = 0, visible during speaking cols 7..10) ---
    const crateH = 0.34;
    const crate = new THREE.Group();
    crate.visible = false;
    rig.root.add(crate);
    const crateBody = new THREE.Mesh(new THREE.BoxGeometry(1.02, crateH, 0.86), wood);
    crateBody.position.set(0, crateH * 0.5, 0);
    crate.add(crateBody);
    for (const sx of [-0.48, 0.48]) {
        for (const sz of [-0.40, 0.40]) {
            const corner = new THREE.Mesh(new THREE.BoxGeometry(0.08, crateH + 0.02, 0.08), woodDark);
            corner.position.set(sx, crateH * 0.5, sz);
            crate.add(corner);
        }
    }
    for (const sy of [0.07, crateH - 0.05]) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.055, 0.90), woodDark);
        slat.position.set(0, sy, 0);
        crate.add(slat);
    }

    function applyCarryPose(swing = 0) {
        rig.leftArm.shoulder.rotation.set(0.12 + swing, 0.04, -0.16);
        rig.leftArm.elbow.rotation.set(0.18, 0, 0);
        bucket.rotation.set(-0.28 - swing, 0, 0.16);

        rig.rightArm.shoulder.rotation.set(0.32 - swing * 0.7, -0.10, 0.18);
        rig.rightArm.elbow.rotation.set(0.36, 0, 0);
        trumpet.rotation.set(0.55, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        crate.visible = false;
        bucket.rotation.set(0, 0, 0);
        trumpet.rotation.set(0, 0, 0);

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx < 7) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.22);
        } else if (colIdx >= 7 && colIdx <= 10) {
            // Standing atop the wooden soapbox crate, shouting through the tin trumpet
            const step = colIdx - 7;
            applyFirePose(rig, step, "work");
            crate.visible = true;
            rig.hips.position.set(0, 1.38 + crateH, 0);
            const sway = Math.sin(step * Math.PI * 1.5);
            rig.torso.rotation.set(0.06, sway * -0.10, 0);
            // Left arm balances paste bucket down & out slightly
            rig.leftArm.shoulder.rotation.set(0.08, 0.06, -0.26);
            rig.leftArm.elbow.rotation.set(0.20, 0, 0);
            bucket.rotation.set(-0.24, 0, 0.26);
            // Right arm lifts tin speaking trumpet up in front of mouth
            rig.rightArm.shoulder.rotation.set(1.22 + sway * 0.08, 0.18, 0.08);
            rig.rightArm.elbow.rotation.set(0.95, 0, 0);
            trumpet.rotation.set(-0.62, 0.08, -0.10);
        } else if (colIdx >= 11 && colIdx <= 16) {
            const step = colIdx - 11;
            const t = Math.min(1, step / 5);
            applyDiePose(rig, step);
            rig.hips.position.set(0, 1.38 - t * 0.80, 0.56 * t);
            rig.hips.rotation.set(-t * 1.24, 0.04 * t, 0.04 * t);
            rig.torso.rotation.set(-0.08 * t, 0, 0);
            rig.leftLeg.hip.rotation.set(1.26 * t, 0, 0.06 * t);
            rig.leftLeg.knee.rotation.set(-1.86 * t, 0, 0);
            rig.rightLeg.hip.rotation.set(1.14 * t, 0, -0.06 * t);
            rig.rightLeg.knee.rotation.set(-1.78 * t, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.30 + t * 0.78, 0.24 * t, 0.14 * t);
            rig.leftArm.elbow.rotation.set(0.42 + t * 0.58, 0, 0);
            rig.rightArm.shoulder.rotation.set(0.38 + t * 0.72, -0.20 * t, -0.14 * t);
            rig.rightArm.elbow.rotation.set(0.42 + t * 0.58, 0, 0);
        }
    }

    applyFrame("sheet", 0);

    return {
        root: rig.root,
        layers: { sheet: rig.root },
        markers: {},
        applyFrame
    };
}
