/**
 * Faction A 1950s UNCC Rifle Grenadier (GA-V26, sprite id `a-1950-rifle-grenadier`, like `rocket`).
 * Real-world inspiration: Energa and Lee-Enfield / M1 spigot rifle-grenadiers of the 1950s.
 * - Pale UN-blue steel helmet (`#7AA8D4`, `markTeam` dome & rim — NO red cross).
 * - Olive-grey uniform with tan canvas grenade waistcoat carrying six finned olive rifle grenades
 *   across the chest (`2x3` bandolier), hip ammo pouches, and rear haversack with spare grenade tubes.
 * - Wooden-stocked battle rifle on `rig.weaponMount` (`-Y` forward/muzzle, `-Z` top) fitted with a
 *   steel cup/spigot discharger and an olive finned Energa rifle grenade (visible in idle/move/aim,
 *   launched mid-shot during `7.2 <= colIdx < 9.5`; no baked giant flash cone).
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
        vestColor: "#9B8C68",
        helmetColor: "#78A6D0",
        bootsColor: "#2C2824",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 1.0,
        seed: 2601
    });

    const greatcoatMat = materials.createArmorMaterial("#58604E", { seed: 2602, seamCount: 2, rivetDensity: 0, wear: 0.62 });
    const vestMat = materials.createArmorMaterial("#A3926B", { seed: 2603, seamCount: 1, rivetDensity: 0, wear: 0.56 });
    const packMat = materials.createArmorMaterial("#7D7254", { seed: 2604, seamCount: 2, rivetDensity: 0, wear: 0.58 });
    const grenadeOlive = materials.createArmorMaterial("#48553C", { seed: 2605, seamCount: 1, rivetDensity: 0.12, wear: 0.44 });
    const walnutWood = materials.createArmorMaterial("#6D4428", { seed: 2606, seamCount: 2, rivetDensity: 0, wear: 0.32 });
    const gunSteel = materials.createMetalMaterial("#3A4046", { seed: 2607, roughness: 0.46, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#B89852", { seed: 2608, roughness: 0.36, metalness: 0.76 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2609, seamCount: 1, rivetDensity: 0.1 });

    // --- Pale UN-Blue Steel Helmet (team-marked) ---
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

    // --- Greatcoat Skirt & Canvas Grenade Waistcoat with 6 Finned Rifle Grenades ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.36, 0.66), greatcoatMat);
    coatSkirt.position.set(0, -0.13, 0.0);
    rig.hips.add(coatSkirt);

    const chestVest = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, 0.16), vestMat);
    chestVest.position.set(0, 0.50, -0.37);
    rig.torso.add(chestVest);

    // Six finned olive rifle grenades arranged in two chest rows (3x2)
    for (const rowY of [0.36, 0.64]) {
        for (const gx of [-0.24, 0.0, 0.24]) {
            const gBody = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.040, 0.16, 7), grenadeOlive);
            gBody.position.set(gx, rowY, -0.47);
            rig.torso.add(gBody);
            const gCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.036, 7), brass);
            gCap.position.set(gx, rowY + 0.085, -0.47);
            rig.torso.add(gCap);
        }
    }

    // Hip pouches
    for (const sx of [-1, 1]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.26), vestMat);
        pouch.position.set(sx * 0.48, 0.10, 0.02);
        rig.hips.add(pouch);
    }

    // --- Rear Haversack with Vertical Cardboard/Steel Grenade Carrier Tubes ---
    const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.54, 0.26), packMat);
    packMain.position.set(0, 0.04, 0.09);
    rig.backpackMount.add(packMain);
    for (const tx of [-0.20, 0.0, 0.20]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.48, 8), grenadeOlive);
        tube.position.set(tx, 0.14, 0.24);
        rig.backpackMount.add(tube);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.05, 8), brass);
        cap.position.set(tx, 0.39, 0.24);
        rig.backpackMount.add(cap);
    }

    // --- Battle Rifle with Spigot/Cup Discharger & Finned Rifle Grenade (`-Y` forward, `-Z` top) ---
    const rifleGroup = new THREE.Group();
    rifleGroup.rotation.set(0, 0, -0.06);
    rig.weaponMount.add(rifleGroup);

    const buttstock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.18), walnutWood);
    buttstock.position.set(0, 0.24, 0.02);
    rifleGroup.add(buttstock);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.04, 0.185), brass);
    buttplate.position.set(0, 0.42, 0.02);
    rifleGroup.add(buttplate);

    const foreStock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.15), walnutWood);
    foreStock.position.set(0, -0.25, 0.0);
    rifleGroup.add(foreStock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.30, 0.14), gunSteel);
    receiver.position.set(0, -0.06, -0.05);
    rifleGroup.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.48, 8), gunSteel);
    barrel.position.set(0, -0.58, -0.03);
    rifleGroup.add(barrel);

    // Stout steel cup/spigot discharger at muzzle
    const discharger = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.052, 0.16, 10), gunSteel);
    discharger.position.set(0, -0.82, -0.03);
    rifleGroup.add(discharger);

    // Loaded olive finned Energa rifle grenade seated on the muzzle spigot
    const muzzleGrenade = new THREE.Group();
    muzzleGrenade.position.set(0, -0.98, -0.03);
    rifleGroup.add(muzzleGrenade);

    const gShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.15, 8), gunSteel);
    gShaft.position.set(0, 0.08, 0);
    muzzleGrenade.add(gShaft);
    const gFins = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.03), gunSteel);
    gFins.position.set(0, 0.11, 0);
    muzzleGrenade.add(gFins);
    const gFins2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.15), gunSteel);
    gFins2.position.set(0, 0.11, 0);
    muzzleGrenade.add(gFins2);
    const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 7), grenadeOlive);
    gHead.scale.set(1.0, 1.32, 1.0);
    gHead.position.set(0, -0.05, 0);
    muzzleGrenade.add(gHead);
    const gBand = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.036, 10), brass);
    gBand.position.set(0, -0.03, 0);
    muzzleGrenade.add(gBand);

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        muzzleGrenade.visible = colIdx < 7.2 || colIdx >= 9.5;

        if (colIdx === 0) {
            resetRigPose(rig);
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "launcher");
            rig.rightArm.shoulder.rotation.x -= 0.16;
            rig.leftArm.shoulder.rotation.x -= 0.14;
        } else if (colIdx >= 11 && colIdx <= 16) {
            const step = colIdx - 11;
            applyDiePose(rig, step);
            const t = Math.min(1, step / 5);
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
