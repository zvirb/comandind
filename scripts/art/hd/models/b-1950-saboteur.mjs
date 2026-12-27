/**
 * Faction B 1950s NALF Saboteur (GB-V06, sprite id `b-1950-saboteur`, like `engineer`).
 * Period look (story panel 5.2; railway and pipeline sabotage of the 1950s):
 * dark slate-charcoal work clothes, 1950s worker flat cap with team-marked
 * hatband, slung canvas demolition satchel with visible brass clockwork timer
 * dial, flat round steel anti-tank mine carried under left arm, and a brass
 * plunger detonator / wire spool in right hand (kneels to plant/arm charge
 * with warm amber fuse spark in work frames).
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
        uniformColor: "#363A40",
        vestColor: "#2B2F34",
        helmetColor: "#34383D",
        bootsColor: "#1E2024",
        skinColor: "#C28E6B",
        accentColor: pal.accent,
        bulkScale: 0.94,
        seed: 1511
    });

    const capCloth = materials.createArmorMaterial("#3C4047", { seed: 1512, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1513, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const canvasBag = materials.createArmorMaterial("#7E7151", { seed: 1514, seamCount: 2, rivetDensity: 0, wear: 0.65 });
    const leather = materials.createArmorMaterial("#523622", { seed: 1515, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const mineSteel = materials.createMetalMaterial("#566052", { seed: 1516, roughness: 0.48, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial("#2E3338", { seed: 1517, roughness: 0.52, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#C8A254", { seed: 1518, roughness: 0.32, metalness: 0.82 });
    const clockFace = materials.createArmorMaterial("#E6DEC8", { seed: 1519, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1520, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const sparkCoreMat = materials.createEmissiveMaterial("#FFF4B8", 2.6);
    const sparkOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.0);

    // --- 1950s Worker Flat Cap with Forward Visor Bill & Team Hatband ---
    rig.helmetMount.clear();
    const cap = new THREE.Group();
    rig.helmetMount.add(cap);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.35, 0.19, 10), capCloth);
    crown.scale.set(1.0, 1.0, 1.15);
    crown.position.set(0, 0.08, -0.02);
    cap.add(crown);

    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.30), capCloth);
    bill.position.set(0, -0.01, -0.36);
    bill.rotation.x = 0.12;
    cap.add(bill);

    // Team-marked hatband (open-ended cylinder so no hidden cap paints team mask)
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.388, 0.375, 0.08, 12, 1, true), teamRed);
    capBand.scale.set(1.0, 1.0, 1.14);
    capBand.position.set(0, 0.03, -0.02);
    markTeam(capBand);
    cap.add(capBand);

    // --- Leather Cross-Strap, Exposed Hands & Utility Belt ---
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.72), leather);
    strap.position.set(0, 0.56, 0.0);
    strap.rotation.z = -0.58;
    rig.torso.add(strap);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 0.72), leather);
    belt.position.set(0, 0.26, 0);
    rig.torso.add(belt);

    for (const arm of [rig.leftArm, rig.rightArm]) {
        const hand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.20, 8), skinMat);
        hand.position.set(0, -0.30, 0);
        arm.elbow.add(hand);
    }

    // --- Slung Canvas Demolition Satchel with Visible Brass Clockwork Timer Dial ---
    const pack = new THREE.Group();
    rig.backpackMount.add(pack);

    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.60, 0.34), canvasBag);
    satchel.position.set(0, 0.02, 0.16);
    pack.add(satchel);

    // Brass clockwork timer housing & cream dial face on back of satchel
    const timerRim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 12), brass);
    timerRim.rotation.x = Math.PI / 2;
    timerRim.position.set(0, 0.0, 0.35);
    pack.add(timerRim);
    const timerDial = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.10, 12), clockFace);
    timerDial.rotation.x = Math.PI / 2;
    timerDial.position.set(0, 0.0, 0.355);
    pack.add(timerDial);
    const handBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.11), darkSteel);
    handBar.position.set(0.02, 0.03, 0.365);
    handBar.rotation.z = -0.5;
    pack.add(handBar);

    // Team-marked satchel flap trim (added after satchel)
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.37), teamRed);
    flap.position.set(0, 0.26, 0.16);
    markTeam(flap);
    pack.add(flap);

    // --- Flat Round Steel Anti-Tank Mine Tucked Under Left Arm ---
    const mineGroup = new THREE.Group();
    mineGroup.position.set(-0.14, -0.10, -0.06);
    mineGroup.rotation.set(0, 0, Math.PI / 2);
    rig.leftHandMount.add(mineGroup);

    const mineDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.16, 14), mineSteel);
    mineGroup.add(mineDisc);

    const mineRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 6, 14), darkSteel);
    mineRim.rotation.x = Math.PI / 2;
    mineGroup.add(mineRim);

    // Central brass pressure fuze plate
    const fuze = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.19, 10), brass);
    mineGroup.add(fuze);

    // --- Compact Brass Wire Spool & Fuse Detonator in Right Hand ---
    const det = new THREE.Group();
    det.rotation.set(-0.35, 0, 0);
    rig.weaponMount.add(det);

    const detBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.22), brass);
    detBody.position.set(0, 0, -0.10);
    det.add(detBody);

    const detPlunger = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 8), darkSteel);
    detPlunger.position.set(0, 0.16, -0.10);
    det.add(detPlunger);

    const wireCoil = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.032, 6, 12), darkSteel);
    wireCoil.position.set(0.06, -0.02, -0.24);
    det.add(wireCoil);

    // Warm amber fuse spark (work frames 7..10)
    const sparkGroup = new THREE.Group();
    sparkGroup.position.set(0, 0.02, -0.34);
    sparkGroup.visible = false;
    det.add(sparkGroup);

    sparkGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), sparkCoreMat));
    const spA = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.06), sparkOuterMat);
    spA.rotation.z = Math.PI / 4;
    sparkGroup.add(spA);
    const spB = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.06), sparkOuterMat);
    spB.rotation.z = -Math.PI / 4;
    sparkGroup.add(spB);

    function applyCarryPose(offset = 0) {
        rig.leftArm.shoulder.rotation.set(0.24 + offset * 0.4, 0.10, -0.22);
        rig.leftArm.elbow.rotation.set(0.42, 0, 0);
        rig.rightArm.shoulder.rotation.set(0.28 - offset * 0.5, -0.08, 0.14);
        rig.rightArm.elbow.rotation.set(0.34, 0, 0);
        det.rotation.set(-0.35, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        sparkGroup.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.24);
        } else if (colIdx >= 7 && colIdx <= 10) {
            const step = colIdx - 7;
            applyFirePose(rig, step, "work");
            rig.leftArm.shoulder.rotation.set(0.62, 0.16, -0.24);
            rig.leftArm.elbow.rotation.set(0.28, 0, 0);

            const bob = step % 2 === 1 ? 0.12 : 0.0;
            rig.rightArm.shoulder.rotation.set(0.76 - bob, 0.14, 0.10);
            rig.rightArm.elbow.rotation.set(0.28, 0, 0);
            det.rotation.set(-0.55 - bob * 0.2, 0, 0);

            sparkGroup.visible = step === 1 || step === 3;
            const pulse = step === 1 ? 1.15 : 0.90;
            sparkGroup.scale.set(pulse, pulse, pulse);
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
            det.rotation.set(-0.30, 0, 0);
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
