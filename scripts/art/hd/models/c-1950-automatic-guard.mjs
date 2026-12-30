/**
 * Faction C 1950s GEC Fortress Automatic Rifleman (GC-V28, sprite id `c-1950-automatic-guard`, like `rifle`).
 * Period look (Swiss Lmg 25 and early Stgw 57 fortress automatic-rifle detachments):
 * slate-grey mountain wool tunic with flared skirt and leather X-cross belt, deep-skirted
 * Swiss M18/40 steel helmet with open-ended slate-ivory team-marked band (`markTeam`)
 * and tailored shoulder tabs, double dark-leather box magazine pouches on chest/waist,
 * alpine pack carrying twin vertical spare magazine canisters, and a long precision
 * bipod-braced automatic rifle with perforated barrel jacket, carry handle, curved
 * magazine, muzzle brake, and downward-splayed `+Z` bipod (folded when walking).
 * NO bare copper and NO cyan glow (Tier 1 GEC). Zero baked muzzle flash cones.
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
        uniformColor: "#5C656E",
        vestColor: "#4D565E",
        helmetColor: "#485058",
        bootsColor: "#262320",
        skinColor: "#D2A382",
        accentColor: "#6B93AB",
        bulkScale: 1.03,
        seed: 2041
    });

    const tunicMat = materials.createArmorMaterial("#636D77", { seed: 2042, seamCount: 2, rivetDensity: 0, wear: 0.42 });
    const helmetSteel = materials.createArmorMaterial("#485058", { seed: 2043, seamCount: 1, rivetDensity: 0.1, wear: 0.34 });
    const leatherMat = materials.createArmorMaterial("#382A20", { seed: 2044, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const granitePack = materials.createArmorMaterial("#7D8182", { seed: 2045, seamCount: 1, rivetDensity: 0.2, wear: 0.46 });
    const ivoryTrim = materials.createArmorMaterial("#DED8C8", { seed: 2046, seamCount: 1, rivetDensity: 0, wear: 0.22 });
    const walnutWood = materials.createArmorMaterial("#6C4426", { seed: 2047, seamCount: 2, rivetDensity: 0, wear: 0.28 });
    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 2048, roughness: 0.42, metalness: 0.72 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2049, roughness: 0.30, metalness: 0.80 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2050, roughness: 0.38, metalness: 0.76 });

    // --- Swiss M18/40 Deep-Skirted Steel Helmet ---
    rig.helmetMount.clear();
    const helmetGroup = new THREE.Group();
    rig.helmetMount.add(helmetGroup);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.425, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.64),
        helmetSteel
    );
    dome.position.set(0, 0.05, 0.0);
    helmetGroup.add(dome);

    const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.415, 0.50, 0.17, 14),
        helmetSteel
    );
    skirt.position.set(0, -0.05, 0.02);
    helmetGroup.add(skirt);

    const hBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.43, 0.45, 0.095, 14, 1, true),
        ivoryTrim
    );
    hBand.position.set(0, 0.03, 0.0);
    markTeam(hBand);
    helmetGroup.add(hBand);

    // --- Flared Mountain Wool Tunic Skirt, Leather X-Cross Belt & Brass Buckle ---
    const tunicSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.36, 0.68), tunicMat);
    tunicSkirt.position.set(0, -0.12, 0.0);
    rig.hips.add(tunicSkirt);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.13, 0.72), leatherMat);
    belt.position.set(0, 0.08, 0.0);
    rig.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.06), brass);
    buckle.position.set(0, 0.08, -0.37);
    rig.hips.add(buckle);

    for (const sign of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.90, 0.80), leatherMat);
        strap.position.set(0, 0.52, 0.0);
        strap.rotation.z = sign * 0.50;
        rig.torso.add(strap);
    }

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.44, 0.15, 10), tunicMat);
    collar.position.set(0, 0.88, 0.0);
    rig.torso.add(collar);

    // Team-marked slim tailored shoulder tabs
    for (const sx of [-0.33, 0.33]) {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.24), ivoryTrim);
        tab.position.set(sx, 0.84, 0.0);
        markTeam(tab);
        rig.torso.add(tab);
    }

    // Double dark-leather box magazine pouches across chest and waist
    for (const sx of [-0.28, 0.28]) {
        const chestPouch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.18), leatherMat);
        chestPouch.position.set(sx, 0.42, -0.42);
        rig.torso.add(chestPouch);
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), brass);
        clasp.position.set(sx, 0.48, -0.52);
        rig.torso.add(clasp);

        const waistPouch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.18), leatherMat);
        waistPouch.position.set(sx * 1.15, 0.08, -0.40);
        rig.hips.add(waistPouch);
    }

    // --- Compact Alpine Pack w/ Twin Spare Vertical Magazine Canisters ---
    const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 0.28), granitePack);
    packMain.position.set(0, 0.04, 0.09);
    rig.backpackMount.add(packMain);
    const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.10, 0.30), ivoryTrim);
    packStripe.position.set(0, 0.24, 0.09);
    markTeam(packStripe);
    rig.backpackMount.add(packStripe);

    for (const cx of [-0.18, 0.18]) {
        const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 8), darkSteel);
        canister.position.set(cx, 0.10, 0.26);
        rig.backpackMount.add(canister);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 8), stainless);
        cap.position.set(cx, 0.33, 0.26);
        rig.backpackMount.add(cap);
    }

    // --- Long Precision Swiss Lmg 25 / Stgw 57 Automatic Rifle ---
    // weaponMount local axes: -Y forward/muzzle, +Y buttstock, -Z UP, +Z DOWN
    const autoRifle = new THREE.Group();
    autoRifle.position.set(0, -0.02, 0.04);
    autoRifle.rotation.set(0, 0, -0.04);
    rig.weaponMount.add(autoRifle);

    const buttstock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.18), walnutWood);
    buttstock.position.set(0, 0.26, 0.02);
    autoRifle.add(buttstock);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.045, 0.185), stainless);
    buttplate.position.set(0, 0.45, 0.02);
    autoRifle.add(buttplate);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.42, 0.155), darkSteel);
    receiver.position.set(0, -0.06, -0.02);
    autoRifle.add(receiver);

    // Top carry handle & rear aperture sight (-Z UP)
    const carryBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), stainless);
    carryBar.position.set(0, -0.18, -0.13);
    autoRifle.add(carryBar);
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.10), darkSteel);
    rearSight.position.set(0, 0.06, -0.12);
    autoRifle.add(rearSight);

    // Perforated cooling barrel jacket + heavy fluted precision barrel + muzzle brake
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.46, 8), darkSteel);
    jacket.position.set(0, -0.46, -0.02);
    autoRifle.add(jacket);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.38, 8), stainless);
    barrel.position.set(0, -0.84, -0.02);
    autoRifle.add(barrel);
    const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.11, 8), darkSteel);
    muzzleBrake.position.set(0, -1.04, -0.02);
    autoRifle.add(muzzleBrake);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, 0.10), darkSteel);
    frontSight.position.set(0, -0.96, -0.08);
    autoRifle.add(frontSight);

    // Prominent curved box magazine projecting downward (+Z)
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.125, 0.34), darkSteel);
    mag.position.set(0, -0.18, 0.20);
    mag.rotation.x = -0.18;
    autoRifle.add(mag);

    // Deployed/Foldable Bipod Pivot near forward cooling jacket (+Z DOWN in weaponMount!)
    const bipodPivot = new THREE.Group();
    bipodPivot.position.set(0, -0.68, 0.04);
    autoRifle.add(bipodPivot);

    const legGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.44, 6);
    const legL = new THREE.Mesh(legGeo, darkSteel);
    const legR = new THREE.Mesh(legGeo, darkSteel);
    bipodPivot.add(legL, legR);

    function setBipod(deployed) {
        if (deployed) {
            // Splayed downward toward +Z ground (legs are local Y; PI/2 turns Y -> +Z)
            legL.rotation.set(Math.PI / 2, 0, -0.34);
            legL.position.set(-0.085, 0, 0.20);
            legR.rotation.set(Math.PI / 2, 0, 0.34);
            legR.position.set(0.085, 0, 0.20);
        } else {
            // Folded neatly backward along +Y beneath the barrel jacket
            legL.rotation.set(0, 0, 0);
            legL.position.set(-0.052, 0.21, 0.04);
            legR.rotation.set(0, 0, 0);
            legR.position.set(0.052, 0.21, 0.04);
        }
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        autoRifle.position.set(0, -0.02, 0.04);
        setBipod(false);

        if (colIdx === 0) {
            resetRigPose(rig);
            setBipod(false);
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
            setBipod(false);
        } else if (colIdx >= 7 && colIdx <= 10) {
            const stepIdx = colIdx - 7;
            applyFirePose(rig, stepIdx, "rifle");
            rig.rightArm.shoulder.rotation.x -= 0.16;
            rig.leftArm.shoulder.rotation.x -= 0.12;
            setBipod(true);
            const recoil = stepIdx === 1 ? 0.075 : stepIdx === 2 ? 0.04 : 0;
            autoRifle.position.y = -0.02 + recoil;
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
            setBipod(false);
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
