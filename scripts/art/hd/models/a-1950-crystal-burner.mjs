/**
 * Faction A 1950s UNCC Crystal Burner (GA-V06, sprite id `a-1950-crystal-burner`, like `rifle`).
 * Period look (army flamethrowers and 1950s aluminised asbestos fire suits):
 * bulky silver-grey asbestos suit with dark insulated rubber gloves and boots,
 * boxy hooded visor helmet with recessed square dark glass faceplate,
 * pale-blue UN team-marked hood crown band, shoulder tabs and pack strap,
 * twin pressurized fuel cylinders strapped to the back with brass manifold and
 * pressure dial, and a long steel flamethrower pipe in right hand with pilot
 * tip and roaring orange-yellow flame jet in fire frames (8 & 9).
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
        uniformColor: "#B6BCC2",
        vestColor: "#9EA6AE",
        helmetColor: "#BCC2C8",
        bootsColor: "#25292E",
        skinColor: "#2A2E33",
        accentColor: pal.accent,
        bulkScale: 1.06,
        seed: 1481
    });

    const asbestosLight = materials.createMetalMaterial("#C8CFD6", { seed: 1482, roughness: 0.36, metalness: 0.56 });
    const asbestosMid = materials.createMetalMaterial("#9FA7B0", { seed: 1483, roughness: 0.42, metalness: 0.48 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 1484, seamCount: 1, rivetDensity: 0.1 });
    const rubberDark = materials.createArmorMaterial("#272B30", { seed: 1485, seamCount: 1, rivetDensity: 0, wear: 0.4 });
    const visorGlass = materials.createArmorMaterial("#1A262E", { seed: 1486, seamCount: 0, rivetDensity: 0, wear: 0.08 });
    const tankSteel = materials.createMetalMaterial("#5E6650", { seed: 1487, roughness: 0.44, metalness: 0.65 });
    const pipeSteel = materials.createMetalMaterial("#454C54", { seed: 1488, roughness: 0.46, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#C29E52", { seed: 1489, roughness: 0.34, metalness: 0.80 });
    const dangerRed = materials.createArmorMaterial("#A83A2E", { seed: 1490, seamCount: 1, rivetDensity: 0, wear: 0.4 });
    const pilotMat = materials.createEmissiveMaterial("#FFB438", 2.0);
    const flameCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.8);
    const flameOuterMat = materials.createEmissiveMaterial("#FF6A14", 2.2);

    // --- Boxy Aluminised Asbestos Hood with Square Glass Visor ---
    rig.helmetMount.clear();
    const hood = new THREE.Group();
    rig.helmetMount.add(hood);

    const hoodBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.66, 0.70), asbestosLight);
    hoodBox.position.set(0, 0.06, 0.02);
    hood.add(hoodBox);

    const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.18, 0.72), asbestosMid);
    hoodSlope.position.set(0, -0.26, 0.02);
    hood.add(hoodSlope);

    // Recessed square dark glass faceplate & brushed steel frame
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.10), pipeSteel);
    visorFrame.position.set(0, 0.08, -0.34);
    hood.add(visorFrame);
    const visorPane = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.12), visorGlass);
    visorPane.position.set(0, 0.08, -0.35);
    hood.add(visorPane);

    // Pale-blue UN team-marked crown band (added cleanly on top/outer hood)
    const crownBand = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.12, 0.74), unBlue);
    crownBand.position.set(0, 0.34, 0.02);
    markTeam(crownBand);
    hood.add(crownBand);

    // Heavy shoulder heat-shield cape & UN shoulder tabs
    for (const sx of [-1, 1]) {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.44), unBlue);
        tab.position.set(sx * 0.56, 0.86, 0.0);
        markTeam(tab);
        rig.torso.add(tab);

        // Thick insulated rubber mitts on forearms
        const arm = sx < 0 ? rig.leftArm : rig.rightArm;
        const mitt = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.26), rubberDark);
        mitt.position.set(0, -0.34, 0);
        arm.elbow.add(mitt);
    }

    // Thick asbestos chest apron bib
    const bib = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.68, 0.14), asbestosLight);
    bib.position.set(0, 0.52, -0.38);
    rig.torso.add(bib);

    // --- Twin Pressurized Fuel Cylinders on Back + Brass Manifold ---
    const pack = new THREE.Group();
    rig.backpackMount.add(pack);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, 0.14), pipeSteel);
    frame.position.set(0, 0.06, 0.06);
    pack.add(frame);

    for (const sx of [-0.22, 0.22]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.82, 12), tankSteel);
        cyl.position.set(sx, 0.06, 0.24);
        pack.add(cyl);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), tankSteel);
        cap.position.set(sx, 0.47, 0.24);
        pack.add(cap);
        const hazardRing = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.188, 0.10, 12, 1, true), dangerRed);
        hazardRing.position.set(sx, 0.28, 0.24);
        pack.add(hazardRing);
    }

    // Brass top manifold bar & round pressure dial
    const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.14), brass);
    manifold.position.set(0, 0.58, 0.24);
    pack.add(manifold);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8), brass);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 0.64, 0.34);
    pack.add(dial);

    // Team-marked retaining strap across cylinders (added after cylinders)
    const tankStrap = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.14, 0.44), unBlue);
    tankStrap.position.set(0, -0.06, 0.22);
    markTeam(tankStrap);
    pack.add(tankStrap);

    // Ribbed rubber fuel hose curving around right hip
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 8), rubberDark);
    hose.rotation.x = 1.2;
    hose.position.set(0.46, 0.22, -0.04);
    rig.torso.add(hose);

    // --- Long Steel Flamethrower Pipe / Wand in Right Hand ---
    const wand = new THREE.Group();
    wand.rotation.set(-0.56, 0, 0);
    rig.weaponMount.add(wand);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.24), rubberDark);
    grip.position.set(0, 0, -0.06);
    wand.add(grip);

    const valveBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.24), brass);
    valveBox.position.set(0, 0.02, -0.24);
    wand.add(valveBox);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.70, 8), pipeSteel);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(0, 0.02, -0.66);
    wand.add(pipe);

    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 8), brass);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.02, -0.96);
    wand.add(shroud);

    // Small glowing pilot flame tip (always visible at idle/move/fire)
    const pilot = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), pilotMat);
    pilot.position.set(0, 0.02, -1.10);
    wand.add(pilot);

    // Roaring orange-yellow flame jet (fire frames 8 & 9)
    const flameJet = new THREE.Group();
    flameJet.position.set(0, 0.02, -1.12);
    flameJet.visible = false;
    wand.add(flameJet);

    const core = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 8), flameCoreMat);
    core.rotation.x = -Math.PI / 2;
    core.position.set(0, 0, -0.21);
    flameJet.add(core);

    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 8), flameOuterMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(0, 0, -0.31);
    flameJet.add(outer);

    function applyCarryPose(offset = 0) {
        rig.leftArm.shoulder.rotation.set(0.32 + offset, 0.14, -0.22);
        rig.leftArm.elbow.rotation.set(0.36, 0, 0);
        rig.rightArm.shoulder.rotation.set(0.42 - offset * 0.4, -0.06, 0.14);
        rig.rightArm.elbow.rotation.set(0.34, 0, 0);
        wand.rotation.set(-0.56, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        flameJet.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx <= 6) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.20);
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "rifle");
            rig.rightArm.shoulder.rotation.set(0.68, 0.04, 0.08);
            rig.rightArm.elbow.rotation.set(0.22, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.56, 0.22, -0.18);
            rig.leftArm.elbow.rotation.set(0.30, 0, 0);
            wand.rotation.set(-0.78, 0, 0);
            if (colIdx === 8 || colIdx === 9) {
                flameJet.visible = true;
                const sc = colIdx === 8 ? 0.94 : 0.78;
                flameJet.scale.set(sc, sc, sc);
                flameJet.rotation.z = colIdx === 8 ? 0.0 : 0.65;
            }
        } else if (colIdx >= 11 && colIdx <= 16) {
            const step = colIdx - 11;
            const t = Math.min(1, step / 5);
            applyDiePose(rig, step);
            rig.hips.position.set(0, 1.38 - t * 0.80, 0.56 * t);
            rig.hips.rotation.set(-t * 1.24, 0.04 * t, 0.04 * t);
            rig.torso.rotation.set(-0.08 * t, 0, 0);
            rig.leftLeg.hip.rotation.set(1.26 * t, 0, 0.06 * t);
            rig.leftLeg.knee.rotation.set(-1.86 * t, 0, 0);
            rig.rightLeg.hip.rotation.set(1.14 * t, 0, -0.06 * t);
            rig.rightLeg.knee.rotation.set(-1.78 * t, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.30 + t * 0.78, 0.24 * t, 0.14 * t);
            rig.leftArm.elbow.rotation.set(0.42 + t * 0.58, 0, 0);
            rig.rightArm.shoulder.rotation.set(0.38 + t * 0.72, -0.20 * t, -0.14 * t);
            rig.rightArm.elbow.rotation.set(0.42 + t * 0.58, 0, 0);
            wand.rotation.set(-0.35, 0, 0);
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
