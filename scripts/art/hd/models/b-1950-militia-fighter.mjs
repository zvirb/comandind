/**
 * Faction B 1950s NALF Militia Fighter (GB-V03, sprite id `b-1950-militia-fighter`, like `rifle`).
 * Period look (independence fighters of the 1950s): wrapped desert headscarf
 * (keffiyeh) with a team-marked band and trailing rear drape, lean khaki
 * rolled-sleeve tunic, leather chest bandolier pouches, asymmetrical canvas
 * satchel bag, and a vintage wooden-stock carbine.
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
        seed: 1261
    });

    const scarfCloth = materials.createArmorMaterial("#CFC09E", { seed: 1262, seamCount: 1, rivetDensity: 0, wear: 0.5 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1263, seamCount: 1, rivetDensity: 0, wear: 0.4 });
    const leather = materials.createArmorMaterial("#5C3C24", { seed: 1264, seamCount: 2, rivetDensity: 0, wear: 0.5 });
    const canvasBag = materials.createArmorMaterial("#7E7250", { seed: 1265, seamCount: 2, rivetDensity: 0, wear: 0.6 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1266, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const walnut = materials.createArmorMaterial("#6E4424", { seed: 1267, seamCount: 1, rivetDensity: 0, wear: 0.3 });
    const carbineSteel = materials.createMetalMaterial("#3A3F45", { seed: 1268, roughness: 0.48, metalness: 0.62 });
    const flashCoreMat = materials.createEmissiveMaterial("#FFF4B0", 2.4);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7A18", 1.9);

    // --- Wrapped Desert Headscarf / Keffiyeh (distinct from UN helmet) ---
    rig.helmetMount.clear();
    const headScarf = new THREE.Group();
    rig.helmetMount.add(headScarf);

    const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.41, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        scarfCloth
    );
    wrap.position.set(0, 0.04, 0.02);
    headScarf.add(wrap);

    // Team-marked braided agal band around headscarf crown
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 6, 14), teamBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.16, 0.02);
    markTeam(band);
    headScarf.add(band);

    // Flowing rear headscarf drape down shoulders
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.18), scarfCloth);
    drape.position.set(0, -0.18, 0.28);
    drape.rotation.x = 0.22;
    headScarf.add(drape);

    // --- Exposed Forearms (Rolled-Sleeve Tunic) ---
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.10, 8), scarfCloth);
        cuff.position.set(0, -0.02, 0);
        arm.elbow.add(cuff);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.28, 8), skinMat);
        forearm.position.set(0, -0.18, 0);
        arm.elbow.add(forearm);
    }

    // --- Leather Chest Bandolier & Ammo Pouches ---
    const bandolier = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.88, 0.66), leather);
    bandolier.position.set(0, 0.58, 0.0);
    bandolier.rotation.z = 0.58;
    rig.torso.add(bandolier);

    for (const sx of [-0.26, 0.0, 0.26]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.14), leather);
        pouch.position.set(sx, 0.42, -0.40);
        rig.torso.add(pouch);
    }

    // --- Asymmetrical Canvas Satchel Bag (slung off-centre on hip/back) ---
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.24), canvasBag);
    satchel.position.set(-0.18, 0.02, 0.16);
    satchel.rotation.z = 0.18;
    rig.backpackMount.add(satchel);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.26), teamBand);
    flap.position.set(-0.18, 0.18, 0.16);
    flap.rotation.z = 0.18;
    markTeam(flap);
    rig.backpackMount.add(flap);

    // Rolled desert blanket tied diagonally across back
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.58, 8), scarfCloth);
    roll.rotation.z = 0.92;
    roll.position.set(0.12, 0.24, 0.12);
    rig.backpackMount.add(roll);

    // --- Vintage Wooden-Stock Carbine ---
    const rifleGroup = new THREE.Group();
    rifleGroup.rotation.set(0, 0, -0.06);
    rig.weaponMount.add(rifleGroup);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 0.16), walnut);
    stock.position.set(0, 0.20, 0.02);
    rifleGroup.add(stock);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.48, 0.14), walnut);
    handguard.position.set(0, -0.18, 0.0);
    rifleGroup.add(handguard);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.13), carbineSteel);
    receiver.position.set(0, -0.04, -0.05);
    rifleGroup.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.44, 8), carbineSteel);
    barrel.position.set(0, -0.58, -0.03);
    rifleGroup.add(barrel);

    // Muzzle flash (fire frames 8 & 9)
    const muzzleFlash = new THREE.Group();
    muzzleFlash.position.set(0, -0.84, -0.03);
    muzzleFlash.visible = false;
    rifleGroup.add(muzzleFlash);

    const flashCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), flashCoreMat);
    flashCore.scale.set(0.9, 1.3, 0.9);
    flashCore.position.set(0, -0.06, 0);
    muzzleFlash.add(flashCore);

    const flashSpike = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 6), flashOuterMat);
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
