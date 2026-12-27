/**
 * Faction A 1950s UNCC Field Engineer (GA-V05, sprite id `a-1950-field-engineer`, like `engineer`).
 * Period look (Royal Engineers & Seabees, 1947-1956): olive-drab canvas overalls
 * over drab wool shirt, rounded pale-blue UN steel helmet (team-marked), webbing
 * belt and pouches, steel tool chest carried in left hand (set by knee while
 * working), canvas field pack with rolled groundsheet poncho on back, and a
 * 1950s SCR-625 / Polish-style handheld mine detector (angled wooden pole,
 * battery box, round search plate that sweeps forward in work frames).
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
        uniformColor: "#8A805B",
        vestColor: "#63684F",
        helmetColor: "#7AA8D4",
        bootsColor: "#2B2722",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 1.0,
        seed: 1301
    });

    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1302, seamCount: 1, rivetDensity: 0.1 });
    const canvasPack = materials.createArmorMaterial("#8D7E5C", { seed: 1303, seamCount: 2, rivetDensity: 0, wear: 0.65 });
    const ponchoMat = materials.createArmorMaterial("#4F5744", { seed: 1304, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const webbingMat = materials.createArmorMaterial("#9B8C68", { seed: 1305, seamCount: 1, rivetDensity: 0, wear: 0.55 });
    const toolSteel = materials.createMetalMaterial("#586168", { seed: 1306, roughness: 0.44, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial("#343A3F", { seed: 1307, roughness: 0.50, metalness: 0.65 });
    const ashWood = materials.createArmorMaterial("#7B5330", { seed: 1308, seamCount: 2, rivetDensity: 0, wear: 0.35 });
    const brass = materials.createMetalMaterial("#B89852", { seed: 1309, roughness: 0.36, metalness: 0.78 });
    const bakelite = materials.createArmorMaterial("#4B2E22", { seed: 1310, seamCount: 1, rivetDensity: 0, wear: 0.25 });
    const bulbGlowMat = materials.createEmissiveMaterial("#FFD26E", 2.1);

    // --- Rounded Pale-Blue UN Steel Helmet (team-marked) ---
    rig.helmetMount.clear();
    const helmetGroup = new THREE.Group();
    rig.helmetMount.add(helmetGroup);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        unBlue
    );
    dome.position.set(0, 0.04, 0.0);
    markTeam(dome);
    helmetGroup.add(dome);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.47, 0.08, 12), unBlue);
    rim.position.set(0, -0.02, 0.0);
    markTeam(rim);
    helmetGroup.add(rim);

    // Subtle canvas helmet net strap & brass buckle hint
    const chinBand = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 0.10), webbingMat);
    chinBand.position.set(0, 0.01, -0.06);
    helmetGroup.add(chinBand);

    // --- Canvas Overalls Bib, Braces & Webbing Pouches ---
    const bib = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.10), ponchoMat);
    bib.position.set(0, 0.62, -0.37);
    rig.torso.add(bib);

    for (const sx of [-0.24, 0.24]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.74, 0.07), webbingMat);
        brace.position.set(sx, 0.56, -0.36);
        rig.torso.add(brace);

        const backBrace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.74, 0.07), webbingMat);
        backBrace.position.set(sx, 0.56, 0.35);
        rig.torso.add(backBrace);

        const hipPouch = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.24), canvasPack);
        hipPouch.position.set(sx * 2.0, 0.10, -0.02);
        rig.hips.add(hipPouch);
    }

    // Utility webbing belt
    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.76), webbingMat);
    belt.position.set(0, 0.26, 0);
    rig.torso.add(belt);

    // --- Canvas Tool Pack & Rolled Groundsheet Poncho on Back ---
    const pack = new THREE.Group();
    rig.backpackMount.add(pack);

    const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.34), canvasPack);
    packBody.position.set(0, 0.04, 0.12);
    pack.add(packBody);

    const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.18, 0.36), unBlue);
    packFlap.position.set(0, 0.30, 0.12);
    markTeam(packFlap);
    pack.add(packFlap);

    const batteryBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.20), darkSteel);
    batteryBox.position.set(0.22, -0.04, 0.34);
    pack.add(batteryBox);

    const dialFace = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), brass);
    dialFace.rotation.x = Math.PI / 2;
    dialFace.position.set(0.22, 0.06, 0.45);
    pack.add(dialFace);

    const ponchoRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.80, 10), ponchoMat);
    ponchoRoll.rotation.z = Math.PI / 2;
    ponchoRoll.position.set(0, 0.46, 0.12);
    pack.add(ponchoRoll);

    // --- Heavy Steel Tool Chest in Left Hand (Royal Engineers / Seabees box) ---
    const toolChest = new THREE.Group();
    toolChest.position.set(-0.08, -0.04, 0.04);
    rig.leftHandMount.add(toolChest);

    const chestHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.26), darkSteel);
    chestHandle.position.set(0, 0.0, 0);
    toolChest.add(chestHandle);

    const chestBody = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.38, 0.56), toolSteel);
    chestBody.position.set(0, -0.23, 0);
    toolChest.add(chestBody);

    const chestLid = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.58), unBlue);
    chestLid.position.set(0, -0.08, 0);
    markTeam(chestLid);
    toolChest.add(chestLid);

    for (const sz of [-0.16, 0.16]) {
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.07), brass);
        clasp.position.set(0, -0.13, sz);
        toolChest.add(clasp);
    }

    // --- 1950s Handheld Mine Detector (SCR-625 style) in Right Hand ---
    const detector = new THREE.Group();
    detector.rotation.set(-0.92, 0, 0);
    rig.weaponMount.add(detector);

    // Bakelite grip & upper control/meter housing
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.22), bakelite);
    handle.position.set(0, 0.02, -0.05);
    detector.add(handle);

    const ctrlBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.28), darkSteel);
    ctrlBox.position.set(0, 0.06, -0.22);
    detector.add(ctrlBox);

    const meterBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), brass);
    meterBrass.position.set(0, 0.15, -0.22);
    detector.add(meterBrass);

    // Subtle warm incandescent test bulb (lit during work sweep frames 7..10)
    const testBulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), bulbGlowMat);
    testBulb.position.set(0, 0.16, -0.10);
    testBulb.visible = false;
    detector.add(testBulb);

    // Wooden insulated shaft extending forward along -Z
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.78, 8), ashWood);
    pole.rotation.x = Math.PI / 2;
    pole.position.set(0, -0.02, -0.62);
    detector.add(pole);

    // Brass knuckle collar & round search coil plate (distinctive 1950s silhouette)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.10, 8), brass);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, -0.02, -0.96);
    detector.add(collar);

    const coilRim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.052, 6, 14), darkSteel);
    coilRim.rotation.x = Math.PI / 2;
    coilRim.position.set(0, -0.04, -1.16);
    detector.add(coilRim);

    const coilDish = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 14), canvasPack);
    coilDish.position.set(0, -0.04, -1.16);
    detector.add(coilDish);

    const coilHub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.075, 10), brass);
    coilHub.position.set(0, -0.02, -1.16);
    detector.add(coilHub);

    function applyEngineerCarryPose(armPitchOffset = 0) {
        rig.leftArm.shoulder.rotation.set(0.10 + armPitchOffset, 0.06, -0.28);
        rig.leftArm.elbow.rotation.set(0.22, 0, 0);
        rig.rightArm.shoulder.rotation.set(0.32 - armPitchOffset * 0.4, -0.08, 0.14);
        rig.rightArm.elbow.rotation.set(0.36, 0, 0);
        detector.rotation.set(-0.92, 0, 0);
        toolChest.rotation.set(-0.20, 0, 0.24);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        testBulb.visible = false;
        detector.rotation.set(-0.92, 0, 0);
        toolChest.rotation.set(0, 0, 0);

        if (colIdx === 0) {
            resetRigPose(rig);
            applyEngineerCarryPose(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyEngineerCarryPose(-stride * 0.20);
        } else if (colIdx >= 7 && colIdx <= 10) {
            const step = colIdx - 7;
            applyFirePose(rig, step, "work");
            // Rest tool chest near left knee while sweeping/probing
            rig.leftArm.shoulder.rotation.set(0.42, 0.10, -0.30);
            rig.leftArm.elbow.rotation.set(0.18, 0, 0);
            toolChest.rotation.set(-0.50, 0, 0.24);

            // Sweep the round detector plate low across the ground in front
            const sweep = [-0.36, 0.0, 0.36, 0.10][step] ?? 0.0;
            rig.rightArm.shoulder.rotation.set(0.72, sweep, 0.08);
            rig.rightArm.elbow.rotation.set(0.24, 0, 0);
            detector.rotation.set(-1.18, sweep * 0.35, 0);

            testBulb.visible = step === 1 || step === 3;
        } else if (colIdx >= 11 && colIdx <= 16) {
            const step = colIdx - 11;
            const t = Math.min(1, step / 5);
            applyDiePose(rig, step);
            rig.hips.position.set(0, 1.38 - t * 0.80, 0.60 * t);
            rig.hips.rotation.set(-t * 1.24, 0.04 * t, 0.04 * t);
            rig.torso.rotation.set(-0.08 * t, 0, 0);
            rig.leftLeg.hip.rotation.set(1.30 * t, 0, 0.06 * t);
            rig.leftLeg.knee.rotation.set(-1.90 * t, 0, 0);
            rig.rightLeg.hip.rotation.set(1.18 * t, 0, -0.06 * t);
            rig.rightLeg.knee.rotation.set(-1.82 * t, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.32 + t * 0.82, 0.26 * t, 0.14 * t);
            rig.leftArm.elbow.rotation.set(0.45 + t * 0.65, 0, 0);
            rig.rightArm.shoulder.rotation.set(0.40 + t * 0.72, -0.22 * t, -0.14 * t);
            rig.rightArm.elbow.rotation.set(0.45 + t * 0.65, 0, 0);
            detector.rotation.set(-0.55, 0, 0);
            toolChest.rotation.set(-0.24, 0, 0.06);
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
