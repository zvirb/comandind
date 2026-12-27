/**
 * Faction B 1950s NALF Recoilless Gunner (GB-V04, sprite id `b-1950-recoilless-gunner`, like `rocket`).
 * Period look (57mm recoilless rifle, 1950s): lean desert fighter in wrapped
 * headscarf with team-marked agal band, khaki rolled-sleeve tunic, two
 * brass-cased 57mm shells strapped diagonally across the chest, and a long
 * slim shoulder-fired 57mm recoilless rifle with chamber sleeve, flared
 * venturi breech, folding iron sight, and compact muzzle + backblast FX.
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
        uniformColor: "#9A8764",
        vestColor: "#6A5038",
        helmetColor: "#C8B894",
        bootsColor: "#3B2D20",
        skinColor: "#C28E6B",
        accentColor: pal.accent,
        bulkScale: 0.94,
        seed: 1321
    });

    const scarfCloth = materials.createArmorMaterial("#CFC09E", { seed: 1322, seamCount: 1, rivetDensity: 0, wear: 0.5 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1323, seamCount: 1, rivetDensity: 0, wear: 0.4 });
    const leather = materials.createArmorMaterial("#5C3C24", { seed: 1324, seamCount: 2, rivetDensity: 0, wear: 0.5 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1325, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const gunSteel = materials.createMetalMaterial("#464C44", { seed: 1326, roughness: 0.46, metalness: 0.65 });
    const darkSteel = materials.createMetalMaterial("#282B30", { seed: 1327, roughness: 0.52, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#C8A24A", { seed: 1328, roughness: 0.34, metalness: 0.80 });
    const flashCoreMat = materials.createEmissiveMaterial("#FFF4B8", 2.4);
    const flashOrangeMat = materials.createEmissiveMaterial("#FF7E1A", 1.9);
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#7C7468", roughness: 0.96, metalness: 0.0 });

    // --- Wrapped Desert Headscarf / Keffiyeh ---
    rig.helmetMount.clear();
    const headScarf = new THREE.Group();
    rig.helmetMount.add(headScarf);

    const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.41, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        scarfCloth
    );
    wrap.position.set(0, 0.04, 0.02);
    headScarf.add(wrap);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 6, 14), teamBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.16, 0.02);
    markTeam(band);
    headScarf.add(band);

    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.18), scarfCloth);
    drape.position.set(0, -0.18, 0.28);
    drape.rotation.x = 0.22;
    headScarf.add(drape);

    // --- Exposed Forearms (Rolled Sleeves) ---
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.10, 8), scarfCloth);
        cuff.position.set(0, -0.02, 0);
        arm.elbow.add(cuff);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.28, 8), skinMat);
        forearm.position.set(0, -0.18, 0);
        arm.elbow.add(forearm);
    }

    // --- Two Brass-Cased 57mm Shells Strapped Diagonally Across Chest ---
    const sling = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.64), leather);
    sling.position.set(0, 0.58, 0.0);
    sling.rotation.z = 0.56;
    rig.torso.add(sling);

    for (const [sx, sy] of [[-0.14, 0.56], [0.12, 0.48]]) {
        const shellG = new THREE.Group();
        shellG.position.set(sx, sy, -0.44);
        shellG.rotation.z = 0.52;
        const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.36, 8), brass);
        shellG.add(casing);
        const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 8), gunSteel);
        warhead.position.set(0, 0.26, 0);
        shellG.add(warhead);
        rig.torso.add(shellG);
    }

    // Canvas field pouch on back
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.24), leather);
    pack.position.set(0, 0.04, 0.08);
    rig.backpackMount.add(pack);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.26), teamBand);
    flap.position.set(0, 0.20, 0.08);
    markTeam(flap);
    rig.backpackMount.add(flap);

    // --- Long Slim 57mm Recoilless Rifle on Right Shoulder ---
    const baseLauncherPos = new THREE.Vector3(0.46, 0.96, -0.06);
    const launcherPivot = new THREE.Group();
    launcherPivot.position.copy(baseLauncherPos);
    rig.torso.add(launcherPivot);

    // Long thin barrel tube
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.72, 10), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, -0.14);
    launcherPivot.add(barrel);

    // Thicker perforated chamber sleeve at mid-rear
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.54, 10), darkSteel);
    chamber.rotation.x = Math.PI / 2;
    chamber.position.set(0, 0, 0.26);
    launcherPivot.add(chamber);

    // Flared venturi breech exhaust cone
    const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.18, 0.28, 10), darkSteel);
    venturi.rotation.x = Math.PI / 2;
    venturi.position.set(0, 0, 0.68);
    launcherPivot.add(venturi);

    // Front folded monopod/bipod stub & grip
    const monopod = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.10), darkSteel);
    monopod.position.set(0, -0.18, -0.62);
    launcherPivot.add(monopod);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.12), leather);
    grip.position.set(0, -0.20, -0.22);
    launcherPivot.add(grip);

    // Brass-ringed iron sight on left side of tube
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), brass);
    sight.position.set(-0.14, 0.06, -0.32);
    launcherPivot.add(sight);

    // Compact Front Flash & Rear Backblast FX (fire frames 8 & 9)
    const fxGroup = new THREE.Group();
    fxGroup.visible = false;
    launcherPivot.add(fxGroup);

    const frontFlare = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 8), flashOrangeMat);
    frontFlare.rotation.x = -Math.PI / 2;
    frontFlare.position.set(0, 0, -1.16);
    fxGroup.add(frontFlare);
    const frontCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), flashCoreMat);
    frontCore.position.set(0, 0, -1.00);
    fxGroup.add(frontCore);

    const backCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.44, 8), flashOrangeMat);
    backCone.rotation.x = Math.PI / 2;
    backCone.position.set(0, 0, 1.00);
    fxGroup.add(backCone);
    const backPuff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), smokeMat);
    backPuff.position.set(-0.08, 0.06, 1.14);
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
