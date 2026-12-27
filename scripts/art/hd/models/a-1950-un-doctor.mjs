/**
 * Faction A 1950s UNCC UN Doctor (GA-V22, sprite id `a-1950-un-doctor`, like `engineer`).
 * Period look (story panel 1.3; field doctors in Korea and health teams of the
 * early UN): crisp white field medical coat with knee-length skirt over
 * olive-drab trousers, rolled-up sleeves with exposed forearms, rounded
 * pale-blue UN steel helmet and pale-blue armband (team-marked), dark rubber
 * and silver stethoscope draped around collar, canvas medical satchel with
 * plain brass clasps in left hand, and rolled bandage / clipboard in right
 * hand (unarmed — kneels to treat in work frames with no weapon spark).
 * Strictly NO red cross emblem (protected by law).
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
        uniformColor: "#DCE0E4",
        vestColor: "#CFD5DA",
        helmetColor: "#7AA8D4",
        bootsColor: "#2C2824",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 0.96,
        seed: 1541
    });

    const whiteCoat = materials.createArmorMaterial("#E0E4E8", { seed: 1542, seamCount: 2, rivetDensity: 0, wear: 0.30 });
    const olivePants = materials.createArmorMaterial("#5D634C", { seed: 1543, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1544, seamCount: 1, rivetDensity: 0.1 });
    const skinMat = materials.createArmorMaterial("#D2A17E", { seed: 1545, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const canvasBag = materials.createArmorMaterial("#8E805E", { seed: 1546, seamCount: 2, rivetDensity: 0, wear: 0.52 });
    const leather = materials.createArmorMaterial("#5A3D26", { seed: 1547, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const rubberDark = materials.createArmorMaterial("#25292E", { seed: 1548, seamCount: 1, rivetDensity: 0, wear: 0.2 });
    const silverMat = materials.createMetalMaterial("#C8D0D8", { seed: 1549, roughness: 0.26, metalness: 0.85 });
    const brass = materials.createMetalMaterial("#C09B4E", { seed: 1550, roughness: 0.35, metalness: 0.78 });
    const bandageMat = materials.createArmorMaterial("#EDEAE0", { seed: 1551, seamCount: 0, rivetDensity: 0, wear: 0.15 });

    // Override legs to olive-drab field trousers under the white coat skirt
    for (const leg of [rig.leftLeg, rig.rightLeg]) {
        leg.hip.traverse((obj) => {
            if (obj.isMesh && obj.position.y > -0.6) {
                obj.material = olivePants;
            }
        });
    }

    // --- Rounded Pale-Blue UN Steel Helmet (team-marked) ---
    rig.helmetMount.clear();
    const helmet = new THREE.Group();
    rig.helmetMount.add(helmet);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        unBlue
    );
    dome.position.set(0, 0.04, 0.0);
    markTeam(dome);
    helmet.add(dome);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.47, 0.08, 12), unBlue);
    rim.position.set(0, -0.02, 0.0);
    markTeam(rim);
    helmet.add(rim);

    // --- White Field Coat Skirt, Collar Lapels & Leather Belt ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.42, 0.68), whiteCoat);
    coatSkirt.position.set(0, -0.14, 0.0);
    rig.hips.add(coatSkirt);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.14, 10), whiteCoat);
    collar.position.set(0, 0.90, 0.0);
    rig.torso.add(collar);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.10, 0.74), leather);
    belt.position.set(0, 0.28, 0);
    rig.torso.add(belt);

    // Stethoscope draped around neck onto chest (rubber tube + silver chest piece)
    const stethLoop = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.032, 6, 14, Math.PI), rubberDark);
    stethLoop.position.set(0, 0.78, -0.34);
    stethLoop.rotation.x = Math.PI;
    rig.torso.add(stethLoop);
    const stethHead = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 10), silverMat);
    stethHead.rotation.x = Math.PI / 2;
    stethHead.position.set(0, 0.48, -0.39);
    rig.torso.add(stethHead);

    // --- Rolled-Up Sleeves, Exposed Forearms & Plain Pale-Blue UN Armband ---
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.10, 8), whiteCoat);
        cuff.position.set(0, -0.02, 0);
        arm.elbow.add(cuff);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.28, 8), skinMat);
        forearm.position.set(0, -0.18, 0);
        arm.elbow.add(forearm);
    }
    const armband = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.16, 10, 1, true), unBlue);
    armband.position.set(0, -0.16, 0);
    markTeam(armband);
    rig.leftArm.shoulder.add(armband);

    // --- Drab Canvas Medical Back-Pack (plain leather straps, NO red cross) ---
    const pack = new THREE.Group();
    rig.backpackMount.add(pack);
    const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.28), canvasBag);
    packBody.position.set(0, 0.04, 0.12);
    pack.add(packBody);
    const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.14, 0.30), unBlue);
    packTrim.position.set(0, 0.24, 0.12);
    markTeam(packTrim);
    pack.add(packTrim);
    const packClasp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.06), brass);
    packClasp.position.set(0, 0.10, 0.28);
    pack.add(packClasp);

    // --- Canvas Medical Satchel in Left Hand (plain brass clasps, NO red cross) ---
    const medBag = new THREE.Group();
    medBag.position.set(-0.08, -0.06, 0.02);
    rig.leftHandMount.add(medBag);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.26), leather);
    medBag.add(handle);

    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.54), canvasBag);
    bagBody.position.set(0, -0.22, 0);
    medBag.add(bagBody);

    const bagFlap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.56), unBlue);
    bagFlap.position.set(0, -0.08, 0);
    markTeam(bagFlap);
    medBag.add(bagFlap);

    for (const sz of [-0.15, 0.15]) {
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.07), brass);
        clasp.position.set(0, -0.14, sz);
        medBag.add(clasp);
    }

    // --- Rolled Bandage / Medical Kit Cylinder in Right Hand (unarmed!) ---
    const bandage = new THREE.Group();
    bandage.rotation.set(-0.35, 0, 0);
    rig.weaponMount.add(bandage);

    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.24, 10), bandageMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.0, -0.14);
    bandage.add(roll);

    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.22), brass);
    clip.position.set(0.04, 0.0, -0.14);
    bandage.add(clip);

    function applyCarryPose(offset = 0) {
        rig.leftArm.shoulder.rotation.set(0.10 + offset, 0.06, -0.26);
        rig.leftArm.elbow.rotation.set(0.22, 0, 0);
        rig.rightArm.shoulder.rotation.set(0.26 - offset * 0.4, -0.06, 0.14);
        rig.rightArm.elbow.rotation.set(0.32, 0, 0);
        medBag.rotation.set(-0.18, 0, 0.22);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        medBag.rotation.set(0, 0, 0);

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.22);
        } else if (colIdx >= 7 && colIdx <= 10) {
            // Unarmed kneeling treatment pose (no weapon spark!)
            const step = colIdx - 7;
            applyFirePose(rig, step, "work");
            rig.leftArm.shoulder.rotation.set(0.56, 0.14, -0.26);
            rig.leftArm.elbow.rotation.set(0.24, 0, 0);
            medBag.rotation.set(-0.46, 0, 0.20);

            const tend = step % 2 === 1 ? 0.14 : 0.0;
            rig.rightArm.shoulder.rotation.set(0.84 - tend, 0.18, 0.08);
            rig.rightArm.elbow.rotation.set(0.32, 0, 0);
            bandage.rotation.set(-0.48 - tend * 0.3, 0, 0);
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
            medBag.rotation.set(-0.22, 0, 0.06);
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
