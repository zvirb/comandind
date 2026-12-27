/**
 * Faction B 1950s NALF Mortar Gunner (GB-V07, sprite id `b-1950-mortar-gunner`, like `rocket`).
 * Period look (82 mm mortar, 1947-1956): wrapped desert headscarf with
 * team-marked agal band and rear drape, khaki rolled-sleeve tunic with exposed
 * forearms, leather belt pouches and spare mortar bomb tube on hip, heavy
 * ribbed steel circular mortar baseplate strapped to the back, and an 82 mm
 * steel mortar tube with folded bipod (carried over right shoulder in idle and
 * move; deployed upright on a ground baseplate + spread bipod in front while
 * kneeling to fire with bright muzzle flash on fire frames 8 & 9).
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
        vestColor: "#6B5238",
        helmetColor: "#C8B894",
        bootsColor: "#3A2C1F",
        skinColor: "#C28E6B",
        accentColor: pal.accent,
        bulkScale: 0.96,
        seed: 1571
    });

    const scarfCloth = materials.createArmorMaterial("#CFC09E", { seed: 1572, seamCount: 1, rivetDensity: 0, wear: 0.52 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1573, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const leather = materials.createArmorMaterial("#5C3C24", { seed: 1574, seamCount: 1, rivetDensity: 0, wear: 0.52 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1575, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const mortarSteel = materials.createMetalMaterial("#47504A", { seed: 1576, roughness: 0.46, metalness: 0.72 });
    const darkSteel = materials.createMetalMaterial("#2B3034", { seed: 1577, roughness: 0.54, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#C09B4E", { seed: 1578, roughness: 0.36, metalness: 0.78 });
    const oliveBomb = materials.createArmorMaterial("#586342", { seed: 1579, seamCount: 1, rivetDensity: 0, wear: 0.4 });
    const flashCoreMat = materials.createEmissiveMaterial("#FFF5BA", 2.8);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7614", 2.2);

    // --- Wrapped Desert Headscarf + Team-Marked Agal Band ---
    rig.helmetMount.clear();
    const head = new THREE.Group();
    rig.helmetMount.add(head);

    const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.41, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        scarfCloth
    );
    wrap.position.set(0, 0.04, 0.02);
    head.add(wrap);

    const agal = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 6, 14), teamRed);
    agal.rotation.x = Math.PI / 2;
    agal.position.set(0, 0.16, 0.02);
    markTeam(agal);
    head.add(agal);

    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 0.16), scarfCloth);
    drape.position.set(0, -0.16, 0.28);
    drape.rotation.x = 0.22;
    head.add(drape);

    // --- Rolled Sleeves, Exposed Forearms & Ammo Pouches ---
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.10, 8), scarfCloth);
        cuff.position.set(0, -0.02, 0);
        arm.elbow.add(cuff);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.28, 8), skinMat);
        forearm.position.set(0, -0.18, 0);
        arm.elbow.add(forearm);
    }

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.12, 0.74), leather);
    belt.position.set(0, 0.26, 0);
    rig.torso.add(belt);

    // Spare 82mm mortar finned bombs in hip rack
    for (const oz of [-0.14, 0.10]) {
        const bomb = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 8), oliveBomb);
        bomb.position.set(-0.56, 0.12, oz);
        rig.hips.add(bomb);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 8, 1, true), brass);
        band.position.set(-0.56, 0.22, oz);
        rig.hips.add(band);
    }

    // --- Heavy Round Steel Mortar Baseplate Strapped to Back ---
    const pack = new THREE.Group();
    rig.backpackMount.add(pack);

    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.12, 12), mortarSteel);
    basePlate.rotation.x = Math.PI / 2;
    basePlate.position.set(0, 0.04, 0.18);
    pack.add(basePlate);

    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.16, 10), darkSteel);
    socket.rotation.x = Math.PI / 2;
    socket.position.set(0, 0.04, 0.24);
    pack.add(socket);

    const plateStrap = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, 0.18), teamRed);
    plateStrap.position.set(0, 0.04, 0.22);
    markTeam(plateStrap);
    pack.add(plateStrap);

    // --- Carried 82mm Mortar Tube + Folded Bipod (on right shoulder in idle/move) ---
    const carryMortar = new THREE.Group();
    carryMortar.position.set(0.44, 0.88, 0.0);
    carryMortar.rotation.set(0.28, 0, -0.08);
    rig.torso.add(carryMortar);

    const cTube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 1.38, 10), mortarSteel);
    carryMortar.add(cTube);
    const cMuzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.14, 10), darkSteel);
    cMuzzle.position.set(0, 0.66, 0);
    carryMortar.add(cMuzzle);
    const cRing = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.12, 10, 1, true), brass);
    cRing.position.set(0, 0.18, 0);
    carryMortar.add(cRing);
    for (const sx of [-0.07, 0.07]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.055), darkSteel);
        leg.position.set(sx, 0.14, -0.14);
        carryMortar.add(leg);
    }

    // --- Deployed 82mm Mortar in Front of Kneeling Gunner (fire frames 7..10) ---
    const deployMortar = new THREE.Group();
    deployMortar.position.set(0, 0.0, -0.78);
    deployMortar.visible = false;
    rig.root.add(deployMortar);

    const dPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.09, 12), darkSteel);
    dPlate.position.set(0, 0.045, 0.24);
    deployMortar.add(dPlate);

    const dTubePivot = new THREE.Group();
    dTubePivot.position.set(0, 0.12, 0.20);
    dTubePivot.rotation.x = -0.52; // steep ~60 deg artillery angle pointing North (-Z)
    deployMortar.add(dTubePivot);

    const dTube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 1.34, 10), mortarSteel);
    dTube.position.set(0, 0.66, 0);
    dTubePivot.add(dTube);
    const dCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.14, 10), brass);
    dCollar.position.set(0, 0.92, 0);
    dTubePivot.add(dCollar);

    // Spread bipod legs bracing mortar
    for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.88, 6), darkSteel);
        leg.position.set(sx * 0.26, 0.40, -0.20);
        leg.rotation.z = sx * 0.46;
        leg.rotation.x = -0.22;
        deployMortar.add(leg);
    }

    // Bright upward muzzle flash on fire frames 8 & 9
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 1.36, 0);
    flashGroup.visible = false;
    dTubePivot.add(flashGroup);

    flashGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), flashCoreMat));
    const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.56, 8), flashOuterMat);
    fCone.position.set(0, 0.26, 0);
    flashGroup.add(fCone);

    function applyCarryPose(offset = 0) {
        rig.rightArm.shoulder.rotation.set(0.75 - offset * 0.3, -0.10, 0.24);
        rig.rightArm.elbow.rotation.set(0.88, 0, 0);
        rig.leftArm.shoulder.rotation.set(0.16 + offset * 0.3, 0.08, -0.18);
        rig.leftArm.elbow.rotation.set(0.26, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        carryMortar.visible = true;
        deployMortar.visible = false;
        flashGroup.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.20);
        } else if (colIdx >= 7 && colIdx <= 10) {
            carryMortar.visible = false;
            deployMortar.visible = true;
            const step = colIdx - 7;
            applyFirePose(rig, step, "work");
            rig.hips.position.set(0, 1.04, 0.14);
            rig.rightArm.shoulder.rotation.set(0.95, 0.18, 0.14);
            rig.rightArm.elbow.rotation.set(0.32, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.85, -0.18, -0.14);
            rig.leftArm.elbow.rotation.set(0.30, 0, 0);
            if (colIdx === 8 || colIdx === 9) {
                flashGroup.visible = true;
                const sc = colIdx === 8 ? 1.0 : 0.78;
                flashGroup.scale.set(sc, sc, sc);
                flashGroup.rotation.y = colIdx === 8 ? 0 : 0.7;
            }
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
