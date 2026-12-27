/**
 * Faction C 1950s GEC Alpine Hazmat Trooper (GC-V13, sprite id `c-1950-hazmat-trooper`, like `rifle`).
 * Real-world inspiration: 1950s Basel industrial chemical-hazard response crews.
 * - Sealed rubberized hooded hazard suit in pale alpine ivory-rubber with dark slate
 *   reinforced gloves, boots, harness, and knee pads.
 * - Distinct rounded sealed rubberized hood (not M18/40 helmet) with panoramic
 *   brass-bezelled optical glass visor mask, front respirator canister, and open-ended
 *   team-marked hood collar band.
 * - Twin vertical pressurized stainless breathing bottles on the back pack with brass
 *   regulators, pressure dial, and ribbed black breathing hose looping to the mask.
 * - Brass pressurized neutraliser spray lance held forward in both hands with valve grip,
 *   flared mist nozzle, and supply hose; sprays a pale cyan-white neutraliser mist plume
 *   on `fire` (`#AEE4FF` / `#E8F8FF` — NEVER green).
 * No bare copper (reserved for Tiers 3-4).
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
        uniformColor: "#CBC6B2",
        vestColor: "#4C545A",
        helmetColor: "#C5C0AC",
        bootsColor: "#262A2E",
        skinColor: "#C5C0AC",
        accentColor: "#38BDF8",
        bulkScale: 1.04,
        seed: 2451
    });

    const suitMat = materials.createArmorMaterial("#CBC6B2", { seed: 2452, seamCount: 2, rivetDensity: 0, wear: 0.34 });
    const rubberDark = materials.createArmorMaterial("#3A4248", { seed: 2453, seamCount: 1, rivetDensity: 0, wear: 0.46 });
    const ivoryTrim = materials.createArmorMaterial("#E2DDD0", { seed: 2454, seamCount: 1, rivetDensity: 0, wear: 0.22 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2455, roughness: 0.34, metalness: 0.78 });
    const darkSteel = materials.createMetalMaterial("#2B3137", { seed: 2456, roughness: 0.52, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2457, roughness: 0.32, metalness: 0.82 });
    const visorGlass = materials.createGlassMaterial("#6B93AB");

    // Pressurized neutraliser mist plume (pale cyan-white — NEVER green!)
    const mistOuter = new THREE.MeshStandardMaterial({
        color: "#AEE4FF",
        emissive: "#5CC8FF",
        emissiveIntensity: 0.85,
        roughness: 0.65,
        metalness: 0.0,
        transparent: true,
        opacity: 0.72
    });
    const mistCore = materials.createEmissiveMaterial("#E8F8FF", 1.75);

    // --- Sealed Rounded Rubberized Hood & Panoramic Brass Visor Mask ---
    rig.helmetMount.clear();
    const hoodGroup = new THREE.Group();
    rig.helmetMount.add(hoodGroup);

    // Full enclosing rounded chemical hood
    const hoodDome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), suitMat);
    hoodDome.scale.set(1.0, 1.08, 1.02);
    hoodDome.position.set(0, -0.02, 0.01);
    hoodGroup.add(hoodDome);

    // Sealed hood skirt & open-ended team-marked collar band
    const hoodSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 0.24, 14), suitMat);
    hoodSkirt.position.set(0, -0.26, 0.02);
    hoodGroup.add(hoodSkirt);

    const collarBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.455, 0.495, 0.10, 14, 1, true),
        ivoryTrim
    );
    collarBand.position.set(0, -0.24, 0.02);
    markTeam(collarBand);
    hoodGroup.add(collarBand);

    // Panoramic brass-bezelled optical glass visor
    const visorBezel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.26, 0.16), brass);
    visorBezel.position.set(0, -0.02, -0.37);
    hoodGroup.add(visorBezel);
    const visorPane = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.19, 0.14), visorGlass);
    visorPane.position.set(0, -0.02, -0.40);
    hoodGroup.add(visorPane);

    // Front cylindrical respirator canister
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 10), rubberDark);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.24, -0.44);
    hoodGroup.add(snout);

    // --- Bulky Hazard Coat Skirt & Reinforced Harness Belt ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.36, 0.66), suitMat);
    coatSkirt.position.set(0, -0.14, 0.0);
    rig.hips.add(coatSkirt);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.13, 0.72), rubberDark);
    belt.position.set(0, 0.08, 0.0);
    rig.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), brass);
    buckle.position.set(0, 0.08, -0.37);
    rig.hips.add(buckle);

    // --- Twin Vertical Pressurized Breathing Bottles on Backpack ---
    const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.66, 0.10), rubberDark);
    frameBack.position.set(0, 0.08, 0.08);
    rig.backpackMount.add(frameBack);

    for (const bx of [-0.18, 0.18]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.68, 12), stainless);
        tank.position.set(bx, 0.08, 0.24);
        rig.backpackMount.add(tank);

        const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), stainless);
        capTop.position.set(bx, 0.42, 0.24);
        rig.backpackMount.add(capTop);

        const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10), rubberDark);
        capBot.position.set(bx, -0.22, 0.24);
        rig.backpackMount.add(capBot);

        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), brass);
        valve.position.set(bx, 0.58, 0.24);
        rig.backpackMount.add(valve);

        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.30), rubberDark);
        strap.position.set(bx, 0.08, 0.18);
        rig.backpackMount.add(strap);
    }

    // Small pressure gauge dial atop right bottle manifold
    const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.10), brass);
    manifold.position.set(0, 0.62, 0.24);
    rig.backpackMount.add(manifold);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 10), ivoryTrim);
    dial.position.set(0, 0.68, 0.24);
    rig.backpackMount.add(dial);

    // Ribbed black breathing hose curving up over shoulder to mask
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.56, 8), rubberDark);
    hose.rotation.x = 0.72;
    hose.position.set(0.24, 0.62, 0.04);
    rig.backpackMount.add(hose);

    // --- Brass Pressurized Neutraliser Spray Lance ---
    const baseLancePos = new THREE.Vector3(0.36, 0.28, -0.34);
    const lancePivot = new THREE.Group();
    lancePivot.position.copy(baseLancePos);
    rig.torso.add(lancePivot);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.16), rubberDark);
    grip.position.set(0, -0.14, 0.06);
    lancePivot.add(grip);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.42), rubberDark);
    body.position.set(0, 0.0, -0.08);
    lancePivot.add(body);

    const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.96, 10), brass);
    lance.rotation.x = Math.PI / 2;
    lance.position.set(0, 0.02, -0.68);
    lancePivot.add(lance);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.055, 0.20, 10), darkSteel);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0.02, -1.20);
    lancePivot.add(nozzle);

    // Supply hose stub trailing back toward waist pack
    const supplyHose = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.48, 6), rubberDark);
    supplyHose.rotation.x = 1.25;
    supplyHose.position.set(0.04, -0.14, 0.28);
    lancePivot.add(supplyHose);

    // Pressurized cyan-white chemical mist plume (fire frames)
    const mistGroup = new THREE.Group();
    mistGroup.visible = false;
    lancePivot.add(mistGroup);

    const coneOuter = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.96, 10), mistOuter);
    coneOuter.rotation.x = Math.PI / 2;
    coneOuter.position.set(0, 0.02, -1.78);
    mistGroup.add(coneOuter);

    const coneCore = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 8), mistCore);
    coneCore.rotation.x = Math.PI / 2;
    coneCore.position.set(0, 0.02, -1.52);
    mistGroup.add(coneCore);

    function poseHandsOnLance(walkStride = 0) {
        rig.rightArm.shoulder.rotation.set(0.84 + walkStride * 0.06, 0.05, -0.05);
        rig.rightArm.elbow.rotation.set(1.36, 0, 0);
        rig.leftArm.shoulder.rotation.set(1.06 - walkStride * 0.08, -0.58, 0.12);
        rig.leftArm.elbow.rotation.set(1.00, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        lancePivot.position.copy(baseLancePos);
        lancePivot.rotation.set(0, 0, 0);
        mistGroup.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            poseHandsOnLance(0);
        } else if (colIdx >= 1 && colIdx < 7) {
            const stepIdx = colIdx - 1;
            applyWalkPose(rig, stepIdx);
            const stride = Math.sin((stepIdx / 6) * Math.PI * 2);
            poseHandsOnLance(stride);
            lancePivot.rotation.x = stride * 0.04;
        } else if (colIdx >= 7 && colIdx <= 10) {
            const stepIdx = colIdx - 7;
            applyFirePose(rig, stepIdx, "rifle");
            const recoil = stepIdx === 1 ? 0.08 : stepIdx === 2 ? 0.04 : 0;
            lancePivot.position.z = baseLancePos.z + recoil;
            if (stepIdx === 1 || stepIdx === 2) {
                mistGroup.visible = true;
                const sc = stepIdx === 1 ? 1.0 : 0.86;
                mistGroup.scale.setScalar(sc);
            }
        } else if (colIdx >= 11 && colIdx <= 16) {
            const stepIdx = colIdx - 11;
            applyDiePose(rig, stepIdx);
            const t = Math.min(1, stepIdx / 5);
            rig.hips.position.z = 0.16 * t;
            rig.hips.rotation.x = -1.32 * t;
            rig.leftLeg.hip.rotation.x = 0.68 * t;
            rig.leftLeg.knee.rotation.x = -1.10 * t;
            rig.rightLeg.hip.rotation.x = 0.50 * t;
            rig.rightLeg.knee.rotation.x = -0.96 * t;
            lancePivot.rotation.z = -0.32 * t;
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
