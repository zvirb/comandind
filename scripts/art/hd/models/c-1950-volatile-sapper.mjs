/**
 * Faction C 1950s GEC Volatile Charge Sapper (GC-V06, sprite id `c-1950-volatile-sapper`, like `rocket`).
 * Real-world inspiration: 1950s spigot grenade launchers and hypergolic demolition charges.
 * - Alpine slate-ivory/grey protective coat with heavy charcoal rubberized chemical apron,
 *   leather belt, and brass buckle.
 * - Deep-skirted Swiss M18/40 steel helmet with open-ended team-marked band and brass-rimmed
 *   protective chemical goggles over tinted optical glass lenses.
 * - Cushioned brass back-rack carrying four pressurized glass propellant flasks (alternating
 *   warm amber and Cherenkovite cyan-blue `#1CA8FF`, GT09 — NEVER green) with rubber shock
 *   collars and brass valve caps.
 * - Compact spigot grenade carbine (walnut stock, steel receiver, flared brass spigot cup)
 *   loaded with a live cyan-blue glass flask at the muzzle.
 * - `fire`: crisp amber-and-blue propellant flash bursting from the spigot cup.
 * - `death`: brief violent flask-rupture flare on collapse.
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
        uniformColor: "#757F86",
        vestColor: "#3A4045",
        helmetColor: "#4D555D",
        bootsColor: "#242220",
        skinColor: "#D2A382",
        accentColor: "#38BDF8",
        bulkScale: 0.99,
        seed: 2201
    });

    const coatMat = materials.createArmorMaterial("#757F86", { seed: 2202, seamCount: 2, rivetDensity: 0, wear: 0.40 });
    const apronMat = materials.createArmorMaterial("#32373C", { seed: 2203, seamCount: 1, rivetDensity: 0.05, wear: 0.48 });
    const helmetSteel = materials.createArmorMaterial("#485058", { seed: 2204, seamCount: 1, rivetDensity: 0.12, wear: 0.34 });
    const leatherMat = materials.createArmorMaterial("#3C2E24", { seed: 2205, seamCount: 1, rivetDensity: 0, wear: 0.46 });
    const ivoryTrim = materials.createArmorMaterial("#DDD7C7", { seed: 2206, seamCount: 1, rivetDensity: 0, wear: 0.24 });
    const walnutWood = materials.createArmorMaterial("#6E4628", { seed: 2207, seamCount: 1, rivetDensity: 0, wear: 0.30 });
    const steelMat = materials.createMetalMaterial("#5A646D", { seed: 2208, roughness: 0.40, metalness: 0.74 });
    const darkSteel = materials.createMetalMaterial("#2B3137", { seed: 2209, roughness: 0.52, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2210, roughness: 0.34, metalness: 0.80 });
    const lensMat = materials.createGlassMaterial("#6B93AB");

    // Pressurized liquid-propellant flask emissives (warm amber & Cherenkovite blue — NEVER green!)
    const flaskAmber = materials.createEmissiveMaterial("#E88B14", 1.10);
    const flaskCyan = materials.createEmissiveMaterial("#0E94F5", 1.15);
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6CC", 2.4);
    const flashBlueMat = materials.createEmissiveMaterial("#1CA8FF", 1.85);
    const flashAmberMat = materials.createEmissiveMaterial("#FF8818", 1.75);

    // --- Swiss M18/40 Deep-Skirted Steel Helmet & Brass-Rimmed Goggles ---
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

    // Brass-rimmed protective goggles mounted forward on face/brow
    for (const gx of [-0.14, 0.14]) {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.09, 10), brass);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(gx, -0.18, -0.35);
        helmetGroup.add(bezel);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.10, 10), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(gx, -0.18, -0.36);
        helmetGroup.add(lens);
    }

    // --- Coat Skirt, Charcoal Chemical Apron, Leather Belt & Brass Buckle ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.62), coatMat);
    coatSkirt.position.set(0, -0.12, 0.0);
    rig.hips.add(coatSkirt);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.10), apronMat);
    apron.position.set(0, -0.08, -0.32);
    rig.hips.add(apron);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.68), leatherMat);
    belt.position.set(0, 0.08, 0.0);
    rig.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.06), brass);
    buckle.position.set(0, 0.08, -0.37);
    rig.hips.add(buckle);

    // --- Cushioned Brass Back-Rack Carrying Pressurized Amber & Cyan Flasks ---
    const rackBack = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, 0.10), brass);
    rackBack.position.set(0, 0.10, 0.08);
    rig.backpackMount.add(rackBack);

    const rackTop = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.07, 0.36), brass);
    rackTop.position.set(0, 0.44, 0.22);
    rig.backpackMount.add(rackTop);

    const rackBot = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.36), leatherMat);
    rackBot.position.set(0, -0.24, 0.22);
    rig.backpackMount.add(rackBot);

    const flaskSpecs = [
        [-0.28, flaskAmber],
        [-0.095, flaskCyan],
        [0.095, flaskAmber],
        [0.28, flaskCyan]
    ];
    for (const [fx, fMat] of flaskSpecs) {
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.56, 10), fMat);
        glass.position.set(fx, 0.10, 0.24);
        rig.backpackMount.add(glass);

        // Rubber shock collars top & bottom
        for (const cy of [-0.10, 0.30]) {
            const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.07, 10), apronMat);
            collar.position.set(fx, cy, 0.24);
            rig.backpackMount.add(collar);
        }
        // Brass pressure valve cap
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.088, 0.09, 8), brass);
        cap.position.set(fx, 0.41, 0.24);
        rig.backpackMount.add(cap);
    }

    // Small brass pressure dial facing upward-right on the rack
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), ivoryTrim);
    dial.position.set(0.36, 0.51, 0.24);
    rig.backpackMount.add(dial);

    // --- Compact Spigot Grenade Carbine ---
    const baseGunPos = new THREE.Vector3(0.34, 0.30, -0.34);
    const carbinePivot = new THREE.Group();
    carbinePivot.position.copy(baseGunPos);
    rig.torso.add(carbinePivot);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.20, 0.56), walnutWood);
    stock.position.set(0, -0.06, 0.26);
    carbinePivot.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.19, 0.54), steelMat);
    receiver.position.set(0, 0.02, -0.14);
    carbinePivot.add(receiver);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.12), walnutWood);
    grip.position.set(0, -0.16, 0.04);
    carbinePivot.add(grip);

    // Short thick spigot barrel + flared brass spigot launch cup
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.48, 10), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -0.58);
    carbinePivot.add(barrel);

    const spigotCup = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.085, 0.22, 12), brass);
    spigotCup.rotation.x = Math.PI / 2;
    spigotCup.position.set(0, 0.04, -0.84);
    carbinePivot.add(spigotCup);

    // Loaded pressurized cyan flask seated inside the spigot cup
    const loadedFlask = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.28, 10), flaskCyan);
    loadedFlask.rotation.x = Math.PI / 2;
    loadedFlask.position.set(0, 0.04, -1.00);
    carbinePivot.add(loadedFlask);
    const loadedNose = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.16, 10), brass);
    loadedNose.rotation.x = -Math.PI / 2;
    loadedNose.position.set(0, 0.04, -1.21);
    carbinePivot.add(loadedNose);

    // Spigot discharge flash (fire frames)
    const fxGroup = new THREE.Group();
    fxGroup.visible = false;
    carbinePivot.add(fxGroup);

    const flareBlue = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.56, 8), flashBlueMat);
    flareBlue.rotation.x = -Math.PI / 2;
    flareBlue.position.set(0, 0.04, -1.26);
    fxGroup.add(flareBlue);
    const flareCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), flashCoreMat);
    flareCore.position.set(0, 0.04, -1.02);
    fxGroup.add(flareCore);

    // Violent flask-rupture death burst (death step 0-1)
    const ruptureGroup = new THREE.Group();
    ruptureGroup.visible = false;
    ruptureGroup.position.set(0, 0.18, 0.22);
    rig.backpackMount.add(ruptureGroup);
    ruptureGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 0), flashAmberMat));
    ruptureGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), flashBlueMat));

    function poseHandsOnCarbine(walkStride = 0) {
        rig.rightArm.shoulder.rotation.set(0.85 + walkStride * 0.06, 0.06, -0.05);
        rig.rightArm.elbow.rotation.set(1.38, 0, 0);
        rig.leftArm.shoulder.rotation.set(1.06 - walkStride * 0.08, -0.62, 0.12);
        rig.leftArm.elbow.rotation.set(1.02, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        carbinePivot.position.copy(baseGunPos);
        carbinePivot.rotation.set(0, 0, 0);
        loadedFlask.visible = true;
        loadedNose.visible = true;
        fxGroup.visible = false;
        ruptureGroup.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            poseHandsOnCarbine(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const stepIdx = colIdx - 1;
            applyWalkPose(rig, stepIdx);
            const stride = Math.sin((stepIdx / 6) * Math.PI * 2);
            poseHandsOnCarbine(stride);
            carbinePivot.rotation.x = stride * 0.04;
        } else if (colIdx >= 7 && colIdx <= 10) {
            const stepIdx = colIdx - 7;
            applyFirePose(rig, stepIdx, "rifle");
            const recoil = stepIdx === 1 ? 0.14 : stepIdx === 2 ? 0.07 : 0;
            carbinePivot.position.z = baseGunPos.z + recoil;
            if (stepIdx === 1 || stepIdx === 2) {
                loadedFlask.visible = false;
                loadedNose.visible = false;
                fxGroup.visible = true;
                const sc = stepIdx === 1 ? 1.0 : 0.78;
                fxGroup.scale.setScalar(sc);
            }
        } else if (colIdx >= 11 && colIdx <= 16) {
            const stepIdx = colIdx - 11;
            applyDiePose(rig, stepIdx);
            if (stepIdx === 0 || stepIdx === 1) {
                ruptureGroup.visible = true;
                ruptureGroup.scale.setScalar(stepIdx === 0 ? 1.0 : 1.38);
            }
            const t = Math.min(1, stepIdx / 5);
            rig.hips.position.z = 0.16 * t;
            rig.hips.rotation.x = -1.32 * t;
            rig.leftLeg.hip.rotation.x = 0.68 * t;
            rig.leftLeg.knee.rotation.x = -1.10 * t;
            rig.rightLeg.hip.rotation.x = 0.50 * t;
            rig.rightLeg.knee.rotation.x = -0.96 * t;
            carbinePivot.rotation.z = -0.32 * t;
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
