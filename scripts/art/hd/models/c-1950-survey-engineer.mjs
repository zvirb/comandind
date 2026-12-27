/**
 * Faction C 1950s GEC Chemical Survey Engineer (GC-V05, sprite id `c-1950-survey-engineer`, like `engineer`).
 * Period look (Alpine geological & chemical assay teams, 1947-1956):
 * olive-ivory protective field coat with dark charcoal rubberized front apron
 * and skirt, deep-skirted Swiss M18/40 steel helmet with open-ended
 * team-marked band, brass-latched leather-and-steel gas-sampling case in left
 * hand, rear field pack with three capped glass assay sample tubes and brass
 * pressure dial, and a forward-angled catalytic scintillator assay wand in the
 * right hand (warm amber indicator bulb on work sweep frames, unarmed).
 * No Cherenkovite cyan glow or bare copper at Tier 1.
 * Facing North (-Z), +Y up, +X East.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyWalkPose,
    applyFirePose,
    applyDiePose
} from "/lib/infantry-rig.mjs";

export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#D4CEBC",
        vestColor: "#B5AF9B",
        helmetColor: "#4F575E",
        bootsColor: "#262320",
        skinColor: "#D2A382",
        accentColor: "#38BDF8",
        bulkScale: 0.98,
        seed: 2101
    });

    const coatMat = materials.createArmorMaterial("#D4CEBC", { seed: 2102, seamCount: 2, rivetDensity: 0, wear: 0.36 });
    const apronMat = materials.createArmorMaterial("#2E3338", { seed: 2103, seamCount: 1, rivetDensity: 0, wear: 0.38 });
    const helmetSteel = materials.createArmorMaterial("#485058", { seed: 2104, seamCount: 1, rivetDensity: 0.1, wear: 0.36 });
    const ivoryTrim = materials.createArmorMaterial("#EDE9DD", { seed: 2105, seamCount: 1, rivetDensity: 0, wear: 0.22 });
    const leatherMat = materials.createArmorMaterial("#5C4028", { seed: 2106, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const packMat = materials.createArmorMaterial("#7E7A6E", { seed: 2107, seamCount: 1, rivetDensity: 0, wear: 0.44 });
    const caseSteel = materials.createMetalMaterial("#566068", { seed: 2108, roughness: 0.42, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial("#2C3238", { seed: 2109, roughness: 0.50, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2110, roughness: 0.36, metalness: 0.78 });
    const bakelite = materials.createArmorMaterial("#4B2E22", { seed: 2111, seamCount: 0, rivetDensity: 0, wear: 0.24 });
    const sampleGlass = materials.createGlassMaterial("#C2B89A");
    const bulbGlowMat = materials.createEmissiveMaterial("#FFD26E", 2.1);

    // --- Swiss M18/40 Deep-Skirted Steel Helmet ---
    rig.helmetMount.clear();
    const helmetGroup = new THREE.Group();
    rig.helmetMount.add(helmetGroup);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.64),
        helmetSteel
    );
    dome.position.set(0, 0.05, 0.0);
    helmetGroup.add(dome);

    const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.41, 0.49, 0.16, 14),
        helmetSteel
    );
    skirt.position.set(0, -0.05, 0.02);
    helmetGroup.add(skirt);

    const hBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.425, 0.445, 0.09, 14, 1, true),
        ivoryTrim
    );
    hBand.position.set(0, 0.03, 0.0);
    markTeam(hBand);
    helmetGroup.add(hBand);

    // --- Olive-Ivory Protective Coat Skirt & Dark Rubberized Front Apron ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 0.68), coatMat);
    coatSkirt.position.set(0, -0.14, 0.0);
    rig.hips.add(coatSkirt);

    const apronBib = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.12), apronMat);
    apronBib.position.set(0, 0.48, -0.37);
    rig.torso.add(apronBib);

    const apronLower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.12), apronMat);
    apronLower.position.set(0, -0.12, -0.35);
    rig.hips.add(apronLower);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.12, 0.74), leatherMat);
    belt.position.set(0, 0.24, 0.0);
    rig.torso.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.06), brass);
    buckle.position.set(0, 0.24, -0.44);
    rig.torso.add(buckle);

    // --- Rear Field Pack with 3 Sealed Glass Sample Tubes & Brass Pressure Dial ---
    const pack = new THREE.Group();
    rig.backpackMount.add(pack);

    const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.30), packMat);
    packBody.position.set(0, 0.04, 0.10);
    pack.add(packBody);

    const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.32), ivoryTrim);
    packFlap.position.set(0, 0.30, 0.10);
    markTeam(packFlap);
    pack.add(packFlap);

    for (const tx of [-0.22, 0.0, 0.22]) {
        const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 8), sampleGlass);
        vial.position.set(tx, 0.06, 0.28);
        pack.add(vial);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 8), brass);
        cap.position.set(tx, 0.25, 0.28);
        pack.add(cap);
    }

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 8), brass);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0.0, -0.18, 0.27);
    pack.add(dial);

    // --- Gas-Sampling Case in Left Hand (brass latches) ---
    const sampleCase = new THREE.Group();
    sampleCase.position.set(-0.08, -0.04, 0.04);
    rig.leftHandMount.add(sampleCase);

    const caseHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.24), darkSteel);
    sampleCase.add(caseHandle);

    const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.54), caseSteel);
    caseBody.position.set(0, -0.22, 0);
    sampleCase.add(caseBody);

    const caseBand = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 0.56), leatherMat);
    caseBand.position.set(0, -0.10, 0);
    sampleCase.add(caseBand);

    for (const sz of [-0.15, 0.15]) {
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.07), brass);
        clasp.position.set(0, -0.14, sz);
        sampleCase.add(clasp);
    }

    // --- Catalytic Scintillator Assay Wand in Right Hand (forward-downward along -Z) ---
    const wand = new THREE.Group();
    wand.rotation.set(-0.92, 0, 0);
    rig.weaponMount.add(wand);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.22), bakelite);
    grip.position.set(0, 0.02, -0.05);
    wand.add(grip);

    const meterBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.26), darkSteel);
    meterBox.position.set(0, 0.06, -0.22);
    wand.add(meterBox);

    const meterDial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), brass);
    meterDial.position.set(0, 0.15, -0.22);
    wand.add(meterDial);

    const indicatorBulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), bulbGlowMat);
    indicatorBulb.position.set(0, 0.16, -0.10);
    indicatorBulb.visible = false;
    wand.add(indicatorBulb);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.78, 8), caseSteel);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, -0.02, -0.64);
    wand.add(shaft);

    // Compact cylindrical assay scintillator probe head + brass collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.10, 10), brass);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, -0.02, -1.02);
    wand.add(collar);

    const probeHead = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.095, 0.22, 12), darkSteel);
    probeHead.rotation.x = Math.PI / 2;
    probeHead.position.set(0, -0.02, -1.16);
    wand.add(probeHead);

    const probeGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), sampleGlass);
    probeGlass.rotation.x = Math.PI / 2;
    probeGlass.position.set(0, -0.02, -1.28);
    wand.add(probeGlass);

    function applyCarryPose(armPitchOffset = 0) {
        rig.leftArm.shoulder.rotation.set(0.10 + armPitchOffset, 0.06, -0.28);
        rig.leftArm.elbow.rotation.set(0.22, 0, 0);
        rig.rightArm.shoulder.rotation.set(0.32 - armPitchOffset * 0.4, -0.08, 0.14);
        rig.rightArm.elbow.rotation.set(0.36, 0, 0);
        wand.rotation.set(-0.92, 0, 0);
        sampleCase.rotation.set(-0.20, 0, 0.24);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        indicatorBulb.visible = false;
        wand.rotation.set(-0.92, 0, 0);
        sampleCase.rotation.set(0, 0, 0);

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.20);
        } else if (colIdx >= 7 && colIdx <= 10) {
            const step = colIdx - 7;
            applyFirePose(rig, step, "work");
            rig.leftArm.shoulder.rotation.set(0.42, 0.10, -0.30);
            rig.leftArm.elbow.rotation.set(0.18, 0, 0);
            sampleCase.rotation.set(-0.50, 0, 0.24);

            const sweep = [-0.36, 0.0, 0.36, 0.10][step] ?? 0.0;
            rig.rightArm.shoulder.rotation.set(0.72, sweep, 0.08);
            rig.rightArm.elbow.rotation.set(0.24, 0, 0);
            wand.rotation.set(-1.18, sweep * 0.35, 0);

            indicatorBulb.visible = step === 1 || step === 3;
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
            wand.rotation.set(-0.55, 0, 0);
            sampleCase.rotation.set(-0.24, 0, 0.06);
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
