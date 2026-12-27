/**
 * Faction C 1950s GEC Recoilless AT Guard (GC-V04, sprite id `c-1950-recoilless-guard`, like `rocket`).
 * Period look (Swiss 8.3 cm Raketenrohr 50, 1950-1956): slate-grey mountain
 * wool tunic with leather belt and brass buckle, deep-skirted Swiss M18/40
 * steel helmet with open-ended team-marked band, alpine pack frame carrying
 * two vertical 83 mm shaped-charge rocket canisters (yellow stencil bands and
 * brass end caps), and a slim shoulder-mounted steel 83 mm rocket tube with
 * optical sight block, wooden grip, flared venturi breech, front muzzle flash
 * and rear backblast cone on fire.
 * No Cherenkovite glow or bare copper at Tier 1.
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
        uniformColor: "#6B7580",
        vestColor: "#535C66",
        helmetColor: "#4F575E",
        bootsColor: "#262320",
        skinColor: "#D2A382",
        accentColor: "#38BDF8",
        bulkScale: 0.98,
        seed: 2051
    });

    const tunicMat = materials.createArmorMaterial("#6C7680", { seed: 2052, seamCount: 2, rivetDensity: 0, wear: 0.44 });
    const helmetSteel = materials.createArmorMaterial("#485058", { seed: 2053, seamCount: 1, rivetDensity: 0.1, wear: 0.36 });
    const leatherMat = materials.createArmorMaterial("#3C2E24", { seed: 2054, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const canisterMat = materials.createArmorMaterial("#5A6254", { seed: 2055, seamCount: 1, rivetDensity: 0.2, wear: 0.42 });
    const ivoryTrim = materials.createArmorMaterial("#DDD7C7", { seed: 2056, seamCount: 1, rivetDensity: 0, wear: 0.24 });
    const hazardYellow = materials.createArmorMaterial("#D9AE38", { seed: 2057, seamCount: 0, rivetDensity: 0, wear: 0.30 });
    const walnutWood = materials.createArmorMaterial("#6E4628", { seed: 2058, seamCount: 1, rivetDensity: 0, wear: 0.30 });
    const tubeSteel = materials.createMetalMaterial("#565E66", { seed: 2059, roughness: 0.42, metalness: 0.74 });
    const darkSteel = materials.createMetalMaterial("#2C3238", { seed: 2060, roughness: 0.52, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2061, roughness: 0.36, metalness: 0.78 });
    const lensMat = materials.createGlassMaterial("#6B93AB");
    const flashCoreMat = materials.createEmissiveMaterial("#FFF4B8", 2.5);
    const flashOrangeMat = materials.createEmissiveMaterial("#FF7E1A", 2.0);
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#80807A", roughness: 0.96, metalness: 0.0 });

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

    // --- Mountain Tunic Skirt, Leather Belt & Buckle ---
    const tunicSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.64), tunicMat);
    tunicSkirt.position.set(0, -0.12, 0.0);
    rig.hips.add(tunicSkirt);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.68), leatherMat);
    belt.position.set(0, 0.08, 0.0);
    rig.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.06), brass);
    buckle.position.set(0, 0.08, -0.35);
    rig.hips.add(buckle);

    // --- Alpine Pack Frame Carrying Two Shaped-Charge 83 mm Canisters ---
    const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.62, 0.10), darkSteel);
    frameBack.position.set(0, 0.08, 0.06);
    rig.backpackMount.add(frameBack);

    for (const cx of [-0.18, 0.18]) {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.72, 10), canisterMat);
        can.position.set(cx, 0.12, 0.22);
        rig.backpackMount.add(can);

        const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 10), brass);
        capTop.position.set(cx, 0.49, 0.22);
        rig.backpackMount.add(capTop);

        const stencil = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.09, 10, 1, true), hazardYellow);
        stencil.position.set(cx, 0.26, 0.22);
        rig.backpackMount.add(stencil);

        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), leatherMat);
        strap.position.set(cx, 0.04, 0.16);
        rig.backpackMount.add(strap);
    }

    // --- Swiss 8.3 cm Raketenrohr 50 Shoulder Rocket Tube ---
    const baseLauncherPos = new THREE.Vector3(0.46, 0.96, -0.06);
    const launcherPivot = new THREE.Group();
    launcherPivot.position.copy(baseLauncherPos);
    rig.torso.add(launcherPivot);

    // Slim brushed steel main tube
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.096, 1.72, 12), tubeSteel);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0, -0.14);
    launcherPivot.add(tube);

    // Mid-tube reinforcement sleeve & muzzle collar
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.34, 12), darkSteel);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, -0.22);
    launcherPivot.add(sleeve);

    const muzzleLip = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.09, 12), darkSteel);
    muzzleLip.rotation.x = Math.PI / 2;
    muzzleLip.position.set(0, 0, -0.98);
    launcherPivot.add(muzzleLip);

    // Rear flared venturi breech cone
    const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.175, 0.26, 12), darkSteel);
    venturi.rotation.x = Math.PI / 2;
    venturi.position.set(0, 0, 0.68);
    launcherPivot.add(venturi);

    // Wooden pistol grip & front handguard
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.12), walnutWood);
    grip.position.set(0, -0.19, -0.24);
    launcherPivot.add(grip);

    // Optical sight block on left flank (brass bracket + blue-grey lens)
    const sightMount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.24), brass);
    sightMount.position.set(-0.14, 0.08, -0.34);
    launcherPivot.add(sightMount);
    const sightLens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8), lensMat);
    sightLens.rotation.x = Math.PI / 2;
    sightLens.position.set(-0.15, 0.09, -0.47);
    launcherPivot.add(sightLens);

    // Front Muzzle Flash & Rear Backblast FX (fire frames 8 & 9)
    const fxGroup = new THREE.Group();
    fxGroup.visible = false;
    launcherPivot.add(fxGroup);

    const frontFlare = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.46, 8), flashOrangeMat);
    frontFlare.rotation.x = -Math.PI / 2;
    frontFlare.position.set(0, 0, -1.18);
    fxGroup.add(frontFlare);
    const frontCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), flashCoreMat);
    frontCore.position.set(0, 0, -1.02);
    fxGroup.add(frontCore);

    const backCone = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.42, 8), flashOrangeMat);
    backCone.rotation.x = Math.PI / 2;
    backCone.position.set(0, 0, 1.00);
    fxGroup.add(backCone);
    const backPuff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), smokeMat);
    backPuff.position.set(-0.08, 0.06, 1.12);
    fxGroup.add(backPuff);

    function poseHandsOnShoulderLauncher(walkStride = 0) {
        rig.rightArm.shoulder.rotation.set(0.80 + walkStride * 0.06, 0.04, -0.04);
        rig.rightArm.elbow.rotation.set(1.80, 0, 0);
        rig.leftArm.shoulder.rotation.set(1.15 - walkStride * 0.08, -0.68, 0.12);
        rig.leftArm.elbow.rotation.set(1.05, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        launcherPivot.position.copy(baseLauncherPos);
        launcherPivot.rotation.set(0, 0, 0);
        fxGroup.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            poseHandsOnShoulderLauncher(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const stepIdx = colIdx - 1;
            applyWalkPose(rig, stepIdx);
            const stride = Math.sin((stepIdx / 6) * Math.PI * 2);
            poseHandsOnShoulderLauncher(stride);
            launcherPivot.rotation.x = stride * 0.04;
        } else if (colIdx >= 7 && colIdx <= 10) {
            const stepIdx = colIdx - 7;
            applyFirePose(rig, stepIdx, "launcher");
            launcherPivot.rotation.x = -rig.torso.rotation.x * 0.85;
            const recoil = stepIdx === 1 ? 0.12 : stepIdx === 2 ? 0.06 : 0;
            launcherPivot.position.z = baseLauncherPos.z + recoil;
            if (stepIdx === 1 || stepIdx === 2) {
                fxGroup.visible = true;
                const sc = stepIdx === 1 ? 1.0 : 0.84;
                fxGroup.scale.set(sc, sc, sc);
            }
        } else if (colIdx >= 11 && colIdx <= 16) {
            const stepIdx = colIdx - 11;
            applyDiePose(rig, stepIdx);
            const t = Math.min(1, stepIdx / 5);
            rig.hips.position.z = 0.16 * t;
            rig.hips.rotation.x = -1.32 * t;
            rig.leftLeg.hip.rotation.x = 0.72 * t;
            rig.leftLeg.knee.rotation.x = -1.15 * t;
            rig.rightLeg.hip.rotation.x = 0.55 * t;
            rig.rightLeg.knee.rotation.x = -1.00 * t;
            rig.rightArm.shoulder.rotation.x = 0.25 + 0.20 * t;
            rig.rightArm.elbow.rotation.x = 0.70 + 0.25 * t;
            launcherPivot.rotation.z = -0.35 * t;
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
