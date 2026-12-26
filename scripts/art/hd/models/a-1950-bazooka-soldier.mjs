/**
 * Faction A 1950s UNCC Bazooka Soldier (GA-V04, sprite id `a-1950-bazooka-soldier`, like `rocket`).
 * Period look (3.5-inch Super Bazooka, Korea 1950): rounded pale-blue steel
 * UN helmet (team-marked), padded olive-grey greatcoat with webbing straps,
 * plain olive-steel 3.5-inch shoulder bazooka tube with muzzle ring, flared
 * rear exhaust cone and iron sight, front flash + compact rear backblast in
 * fire frames, and two spare finned rockets strapped across the backpack.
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
        uniformColor: "#5C6452",
        vestColor: "#6B6754",
        helmetColor: "#7AA8D4",
        bootsColor: "#2C2824",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 1.0,
        seed: 1291
    });

    const greatcoatMat = materials.createArmorMaterial("#58604E", { seed: 1292, seamCount: 2, rivetDensity: 0, wear: 0.7 });
    const webbingMat = materials.createArmorMaterial("#9B8C68", { seed: 1293, seamCount: 1, rivetDensity: 0, wear: 0.6 });
    const tubeMat = materials.createMetalMaterial("#56604A", { seed: 1294, roughness: 0.48, metalness: 0.60 });
    const darkSteel = materials.createMetalMaterial("#2E3338", { seed: 1295, roughness: 0.50, metalness: 0.70 });
    const rocketBody = materials.createArmorMaterial("#6D7452", { seed: 1296, seamCount: 1, rivetDensity: 0.1 });
    const warheadMat = materials.createArmorMaterial("#B88C28", { seed: 1297, seamCount: 1, rivetDensity: 0.0 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1298, seamCount: 1, rivetDensity: 0.1 });
    const flashCoreMat = materials.createEmissiveMaterial("#FFF4B8", 2.4);
    const flashOrangeMat = materials.createEmissiveMaterial("#FF7E1A", 1.9);
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#7C7468", roughness: 0.96, metalness: 0.0 });

    // --- Pale-Blue UN Steel Helmet (team-marked) ---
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

    // --- Greatcoat Skirt & Webbing Cross-Straps ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.68), greatcoatMat);
    coatSkirt.position.set(0, -0.14, 0.0);
    rig.hips.add(coatSkirt);
    for (const sx of [-0.22, 0.22]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.08), webbingMat);
        strap.position.set(sx, 0.56, -0.36);
        rig.torso.add(strap);
    }

    // --- Backpack Rack Carrying Two Spare 3.5-inch Rockets ---
    const packBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.22), webbingMat);
    packBase.position.set(0, 0.04, 0.06);
    rig.backpackMount.add(packBase);

    for (const rx of [-0.17, 0.17]) {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.68, 8), rocketBody);
        body.position.set(rx, 0.12, 0.22);
        rig.backpackMount.add(body);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.22, 8), warheadMat);
        nose.position.set(rx, 0.56, 0.22);
        rig.backpackMount.add(nose);
        const fins = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.04), darkSteel);
        fins.position.set(rx, -0.16, 0.22);
        rig.backpackMount.add(fins);
    }

    // --- 3.5-inch Super Bazooka Shoulder Tube ---
    const baseLauncherPos = new THREE.Vector3(0.48, 0.96, -0.06);
    const launcherPivot = new THREE.Group();
    launcherPivot.position.copy(baseLauncherPos);
    rig.torso.add(launcherPivot);

    // Main plain olive-steel two-piece launch tube
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.56, 12), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0, -0.08);
    launcherPivot.add(tube);

    // Joining flange ring midway along the tube
    const midFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.10, 12), darkSteel);
    midFlange.rotation.x = Math.PI / 2;
    midFlange.position.set(0, 0, 0.04);
    launcherPivot.add(midFlange);

    // Front muzzle guard ring
    const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.16, 0.10, 12), darkSteel);
    muzzleRing.rotation.x = Math.PI / 2;
    muzzleRing.position.set(0, 0, -0.84);
    launcherPivot.add(muzzleRing);

    // Flared rear exhaust venturi cone
    const rearCone = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 0.24, 12), darkSteel);
    rearCone.rotation.x = Math.PI / 2;
    rearCone.position.set(0, 0, 0.74);
    launcherPivot.add(rearCone);

    // Loaded rocket warhead nose peeking out front muzzle
    const loadedRocket = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.24, 8), warheadMat);
    loadedRocket.rotation.x = -Math.PI / 2;
    loadedRocket.position.set(0, 0, -0.86);
    launcherPivot.add(loadedRocket);

    // Side folding iron sight
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.14), darkSteel);
    sight.position.set(-0.18, 0.06, -0.34);
    launcherPivot.add(sight);

    // Pistol grip & front handgrip
    for (const gz of [-0.22, -0.50]) {
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.12), darkSteel);
        grip.position.set(0, -0.22, gz);
        launcherPivot.add(grip);
    }

    // Compact Front Muzzle Flash & Rear Backblast FX (visible on fire cols 8 & 9)
    const fxGroup = new THREE.Group();
    fxGroup.visible = false;
    launcherPivot.add(fxGroup);

    const frontFlare = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.50, 8), flashOrangeMat);
    frontFlare.rotation.x = -Math.PI / 2;
    frontFlare.position.set(0, 0, -1.06);
    fxGroup.add(frontFlare);
    const frontCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), flashCoreMat);
    frontCore.position.set(0, 0, -0.92);
    fxGroup.add(frontCore);

    const backCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.44, 8), flashOrangeMat);
    backCone.rotation.x = Math.PI / 2;
    backCone.position.set(0, 0, 1.04);
    fxGroup.add(backCone);
    const backPuff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.20, 0), smokeMat);
    backPuff.position.set(0.08, 0.06, 1.18);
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
        loadedRocket.visible = true;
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
            loadedRocket.visible = stepIdx === 0;
            if (stepIdx === 1 || stepIdx === 2) {
                fxGroup.visible = true;
                const sc = stepIdx === 1 ? 1.0 : 0.86;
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
