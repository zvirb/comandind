/**
 * Faction A 1950s UNCC Liaison Officer (GA-V23, sprite id `a-1950-liaison-officer`, like `engineer`).
 * Period look (civil affairs officers of the 1940s and 1950s; unarmed):
 * - Slanted pale UN blue beret (`#6FB1E4`, team-marked) on head.
 * - Open-necked khaki field shirt with rolled-up cuffs and pale UN blue left armband.
 * - Olive-drab trousers, brown leather belt & laced boots.
 * - Wooden clipboard with white paper tucked under left hand/arm.
 * - Canvas satchel of papers & wrapped sweets slung across hip/back.
 * - Right arm extends an open welcoming hand (gestures warmly in action cols 7..10).
 * Strictly unarmed (zero weapons, zero muzzle flashes) and NO red cross.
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
        uniformColor: "#9E8D64",
        vestColor: "#9B8A61",
        helmetColor: "#6FB1E4",
        bootsColor: "#3D2B1F",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 0.94,
        seed: 1921
    });

    // Hide default sci-fi visor mesh on headGroup
    for (const ch of rig.headGroup.children) {
        if (ch.isMesh && ch.position.z < -0.2) ch.visible = false;
    }

    const khaki = materials.createArmorMaterial("#A3926A", { seed: 1922, seamCount: 1, rivetDensity: 0, wear: 0.38 });
    const olivePants = materials.createArmorMaterial("#5D644B", { seed: 1923, seamCount: 1, rivetDensity: 0, wear: 0.46 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 1924, seamCount: 1, rivetDensity: 0.08, wear: 0.20 });
    const skinMat = materials.createArmorMaterial("#D2A17E", { seed: 1925, seamCount: 0, rivetDensity: 0, wear: 0.20 });
    const leather = materials.createArmorMaterial("#5A3B24", { seed: 1926, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const canvas = materials.createArmorMaterial("#8E805E", { seed: 1927, seamCount: 2, rivetDensity: 0, wear: 0.50 });
    const wood = materials.createArmorMaterial("#7D5836", { seed: 1928, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const paper = new THREE.MeshStandardMaterial({ color: "#F2EFE6", roughness: 0.90, metalness: 0.0 });
    const sweets = new THREE.MeshStandardMaterial({ color: "#E09A42", roughness: 0.72, metalness: 0.0 });
    const brass = materials.createMetalMaterial("#C09B4E", { seed: 1929, roughness: 0.36, metalness: 0.76 });

    // Override leg trouser material to olive-drab field pants (keep leather boots dark)
    for (const leg of [rig.leftLeg, rig.rightLeg]) {
        leg.hip.traverse((obj) => {
            if (obj.isMesh && obj.position.y > -0.6) {
                obj.material = olivePants;
            }
        });
    }
    // Trim default armored vest shoulder bulk down slightly to look like a soft field shirt
    for (const ch of rig.torso.children) {
        if (ch.isMesh && ch.userData.team) ch.visible = false;
    }

    // --- Slanted Pale UN Blue Beret (team-marked) ---
    rig.helmetMount.clear();
    const beret = new THREE.Group();
    rig.helmetMount.add(beret);
    const beretBand = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 14), leather);
    beretBand.position.set(0, 0.01, 0);
    beret.add(beretBand);
    const beretCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.14, 14), unBlue);
    beretCrown.scale.set(1.12, 0.9, 1.08);
    beretCrown.position.set(0.08, 0.11, -0.01);
    beretCrown.rotation.z = -0.22;
    markTeam(beretCrown);
    beret.add(beretCrown);

    // Open-necked shirt collar lapels + leather waist belt
    for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.08), khaki);
        lapel.position.set(side * 0.18, 0.96, -0.36);
        lapel.rotation.z = side * -0.34;
        rig.torso.add(lapel);
    }
    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.10, 0.72), leather);
    belt.position.set(0, 0.24, 0);
    rig.torso.add(belt);

    // Pale UN blue armband on left upper arm
    const armband = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.18, 10, 1, true), unBlue);
    armband.position.set(0, -0.18, 0);
    markTeam(armband);
    rig.leftArm.shoulder.add(armband);

    // Rolled-up cuffs with exposed forearms
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 8), khaki);
        cuff.position.set(0, -0.02, 0);
        arm.elbow.add(cuff);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.28, 8), skinMat);
        forearm.position.set(0, -0.18, 0);
        arm.elbow.add(forearm);
    }

    // --- Canvas Satchel of Papers & Sweets Slung Diagonally Across Hip/Back ---
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.92, 0.62), leather);
    strap.position.set(0, 0.56, 0.0);
    strap.rotation.z = -0.58;
    rig.torso.add(strap);

    const satchel = new THREE.Group();
    satchel.position.set(0.14, -0.08, 0.12);
    rig.backpackMount.add(satchel);
    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.24), canvas);
    satchel.add(bagBody);
    const bagFlap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.26), unBlue);
    bagFlap.position.set(0, 0.18, 0.01);
    markTeam(bagFlap);
    satchel.add(bagFlap);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.06), brass);
    clasp.position.set(0, 0.09, 0.14);
    satchel.add(clasp);
    // Peek of folded paper & wrapped sweet packet inside satchel edge
    const paperPeek = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.04), paper);
    paperPeek.position.set(-0.14, 0.28, 0.04);
    paperPeek.rotation.z = 0.14;
    satchel.add(paperPeek);
    const sweetPack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.08), sweets);
    sweetPack.position.set(0.14, 0.26, 0.04);
    satchel.add(sweetPack);

    // --- Wooden Clipboard with White Paper (left hand) ---
    const clipboard = new THREE.Group();
    rig.leftHandMount.add(clipboard);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.04), wood);
    board.position.set(-0.04, 0.04, -0.08);
    clipboard.add(board);
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.05), paper);
    sheet.position.set(-0.04, 0.03, -0.085);
    clipboard.add(sheet);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.06), brass);
    clip.position.set(-0.04, 0.22, -0.085);
    clipboard.add(clip);

    function applyCarryPose(swing = 0) {
        rig.leftArm.shoulder.rotation.set(0.42, 0.10, -0.24);
        rig.leftArm.elbow.rotation.set(0.44, 0, 0);
        rig.rightArm.shoulder.rotation.set(0.28 + swing, -0.14, 0.22);
        rig.rightArm.elbow.rotation.set(0.26, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        clipboard.rotation.set(0, 0, 0);

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx < 7) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.24);
        } else if (colIdx >= 7 && colIdx <= 10) {
            // Welcoming open-hand diplomatic greeting pose (no weapon!)
            const step = colIdx - 7;
            applyFirePose(rig, step, "work");
            rig.hips.position.y = 1.38; // standing upright conversing, not crouching to shoot
            rig.leftArm.shoulder.rotation.set(0.48, 0.18, -0.26);
            rig.leftArm.elbow.rotation.set(0.54, 0, 0);
            clipboard.rotation.set(-0.28, 0.14, 0);
            const wave = step % 2 === 1 ? 0.18 : 0.0;
            rig.rightArm.shoulder.rotation.set(0.92 + wave, -0.18, 0.22);
            rig.rightArm.elbow.rotation.set(0.18 - wave * 0.5, 0, 0);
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
