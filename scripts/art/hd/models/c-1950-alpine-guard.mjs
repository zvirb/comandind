/**
 * Faction C 1950s GEC Alpine Security Guard (GC-V03, sprite id `c-1950-alpine-guard`, like `rifle`).
 * Period look (Swiss fortress guards with K31 / early Stgw 57 prototypes,
 * 1947-1956): slate-grey mountain wool tunic with flared skirt and cross-belt,
 * distinctive deep-skirted Swiss M18/40 steel helmet with open-ended
 * team-marked band, hanging chest optical binoculars on leather strap, crisp
 * leather ammunition pouches and rear mountain pack with rolled blanket,
 * team-marked shoulder stripes, and a long walnut-stocked precision battle
 * rifle (straight-pull bolt receiver, muzzle flash on fire).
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
        seed: 2001
    });

    const tunicMat = materials.createArmorMaterial("#6C7680", { seed: 2002, seamCount: 2, rivetDensity: 0, wear: 0.44 });
    const helmetSteel = materials.createArmorMaterial("#485058", { seed: 2003, seamCount: 1, rivetDensity: 0.1, wear: 0.36 });
    const leatherMat = materials.createArmorMaterial("#3C2E24", { seed: 2004, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const packMat = materials.createArmorMaterial("#7F7B70", { seed: 2005, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const ivoryTrim = materials.createArmorMaterial("#DDD7C7", { seed: 2006, seamCount: 1, rivetDensity: 0, wear: 0.24 });
    const walnutWood = materials.createArmorMaterial("#704728", { seed: 2007, seamCount: 2, rivetDensity: 0, wear: 0.28 });
    const rifleSteel = materials.createMetalMaterial("#343A40", { seed: 2008, roughness: 0.42, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2009, roughness: 0.36, metalness: 0.78 });
    const lensMat = materials.createGlassMaterial("#6B93AB");
    const flashCoreMat = materials.createEmissiveMaterial("#FFF4B0", 2.4);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7A18", 1.9);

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

    // Signature flared lower neck skirt/brim
    const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.41, 0.49, 0.16, 14),
        helmetSteel
    );
    skirt.position.set(0, -0.05, 0.02);
    helmetGroup.add(skirt);

    // Open-ended team-marked helmet band (added AFTER base helmet!)
    const hBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.425, 0.445, 0.09, 14, 1, true),
        ivoryTrim
    );
    hBand.position.set(0, 0.03, 0.0);
    markTeam(hBand);
    helmetGroup.add(hBand);

    // --- Mountain Wool Tunic Skirt, Leather Belt & Cross-Strap ---
    const tunicSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.64), tunicMat);
    tunicSkirt.position.set(0, -0.12, 0.0);
    rig.hips.add(tunicSkirt);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.68), leatherMat);
    belt.position.set(0, 0.08, 0.0);
    rig.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.06), brass);
    buckle.position.set(0, 0.08, -0.35);
    rig.hips.add(buckle);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.14, 10), tunicMat);
    collar.position.set(0, 0.88, 0.0);
    rig.torso.add(collar);

    // Team-marked slim tailored shoulder epaulettes (flush against tunic)
    for (const sx of [-0.30, 0.30]) {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.22), ivoryTrim);
        tab.position.set(sx, 0.80, 0.0);
        markTeam(tab);
        rig.torso.add(tab);
    }

    // Leather ammo pouches at waist
    for (const sx of [-0.28, 0.28]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.16), leatherMat);
        pouch.position.set(sx, 0.10, -0.38);
        rig.hips.add(pouch);
    }

    // --- Hanging Optical Binoculars on Chest (-Z Front) ---
    const binoGroup = new THREE.Group();
    binoGroup.position.set(0, 0.56, -0.44);
    rig.torso.add(binoGroup);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.10), rifleSteel);
    binoGroup.add(bridge);
    for (const bx of [-0.11, 0.11]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.20, 8), rifleSteel);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(bx, 0, -0.05);
        binoGroup.add(tube);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(bx, 0, -0.15);
        binoGroup.add(lens);
    }

    // --- Compact Alpine Mountain Pack & Rolled Blanket ---
    const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.56, 0.26), packMat);
    packMain.position.set(0, 0.06, 0.08);
    rig.backpackMount.add(packMain);
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.64, 8), tunicMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.36, 0.08);
    rig.backpackMount.add(bedroll);

    // --- Long Walnut-Stocked Precision Battle Rifle (K31 / Stgw 57 prototype) ---
    const rifleGroup = new THREE.Group();
    rifleGroup.rotation.set(0, 0, -0.06);
    rig.weaponMount.add(rifleGroup);

    const buttstock = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 0.17), walnutWood);
    buttstock.position.set(0, 0.24, 0.02);
    rifleGroup.add(buttstock);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.04, 0.175), brass);
    buttplate.position.set(0, 0.42, 0.02);
    rifleGroup.add(buttplate);

    const foreStock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.66, 0.14), walnutWood);
    foreStock.position.set(0, -0.26, 0.0);
    rifleGroup.add(foreStock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.13), rifleSteel);
    receiver.position.set(0, -0.06, -0.05);
    rifleGroup.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.68, 8), rifleSteel);
    barrel.position.set(0, -0.76, -0.03);
    rifleGroup.add(barrel);

    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.08, 0.10), rifleSteel);
    frontSight.position.set(0, -1.02, -0.08);
    rifleGroup.add(frontSight);

    // Muzzle flash (fire frames 8 & 9)
    const muzzleFlash = new THREE.Group();
    muzzleFlash.position.set(0, -1.12, -0.03);
    muzzleFlash.visible = false;
    rifleGroup.add(muzzleFlash);

    const flashCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), flashCoreMat);
    flashCore.scale.set(0.9, 1.3, 0.9);
    flashCore.position.set(0, -0.06, 0);
    muzzleFlash.add(flashCore);

    const flashSpike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 6), flashOuterMat);
    flashSpike.rotation.x = Math.PI;
    flashSpike.position.set(0, -0.14, 0);
    muzzleFlash.add(flashSpike);

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        muzzleFlash.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
        } else if (colIdx >= 1 && colIdx <= 6) {
            applyWalkPose(rig, colIdx - 1);
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "rifle");
            rig.rightArm.shoulder.rotation.x -= 0.18;
            rig.leftArm.shoulder.rotation.x -= 0.14;
            if (colIdx === 8 || colIdx === 9) {
                muzzleFlash.visible = true;
                const pulse = colIdx === 8 ? 1.0 : 0.80;
                muzzleFlash.scale.set(pulse, pulse, pulse);
                muzzleFlash.rotation.y = colIdx === 8 ? 0.0 : 0.65;
            }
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
