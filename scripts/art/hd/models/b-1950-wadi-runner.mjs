/**
 * Faction B 1950s NALF Wadi Runner (GB-V27, sprite id `b-1950-wadi-runner`, like `rifle`).
 * Period look (ridge lookouts of story panels 3.1 and 3.3; desert dispatch runners):
 * open-front sand-coloured desert cloak (burnous) over a cotton tunic with woven
 * ochre border trim and flowing rear cape, rounded hood/scarf with crimson team
 * headband and shoulder trim (`markTeam`), brass field glasses and round pocket
 * compass suspended on a dark leather neck cord across the chest, forged steel
 * wire-cutters at the hip, and a short wooden-stock carbine. No baked muzzle flash
 * cones, no faith symbols.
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
        uniformColor: "#B8A886",
        vestColor: "#9E8D6B",
        helmetColor: "#D4BE92",
        bootsColor: "#463222",
        skinColor: "#BE8965",
        accentColor: pal.accent,
        bulkScale: 0.90,
        seed: 1471
    });

    const cloakSand = materials.createArmorMaterial("#D4BE92", { seed: 1472, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1474, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const leather = materials.createArmorMaterial("#4B3320", { seed: 1475, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const walnut = materials.createArmorMaterial("#6E4424", { seed: 1476, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const brass = materials.createMetalMaterial("#D0A94C", { seed: 1477, roughness: 0.28, metalness: 0.85 });
    const gunSteel = materials.createMetalMaterial("#3A4047", { seed: 1478, roughness: 0.46, metalness: 0.68 });
    const darkSteel = materials.createMetalMaterial("#282D32", { seed: 1479, roughness: 0.52, metalness: 0.72 });
    const lensMat = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.35 });

    // --- Desert Hooded Scarf + Crimson Team Headband ---
    rig.helmetMount.clear();
    const headHood = new THREE.Group();
    rig.helmetMount.add(headHood);

    const hoodDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.43, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.68),
        cloakSand
    );
    hoodDome.position.set(0, 0.04, 0.04);
    headHood.add(hoodDome);

    // Slight peaked desert hood lip back-top for distinctive scout silhouette
    const hoodTail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 7), cloakSand);
    hoodTail.rotation.x = Math.PI * 0.62;
    hoodTail.position.set(0, 0.08, 0.34);
    headHood.add(hoodTail);

    // Crimson headband / agal around brow (team mask)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.068, 6, 14), teamBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.16, 0.03);
    markTeam(band);
    headHood.add(band);

    // --- Open-Front Sand Cloak (Burnous) with Trailing Cape ---
    // Shoulder mantle sides leaving center chest open so tunic/compass/binoculars read clearly
    for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.90, 0.24), cloakSand);
        lapel.position.set(side * 0.38, 0.54, -0.28);
        lapel.rotation.z = side * 0.06;
        rig.torso.add(lapel);

        // Team-coloured shoulder trim stripe on top of mantle
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.62), teamBand);
        trim.position.set(side * 0.46, 1.00, 0.02);
        markTeam(trim);
        rig.torso.add(trim);
    }

    // Back cape pivot (sways gently during walk)
    const capePivot = new THREE.Group();
    capePivot.position.set(0, 0.94, 0.30);
    rig.torso.add(capePivot);

    const capeCloth = new THREE.MeshStandardMaterial({ color: "#D4BE92", roughness: 0.90, metalness: 0.0 });
    const capeTrimMat = new THREE.MeshStandardMaterial({ color: "#9B8052", roughness: 0.90, metalness: 0.0 });

    const capeUpper = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.24, 0.16), capeCloth);
    capeUpper.position.set(0, -0.56, 0.15);
    capeUpper.rotation.x = 0.19;
    capePivot.add(capeUpper);

    // Subtle tapered hem fold along bottom edge of cape (same tilt, flush)
    const capeHem = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.13, 0.18), capeTrimMat);
    capeHem.position.set(0, -1.14, 0.26);
    capeHem.rotation.x = 0.19;
    capePivot.add(capeHem);

    // Crimson shoulder yoke band across upper back cape (flush with cape tilt)
    const capeBand = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.19), teamBand);
    capeBand.position.set(0, -0.20, 0.08);
    capeBand.rotation.x = 0.19;
    markTeam(capeBand);
    capePivot.add(capeBand);

    // --- Neck Cord, Brass Field Glasses & Pocket Compass (open front chest) ---
    for (const sx of [-0.14, 0.14]) {
        const cord = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.42, 0.04), leather);
        cord.position.set(sx, 0.80, -0.40);
        cord.rotation.z = sx < 0 ? 0.22 : -0.22;
        rig.torso.add(cord);
    }

    // Brass field glasses (binoculars) resting proud on upper chest
    const binoGroup = new THREE.Group();
    binoGroup.position.set(-0.06, 0.58, -0.46);
    rig.torso.add(binoGroup);

    for (const bx of [-0.082, 0.082]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.24, 8), brass);
        tube.position.set(bx, 0, 0);
        binoGroup.add(tube);
        const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.08, 8), darkSteel);
        gripWrap.position.set(bx, 0.01, 0);
        binoGroup.add(gripWrap);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 8), lensMat);
        lens.position.set(bx, -0.12, 0);
        binoGroup.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.06), brass);
    binoGroup.add(bridge);

    // Round brass pocket compass hung slightly beside binoculars
    const compass = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.055, 10), brass);
    compass.rotation.x = Math.PI / 2;
    compass.position.set(0.20, 0.40, -0.46);
    rig.torso.add(compass);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.062, 10), lensMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0.20, 0.40, -0.465);
    rig.torso.add(dial);

    // Leather dispatch satchel belt & wire-cutters at left hip
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.66), leather);
    belt.position.set(0, 0.14, 0);
    rig.hips.add(belt);

    const cutters = new THREE.Group();
    cutters.position.set(-0.56, 0.04, -0.18);
    cutters.rotation.set(0.18, 0.15, 0.22);
    rig.hips.add(cutters);
    for (const sx of [-0.045, 0.045]) {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.030, 0.34, 6), leather);
        handle.position.set(sx, -0.12, 0);
        handle.rotation.z = sx < 0 ? 0.09 : -0.09;
        cutters.add(handle);
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.18, 0.058), gunSteel);
        jaw.position.set(sx * 0.55, 0.12, 0);
        jaw.rotation.z = sx < 0 ? -0.22 : 0.22;
        cutters.add(jaw);
    }
    const pivotBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.075, 6), brass);
    pivotBolt.rotation.x = Math.PI / 2;
    pivotBolt.position.set(0, 0.05, 0);
    cutters.add(pivotBolt);

    // Small leather dispatch case on right hip back
    const mapCase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.12), leather);
    mapCase.position.set(0.42, 0.02, 0.14);
    mapCase.rotation.y = -0.35;
    rig.hips.add(mapCase);

    // --- Short Slung Wooden Carbine (weaponMount: -Y forward, +Y stock, -Z UP) ---
    const carbine = new THREE.Group();
    carbine.position.set(0, -0.02, 0.06);
    carbine.rotation.set(0, 0, -0.05);
    rig.weaponMount.add(carbine);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.28, 0.14), walnut);
    stock.position.set(0, 0.16, 0.02);
    carbine.add(stock);
    const forend = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.36, 0.12), walnut);
    forend.position.set(0, -0.14, 0.0);
    carbine.add(forend);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.22, 0.11), gunSteel);
    receiver.position.set(0, -0.02, -0.045);
    carbine.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.033, 0.34, 8), gunSteel);
    barrel.position.set(0, -0.46, -0.03);
    carbine.add(barrel);
    // Leather carbine sling bar along side
    const sling = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.56, 0.035), leather);
    sling.position.set(0.065, -0.08, 0.06);
    carbine.add(sling);

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        capePivot.rotation.set(0, 0, 0);
        carbine.position.set(0, -0.02, 0.06);

        if (colIdx === 0) {
            resetRigPose(rig);
            rig.rightArm.shoulder.rotation.set(0.58, 0.14, -0.10);
            rig.rightArm.elbow.rotation.set(0.76, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.54, -0.28, 0.12);
            rig.leftArm.elbow.rotation.set(0.68, 0, 0);
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
            const stride = Math.abs(Math.sin(((colIdx - 1) / 6) * Math.PI * 2));
            rig.torso.rotation.x = 0.12;
            capePivot.rotation.x = 0.10 + stride * 0.16;
        } else if (colIdx >= 7 && colIdx <= 10) {
            const stepIdx = colIdx - 7;
            applyFirePose(rig, stepIdx, "rifle");
            rig.rightArm.shoulder.rotation.x -= 0.14;
            rig.leftArm.shoulder.rotation.x -= 0.10;
            capePivot.rotation.x = 0.08;
            const recoil = stepIdx === 1 ? 0.065 : stepIdx === 2 ? 0.035 : 0;
            carbine.position.y = -0.02 + recoil;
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
            capePivot.rotation.x = 0.28 * t;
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
