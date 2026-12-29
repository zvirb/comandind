/**
 * Faction B 1950s NALF Petrol-Bomb Fighter (GB-V26, sprite id `b-1950-petrol-bomber`, like `rocket`).
 * Period look (improvised anti-tank petrol bottles of 1936–1956 street and desert
 * uprisings): dusty sleeveless work vest, rolled trousers showing ankles above worn
 * leather boots, wrapped headscarf with crimson team-marked agal headband, crimson
 * waist sash, oversized canvas shoulder bag stuffed with dark-green glass bottle
 * necks and white cloth wicks, brass windproof lighter in the left hand, and a lit
 * green glass petrol bottle with warm orange wick flame held back to throw in the
 * right hand (bottle hidden mid-release 8.4 <= colIdx < 9.8). No faith symbols.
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
        uniformColor: "#B29F7C",
        vestColor: "#6B583E",
        helmetColor: "#CFC09E",
        bootsColor: "#3B2B1E",
        skinColor: "#C08B66",
        accentColor: pal.accent,
        bulkScale: 0.93,
        seed: 1441
    });

    const scarfCloth = materials.createArmorMaterial("#D4C4A0", { seed: 1442, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1443, seamCount: 1, rivetDensity: 0, wear: 0.36 });
    const canvasBag = materials.createArmorMaterial("#84744F", { seed: 1444, seamCount: 2, rivetDensity: 0, wear: 0.60 });
    const leather = materials.createArmorMaterial("#4E3420", { seed: 1445, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const trouserMat = materials.createArmorMaterial("#7D7054", { seed: 1446, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const skinMat = materials.createArmorMaterial("#C08B66", { seed: 1447, seamCount: 0, rivetDensity: 0, wear: 0.20 });
    const glassGreen = new THREE.MeshStandardMaterial({
        color: "#2E7D3F",
        roughness: 0.18,
        metalness: 0.12
    });
    const fuelAmber = new THREE.MeshStandardMaterial({
        color: "#B47A2A",
        roughness: 0.28,
        metalness: 0.08
    });
    const wickCloth = materials.createArmorMaterial("#ECE4CE", { seed: 1448, seamCount: 0, rivetDensity: 0, wear: 0.25 });
    const brass = materials.createMetalMaterial("#CFA64C", { seed: 1449, roughness: 0.30, metalness: 0.85 });
    const flameOuterMat = materials.createEmissiveMaterial("#FF6A14", 2.2);
    const flameCoreMat = materials.createEmissiveMaterial("#FFD45C", 2.6);

    // --- Wrapped Desert Headscarf + Crimson Team Headband ---
    rig.helmetMount.clear();
    const headScarf = new THREE.Group();
    rig.helmetMount.add(headScarf);

    const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.41, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        scarfCloth
    );
    wrap.position.set(0, 0.04, 0.02);
    headScarf.add(wrap);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.068, 6, 14), teamBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.16, 0.02);
    markTeam(band);
    headScarf.add(band);

    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.16), scarfCloth);
    drape.position.set(0, -0.14, 0.28);
    drape.rotation.x = 0.24;
    headScarf.add(drape);

    // --- Bare Sleeveless Shoulders/Forearms & Rolled Trousers ---
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const bareArm = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.34, 8), skinMat);
        bareArm.position.set(0, -0.24, 0);
        arm.elbow.add(bareArm);
        const shoulderSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.16, 0.30, 8), skinMat);
        shoulderSkin.position.set(0, -0.34, 0);
        arm.shoulder.add(shoulderSkin);
    }

    for (const leg of [rig.leftLeg, rig.rightLeg]) {
        // Rolled trouser cuff around mid-shin
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.12, 8), trouserMat);
        cuff.position.set(0, -0.16, 0);
        leg.knee.add(cuff);
        // Exposed tanned ankle strip between rolled cuff and boot
        const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.130, 0.22, 8), skinMat);
        ankle.position.set(0, -0.30, 0);
        leg.knee.add(ankle);
    }

    // --- Crimson Waist Sash (distinct team marker) + Cross-body Bag Strap ---
    const sash = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.22, 0.68), teamBand);
    sash.position.set(0, 0.14, 0);
    markTeam(sash);
    rig.hips.add(sash);

    const sashTail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.10), teamBand);
    sashTail.position.set(0.42, -0.06, -0.22);
    sashTail.rotation.z = 0.20;
    markTeam(sashTail);
    rig.hips.add(sashTail);

    const bagStrap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.80), leather);
    bagStrap.position.set(-0.04, 0.56, 0);
    bagStrap.rotation.z = -0.56;
    rig.torso.add(bagStrap);

    // --- Canvas Shoulder Bottle Bag stuffed with Green Glass Bottles & Cloth Wicks ---
    const bagGroup = new THREE.Group();
    bagGroup.position.set(-0.24, -0.04, 0.12);
    bagGroup.rotation.set(0.08, -0.12, 0.16);
    rig.backpackMount.add(bagGroup);

    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.56, 0.38), canvasBag);
    bagGroup.add(bagBody);

    const bagBand = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.10, 0.40), teamBand);
    bagBand.position.set(0, 0.08, 0);
    markTeam(bagBand);
    bagGroup.add(bagBand);

    // 4 spare green glass bottle necks peeking out of open canvas bag
    for (let i = 0; i < 4; i++) {
        const bx = -0.20 + i * 0.135;
        const bz = (i % 2 === 0 ? -0.06 : 0.07);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.062, 0.22, 8), glassGreen);
        neck.position.set(bx, 0.34, bz);
        neck.rotation.z = (i - 1.5) * -0.08;
        bagGroup.add(neck);
        const wick = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.14, 0.042), wickCloth);
        wick.position.set(bx + (i - 1.5) * 0.01, 0.47, bz);
        wick.rotation.z = 0.28;
        bagGroup.add(wick);
    }

    // --- Left Hand: Brass Windproof Lighter + Tiny Spark Flame ---
    const lighterGroup = new THREE.Group();
    lighterGroup.position.set(0, 0.02, -0.04);
    rig.leftHandMount.add(lighterGroup);

    const lighterBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.08), brass);
    lighterGroup.add(lighterBody);
    const lighterLid = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.04), brass);
    lighterLid.position.set(0, 0.11, 0.05);
    lighterLid.rotation.x = -0.65;
    lighterGroup.add(lighterLid);
    const lighterFlame = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 6), flameCoreMat);
    lighterFlame.position.set(0, 0.15, 0);
    lighterGroup.add(lighterFlame);

    // --- Right Hand: Dark-Green Glass Petrol Bottle + Cloth Wick + Warm Flame ---
    const bottlePivot = new THREE.Group();
    bottlePivot.position.set(0, 0.0, 0.0);
    rig.weaponMount.add(bottlePivot);

    const bottleGroup = new THREE.Group();
    bottlePivot.add(bottleGroup);

    const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.36, 10), glassGreen);
    bBody.position.set(0, 0.14, 0);
    bottleGroup.add(bBody);

    // Amber petrol fill ring visible through glass band
    const bFuel = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.122, 0.14, 10), fuelAmber);
    bFuel.position.set(0, 0.07, 0);
    bottleGroup.add(bFuel);

    const bShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.115, 0.14, 10), glassGreen);
    bShoulder.position.set(0, 0.38, 0);
    bottleGroup.add(bShoulder);

    const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.050, 0.18, 8), glassGreen);
    bNeck.position.set(0, 0.52, 0);
    bottleGroup.add(bNeck);

    // White cloth rag wick stuffed in neck
    const bWick = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.05), wickCloth);
    bWick.position.set(0.02, 0.64, 0);
    bWick.rotation.z = -0.35;
    bottleGroup.add(bWick);

    // Warm orange + gold burning wick flame (always small-visible at idle/move, bright when throwing)
    const wickFlame = new THREE.Group();
    wickFlame.position.set(0.05, 0.72, 0);
    bottleGroup.add(wickFlame);

    const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.28, 8), flameOuterMat);
    flameOuter.position.set(0, 0.12, 0);
    wickFlame.add(flameOuter);

    const flameCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), flameCoreMat);
    flameCore.position.set(0, 0.07, 0);
    wickFlame.add(flameCore);

    function orientBottleUpright() {
        // Keep the bottle upright in world space regardless of arm pitch
        bottlePivot.rotation.set(
            -(rig.torso.rotation.x + rig.rightArm.shoulder.rotation.x + rig.rightArm.elbow.rotation.x),
            0,
            -(rig.torso.rotation.z + rig.rightArm.shoulder.rotation.z)
        );
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        bottleGroup.visible = true;
        wickFlame.visible = true;
        wickFlame.scale.set(0.75, 0.75, 0.75);
        wickFlame.rotation.set(0, 0, 0);
        lighterFlame.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            // Hold lit bottle up-right slightly ready; brass lighter ready in left hand
            rig.rightArm.shoulder.rotation.set(1.25, 0.20, -0.25);
            rig.rightArm.elbow.rotation.set(0.95, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.88, -0.35, 0.14);
            rig.leftArm.elbow.rotation.set(0.72, 0, 0);
            lighterFlame.visible = true;
            orientBottleUpright();
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
            // Carry lit bottle lifted clear beside shoulder while sprinting
            rig.torso.rotation.x = 0.10;
            rig.rightArm.shoulder.rotation.set(1.15, 0.24, -0.28);
            rig.rightArm.elbow.rotation.set(1.00, 0, 0);
            const flicker = 0.65 + 0.18 * Math.sin(colIdx * 2.1);
            wickFlame.scale.set(flicker, flicker * 1.15, flicker);
            orientBottleUpright();
        } else if (colIdx >= 7 && colIdx <= 10) {
            const stepIdx = colIdx - 7;
            applyFirePose(rig, stepIdx, "rifle");
            lighterFlame.visible = colIdx < 8.4;
            if (colIdx < 8.4) {
                // Cocked back to hurl: right arm drawn high behind shoulder
                rig.torso.rotation.x = -0.10;
                rig.rightArm.shoulder.rotation.set(2.45, 0.18, -0.26);
                rig.rightArm.elbow.rotation.set(0.45, 0, 0);
                rig.leftArm.shoulder.rotation.set(1.22, -0.30, 0.18);
                rig.leftArm.elbow.rotation.set(0.55, 0, 0);
                wickFlame.scale.set(1.15, 1.35, 1.15);
            } else if (colIdx < 9.8) {
                // Mid-throw release: bottle launched, arm swung forward
                bottleGroup.visible = false;
                rig.torso.rotation.x = 0.24;
                rig.rightArm.shoulder.rotation.set(1.38, -0.10, -0.10);
                rig.rightArm.elbow.rotation.set(0.18, 0, 0);
                rig.leftArm.shoulder.rotation.set(0.52, -0.20, 0.28);
                rig.leftArm.elbow.rotation.set(0.40, 0, 0);
            } else {
                // Follow-through reaching into shoulder bag for next bottle
                rig.torso.rotation.x = 0.14;
                rig.rightArm.shoulder.rotation.set(0.85, 0.15, -0.12);
                rig.rightArm.elbow.rotation.set(0.65, 0, 0);
                wickFlame.scale.set(0.85, 0.90, 0.85);
            }
            orientBottleUpright();
        } else if (colIdx >= 11 && colIdx <= 16) {
            applyDiePose(rig, colIdx - 11);
            const t = Math.min(1, (colIdx - 11) / 5);
            rig.hips.position.z = 0.16 * t;
            rig.hips.rotation.x = -1.32 * t;
            rig.leftLeg.hip.rotation.x = 0.72 * t;
            rig.leftLeg.knee.rotation.x = -1.15 * t;
            rig.rightLeg.hip.rotation.x = 0.55 * t;
            rig.rightLeg.knee.rotation.x = -1.00 * t;
            rig.rightArm.shoulder.rotation.x = 0.25 + 0.20 * t;
            rig.rightArm.elbow.rotation.x = 0.70 + 0.25 * t;
            wickFlame.visible = t < 0.7;
            bottlePivot.rotation.set(-0.4 * t, 0, 0.3 * t);
        }
    }

    applyFrame("sheet", 0);

    return {
        root: rig.root,
        layers: {
            sheet: rig.root
        },
        markers: {},
        applyFrame
    };
}
