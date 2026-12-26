/**
 * Faction A 1950s UNCC Containment Rifleman (GA-V03, sprite id `a-1950-containment-rifleman`, like `rifle`).
 * Period look (UN troops in Korea and Suez, 1950-1956): rounded pale-blue steel
 * helmet (team-marked), padded olive-grey greatcoat with thick collar and coat
 * tails, chest gas-mask respirator canister in drab canvas pouch, rear canvas
 * haversack with bedroll, and a long wooden-stock battle rifle.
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
        helmetColor: "#78A6D0",
        bootsColor: "#2C2824",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 1.0,
        seed: 1231
    });

    const greatcoatMat = materials.createArmorMaterial("#58604E", { seed: 1232, seamCount: 2, rivetDensity: 0, wear: 0.7 });
    const webbingMat = materials.createArmorMaterial("#9B8C68", { seed: 1233, seamCount: 1, rivetDensity: 0, wear: 0.6 });
    const packMat = materials.createArmorMaterial("#877858", { seed: 1234, seamCount: 2, rivetDensity: 0, wear: 0.6 });
    const maskRubber = materials.createArmorMaterial("#35393C", { seed: 1235, seamCount: 1, rivetDensity: 0, wear: 0.4 });
    const walnutWood = materials.createArmorMaterial("#6D4428", { seed: 1236, seamCount: 2, rivetDensity: 0, wear: 0.3 });
    const rifleSteel = materials.createMetalMaterial("#3A4046", { seed: 1237, roughness: 0.46, metalness: 0.65 });
    const brass = materials.createMetalMaterial("#B89852", { seed: 1238, roughness: 0.36, metalness: 0.75 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1239, seamCount: 1, rivetDensity: 0.1 });
    const flashCoreMat = materials.createEmissiveMaterial("#FFF4B0", 2.4);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7A18", 1.9);

    // --- Rounded Pale-Blue UN Steel Helmet (team-marked) ---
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

    // --- Padded Greatcoat Skirt & Webbing Cross-Straps ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 0.68), greatcoatMat);
    coatSkirt.position.set(0, -0.14, 0.0);
    rig.hips.add(coatSkirt);

    const coatCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.16, 10), greatcoatMat);
    coatCollar.position.set(0, 0.90, 0.0);
    rig.torso.add(coatCollar);

    for (const sx of [-0.22, 0.22]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.08), webbingMat);
        strap.position.set(sx, 0.56, -0.36);
        rig.torso.add(strap);
    }

    // --- Gas-Mask Respirator Canister Pouch on Front Chest ---
    const maskBag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.18), webbingMat);
    maskBag.position.set(0.0, 0.54, -0.44);
    rig.torso.add(maskBag);
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.14, 10), maskRubber);
    canister.rotation.x = Math.PI / 2;
    canister.position.set(0.0, 0.54, -0.54);
    rig.torso.add(canister);

    // Hip ammo pouches
    for (const sx of [-1, 1]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.26), webbingMat);
        pouch.position.set(sx * 0.48, 0.10, 0.02);
        rig.hips.add(pouch);
    }

    // --- Rear Canvas Haversack & Rolled Blanket Bedroll ---
    const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.56, 0.28), packMat);
    packMain.position.set(0, 0.06, 0.08);
    rig.backpackMount.add(packMain);
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.68, 8), greatcoatMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.38, 0.08);
    rig.backpackMount.add(bedroll);

    // --- Long Wooden-Stock 1950s Battle Rifle (M1 / Lee-Enfield style) ---
    const rifleGroup = new THREE.Group();
    rifleGroup.rotation.set(0, 0, -0.06);
    rig.weaponMount.add(rifleGroup);

    // Warm walnut full stock
    const buttstock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.18), walnutWood);
    buttstock.position.set(0, 0.24, 0.02);
    rifleGroup.add(buttstock);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.04, 0.185), brass);
    buttplate.position.set(0, 0.42, 0.02);
    rifleGroup.add(buttplate);

    const foreStock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.64, 0.15), walnutWood);
    foreStock.position.set(0, -0.26, 0.0);
    rifleGroup.add(foreStock);

    // Steel bolt action receiver & slim long barrel
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.32, 0.14), rifleSteel);
    receiver.position.set(0, -0.06, -0.05);
    rifleGroup.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.62, 8), rifleSteel);
    barrel.position.set(0, -0.72, -0.03);
    rifleGroup.add(barrel);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.10), rifleSteel);
    frontSight.position.set(0, -0.96, -0.08);
    rifleGroup.add(frontSight);

    // Muzzle flash (fire frames 8 & 9)
    const muzzleFlash = new THREE.Group();
    muzzleFlash.position.set(0, -1.06, -0.03);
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
