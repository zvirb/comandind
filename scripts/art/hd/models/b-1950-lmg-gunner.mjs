/**
 * Faction B 1950s NALF Light Machine-Gunner (GB-V28, sprite id `b-1950-lmg-gunner`, like `rifle`).
 * Real-world inspiration: Captured Bren and DP-28 light machine guns in North Africa and the Levant.
 * - Faded khaki surplus tunic (`#9E8A5E`), dark leather belt, desert headscarf (`#D6C8A8`) with
 *   crimson team headband, armband, and shoulder tabs (`markTeam` — NO faith symbol).
 * - Canvas satchel/pack carrying three spare curved Bren magazines + hip pouches.
 * - Long Bren light machine gun on `rig.weaponMount` (`-Y` forward, `-Z` top, `+Z` down) with
 *   walnut buttstock, carry handle, signature top-mounted curved box magazine (`-Z`), conical
 *   flash hider, and `+Z` downward bipod (folded walking, splayed downward firing `7..10`;
 *   zero baked muzzle flash cones).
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
        uniformColor: "#9E8A5E",
        vestColor: "#806F4B",
        helmetColor: "#D6C8A8",
        bootsColor: "#3A2C1E",
        skinColor: "#BD8864",
        accentColor: pal.accent,
        bulkScale: 1.02,
        seed: 2821
    });

    const tunicMat = materials.createArmorMaterial("#9E8A5E", { seed: 2822, seamCount: 2, rivetDensity: 0, wear: 0.56 });
    const scarfCream = materials.createArmorMaterial("#D6C8A8", { seed: 2823, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const scarfCheck = materials.createArmorMaterial("#4A3E34", { seed: 2824, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 2825, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const canvasMat = materials.createArmorMaterial("#8C7D5A", { seed: 2826, seamCount: 2, rivetDensity: 0, wear: 0.54 });
    const leather = materials.createArmorMaterial("#523722", { seed: 2827, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const walnut = materials.createArmorMaterial("#7A502C", { seed: 2828, seamCount: 2, rivetDensity: 0, wear: 0.34 });
    const gunSteel = materials.createMetalMaterial("#525B66", { seed: 2829, roughness: 0.42, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial("#363E46", { seed: 2830, roughness: 0.48, metalness: 0.70 });
    const brass = materials.createMetalMaterial("#D0A94E", { seed: 2831, roughness: 0.32, metalness: 0.78 });

    // --- Desert Headscarf + Crimson Team Headband (NO faith symbol) ---
    rig.helmetMount.clear();
    const headScarf = new THREE.Group();
    rig.helmetMount.add(headScarf);

    const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.415, 11, 8, 0, Math.PI * 2, 0, Math.PI * 0.66),
        scarfCream
    );
    wrap.position.set(0, 0.04, 0.02);
    headScarf.add(wrap);

    for (const ang of [-0.55, 0.0, 0.55]) {
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.020, 4, 14, Math.PI * 0.95), scarfCheck);
        stripe.rotation.set(0.08, ang, Math.PI / 2);
        stripe.position.set(0, 0.04, 0.02);
        headScarf.add(stripe);
    }

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.068, 6, 14), teamBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.17, 0.02);
    markTeam(band);
    headScarf.add(band);

    // Neat rear scarf tail drape
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.50, 0.15), scarfCream);
    tail.position.set(0.0, -0.17, 0.28);
    tail.rotation.set(0.22, 0, 0);
    headScarf.add(tail);
    const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.17), scarfCheck);
    tailStripe.position.set(0.0, -0.28, 0.305);
    tailStripe.rotation.set(0.22, 0, 0);
    headScarf.add(tailStripe);

    // --- Faded Khaki Surplus Tunic Skirt, Belt, Team Armband & Shoulder Tabs ---
    const tunicSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.66), tunicMat);
    tunicSkirt.position.set(0, -0.12, 0.0);
    rig.hips.add(tunicSkirt);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.13, 0.70), leather);
    belt.position.set(0, 0.09, 0.0);
    rig.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.06), brass);
    buckle.position.set(0, 0.09, -0.36);
    rig.hips.add(buckle);

    const armband = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.14, 8), teamBand);
    armband.position.set(0, -0.14, 0);
    markTeam(armband);
    rig.leftArm.shoulder.add(armband);

    for (const sx of [-0.34, 0.34]) {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.26), teamBand);
        tab.position.set(sx, 0.91, 0.0);
        markTeam(tab);
        rig.torso.add(tab);
    }

    // Cross-body canvas strap & hip spare-mag pouches
    const sling = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.90, 0.80), canvasMat);
    sling.position.set(0, 0.56, 0.0);
    sling.rotation.z = -0.50;
    rig.torso.add(sling);

    for (const sx of [-1, 1]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.26, 0.28), canvasMat);
        pouch.position.set(sx * 0.50, 0.09, 0.02);
        rig.hips.add(pouch);
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.06), brass);
        clasp.position.set(sx * 0.50, 0.14, -0.13);
        rig.hips.add(clasp);
    }

    // --- Canvas Satchel on Back Carrying Three Spare Curved Bren Magazines ---
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.54, 0.30), canvasMat);
    satchel.position.set(0, 0.02, 0.14);
    rig.backpackMount.add(satchel);
    const satchelFlap = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.14, 0.32), leather);
    satchelFlap.position.set(0, 0.18, 0.14);
    rig.backpackMount.add(satchelFlap);
    for (const mx of [-0.19, 0.0, 0.19]) {
        const spareMag = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.34, 0.14), darkSteel);
        spareMag.position.set(mx, 0.30, 0.21);
        spareMag.rotation.x = 0.26;
        rig.backpackMount.add(spareMag);
        const lip = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.04, 0.145), brass);
        lip.position.set(mx, 0.45, 0.25);
        lip.rotation.x = 0.26;
        rig.backpackMount.add(lip);
    }

    // --- Bren Light Machine Gun (`weaponMount`: -Y forward, -Z top, +Z down) ---
    const lmg = new THREE.Group();
    lmg.rotation.set(0, 0, -0.04);
    rig.weaponMount.add(lmg);

    // Walnut buttstock & brass buttplate
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.18), walnut);
    stock.position.set(0, 0.26, 0.04);
    lmg.add(stock);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.04, 0.185), brass);
    buttplate.position.set(0, 0.44, 0.04);
    lmg.add(buttplate);

    // Pistol grip pointing down (+Z)
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.18), walnut);
    grip.position.set(0, 0.04, 0.13);
    lmg.add(grip);

    // Chunky milled steel receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.56, 0.18), gunSteel);
    receiver.position.set(0, -0.14, 0.0);
    lmg.add(receiver);

    // Side/top carry handle bar
    const carryHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.09), darkSteel);
    carryHandle.position.set(0.08, -0.34, -0.11);
    lmg.add(carryHandle);

    // Signature TOP-MOUNTED curved Bren box magazine (`-Z` UP!)
    const magGroup = new THREE.Group();
    magGroup.position.set(0, -0.18, -0.09);
    lmg.add(magGroup);
    const magSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.14, 0.20), darkSteel);
    magSeg1.position.set(0, 0.0, -0.10);
    magGroup.add(magSeg1);
    const magSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.14, 0.22), darkSteel);
    magSeg2.position.set(0, -0.04, -0.28);
    magSeg2.rotation.x = 0.34;
    magGroup.add(magSeg2);
    const magSeg3 = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.13, 0.18), darkSteel);
    magSeg3.position.set(0, -0.14, -0.44);
    magSeg3.rotation.x = 0.62;
    magGroup.add(magSeg3);
    const magCap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.135, 0.036), brass);
    magCap.position.set(0, -0.19, -0.51);
    magCap.rotation.x = 0.62;
    magGroup.add(magCap);

    // Gas cylinder (+Z) & long barrel (-Y) with conical Bren flash hider
    const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.48, 8), darkSteel);
    gasTube.position.set(0, -0.60, 0.05);
    lmg.add(gasTube);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.72, 8), gunSteel);
    barrel.position.set(0, -0.74, -0.03);
    lmg.add(barrel);
    const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.036, 0.14, 8), darkSteel);
    flashHider.position.set(0, -1.14, -0.03);
    lmg.add(flashHider);

    // Articulated `+Z` downward bipod (folded walking, splayed downward firing `7..10`)
    const bipodPivot = new THREE.Group();
    bipodPivot.position.set(0, -0.80, 0.05);
    lmg.add(bipodPivot);

    const bipodLegs = [];
    for (let i = 0; i < 2; i++) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.020, 0.56, 6), darkSteel);
        bipodPivot.add(leg);
        bipodLegs.push(leg);
    }

    function setBipodDeployed(deployed) {
        if (deployed) {
            bipodLegs[0].position.set(-0.18, 0.08, 0.28);
            bipodLegs[0].rotation.set(Math.PI / 2 - 0.18, 0.0, 0.42);
            bipodLegs[1].position.set(0.18, 0.08, 0.28);
            bipodLegs[1].rotation.set(Math.PI / 2 - 0.18, 0.0, -0.42);
        } else {
            bipodLegs[0].position.set(-0.06, 0.28, 0.08);
            bipodLegs[0].rotation.set(0, 0, 0);
            bipodLegs[1].position.set(0.06, 0.28, 0.08);
            bipodLegs[1].rotation.set(0, 0, 0);
        }
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        setBipodDeployed(false);

        if (colIdx === 0) {
            resetRigPose(rig);
            rig.rightArm.shoulder.rotation.set(0.62, 0.22, -0.10);
            rig.rightArm.elbow.rotation.set(0.66, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.76, -0.46, 0.10);
            rig.leftArm.elbow.rotation.set(0.72, 0, 0);
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
            rig.rightArm.shoulder.rotation.x = 0.68;
            rig.leftArm.shoulder.rotation.x = 0.78;
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "heavy");
            rig.hips.position.y -= 0.10;
            rig.rightArm.shoulder.rotation.x -= 0.14;
            rig.leftArm.shoulder.rotation.x -= 0.12;
            setBipodDeployed(true);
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
