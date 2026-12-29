/**
 * Faction B 1950s NALF Wadi Sharpshooter (GB-V29, sprite id `b-1950-wadi-sharpshooter`, like `rifle`).
 * Real-world inspiration: Surplus Lee-Enfield No. 4 (T) and Mauser hunting rifles in 1950s desert campaigns.
 * - Sun-bleached hooded desert cloak (`#DDD0B0`) with smooth single-mesh back drape (NO stepped plates,
 *   following `b-1950-wadi-runner.mjs`) and ochre/olive burlap camouflage strips across hood & shoulders.
 * - Crimson brow-cord, shoulder trim, and rear yoke band (`markTeam` — NO faith symbol).
 * - Dark leather cartridge belt with brass-clasped .303 ammo pouches and compact rolled waist bedroll.
 * - Long wooden-stocked bolt-action sniper rifle on `weaponMount` (`-Y` forward, `-Z` top) with burlap
 *   barrel wrap, bolt handle knob, and brass hunting scope on `-Z` (zero baked muzzle flash cone).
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
        uniformColor: "#B7A680",
        vestColor: "#9A8966",
        helmetColor: "#DDD0B0",
        bootsColor: "#423020",
        skinColor: "#BE8965",
        accentColor: pal.accent,
        bulkScale: 0.92,
        seed: 2901
    });

    const cloakBleached = materials.createArmorMaterial("#DDD0B0", { seed: 2902, seamCount: 1, rivetDensity: 0, wear: 0.42 });
    const burlapOchre = materials.createArmorMaterial("#B69C64", { seed: 2903, seamCount: 1, rivetDensity: 0, wear: 0.56 });
    const burlapOlive = materials.createArmorMaterial("#7B7552", { seed: 2904, seamCount: 1, rivetDensity: 0, wear: 0.58 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 2905, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const leather = materials.createArmorMaterial("#4E3422", { seed: 2906, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const walnut = materials.createArmorMaterial("#7A4E2A", { seed: 2907, seamCount: 2, rivetDensity: 0, wear: 0.34 });
    const gunSteel = materials.createMetalMaterial("#4E5660", { seed: 2908, roughness: 0.44, metalness: 0.70 });
    const darkSteel = materials.createMetalMaterial("#30363C", { seed: 2909, roughness: 0.50, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#D4AE52", { seed: 2910, roughness: 0.28, metalness: 0.84 });
    const lensMat = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.38 });

    // --- Sun-Bleached Desert Hood with Burlap Camo Strips & Crimson Brow-Cord (NO faith symbol) ---
    rig.helmetMount.clear();
    const headHood = new THREE.Group();
    rig.helmetMount.add(headHood);

    const hoodDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.43, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.68),
        cloakBleached
    );
    hoodDome.position.set(0, 0.04, 0.04);
    headHood.add(hoodDome);

    const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.44, 7), cloakBleached);
    hoodPeak.rotation.x = Math.PI * 0.60;
    hoodPeak.position.set(0, 0.09, 0.35);
    headHood.add(hoodPeak);

    // Subtle woven ochre & olive burlap scrim strips across the hood crown
    const scrim1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.16), burlapOchre);
    scrim1.position.set(0.0, 0.38, -0.02);
    scrim1.rotation.set(0.18, 0.35, -0.10);
    headHood.add(scrim1);
    const scrim2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.15), burlapOlive);
    scrim2.position.set(0.04, 0.32, 0.18);
    scrim2.rotation.set(-0.22, -0.45, 0.14);
    headHood.add(scrim2);

    // Crimson brow-cord / agal around hood (team mask)
    const browCord = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.062, 6, 14), teamBand);
    browCord.rotation.x = Math.PI / 2;
    browCord.position.set(0, 0.16, 0.03);
    markTeam(browCord);
    headHood.add(browCord);

    // --- Open-Front Cloak Mantle, Smooth Single-Mesh Back Cape & Burlap Shoulder Strips ---
    for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.88, 0.24), cloakBleached);
        lapel.position.set(side * 0.38, 0.54, -0.28);
        lapel.rotation.z = side * 0.05;
        rig.torso.add(lapel);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.58), teamBand);
        trim.position.set(side * 0.45, 1.00, 0.02);
        markTeam(trim);
        rig.torso.add(trim);

        // Burlap shoulder camouflage strip hanging diagonally
        const strip = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.42, 0.26),
            side < 0 ? burlapOlive : burlapOchre
        );
        strip.position.set(side * 0.42, 0.78, -0.14);
        strip.rotation.z = side * 0.18;
        rig.torso.add(strip);
    }

    // Smooth single-mesh back drape (NO stepped venetian-blind plates)
    const capePivot = new THREE.Group();
    capePivot.position.set(0, 0.94, 0.30);
    rig.torso.add(capePivot);

    const capeCloth = new THREE.MeshStandardMaterial({ color: "#DDD0B0", roughness: 0.90, metalness: 0.0 });
    const capeHemMat = new THREE.MeshStandardMaterial({ color: "#A88E5E", roughness: 0.90, metalness: 0.0 });

    const capeBody = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.24, 0.16), capeCloth);
    capeBody.position.set(0, -0.56, 0.15);
    capeBody.rotation.x = 0.19;
    capePivot.add(capeBody);

    const capeHem = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.13, 0.18), capeHemMat);
    capeHem.position.set(0, -1.14, 0.26);
    capeHem.rotation.x = 0.19;
    capePivot.add(capeHem);

    const capeYoke = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.19), teamBand);
    capeYoke.position.set(0, -0.20, 0.08);
    capeYoke.rotation.x = 0.19;
    markTeam(capeYoke);
    capePivot.add(capeYoke);

    // Flush woven olive burlap camouflage band across mid-back cape (matches capeBody tilt)
    const capeBurlap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.15, 0.182), burlapOlive);
    capeBurlap.position.set(0, -0.58, 0.154);
    capeBurlap.rotation.set(0.19, 0, 0);
    capePivot.add(capeBurlap);

    // --- Leather Cartridge Belt, Brass-Clasped .303 Pouches & Small Rolled Poncho ---
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.13, 0.68), leather);
    belt.position.set(0, 0.08, 0.0);
    rig.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.05), brass);
    buckle.position.set(0, 0.08, -0.35);
    rig.hips.add(buckle);

    for (const px of [-0.46, -0.26, 0.26, 0.46]) {
        const isSide = Math.abs(px) > 0.35;
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.21, 0.20), leather);
        pouch.position.set(px, 0.09, isSide ? -0.04 : -0.33);
        rig.hips.add(pouch);
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.04), brass);
        clasp.position.set(px, 0.13, isSide ? -0.15 : -0.44);
        rig.hips.add(clasp);
    }

    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 8), burlapOchre);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.06, 0.34);
    rig.hips.add(bedroll);

    // --- Long Bolt-Action Sniper Rifle w/ Burlap Wrap & Brass Scope (`-Y` forward, `-Z` top) ---
    const rifle = new THREE.Group();
    rifle.rotation.set(0, 0, -0.04);
    rig.weaponMount.add(rifle);

    // Walnut buttstock, cheek pad & brass buttplate
    const buttstock = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.38, 0.17), walnut);
    buttstock.position.set(0, 0.24, 0.03);
    rifle.add(buttstock);
    const cheekPad = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.19, 0.08), leather);
    cheekPad.position.set(0, 0.20, -0.05);
    rifle.add(cheekPad);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.036, 0.175), brass);
    buttplate.position.set(0, 0.43, 0.03);
    rifle.add(buttplate);

    // Full-length Lee-Enfield wooden fore-end
    const foreStock = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.72, 0.125), walnut);
    foreStock.position.set(0, -0.28, 0.0);
    rifle.add(foreStock);

    // Receiver, underside short box magazine & right-side bolt handle
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.12), gunSteel);
    receiver.position.set(0, -0.06, -0.045);
    rifle.add(receiver);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.14), darkSteel);
    mag.position.set(0, -0.10, 0.09);
    rifle.add(mag);
    const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), brass);
    boltKnob.position.set(0.11, 0.02, -0.04);
    rifle.add(boltKnob);

    // Long slender barrel with burlap camouflage wraps
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.038, 0.90, 8), darkSteel);
    barrel.position.set(0, -0.72, -0.03);
    rifle.add(barrel);

    for (const [wy, mat] of [[-0.44, burlapOchre], [-0.62, burlapOlive], [-0.82, burlapOchre]]) {
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.11, 8), mat);
        wrap.position.set(0, wy, -0.025);
        rifle.add(wrap);
    }

    // Signature Brass Hunting Scope mounted cleanly on `-Z` (top)
    for (const ry of [-0.02, -0.20]) {
        const ring = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.10), darkSteel);
        ring.position.set(0, ry, -0.13);
        rifle.add(ring);
    }
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.44, 10), brass);
    scopeTube.position.set(0, -0.12, -0.185);
    rifle.add(scopeTube);
    const scopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.044, 0.11, 10), brass);
    scopeBell.position.set(0, -0.36, -0.185);
    rifle.add(scopeBell);
    const scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.022, 10), lensMat);
    scopeLens.position.set(0, -0.415, -0.185);
    rifle.add(scopeLens);
    const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.07, 10), darkSteel);
    eyepiece.position.set(0, 0.11, -0.185);
    rifle.add(eyepiece);

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        capePivot.rotation.set(0, 0, 0);

        if (colIdx === 0) {
            resetRigPose(rig);
            rig.rightArm.shoulder.rotation.set(0.66, 0.22, -0.10);
            rig.rightArm.elbow.rotation.set(0.62, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.76, -0.44, 0.10);
            rig.leftArm.elbow.rotation.set(0.68, 0, 0);
        } else if (colIdx >= 1 && colIdx < 7) {
            const stepIdx = colIdx - 1;
            applyWalkPose(rig, stepIdx);
            const stride = Math.sin((stepIdx / 6) * Math.PI * 2);
            capePivot.rotation.x = 0.08 + Math.abs(stride) * 0.08;
            capePivot.rotation.z = stride * 0.05;
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "rifle");
            // Slight marksman crouch to shoulder the scoped rifle steady
            rig.hips.position.y -= 0.08;
            rig.headGroup.rotation.x -= 0.08;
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
            capePivot.rotation.x = 0.25 * t;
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
