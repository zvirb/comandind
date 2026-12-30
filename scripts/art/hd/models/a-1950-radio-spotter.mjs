/**
 * Faction A 1950s UNCC Radio Spotter (GA-V28, sprite id `a-1950-radio-spotter`, like `rifle`).
 * Real-world inspiration: Forward artillery observer of story panel 5.2; AN/PRC-10 backpack valve
 * wireless sets (1951) and US M1 carbine.
 * - Pale UN-blue steel helmet (`#6FB1E4`, `markTeam` dome & rim — NO red cross) wrapped in dark
 *   camouflage mesh net bands and scrim tufts.
 * - Wool olive-grey greatcoat (`#676E5A`), khaki webbing harness, brown leather map case at left hip.
 * - Boxy olive AN/PRC-10 backpack valve wireless with steel corner brackets, brass tuning dials,
 *   analogue glass meter window, coiled handset cord, and slim whip aerial with spring base.
 * - Brass field glasses (`rig.leftHandMount`, raised on fire/spot frames `7..10`) and compact slung
 *   wooden M1 carbine on `rig.weaponMount` (`-Y` forward, `-Z` top; no baked muzzle flash cone).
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
        uniformColor: "#676E5A",
        vestColor: "#75775A",
        helmetColor: "#6FB1E4",
        bootsColor: "#2C2824",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 1.0,
        seed: 2801
    });

    const greatcoatMat = materials.createArmorMaterial("#676E5A", { seed: 2802, seamCount: 2, rivetDensity: 0, wear: 0.56 });
    const webbingMat = materials.createArmorMaterial("#C4B388", { seed: 2803, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const radioOlive = materials.createArmorMaterial("#6B7A4F", { seed: 2804, seamCount: 2, rivetDensity: 0.22, wear: 0.44 });
    const meshDark = materials.createArmorMaterial("#3B4236", { seed: 2805, seamCount: 1, rivetDensity: 0, wear: 0.62 });
    const leatherMat = materials.createArmorMaterial("#704B2E", { seed: 2806, seamCount: 1, rivetDensity: 0, wear: 0.48 });
    const walnutWood = materials.createArmorMaterial("#7C5030", { seed: 2807, seamCount: 2, rivetDensity: 0, wear: 0.34 });
    const gunSteel = materials.createMetalMaterial("#4E5862", { seed: 2808, roughness: 0.46, metalness: 0.66 });
    const gunDark = materials.createMetalMaterial("#2E343A", { seed: 2809, roughness: 0.54, metalness: 0.66 });
    const brass = materials.createMetalMaterial("#D4B056", { seed: 2810, roughness: 0.30, metalness: 0.78 });
    const lensGlass = materials.createMetalMaterial("#6B93AB", { seed: 2811, roughness: 0.18, metalness: 0.55 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 2812, seamCount: 1, rivetDensity: 0.1 });

    // --- Pale UN-Blue Steel Helmet with Camouflage Mesh Net (team-marked, NO red cross) ---
    rig.helmetMount.clear();
    const helmetGroup = new THREE.Group();
    rig.helmetMount.add(helmetGroup);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.425, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        unBlue
    );
    dome.position.set(0, 0.04, 0.0);
    markTeam(dome);
    helmetGroup.add(dome);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.455, 0.475, 0.08, 12), unBlue);
    rim.position.set(0, -0.02, 0.0);
    markTeam(rim);
    helmetGroup.add(rim);

    // Subtle dark camouflage mesh net band & crisscrossed arcs over the blue dome
    const netBand = new THREE.Mesh(new THREE.TorusGeometry(0.435, 0.022, 6, 16), meshDark);
    netBand.rotation.x = Math.PI / 2;
    netBand.position.set(0, 0.08, 0.0);
    helmetGroup.add(netBand);
    for (const rotY of [0.0, Math.PI / 3, (Math.PI * 2) / 3]) {
        const netArc = new THREE.Mesh(
            new THREE.TorusGeometry(0.435, 0.015, 5, 14, Math.PI),
            meshDark
        );
        netArc.rotation.y = rotY;
        netArc.position.set(0, 0.04, 0.0);
        helmetGroup.add(netArc);
    }
    // Small olive/burlap scrim tufts knotted into the net
    for (const [sx, sy, sz] of [[-0.28, 0.25, -0.22], [0.24, 0.30, 0.20], [0.08, 0.41, -0.14]]) {
        const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.09), webbingMat);
        tuft.position.set(sx, sy, sz);
        tuft.rotation.set(0.3, sx * 2, 0.2);
        helmetGroup.add(tuft);
    }

    // --- Greatcoat Skirt, Webbing Straps & Leather Map Case ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 0.68), greatcoatMat);
    coatSkirt.position.set(0, -0.14, 0.0);
    rig.hips.add(coatSkirt);

    for (const sx of [-0.24, 0.24]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.78, 0.08), webbingMat);
        strap.position.set(sx, 0.56, -0.39);
        rig.torso.add(strap);
    }

    // Leather map case hanging on left hip + small ammo pouch on right hip
    const mapCase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.36), leatherMat);
    mapCase.position.set(-0.52, 0.06, 0.02);
    rig.hips.add(mapCase);
    const mapFlap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.38), leatherMat);
    mapFlap.position.set(-0.53, 0.20, 0.02);
    rig.hips.add(mapFlap);
    const mapBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.07), brass);
    mapBuckle.position.set(-0.62, 0.12, 0.02);
    rig.hips.add(mapBuckle);

    const rightPouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.26), webbingMat);
    rightPouch.position.set(0.49, 0.10, 0.02);
    rig.hips.add(rightPouch);

    // --- Boxy Olive AN/PRC-10 Backpack Valve Wireless ---
    const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.74, 0.36), radioOlive);
    radioBox.position.set(0, 0.06, 0.22);
    rig.backpackMount.add(radioBox);

    // Steel top/bottom bumper bands on the wireless case
    for (const by of [-0.28, 0.40]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.06, 0.40), gunSteel);
        frame.position.set(0, by, 0.22);
        rig.backpackMount.add(frame);
    }
    // Side battery compartment seam & rear louver ribs
    for (const ry of [-0.14, 0.02, 0.18]) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.04, 0.04), gunDark);
        louver.position.set(0, ry, 0.41);
        rig.backpackMount.add(louver);
    }
    // Analogue glass dial window + two brass tuning knobs on top plate
    const dialWindow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.12), lensGlass);
    dialWindow.position.set(0.14, 0.44, 0.20);
    rig.backpackMount.add(dialWindow);
    for (const kx of [-0.04, 0.18]) {
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.08, 8), brass);
        knob.position.set(kx, 0.46, 0.32);
        rig.backpackMount.add(knob);
    }
    // Handset cord curving over left shoulder to radio top
    const cordShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.44), gunDark);
    cordShoulder.position.set(-0.28, 0.44, -0.02);
    rig.backpackMount.add(cordShoulder);
    const handsetHook = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.10), gunDark);
    handsetHook.position.set(-0.34, 0.62, -0.36);
    handsetHook.rotation.z = 0.22;
    rig.torso.add(handsetHook);

    // Tall slim whip aerial with spring mount & brass tip bead (kept compact for 0 clipped cells)
    const aerialPivot = new THREE.Group();
    aerialPivot.position.set(-0.22, 0.43, 0.30);
    aerialPivot.rotation.set(0.10, 0, 0.08);
    rig.backpackMount.add(aerialPivot);

    const springBase = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.16, 8), gunSteel);
    springBase.position.set(0, 0.08, 0);
    aerialPivot.add(springBase);
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 1.38, 6), gunDark);
    whip.position.set(0, 0.85, 0);
    aerialPivot.add(whip);
    const whipTip = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), brass);
    whipTip.position.set(0, 1.54, 0);
    aerialPivot.add(whipTip);

    // --- Brass Field Glasses (binoculars held in left hand, pointing forward) ---
    const binoGroup = new THREE.Group();
    // On leftHandMount: -Y is forward, -Z is top
    binoGroup.position.set(0.0, -0.10, -0.02);
    rig.leftHandMount.add(binoGroup);

    for (const bx of [-0.075, 0.075]) {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 8), gunDark);
        body.position.set(bx, -0.04, 0);
        binoGroup.add(body);
        const rimFront = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.060, 0.045, 8), brass);
        rimFront.position.set(bx, -0.15, 0);
        binoGroup.add(rimFront);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.02, 8), lensGlass);
        lens.position.set(bx, -0.175, 0);
        binoGroup.add(lens);
        const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.046, 0.05, 8), brass);
        eyepiece.position.set(bx, 0.09, 0);
        binoGroup.add(eyepiece);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.05), brass);
    bridge.position.set(0, -0.01, 0);
    binoGroup.add(bridge);

    // --- Compact Wooden M1 Carbine (`weaponMount`: -Y forward, -Z top, +Z down) ---
    const carbineGroup = new THREE.Group();
    carbineGroup.rotation.set(0, 0, -0.08);
    rig.weaponMount.add(carbineGroup);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.30, 0.15), walnutWood);
    stock.position.set(0, 0.18, 0.02);
    carbineGroup.add(stock);
    const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.032, 0.155), brass);
    buttplate.position.set(0, 0.33, 0.02);
    carbineGroup.add(buttplate);

    const foreEnd = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.46, 0.12), walnutWood);
    foreEnd.position.set(0, -0.19, 0.0);
    carbineGroup.add(foreEnd);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.11), gunSteel);
    receiver.position.set(0, -0.04, -0.045);
    carbineGroup.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.36, 8), gunDark);
    barrel.position.set(0, -0.46, -0.025);
    carbineGroup.add(barrel);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, 0.16), gunDark);
    mag.position.set(0, -0.12, 0.11);
    carbineGroup.add(mag);

    function poseSpotterCarry(walkStride = 0) {
        // Right arm carries carbine low across hip/waist; left holds field glasses ready
        rig.rightArm.shoulder.rotation.set(0.55 + walkStride * 0.08, 0.18, -0.08);
        rig.rightArm.elbow.rotation.set(0.68, 0, 0);
        rig.leftArm.shoulder.rotation.set(0.88 - walkStride * 0.08, -0.30, 0.10);
        rig.leftArm.elbow.rotation.set(0.82, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        aerialPivot.rotation.set(0.10, 0, 0.08);

        if (colIdx === 0) {
            resetRigPose(rig);
            poseSpotterCarry(0);
        } else if (colIdx >= 1 && colIdx < 7) {
            const stepIdx = colIdx - 1;
            applyWalkPose(rig, stepIdx);
            const stride = Math.sin((stepIdx / 6) * Math.PI * 2);
            poseSpotterCarry(stride);
            aerialPivot.rotation.x = 0.10 + stride * 0.09;
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "rifle");
            // Raise left arm to bring brass field glasses up near eyes while carbine levels slightly
            rig.leftArm.shoulder.rotation.set(1.56, -0.34, 0.08);
            rig.leftArm.elbow.rotation.set(1.18, 0, 0);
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
            // Bend aerial slightly flat along back so death stays well inside 96x96
            aerialPivot.rotation.set(0.10 + 0.45 * t, 0, 0.08 + 0.25 * t);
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
