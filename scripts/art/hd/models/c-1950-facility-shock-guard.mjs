/**
 * Faction C 1950s GEC Facility Shock Guard (GC-V31, sprite id `c-1950-facility-shock-guard`, like `rifle`).
 * Real-world inspiration: Swiss Suomi M31 and MP 43/44 fortress and industrial-facility security detachments.
 * - Crisp alpine slate-ivory (`#DED8C8`) security coat with flared hip skirt, dark-steel (`#32383E`)
 *   collar and cuffs, dark leather (`#382A20`) belt and cross-strap with `#B89A58` brass buckle.
 * - Visored Swiss M18/40 steel helmet (`#485058` dome & skirt, open-ended `markTeam` `#DED8C8` band,
 *   hinged front steel visor shield with narrow `#6B93AB` optical glass slit) + `markTeam` shoulder
 *   tabs and `#7D8182` alpine pack with `markTeam` top stripe.
 * - Cylindrical `#4D565E` ribbed respirator canister strapped at chest/collar and two `#B89A58` brass
 *   magnesium flash-smoke cylinders clipped on the belt.
 * - Wooden-stocked (`#6C4426`) Swiss Suomi M31 / MP 43/44 SMG on `rig.weaponMount` (`-Y` forward,
 *   `-Z` top, `+Z` down) with perforated `#32383E` barrel shroud, `#C8D2D8` stainless bolt/muzzle
 *   collar, and round drum magazine on `+Z` (zero baked muzzle flash cones).
 * NO bare copper and NO cyan glow (Tier 2 GEC).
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
        uniformColor: "#DED8C8",
        vestColor: "#CFC9B8",
        helmetColor: "#485058",
        bootsColor: "#262320",
        skinColor: "#D2A382",
        accentColor: "#6B93AB",
        bulkScale: 1.02,
        seed: 3101
    });

    const coatMat = materials.createArmorMaterial("#DED8C8", { seed: 3102, seamCount: 2, rivetDensity: 0, wear: 0.24 });
    const slateTrim = materials.createArmorMaterial("#4D565E", { seed: 3103, seamCount: 1, rivetDensity: 0.14, wear: 0.36 });
    const helmetSteel = materials.createArmorMaterial("#485058", { seed: 3104, seamCount: 1, rivetDensity: 0.12, wear: 0.32 });
    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 3105, roughness: 0.42, metalness: 0.72 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3106, roughness: 0.28, metalness: 0.80 });
    const granitePack = materials.createArmorMaterial("#7D8182", { seed: 3107, seamCount: 1, rivetDensity: 0.18, wear: 0.40 });
    const ivoryTrim = materials.createArmorMaterial("#EDE9DD", { seed: 3108, seamCount: 1, rivetDensity: 0, wear: 0.18 });
    const leatherMat = materials.createArmorMaterial("#382A20", { seed: 3109, seamCount: 1, rivetDensity: 0, wear: 0.46 });
    const walnutWood = materials.createArmorMaterial("#6C4426", { seed: 3110, seamCount: 2, rivetDensity: 0, wear: 0.30 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3111, roughness: 0.34, metalness: 0.78 });
    const slitGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.20, metalness: 0.45 });

    // --- Visored Swiss M18/40 Steel Helmet ---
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
        new THREE.CylinderGeometry(0.415, 0.50, 0.18, 14),
        helmetSteel
    );
    skirt.position.set(0, -0.05, 0.02);
    helmetGroup.add(skirt);

    // Open-ended team-marked helmet band
    const hBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.432, 0.452, 0.09, 14, 1, true),
        ivoryTrim
    );
    hBand.position.set(0, 0.03, 0.0);
    markTeam(hBand);
    helmetGroup.add(hBand);

    // Hinged front armored visor plate with narrow optical blue-grey glass slit
    const visorPlate = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.19, 0.08), darkSteel);
    visorPlate.position.set(0, -0.10, -0.34);
    visorPlate.rotation.x = 0.08;
    helmetGroup.add(visorPlate);
    const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.04), slitGlass);
    visorSlit.position.set(0, -0.08, -0.38);
    visorSlit.rotation.x = 0.08;
    helmetGroup.add(visorSlit);
    for (const vx of [-0.26, 0.26]) {
        const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 6), stainless);
        rivet.rotation.z = Math.PI / 2;
        rivet.position.set(vx, -0.04, -0.31);
        helmetGroup.add(rivet);
    }

    // --- Crisp Slate-Ivory Security Coat, Dark-Steel Collar/Cuffs & Leather Belt ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.42, 0.70), coatMat);
    coatSkirt.position.set(0, -0.15, 0.0);
    rig.hips.add(coatSkirt);

    const coatHem = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.065, 0.72), darkSteel);
    coatHem.position.set(0, -0.33, 0.0);
    rig.hips.add(coatHem);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.46, 0.17, 10), darkSteel);
    collar.position.set(0, 0.90, 0.0);
    rig.torso.add(collar);

    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.12, 8), darkSteel);
        cuff.position.set(0, -0.32, 0);
        arm.elbow.add(cuff);
    }

    // Leather waist belt + brass buckle + diagonal leather cross-strap
    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.03, 0.13, 0.73), leatherMat);
    belt.position.set(0, 0.08, 0.0);
    rig.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.06), brass);
    buckle.position.set(0, 0.08, -0.38);
    rig.hips.add(buckle);

    const crossStrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.92, 0.80), leatherMat);
    crossStrap.position.set(0, 0.52, 0.0);
    crossStrap.rotation.z = -0.52;
    rig.torso.add(crossStrap);

    // Tailored team-marked shoulder tabs
    for (const sx of [-0.34, 0.34]) {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.25), ivoryTrim);
        tab.position.set(sx, 0.87, 0.0);
        markTeam(tab);
        rig.torso.add(tab);
    }

    // --- Cylindrical Respirator Canister at Chest/Collar ---
    const respGroup = new THREE.Group();
    respGroup.position.set(-0.22, 0.58, -0.44);
    respGroup.rotation.z = 0.18;
    rig.torso.add(respGroup);
    const respCan = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.28, 10), slateTrim);
    respGroup.add(respCan);
    for (const ry of [-0.08, 0.08]) {
        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.036, 10), darkSteel);
        rib.position.set(0, ry, 0);
        respGroup.add(rib);
    }
    const respCap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.08, 8), stainless);
    respCap.position.set(0, 0.16, 0);
    respGroup.add(respCap);
    // Short corrugated breather hose angling up toward helmet visor edge
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 6), darkSteel);
    hose.position.set(0.08, 0.28, 0.02);
    hose.rotation.z = -0.46;
    respGroup.add(hose);

    // --- Two Brass Magnesium Flash-Smoke Cylinders on Belt ---
    for (const sx of [-1, 1]) {
        const cylGroup = new THREE.Group();
        cylGroup.position.set(sx * 0.48, 0.04, -0.18);
        rig.hips.add(cylGroup);

        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.28, 8), brass);
        cylGroup.add(body);
        for (const cy of [-0.08, 0.08]) {
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.035, 8), darkSteel);
            band.position.set(0, cy, 0);
            cylGroup.add(band);
        }
        const spoonCap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.05, 8), stainless);
        spoonCap.position.set(0, 0.16, 0);
        cylGroup.add(spoonCap);
    }

    // --- Gotthard Granite Alpine Pack w/ Team-Marked Top Stripe ---
    const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 0.28), granitePack);
    packMain.position.set(0, 0.04, 0.10);
    rig.backpackMount.add(packMain);
    const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.10, 0.30), ivoryTrim);
    packStripe.position.set(0, 0.24, 0.10);
    markTeam(packStripe);
    rig.backpackMount.add(packStripe);
    const packLatch = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.05), brass);
    packLatch.position.set(0, 0.12, 0.25);
    rig.backpackMount.add(packLatch);

    // --- Swiss Suomi M31 / MP 43/44 SMG w/ Perforated Shroud & Drum Mag (`-Y` forward, `+Z` down) ---
    const smg = new THREE.Group();
    smg.rotation.set(0, 0, -0.05);
    rig.weaponMount.add(smg);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.34, 0.155), walnutWood);
    stock.position.set(0, 0.24, 0.03);
    smg.add(stock);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.16), stainless);
    buttplate.position.set(0, 0.41, 0.03);
    smg.add(buttplate);

    const foreStock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.12), walnutWood);
    foreStock.position.set(0, -0.08, 0.01);
    smg.add(foreStock);

    // Milled receiver & stainless cocking handle
    const receiver = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.40, 10), darkSteel);
    receiver.position.set(0, -0.10, -0.045);
    smg.add(receiver);
    const boltHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.045), stainless);
    boltHandle.position.set(0.075, -0.02, -0.05);
    smg.add(boltHandle);

    // Perforated barrel cooling shroud + stainless muzzle collar
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.44, 10), darkSteel);
    shroud.position.set(0, -0.50, -0.045);
    smg.add(shroud);
    for (const ry of [-0.36, -0.46, -0.56, -0.66]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.030, 10), slateTrim);
        ring.position.set(0, ry, -0.045);
        smg.add(ring);
    }
    const muzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.08, 10), stainless);
    muzzleCollar.position.set(0, -0.74, -0.045);
    smg.add(muzzleCollar);

    // Signature round 71-round Suomi drum magazine hanging on `+Z` (downward!)
    const magNeck = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.10), darkSteel);
    magNeck.position.set(0, -0.22, 0.05);
    smg.add(magNeck);
    const drumMag = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.11, 14), darkSteel);
    // Cylinder lies along Y; rotate X=pi/2? No, drum circular face faces forward/back along -Y so drum axis is Y!
    drumMag.position.set(0, -0.22, 0.19);
    smg.add(drumMag);
    const drumFace = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.125, 10), stainless);
    drumFace.position.set(0, -0.22, 0.19);
    smg.add(drumFace);

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        if (colIdx === 0) {
            resetRigPose(rig);
            rig.rightArm.shoulder.rotation.set(0.66, 0.22, -0.10);
            rig.rightArm.elbow.rotation.set(0.62, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.76, -0.44, 0.10);
            rig.leftArm.elbow.rotation.set(0.68, 0, 0);
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
            rig.rightArm.shoulder.rotation.x = 0.72;
            rig.leftArm.shoulder.rotation.x = 0.80;
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "rifle");
            rig.hips.position.y -= 0.06;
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
