/**
 * Faction A 1950s UNCC Containment Rifleman (GA-V03, sprite id `a-1950-containment-rifleman`, like `rifle`).
 * Period look (UN troops in Korea and Suez, 1950-1956): rounded pale-blue steel
 * helmet (team-marked) with leather chinstrap, weathered olive-drab greatcoat
 * with parted tails and brass buttons, khaki canvas webbing harness and chest
 * gas-mask respirator pouch, rear canvas haversack with rolled blanket, bent-knee
 * bladed fighting stance with dusty khaki canvas gaiters over worn brown boots,
 * restrained blue shoulder flashes/armbands, and a long walnut-stock battle rifle
 * shouldered firmly with the muzzle clear beyond the torso.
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
    const pal = spec.palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#788464",
        vestColor: "#6E795B",
        helmetColor: "#7AA8D4",
        bootsColor: "#624E3C",
        skinColor: "#DBA984",
        accentColor: pal.accent,
        bulkScale: 1.0,
        seed: 1231
    });

    const greatcoatMat = materials.createArmorMaterial("#7C8868", { seed: 1232, seamCount: 2, rivetDensity: 0, wear: 0.50 });
    const coatDarkMat = materials.createArmorMaterial("#636D52", { seed: 1240, seamCount: 2, rivetDensity: 0, wear: 0.56 });
    const webbingMat = materials.createArmorMaterial("#D8C79B", { seed: 1233, seamCount: 1, rivetDensity: 0, wear: 0.46 });
    const webbingDark = materials.createArmorMaterial("#AC9A70", { seed: 1241, seamCount: 1, rivetDensity: 0, wear: 0.52 });
    const packMat = materials.createArmorMaterial("#BAA980", { seed: 1234, seamCount: 2, rivetDensity: 0, wear: 0.50 });
    const gaiterMat = materials.createArmorMaterial("#E0CFA8", { seed: 1242, seamCount: 1, rivetDensity: 0, wear: 0.52 });
    const gaiterDust = materials.createArmorMaterial("#BAAB84", { seed: 1243, seamCount: 1, rivetDensity: 0, wear: 0.60 });
    const kneeScuffMat = materials.createArmorMaterial("#969C7C", { seed: 1244, seamCount: 1, rivetDensity: 0, wear: 0.64 });
    const bootToeMat = materials.createArmorMaterial("#806952", { seed: 1245, seamCount: 1, rivetDensity: 0, wear: 0.58 });
    const maskRubber = materials.createArmorMaterial("#3C4248", { seed: 1235, seamCount: 1, rivetDensity: 0, wear: 0.44 });
    const leatherMat = materials.createArmorMaterial("#5E412B", { seed: 1236, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const walnutWood = materials.createArmorMaterial("#8D5630", { seed: 1237, seamCount: 2, rivetDensity: 0, wear: 0.30 });
    const walnutLight = materials.createArmorMaterial("#A46B3E", { seed: 1246, seamCount: 1, rivetDensity: 0, wear: 0.25 });
    const rifleSteel = materials.createMetalMaterial("#56606A", { seed: 1238, roughness: 0.42, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial("#3A4148", { seed: 1247, roughness: 0.50, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#D0AD56", { seed: 1239, roughness: 0.34, metalness: 0.76 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1248, seamCount: 1, rivetDensity: 0.1 });
    const browMat = materials.createArmorMaterial("#4B3626", { seed: 1249, seamCount: 0, rivetDensity: 0, wear: 0.2 });

    // --- Replace anachronistic sci-fi cyan visor with period face brow/eyes ---
    for (const child of rig.headGroup.children) {
        if (child.isMesh && child.material === rig.materials.accentMat) {
            child.visible = false;
        }
    }
    for (const sx of [-0.12, 0.12]) {
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.05), browMat);
        brow.position.set(sx, 0.32, -0.265);
        rig.headGroup.add(brow);
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.04), darkSteel);
        eye.position.set(sx, 0.27, -0.265);
        rig.headGroup.add(eye);
    }

    // --- Slim down generic sci-fi shoulder blocks into restrained UN greatcoat flashes ---
    for (const child of rig.torso.children) {
        if (child.isMesh && child.userData?.team) {
            child.scale.set(0.68, 0.36, 0.74);
            child.position.y = 0.94;
            child.position.x = Math.sign(child.position.x) * 0.58;
            child.material = unBlue;
        }
    }

    // --- Rounded Pale-Blue UN Steel Helmet (team-marked, reads cleanly) ---
    rig.helmetMount.clear();
    const helmetGroup = new THREE.Group();
    rig.helmetMount.add(helmetGroup);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.425, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.62),
        unBlue
    );
    dome.position.set(0, 0.04, 0.0);
    markTeam(dome);
    helmetGroup.add(dome);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.455, 0.478, 0.08, 14), unBlue);
    rim.position.set(0, -0.02, 0.0);
    markTeam(rim);
    helmetGroup.add(rim);

    // Subtle olive band lip & leather chinstrap
    const rimEdge = new THREE.Mesh(new THREE.TorusGeometry(0.445, 0.020, 6, 16), coatDarkMat);
    rimEdge.rotation.x = Math.PI / 2;
    rimEdge.position.set(0, 0.02, 0.0);
    helmetGroup.add(rimEdge);

    const chinStrapL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.30, 0.045), leatherMat);
    chinStrapL.position.set(-0.275, -0.17, -0.10);
    chinStrapL.rotation.z = -0.16;
    helmetGroup.add(chinStrapL);
    const chinStrapR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.30, 0.045), leatherMat);
    chinStrapR.position.set(0.275, -0.17, -0.10);
    chinStrapR.rotation.z = 0.16;
    helmetGroup.add(chinStrapR);
    const chinCup = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.045, 0.05), leatherMat);
    chinCup.position.set(0, -0.39, -0.245);
    helmetGroup.add(chinCup);

    // Restrained blue UN sleeve armbands on upper arms
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.12, 0.375), unBlue);
        band.position.set(0, -0.16, 0.0);
        markTeam(band);
        arm.shoulder.add(band);
    }

    // --- Tailored Greatcoat Collar, Parted Coat Tails & Webbing Harness ---
    const coatCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.46, 0.16, 10), greatcoatMat);
    coatCollar.position.set(0, 0.92, 0.0);
    rig.torso.add(coatCollar);

    // Rear greatcoat tail (split vent seam) + angled hip flaps leaving knees clear!
    const rearTail = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.32, 0.16), coatDarkMat);
    rearTail.position.set(0, -0.10, 0.25);
    rearTail.rotation.x = 0.12;
    rig.hips.add(rearTail);
    const tailVent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.04), webbingDark);
    tailVent.position.set(0, -0.14, 0.34);
    rig.hips.add(tailVent);
    for (const sx of [-1, 1]) {
        const sideFlap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.56), greatcoatMat);
        sideFlap.position.set(sx * 0.45, -0.06, 0.02);
        sideFlap.rotation.z = sx * 0.10;
        rig.hips.add(sideFlap);
        const frontTail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.20, 0.10), greatcoatMat);
        frontTail.position.set(sx * 0.25, -0.04, -0.29);
        frontTail.rotation.x = -0.16;
        rig.hips.add(frontTail);
    }

    // Brass belt buckle
    const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.07), brass);
    beltBuckle.position.set(0, 0.14, -0.32);
    rig.hips.add(beltBuckle);

    // Khaki webbing cross-straps
    for (const sx of [-0.23, 0.23]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.78, 0.09), webbingMat);
        strap.position.set(sx, 0.56, -0.37);
        rig.torso.add(strap);
    }

    // --- Gas-Mask Respirator Canister Pouch on Front Chest ---
    const maskBag = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.30, 0.18), webbingMat);
    maskBag.position.set(0.0, 0.52, -0.45);
    rig.torso.add(maskBag);
    const maskFlap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.20), webbingDark);
    maskFlap.position.set(0.0, 0.63, -0.455);
    rig.torso.add(maskFlap);
    const maskBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), brass);
    maskBuckle.position.set(0.0, 0.57, -0.56);
    rig.torso.add(maskBuckle);
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.14, 10), maskRubber);
    canister.rotation.x = Math.PI / 2;
    canister.position.set(0.0, 0.49, -0.54);
    rig.torso.add(canister);
    const canisterRim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.03, 10), rifleSteel);
    canisterRim.rotation.x = Math.PI / 2;
    canisterRim.position.set(0.0, 0.49, -0.60);
    rig.torso.add(canisterRim);

    // Hip ammo pouches & brass fasteners
    for (const sx of [-1, 1]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 0.28), webbingMat);
        pouch.position.set(sx * 0.50, 0.11, -0.02);
        rig.hips.add(pouch);
        const pouchSnap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.06), brass);
        pouchSnap.position.set(sx * 0.61, 0.12, -0.02);
        rig.hips.add(pouchSnap);
    }

    // --- Dusty Khaki Canvas Gaiters, Knee Highlights & Worn Boot Toes ---
    for (const [leg, side] of [[rig.leftLeg, -1], [rig.rightLeg, 1]]) {
        // Highlighted trouser knee fold to accent the bent knee
        const kneeFold = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.10), kneeScuffMat);
        kneeFold.position.set(0, -0.02, -0.20);
        leg.knee.add(kneeFold);

        // Wraparound M1938/1944 khaki canvas gaiter (breaks the dark lower leg!)
        const gaiterBody = new THREE.Mesh(
            new THREE.CylinderGeometry(0.245, 0.225, 0.36, 8),
            gaiterMat
        );
        gaiterBody.position.set(0, -0.27, 0.0);
        gaiterBody.rotation.y = Math.PI / 8;
        leg.knee.add(gaiterBody);

        // Gaiter upper/lower webbing cuffs & outer buckle strip
        const cuffTop = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.065, 0.45), gaiterDust);
        cuffTop.position.set(0, -0.10, 0.0);
        leg.knee.add(cuffTop);
        const laceStrip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.32, 0.13), gaiterDust);
        laceStrip.position.set(side * 0.215, -0.27, -0.02);
        leg.knee.add(laceStrip);
        const gBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 0.065), brass);
        gBuckle.position.set(side * 0.245, -0.20, -0.02);
        leg.knee.add(gBuckle);

        // Dusty brown leather boot toe cap so boots never read as black blocks
        const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.26), bootToeMat);
        toeCap.position.set(0, -0.55, -0.23);
        leg.knee.add(toeCap);
    }

    // --- Rear Canvas Haversack & Rolled Blanket Bedroll ---
    const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.56, 0.30), packMat);
    packMain.position.set(0, 0.06, 0.09);
    rig.backpackMount.add(packMain);
    const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.32), webbingDark);
    packFlap.position.set(0, 0.24, 0.09);
    rig.backpackMount.add(packFlap);
    for (const sx of [-0.20, 0.20]) {
        const pStrap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.58, 0.06), webbingMat);
        pStrap.position.set(sx, 0.06, 0.25);
        rig.backpackMount.add(pStrap);
    }
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.72, 10), kneeScuffMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.40, 0.09);
    rig.backpackMount.add(bedroll);
    for (const sx of [-0.22, 0.22]) {
        const rollTie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.25), leatherMat);
        rollTie.position.set(sx, 0.40, 0.09);
        rig.backpackMount.add(rollTie);
    }

    // --- Long Walnut-Stock 1950s Battle Rifle (M1 / Lee-Enfield No.4 style) ---
    // Local space: -Y = forward muzzle, +Y = rear buttstock, -Z = top sights
    const rifleGroup = new THREE.Group();
    rifleGroup.position.set(0.0, 0.24, -0.02);
    rifleGroup.rotation.set(0.0, 0.0, -0.20);
    rig.weaponMount.add(rifleGroup);

    // Tapered walnut buttstock seated toward the right shoulder pocket
    const buttstock = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.54, 0.18), walnutWood);
    buttstock.position.set(0, 0.34, 0.03);
    buttstock.rotation.x = 0.08;
    rifleGroup.add(buttstock);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.055, 0.20), brass);
    buttplate.position.set(0, 0.62, 0.05);
    buttplate.rotation.x = 0.08;
    rifleGroup.add(buttplate);

    // Receiver, bolt handle, rear sight & small internal magazine floorplate
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.16), rifleSteel);
    receiver.position.set(0, -0.05, -0.05);
    rifleGroup.add(receiver);
    const boltStub = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.06), darkSteel);
    boltStub.position.set(0.06, 0.02, -0.05);
    rifleGroup.add(boltStub);
    const magBox = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.14), darkSteel);
    magBox.position.set(0, -0.08, 0.09);
    rifleGroup.add(magBox);
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), darkSteel);
    rearSight.position.set(0, -0.18, -0.14);
    rifleGroup.add(rearSight);

    // Full wooden fore-stock & upper handguard with brass/steel barrel bands
    const foreStock = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.72, 0.155), walnutWood);
    foreStock.position.set(0, -0.44, 0.0);
    rifleGroup.add(foreStock);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.07), walnutLight);
    handguard.position.set(0, -0.46, -0.08);
    rifleGroup.add(handguard);
    for (const by of [-0.32, -0.74]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.18), brass);
        band.position.set(0, by, -0.02);
        rifleGroup.add(band);
    }

    // Long steel barrel extending well beyond the torso silhouette (sized to clear all 16-facing borders, including prone)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.46, 10), rifleSteel);
    barrel.position.set(0, -0.90, -0.035);
    rifleGroup.add(barrel);
    const muzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.065, 10), darkSteel);
    muzzleCollar.position.set(0, -1.11, -0.035);
    rifleGroup.add(muzzleCollar);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.085, 0.115), darkSteel);
    frontSight.position.set(0, -1.06, -0.09);
    rifleGroup.add(frontSight);
    // Subtle leather sling under the fore-stock
    const sling = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.78, 0.04), leatherMat);
    sling.position.set(-0.04, -0.16, 0.13);
    sling.rotation.x = 0.04;
    rifleGroup.add(sling);

    // No baked muzzle flash (the game draws flashes dynamically per DS13).

    function applyReadyArms() {
        rig.rightArm.shoulder.rotation.set(0.78, 0.12, -0.18);
        rig.rightArm.elbow.rotation.set(0.56, 0, 0);
        rig.leftArm.shoulder.rotation.set(0.84, -0.52, 0.14);
        rig.leftArm.elbow.rotation.set(0.68, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;

        if (colIdx === 0) {
            resetRigPose(rig);
            // Bladed bent-knee ready stance (applyBreath keeps feet grounded at y=0)
            rig.hips.position.y = 1.29;
            rig.hips.rotation.y = -0.24;
            rig.torso.rotation.set(-0.05, 0.05, 0);
            rig.headGroup.rotation.set(0.04, 0.19, 0);
            applyReadyArms();
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
            // High-ready rifle carry during run so muzzle stays clear ahead with margin on all 16 facings
            const phase = (colIdx - 1) / 6;
            const swing = Math.sin(phase * Math.PI * 2);
            rig.rightArm.shoulder.rotation.set(0.74 - swing * 0.07, 0.10, -0.18);
            rig.rightArm.elbow.rotation.set(0.72, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.82 + swing * 0.08, -0.50, 0.12);
            rig.leftArm.elbow.rotation.set(0.72, 0, 0);
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "rifle");
            const recoil = Math.max(0, 1 - (colIdx - 7));
            rig.hips.position.y = 1.26;
            rig.hips.rotation.y = -0.24;
            rig.torso.rotation.set(0.04 - recoil * 0.08, 0.06, 0);
            rig.headGroup.rotation.set(0.02, 0.18, 0);
            rig.rightArm.shoulder.rotation.set(0.98 + recoil * 0.08, 0.08, -0.18);
            rig.rightArm.elbow.rotation.set(0.64, 0, 0);
            rig.leftArm.shoulder.rotation.set(1.04 + recoil * 0.06, -0.54, 0.12);
            rig.leftArm.elbow.rotation.set(0.62, 0, 0);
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
