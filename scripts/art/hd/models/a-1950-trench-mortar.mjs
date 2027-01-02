/**
 * Faction A 1950s UNCC Trench Mortar Soldier (GA-V27, sprite id `a-1950-trench-mortar`, like `rocket`).
 * Real-world inspiration: Commonwealth 3-inch and US M29 81 mm battalion mortars in Korea (1950-1956).
 * - Pale UN-blue steel helmet (`#6FB1E4`, `markTeam` dome & rim — NO red cross).
 * - Olive-drab quilted flak waistcoat over olive-grey greatcoat (`#565E4C`), webbing belt & pouches.
 * - Rear steel 3-round mortar ammunition cylinder (`3` finned bombs capped inside a ribbed drum)
 *   plus detachable ribbed square steel baseplate strapped low in carry frames and planted on the
 *   ground (`y = 0`) when firing.
 * - Stout olive 81 mm mortar tube with reinforced muzzle ring, rounded breech cup, brass elevation
 *   sight, and bipod clamp: carried diagonally across the right shoulder in idle/walk frames
 *   (`0..6.5`), deployed on a splayed downward `+Z`/ground bipod & baseplate beside the kneeling
 *   soldier during fire frames (`7..10`, no baked muzzle flash cone).
 * Facing North (-Z), +Y up, +X East.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyWalkPose,
    applyFirePose,
    applyDiePose
} from "/lib/infantry-rig.mjs";

function makeStrutBetween(THREE, start, end, radiusTop, radiusBottom, mat, radialSegments = 6) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusTop, radiusBottom, len, radialSegments),
        mat
    );
    mesh.position.copy(start).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
}

export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#676E5A",
        vestColor: "#7A7F5E",
        helmetColor: "#6FB1E4",
        bootsColor: "#2C2824",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 1.02,
        seed: 2701
    });

    const greatcoatMat = materials.createArmorMaterial("#676E5A", { seed: 2702, seamCount: 2, rivetDensity: 0, wear: 0.56 });
    const flakVestMat = materials.createArmorMaterial("#7A7F5E", { seed: 2703, seamCount: 2, rivetDensity: 0.08, wear: 0.48 });
    const webbingMat = materials.createArmorMaterial("#C4B388", { seed: 2704, seamCount: 1, rivetDensity: 0, wear: 0.50 });
    const mortarOlive = materials.createArmorMaterial("#6C7E4C", { seed: 2705, seamCount: 2, rivetDensity: 0.14, wear: 0.40 });
    const gunSteel = materials.createMetalMaterial("#58636E", { seed: 2706, roughness: 0.44, metalness: 0.64 });
    const gunDark = materials.createMetalMaterial("#353D45", { seed: 2707, roughness: 0.52, metalness: 0.62 });
    const brass = materials.createMetalMaterial("#D4B056", { seed: 2708, roughness: 0.30, metalness: 0.78 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 2709, seamCount: 1, rivetDensity: 0.1 });
    const roundOlive = materials.createArmorMaterial("#868C52", { seed: 2710, seamCount: 1, rivetDensity: 0.08, wear: 0.38 });

    // --- Pale UN-Blue Steel Helmet (team-marked, NO red cross) ---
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

    // --- Olive Greatcoat Skirt, Collar & Quilted Flak Waistcoat ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.42, 0.70), greatcoatMat);
    coatSkirt.position.set(0, -0.15, 0.0);
    rig.hips.add(coatSkirt);

    const coatCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.46, 0.15, 10), flakVestMat);
    coatCollar.position.set(0, 0.90, 0.0);
    rig.torso.add(coatCollar);

    // Thick quilted Korean-War flak waistcoat panels (front & back)
    const flakFront = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.18), flakVestMat);
    flakFront.position.set(0, 0.54, -0.39);
    rig.torso.add(flakFront);
    const flakBack = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.68, 0.12), flakVestMat);
    flakBack.position.set(0, 0.54, 0.37);
    rig.torso.add(flakBack);
    for (const ry of [0.34, 0.54, 0.74]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.045, 0.21), webbingMat);
        rib.position.set(0, ry, -0.395);
        rig.torso.add(rib);
    }
    for (const sx of [-0.26, 0.26]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.88), webbingMat);
        strap.position.set(sx, 0.93, -0.01);
        rig.torso.add(strap);
    }

    // Hip canvas pouches
    for (const sx of [-1, 1]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 0.28), webbingMat);
        pouch.position.set(sx * 0.50, 0.10, 0.02);
        rig.hips.add(pouch);
    }

    // --- Rear Pack Frame & Steel 3-Round Mortar Ammunition Cylinder ---
    const packFrame = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.56, 0.16), webbingMat);
    packFrame.position.set(0, 0.04, 0.06);
    rig.backpackMount.add(packFrame);

    // Steel ribbed outer ammo cylinder (holds three 81 mm mortar rounds)
    const ammoCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 12), gunSteel);
    ammoCyl.position.set(-0.08, 0.06, 0.28);
    rig.backpackMount.add(ammoCyl);
    for (const by of [-0.20, 0.06, 0.32]) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.258, 0.048, 12), gunDark);
        band.position.set(-0.08, by, 0.28);
        rig.backpackMount.add(band);
    }
    // Three brass-fuzed mortar bomb caps clustered at the top of the carrier cylinder
    for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.35;
        const cx = -0.08 + Math.cos(a) * 0.095;
        const cz = 0.28 + Math.sin(a) * 0.095;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.09, 8), roundOlive);
        cap.position.set(cx, 0.42, cz);
        rig.backpackMount.add(cap);
        const fuze = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.065, 6), brass);
        fuze.position.set(cx, 0.49, cz);
        rig.backpackMount.add(fuze);
    }

    // Side brass latch strap on cylinder
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.06), brass);
    latch.position.set(-0.08, 0.34, 0.52);
    rig.backpackMount.add(latch);

    // --- Carried Steel Baseplate (strapped on lower-right of back in idle/walk) ---
    const carryBaseplate = new THREE.Group();
    carryBaseplate.position.set(0.26, -0.14, 0.26);
    carryBaseplate.rotation.set(Math.PI / 2, 0, 0.14);
    rig.backpackMount.add(carryBaseplate);

    function buildBaseplateMesh(parent) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.52), gunSteel);
        parent.add(plate);
        for (const rx of [-0.19, 0.0, 0.19]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.48), gunDark);
            rib.position.set(rx, 0.025, 0);
            parent.add(rib);
        }
        const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 10), gunDark);
        socket.position.set(0, 0.06, 0);
        parent.add(socket);
    }
    buildBaseplateMesh(carryBaseplate);

    // --- Carried Stout Olive 81 mm Mortar Tube (on right shoulder in idle/walk/death) ---
    function buildMortarTube(parent, withFoldedBipod) {
        const tubeGroup = new THREE.Group();
        parent.add(tubeGroup);

        // Rounded breech cup & base knob (local y = 0)
        const breechKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.10, 8), gunDark);
        breechKnob.position.set(0, -0.02, 0);
        tubeGroup.add(breechKnob);
        const breechCup = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), gunDark);
        breechCup.position.set(0, 0.06, 0);
        tubeGroup.add(breechCup);

        // Stout olive 81 mm barrel tube rising along local +Y
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.145, 1.38, 12), mortarOlive);
        barrel.position.set(0, 0.75, 0);
        tubeGroup.add(barrel);

        // Heavy muzzle reinforcement collar & dark hollow bore recess
        const muzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.162, 0.14, 12), gunSteel);
        muzzleCollar.position.set(0, 1.40, 0);
        tubeGroup.add(muzzleCollar);
        const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.06, 10), gunDark);
        bore.position.set(0, 1.46, 0);
        tubeGroup.add(bore);

        // Bipod clamp collar & brass elevation sight block
        const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.15, 12), gunSteel);
        clamp.position.set(0, 0.90, 0);
        tubeGroup.add(clamp);

        const sightArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.10), gunDark);
        sightArm.position.set(-0.20, 0.94, 0.02);
        tubeGroup.add(sightArm);
        const sightDial = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.10, 10), brass);
        sightDial.rotation.z = Math.PI / 2;
        sightDial.position.set(-0.27, 1.00, 0.02);
        tubeGroup.add(sightDial);

        if (withFoldedBipod) {
            // Folded steel bipod legs strapped snugly beneath the tube
            for (const lx of [-0.085, 0.085]) {
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.030, 0.86, 6), gunDark);
                leg.position.set(lx, 0.46, -0.17);
                tubeGroup.add(leg);
            }
            const footBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.09), gunSteel);
            footBar.position.set(0, 0.04, -0.18);
            tubeGroup.add(footBar);
        }

        return tubeGroup;
    }

    const carryMortarPivot = new THREE.Group();
    carryMortarPivot.position.set(0.54, 0.34, 0.04);
    carryMortarPivot.rotation.set(-0.48, 0.14, -0.22);
    rig.torso.add(carryMortarPivot);
    buildMortarTube(carryMortarPivot, true);

    // --- Deployed Ground Mortar Assembly (planted on y = 0 in fire frames 7..10) ---
    const deployedGroup = new THREE.Group();
    deployedGroup.visible = false;
    rig.root.add(deployedGroup);

    const baseX = 0.26;
    const baseZ = -0.44;
    const basePlate = new THREE.Group();
    basePlate.position.set(baseX, 0.03, baseZ);
    deployedGroup.add(basePlate);
    buildBaseplateMesh(basePlate);

    const deployTubePivot = new THREE.Group();
    deployTubePivot.position.set(baseX, 0.08, baseZ);
    // High-angle battalion mortar elevation (~62 deg above horizontal toward -Z)
    deployTubePivot.rotation.set(-0.48, 0, 0);
    deployedGroup.add(deployTubePivot);
    const deployedTube = buildMortarTube(deployTubePivot, false);

    // Mortar bomb loaded above muzzle on loading frame (stepIdx === 0)
    const loadedBomb = new THREE.Group();
    loadedBomb.position.set(0, 1.62, 0);
    deployTubePivot.add(loadedBomb);
    const bombBody = new THREE.Mesh(new THREE.SphereGeometry(0.094, 10, 7), roundOlive);
    bombBody.scale.set(1.0, 1.38, 1.0);
    loadedBomb.add(bombBody);
    const bombFuze = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.08, 6), brass);
    bombFuze.position.set(0, 0.14, 0);
    loadedBomb.add(bombFuze);
    const bombFins = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.03), gunSteel);
    bombFins.position.set(0, -0.13, 0);
    loadedBomb.add(bombFins);
    const bombFins2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.17), gunSteel);
    bombFins2.position.set(0, -0.13, 0);
    loadedBomb.add(bombFins2);

    // Exact splayed bipod legs connecting clamp collar to foot pads on y = 0
    const sinE = Math.sin(0.48);
    const cosE = Math.cos(0.48);
    const clampY = 0.08 + 0.90 * cosE;
    const clampZ = baseZ - 0.90 * sinE;
    const footZ = clampZ - 0.16;

    const bipodLStart = new THREE.Vector3(baseX - 0.11, clampY, clampZ);
    const bipodLEnd = new THREE.Vector3(baseX - 0.46, 0.03, footZ);
    const bipodRStart = new THREE.Vector3(baseX + 0.11, clampY, clampZ);
    const bipodREnd = new THREE.Vector3(baseX + 0.46, 0.03, footZ);
    deployedGroup.add(makeStrutBetween(THREE, bipodLStart, bipodLEnd, 0.038, 0.032, gunDark));
    deployedGroup.add(makeStrutBetween(THREE, bipodRStart, bipodREnd, 0.038, 0.032, gunDark));

    // Elevating & traversing brass screw collar + crossbar between bipod legs
    const crossStart = bipodLStart.clone().lerp(bipodLEnd, 0.34);
    const crossEnd = bipodRStart.clone().lerp(bipodREnd, 0.34);
    deployedGroup.add(makeStrutBetween(THREE, crossStart, crossEnd, 0.028, 0.028, brass));
    const screwPost = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.26, 8), gunSteel);
    screwPost.position.set(baseX, clampY - 0.15, clampZ - 0.04);
    deployedGroup.add(screwPost);

    // Ground foot pads under bipod legs
    for (const fx of [baseX - 0.46, baseX + 0.46]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.17), gunSteel);
        pad.position.set(fx, 0.025, footZ);
        deployedGroup.add(pad);
    }

    function poseCarryHands(walkStride = 0) {
        rig.rightArm.shoulder.rotation.set(0.68 + walkStride * 0.08, 0.08, -0.06);
        rig.rightArm.elbow.rotation.set(1.22, 0, 0);
        rig.leftArm.shoulder.rotation.set(0.86 - walkStride * 0.10, -0.58, 0.12);
        rig.leftArm.elbow.rotation.set(0.92, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        const firing = colIdx >= 7 && colIdx <= 10;

        carryMortarPivot.visible = !firing;
        carryBaseplate.visible = !firing;
        deployedGroup.visible = firing;
        carryMortarPivot.position.set(0.54, 0.34, 0.04);
        carryMortarPivot.rotation.set(-0.48, 0.14, -0.22);
        deployedTube.position.set(0, 0, 0);
        loadedBomb.visible = false;

        if (colIdx === 0) {
            resetRigPose(rig);
            poseCarryHands(0);
        } else if (colIdx >= 1 && colIdx < 7) {
            const stepIdx = colIdx - 1;
            applyWalkPose(rig, stepIdx);
            const stride = Math.sin((stepIdx / 6) * Math.PI * 2);
            poseCarryHands(stride);
            carryMortarPivot.rotation.x = -0.48 + stride * 0.05;
        } else if (firing) {
            const stepIdx = colIdx - 7;
            applyFirePose(rig, stepIdx, "launcher");
            rig.hips.position.set(-0.08, 1.06, 0.28);
            rig.torso.rotation.x = 0.24;
            if (stepIdx < 0.7) {
                // Loading a mortar round into the muzzle
                loadedBomb.visible = true;
                rig.rightArm.shoulder.rotation.set(1.62, 0.12, -0.06);
                rig.rightArm.elbow.rotation.set(0.45, 0, 0);
                rig.leftArm.shoulder.rotation.set(1.18, -0.42, 0.10);
                rig.leftArm.elbow.rotation.set(0.75, 0, 0);
            } else {
                // Recoil down along the tube axis (no baked muzzle flash cone)
                const recoil = stepIdx < 1.8 ? 0.09 : stepIdx < 2.8 ? 0.04 : 0;
                deployedTube.position.y = -recoil;
                rig.rightArm.shoulder.rotation.set(1.05, 0.10, -0.06);
                rig.rightArm.elbow.rotation.set(0.95, 0, 0);
                rig.leftArm.shoulder.rotation.set(1.12, -0.38, 0.08);
                rig.leftArm.elbow.rotation.set(0.85, 0, 0);
            }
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
            carryMortarPivot.position.set(0.54 - 0.10 * t, 0.34 - 0.28 * t, 0.04 + 0.08 * t);
            carryMortarPivot.rotation.set(-0.48 - 0.18 * t, 0.14, -0.22 + 0.14 * t);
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
