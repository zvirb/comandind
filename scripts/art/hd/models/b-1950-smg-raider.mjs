/**
 * Faction B 1950s NALF Submachine-Gun Raider (GB-V25, sprite id `b-1950-smg-raider`, like `rifle`).
 * Period look (Sten / MP 40 / MAT-49 submachine-gunners of 1950s independence wars):
 * khaki jacket with rolled sleeves, checked desert headscarf with a team-marked
 * crimson headband and asymmetric trailing wrap, crossed canvas magazine pouches,
 * two wooden-handled stick grenades tucked at the belt, crimson armband, and a
 * stamped-steel submachine gun with wire folding stock and long vertical magazine
 * fired from the hip. No baked muzzle flash cones (drawn by the engine).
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
        uniformColor: "#A38D62",
        vestColor: "#7A6A4A",
        helmetColor: "#D6C8A8",
        bootsColor: "#3A2C1E",
        skinColor: "#BD8864",
        accentColor: pal.accent,
        bulkScale: 0.96,
        seed: 1411
    });

    const scarfCream = materials.createArmorMaterial("#D6C8A8", { seed: 1412, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const scarfCheck = materials.createArmorMaterial("#4A3E34", { seed: 1413, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1414, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const canvasPouch = materials.createArmorMaterial("#8C7D5A", { seed: 1415, seamCount: 2, rivetDensity: 0, wear: 0.55 });
    const leather = materials.createArmorMaterial("#523722", { seed: 1416, seamCount: 2, rivetDensity: 0, wear: 0.5 });
    const skinMat = materials.createArmorMaterial("#BD8864", { seed: 1417, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const walnut = materials.createArmorMaterial("#7A502C", { seed: 1418, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const grenadeCan = materials.createMetalMaterial("#4E5846", { seed: 1419, roughness: 0.55, metalness: 0.45 });
    const stampedSteel = materials.createMetalMaterial("#2E3339", { seed: 1420, roughness: 0.42, metalness: 0.72 });
    const gunMetal = materials.createMetalMaterial("#424850", { seed: 1421, roughness: 0.46, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#B8984C", { seed: 1422, roughness: 0.38, metalness: 0.78 });

    // --- Checked Desert Headscarf + Crimson Team Headband ---
    rig.helmetMount.clear();
    const headScarf = new THREE.Group();
    rig.helmetMount.add(headScarf);

    const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.41, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.66),
        scarfCream
    );
    wrap.position.set(0, 0.04, 0.02);
    headScarf.add(wrap);

    // Woven check stripes over crown for checked headscarf texture
    for (const ang of [-0.55, 0.0, 0.55]) {
        const stripeA = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.022, 4, 14, Math.PI * 0.95), scarfCheck);
        stripeA.rotation.set(0.08, ang, Math.PI / 2);
        stripeA.position.set(0, 0.04, 0.02);
        headScarf.add(stripeA);
    }
    const browCheck = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.026, 4, 14), scarfCheck);
    browCheck.rotation.x = Math.PI / 2;
    browCheck.position.set(0, 0.06, 0.02);
    headScarf.add(browCheck);

    // Team-marked crimson headband / agal
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.068, 6, 14), teamBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.17, 0.02);
    markTeam(band);
    headScarf.add(band);

    // Asymmetric rear-left knotted tail wrap (distinct from militia flat drape)
    const tailMain = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.16), scarfCream);
    tailMain.position.set(-0.14, -0.17, 0.28);
    tailMain.rotation.set(0.24, 0.18, 0.16);
    headScarf.add(tailMain);

    const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.18), scarfCheck);
    tailStripe.position.set(-0.16, -0.26, 0.30);
    tailStripe.rotation.set(0.24, 0.18, 0.16);
    headScarf.add(tailStripe);

    const tailSub = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.14), scarfCream);
    tailSub.position.set(0.18, -0.10, 0.27);
    tailSub.rotation.set(0.22, -0.14, -0.20);
    headScarf.add(tailSub);

    // --- Rolled Sleeves & Exposed Forearms + Team Armband ---
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.10, 8), scarfCream);
        cuff.position.set(0, -0.02, 0);
        arm.elbow.add(cuff);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.28, 8), skinMat);
        forearm.position.set(0, -0.18, 0);
        arm.elbow.add(forearm);
    }
    const armband = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.14, 8), teamBand);
    armband.position.set(0, -0.14, 0);
    markTeam(armband);
    rig.leftArm.shoulder.add(armband);

    // --- Crossed Canvas Magazine Pouches (X-bandolier + chest SMG cells) ---
    for (const sign of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.90, 0.80), canvasPouch);
        strap.position.set(0, 0.56, 0.0);
        strap.rotation.z = sign * 0.54;
        rig.torso.add(strap);

        // Front brass keeper buckle
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.06), brass);
        buckle.position.set(sign * 0.14, 0.72, -0.41);
        rig.torso.add(buckle);
    }

    // Two angled triple-cell SMG mag pouches across lower chest
    for (const sx of [-0.24, 0.24]) {
        const cellBlock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.18), canvasPouch);
        cellBlock.position.set(sx, 0.38, -0.41);
        cellBlock.rotation.z = sx < 0 ? 0.10 : -0.10;
        rig.torso.add(cellBlock);
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 0.20), leather);
        flap.position.set(sx, 0.50, -0.42);
        flap.rotation.z = sx < 0 ? 0.10 : -0.10;
        rig.torso.add(flap);
    }

    // Rear waist leather belt & spare twin mag pack
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.72), leather);
    belt.position.set(0, 0.12, 0.0);
    rig.torso.add(belt);

    const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 0.22), canvasPouch);
    backPack.position.set(0.08, 0.02, 0.10);
    rig.backpackMount.add(backPack);
    const backFlap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.24), teamBand);
    backFlap.position.set(0.08, 0.17, 0.10);
    markTeam(backFlap);
    rig.backpackMount.add(backFlap);

    // --- Two Stick Grenades at Belt (left & right hip front) ---
    for (const [gx, gz, rz] of [[-0.50, -0.24, 0.24], [0.48, -0.22, -0.26]]) {
        const grenade = new THREE.Group();
        grenade.position.set(gx, 0.14, gz);
        grenade.rotation.set(0.18, 0, rz);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.36, 6), walnut);
        handle.position.set(0, -0.10, 0);
        grenade.add(handle);
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.21, 8), grenadeCan);
        head.position.set(0, 0.15, 0);
        grenade.add(head);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.060, 0.045, 6), brass);
        cap.position.set(0, -0.29, 0);
        grenade.add(cap);
        rig.torso.add(grenade);
    }

    // --- Stamped-Steel Submachine Gun (MP 40 / MAT-49 / Sten style) ---
    // weaponMount local axes: -Y forward/muzzle, +Y buttstock, -Z UP, +Z DOWN
    const smg = new THREE.Group();
    smg.position.set(0, -0.02, 0.08);
    smg.rotation.set(0, 0, -0.04);
    rig.weaponMount.add(smg);

    // Tubular stamped receiver body
    const receiver = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.56, 8), stampedSteel);
    receiver.position.set(0, -0.14, -0.02);
    smg.add(receiver);

    // Ventilated forward barrel shroud + slim barrel
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.28, 8), gunMetal);
    shroud.position.set(0, -0.46, -0.02);
    smg.add(shroud);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.22, 8), stampedSteel);
    barrel.position.set(0, -0.66, -0.02);
    smg.add(barrel);

    // Front blade sight on top (-Z)
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.05, 0.09), stampedSteel);
    sight.position.set(0, -0.71, -0.065);
    smg.add(sight);

    // Rear folding wire buttstock (+Y)
    for (const sx of [-0.042, 0.042]) {
        const wireArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), gunMetal);
        wireArm.position.set(sx, 0.28, 0.01);
        smg.add(wireArm);
    }
    const buttPlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.16), stampedSteel);
    buttPlate.position.set(0, 0.45, 0.04);
    smg.add(buttPlate);

    // Pistol grip (+Z downward)
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.18), walnut);
    grip.position.set(0, 0.06, 0.10);
    grip.rotation.x = -0.22;
    smg.add(grip);

    // Iconic long vertical SMG box magazine dropping downward (+Z)
    const magWell = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, 0.12), gunMetal);
    magWell.position.set(0, -0.32, 0.08);
    smg.add(magWell);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.088, 0.34), stampedSteel);
    mag.position.set(0, -0.33, 0.24);
    mag.rotation.x = 0.08;
    smg.add(mag);

    // Left-side cocking handle stub
    const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.10, 6), gunMetal);
    boltHandle.rotation.z = Math.PI / 2;
    boltHandle.position.set(-0.09, -0.06, -0.02);
    smg.add(boltHandle);

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        smg.position.set(0, -0.02, 0.08);

        if (colIdx === 0) {
            resetRigPose(rig);
            // Relaxed hip-carry stance
            rig.rightArm.shoulder.rotation.x = 0.68;
            rig.rightArm.elbow.rotation.x = 1.10;
            rig.leftArm.shoulder.rotation.x = 0.72;
            rig.leftArm.shoulder.rotation.y = -0.44;
            rig.leftArm.elbow.rotation.x = 0.96;
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
            // Keep SMG hugged forward near hip while sprinting
            rig.torso.rotation.x = 0.14;
            rig.rightArm.shoulder.rotation.x += 0.14;
            rig.leftArm.shoulder.rotation.x += 0.18;
        } else if (colIdx >= 7 && colIdx <= 10) {
            const stepIdx = colIdx - 7;
            applyFirePose(rig, stepIdx, "rifle");
            // Hip-fired short-range burst posture (lowered gun, slight forward lean)
            rig.torso.rotation.x += 0.12;
            rig.rightArm.shoulder.rotation.x = 0.56;
            rig.rightArm.elbow.rotation.x = 1.02;
            rig.leftArm.shoulder.rotation.x = 0.72;
            rig.leftArm.shoulder.rotation.y = -0.46;
            rig.leftArm.elbow.rotation.x = 0.96;
            // Subtle crisp burst recoil along +Y (backward in weaponMount)
            const recoil = stepIdx === 1 ? 0.075 : stepIdx === 2 ? 0.045 : 0;
            smg.position.y = -0.02 + recoil;
        } else if (colIdx >= 11 && colIdx <= 16) {
            applyDiePose(rig, colIdx - 11);
            const t = Math.min(1, (colIdx - 11) / 5);
            rig.hips.position.z = 0.16 * t;
            rig.hips.rotation.x = -1.32 * t;
            rig.leftLeg.hip.rotation.x = 0.72 * t;
            rig.leftLeg.knee.rotation.x = -1.15 * t;
            rig.rightLeg.hip.rotation.x = 0.55 * t;
            rig.rightLeg.knee.rotation.x = -1.00 * t;
            rig.rightArm.shoulder.rotation.x = 0.25 + 0.20 * t;
            rig.rightArm.elbow.rotation.x = 0.70 + 0.25 * t;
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
