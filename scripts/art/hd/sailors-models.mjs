/**
 * GV63 — Procedural 3D HD PBR sailors, swimming soldiers, 1950s inflatable
 * rubber dinghy (0-4 crew) and cork life ring, reusing `/hd/infantry-rig.mjs`.
 *
 * Strictly 1947-1956 realistic style, zero blood, zero real brands.
 */
import { createInfantryRig, resetRigPose, applyWalkPose } from "/hd/infantry-rig.mjs";

function stdMat(THREE, color, roughness = 0.84, metalness = 0.08, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function addHeadgear(THREE, mount, spec) {
    mount.clear();
    if (spec.hat === "dixie-cap") {
        // 1950s US/UN style white upturned sailor cap
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.16, 12), stdMat(THREE, "#F2EFE8", 0.82));
        rim.position.set(0, 0.10, 0);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.14, 12), stdMat(THREE, "#E6E2D8", 0.84));
        top.position.set(0, 0.22, 0);
        mount.add(rim, top);
    } else if (spec.hat === "watch-cap") {
        // Wool knit dock/partisan watch cap
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), stdMat(THREE, spec.helmetColor, 0.94));
        dome.position.set(0, 0.02, 0);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 12), stdMat(THREE, "#22262C", 0.94));
        cuff.rotation.x = Math.PI / 2;
        cuff.position.set(0, 0.04, 0);
        mount.add(dome, cuff);
    } else if (spec.hat === "peaked-cap") {
        // White-top naval officer/marine peaked cap with teal band
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.34, 0.18, 12), stdMat(THREE, "#ECEEE8", 0.8));
        crown.position.set(0, 0.14, 0);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.07, 12), stdMat(THREE, spec.accentColor, 0.78));
        band.position.set(0, 0.06, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.26), stdMat(THREE, "#1C2024", 0.65));
        visor.position.set(0, 0.02, -0.32);
        visor.rotation.x = 0.12;
        mount.add(crown, band, visor);
    } else if (spec.hat === "cap") {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.18, 10), stdMat(THREE, spec.helmetColor, 0.88));
        top.position.set(0, 0.12, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.05, 0.24), stdMat(THREE, "#1C1C1E", 0.8));
        visor.position.set(0, 0.02, -0.30);
        mount.add(top, visor);
    } else {
        // Infantry steel helmet
        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), stdMat(THREE, spec.helmetColor, 0.68, 0.28));
        shell.scale.set(1.0, 0.88, 1.08);
        shell.position.set(0, 0.04, 0);
        mount.add(shell);
    }
}

function createWaterFoam(THREE, radius = 0.86) {
    const g = new THREE.Group();
    const foamMat = new THREE.MeshBasicMaterial({ color: "#EAF6FC", transparent: true, opacity: 0.85, depthWrite: false });
    const wakeMat = new THREE.MeshBasicMaterial({ color: "#76BAD4", transparent: true, opacity: 0.5, depthWrite: false });
    const outer = new THREE.Mesh(new THREE.RingGeometry(radius * 0.72, radius * 1.18, 18), wakeMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.02;
    const inner = new THREE.Mesh(new THREE.RingGeometry(radius * 0.42, radius * 0.82, 16), foamMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.04;
    g.add(outer, inner);
    g.userData.noClip = true;
    g.visible = false;
    return g;
}

function buildHumanAsset(THREE, materials, spec) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: spec.uniformColor,
        vestColor: spec.vestColor,
        helmetColor: spec.helmetColor,
        bootsColor: spec.bootsColor,
        skinColor: spec.skinColor,
        accentColor: spec.accentColor,
        bulkScale: spec.kind === "sailor" ? 0.94 : 1.0,
        seed: spec.faction === "factionA" ? 411 : spec.faction === "factionB" ? 422 : 433
    });
    addHeadgear(THREE, rig.helmetMount, spec);

    // Sailor collar neckerchief/scarf accent
    const collar = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.14, 0.52),
        stdMat(THREE, spec.accentColor, 0.82)
    );
    collar.position.set(0, 0.98, 0.08);
    rig.torso.add(collar);

    // Pistol prop (hidden unless `pistol`)
    const pistolGroup = new THREE.Group();
    const gunMat = stdMat(THREE, "#2B3036", 0.4, 0.75);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.12), stdMat(THREE, "#5A3C26", 0.82));
    grip.position.set(0, -0.06, -0.18);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.46), gunMat);
    barrel.position.set(0, 0.05, -0.34);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), new THREE.MeshBasicMaterial({ color: "#FFE278" }));
    flash.position.set(0, 0.05, -0.68);
    pistolGroup.add(grip, barrel, flash);
    rig.weaponMount.add(pistolGroup);
    pistolGroup.visible = false;

    // Repair tool bag & steel wrench (hidden unless `repair`)
    const bagGroup = new THREE.Group();
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.36), stdMat(THREE, spec.bagColor || "#6B5238", 0.88));
    bag.position.set(-0.55, 0.23, -0.45);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.07, 0.38), stdMat(THREE, "#2A241E", 0.82));
    strap.position.set(-0.55, 0.47, -0.45);
    bagGroup.add(bag, strap);
    rig.root.add(bagGroup);
    bagGroup.visible = false;

    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.74), stdMat(THREE, "#8B939A", 0.38, 0.8));
    wrench.position.set(0, -0.04, -0.38);
    rig.leftHandMount.add(wrench);
    wrench.visible = false;

    const foam = createWaterFoam(THREE, 0.72);
    rig.root.add(foam);

    // World-space horizontal clip plane at y = 0 for submerged water poses
    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const clippableMats = [];
    rig.root.traverse((o) => {
        if (!o.isMesh || o.userData?.noClip || o.parent?.userData?.noClip) return;
        const list = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of list) {
            if (m && !clippableMats.includes(m)) clippableMats.push(m);
        }
    });

    function setClip(enabled) {
        for (const m of clippableMats) {
            m.clippingPlanes = enabled ? [clipPlane] : [];
            m.needsUpdate = true;
        }
    }

    function applyPose(animation, frameIndex = 0, totalFrames = 1) {
        const t = totalFrames > 1 ? frameIndex / (totalFrames - 1) : 0;
        const wave = Math.sin(t * Math.PI * 2);

        resetRigPose(rig);
        rig.root.position.set(0, 0, 0);
        rig.root.rotation.set(0, 0, 0);
        pistolGroup.visible = false;
        flash.visible = false;
        bagGroup.visible = false;
        wrench.visible = false;
        foam.visible = false;
        setClip(false);

        if (animation === "jump") {
            rig.hips.position.y = 2.0 + (frameIndex === 0 ? 0.35 : -0.1);
            rig.torso.rotation.x = frameIndex === 0 ? -0.35 : 0.25;
            rig.leftArm.shoulder.rotation.set(-2.2, 0.4, 0.6);
            rig.rightArm.shoulder.rotation.set(-2.1, -0.4, -0.6);
            rig.leftLeg.hip.rotation.x = 0.55;
            rig.leftLeg.knee.rotation.x = -0.7;
            rig.rightLeg.hip.rotation.x = -0.4;
            rig.rightLeg.knee.rotation.x = -0.8;
        } else if (animation === "swim") {
            rig.hips.position.set(0, -0.62 + wave * 0.08, 0.32);
            rig.torso.rotation.x = -0.92;
            rig.headGroup.rotation.x = 0.85;
            rig.leftArm.shoulder.rotation.set(-1.3 + wave * 1.1, 0, 0.48);
            rig.rightArm.shoulder.rotation.set(-1.3 - wave * 1.1, 0, -0.48);
            rig.leftArm.elbow.rotation.x = 0.35;
            rig.rightArm.elbow.rotation.x = 0.35;
            foam.visible = true;
            foam.scale.setScalar(1.0 + wave * 0.08);
            setClip(true);
        } else if (animation === "tire") {
            // Treading water low, head and shoulders bobbing above foam
            rig.hips.position.set(0, -1.24 + wave * 0.12, 0.08);
            rig.torso.rotation.x = -0.18;
            rig.headGroup.rotation.x = 0.20 + wave * 0.12;
            rig.leftArm.shoulder.rotation.set(-0.55, 0, 0.95 + wave * 0.22);
            rig.rightArm.shoulder.rotation.set(-0.55, 0, -0.95 - wave * 0.22);
            foam.visible = true;
            foam.scale.setScalar(0.92 + wave * 0.08);
            setClip(true);
        } else if (animation === "wave") {
            // Treading water with one arm raised high waving for rescue
            rig.hips.position.set(0, -1.10 + wave * 0.08, 0.08);
            rig.headGroup.rotation.x = -0.12;
            rig.rightArm.shoulder.rotation.set(-2.90, 0, -0.35 + wave * 0.55);
            rig.rightArm.elbow.rotation.x = 0.15;
            rig.leftArm.shoulder.rotation.set(-0.45, 0, 0.85);
            foam.visible = true;
            foam.scale.setScalar(0.98 + wave * 0.08);
            setClip(true);
        } else if (animation === "climb") {
            rig.hips.position.y = 1.05 + frameIndex * 0.45;
            rig.torso.rotation.x = -0.45;
            rig.leftArm.shoulder.rotation.set(-1.9 + frameIndex * 0.3, 0, 0.25);
            rig.rightArm.shoulder.rotation.set(-1.6 - frameIndex * 0.2, 0, -0.25);
            rig.leftLeg.hip.rotation.x = 0.9;
            rig.leftLeg.knee.rotation.x = -1.2;
            rig.rightLeg.hip.rotation.x = 0.4;
            rig.rightLeg.knee.rotation.x = -0.6;
        } else if (animation === "crawl") {
            rig.hips.position.set(0, 0.48, 0.15);
            rig.torso.rotation.x = -1.22;
            rig.headGroup.rotation.x = 0.92;
            rig.leftArm.shoulder.rotation.set(-1.1 + wave * 0.55, 0, 0.35);
            rig.rightArm.shoulder.rotation.set(-1.1 - wave * 0.55, 0, -0.35);
            rig.leftLeg.hip.rotation.x = -0.8 + wave * 0.35;
            rig.rightLeg.hip.rotation.x = -0.8 - wave * 0.35;
            foam.visible = true;
            foam.scale.setScalar(0.75);
            foam.position.y = 0.01;
        } else if (animation === "exhausted") {
            rig.hips.position.set(0, 0.52, 0.06);
            rig.torso.rotation.x = -0.38 - wave * 0.08;
            rig.headGroup.rotation.x = 0.35 + wave * 0.08;
            rig.leftLeg.hip.rotation.set(1.35, 0.12, 0);
            rig.leftLeg.knee.rotation.x = -1.1;
            rig.rightLeg.hip.rotation.set(1.35, -0.12, 0);
            rig.rightLeg.knee.rotation.x = -1.1;
            rig.leftArm.shoulder.rotation.set(0.75, 0.1, 0.2);
            rig.rightArm.shoulder.rotation.set(0.75, -0.1, -0.2);
        } else if (animation === "walk") {
            applyWalkPose(rig, frameIndex, totalFrames);
        } else if (animation === "run") {
            applyWalkPose(rig, frameIndex, totalFrames);
            rig.torso.rotation.x = -0.24;
            rig.hips.position.y += 0.08 * Math.abs(wave);
        } else if (animation === "pistol") {
            pistolGroup.visible = true;
            flash.visible = frameIndex === 1;
            rig.rightArm.shoulder.rotation.set(1.42, 0, -0.08);
            rig.rightArm.elbow.rotation.set(0.08, 0, 0);
            rig.leftArm.shoulder.rotation.set(1.18, -0.45, 0.18);
            rig.torso.rotation.y = -0.15;
        } else if (animation === "repair") {
            bagGroup.visible = true;
            wrench.visible = true;
            rig.hips.position.y = 0.88;
            rig.torso.rotation.x = -0.52;
            rig.leftLeg.hip.rotation.x = 1.05;
            rig.leftLeg.knee.rotation.x = -1.35;
            rig.rightLeg.hip.rotation.x = 0.85;
            rig.rightLeg.knee.rotation.x = -1.1;
            rig.leftArm.shoulder.rotation.set(1.15 + wave * 0.35, -0.2, 0.1);
            rig.rightArm.shoulder.rotation.set(0.95, 0.2, -0.1);
        } else if (animation === "fall") {
            if (frameIndex === 0) {
                rig.hips.position.y = 0.96;
                rig.root.rotation.x = 0.72;
                rig.leftArm.shoulder.rotation.set(-0.9, 0, 0.9);
                rig.rightArm.shoulder.rotation.set(-0.9, 0, -0.9);
            } else {
                // Lying flat on back/side — zero blood!
                rig.hips.position.y = 0.34;
                rig.root.rotation.x = Math.PI / 2 - 0.08;
                rig.leftArm.shoulder.rotation.set(0.2, 0, 0.75);
                rig.rightArm.shoulder.rotation.set(0.1, 0, -0.65);
            }
        }
    }

    function updateClipping() {
        clipPlane.set(new THREE.Vector3(0, 1, 0), 0);
    }

    return { root: rig.root, applyPose, updateClipping };
}

function createSeatedSailor(THREE, uniformHex, hatHex, skinHex = "#D2A17E") {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.46), stdMat(THREE, uniformHex, 0.86));
    body.position.y = 0.37;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), stdMat(THREE, skinHex, 0.74));
    head.position.y = 0.92;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.12, 10), stdMat(THREE, hatHex, 0.82));
    cap.position.y = 1.14;
    const lifeVest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 0.50), stdMat(THREE, "#C87A32", 0.82));
    lifeVest.position.y = 0.44;
    g.add(body, lifeVest, head, cap);
    return g;
}

function buildRubberBoatAsset(THREE) {
    const root = new THREE.Group();
    const boat = new THREE.Group();
    root.add(boat);

    const rubberMat = stdMat(THREE, "#9E7838", 0.72, 0.04); // classic 1950s ochre-tan wartime dinghy
    const floorMat = stdMat(THREE, "#4D4638", 0.9, 0.02);
    const ropeMat = stdMat(THREE, "#D6CCA8", 0.95);
    const woodMat = stdMat(THREE, "#8A6540", 0.86);

    // Oval inflatable pontoon ring (built from scaled torus + end caps)
    const tube = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.36, 12, 24), rubberMat);
    tube.rotation.x = Math.PI / 2;
    tube.scale.set(0.84, 1.48, 1.0);
    tube.position.y = 0.34;
    boat.add(tube);

    // Slatted wooden floor inside pontoon
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 20), floorMat);
    floor.scale.set(0.82, 1, 1.44);
    floor.position.y = 0.14;
    boat.add(floor);

    // Crossbench seats
    for (const sz of [-0.55, 0.55]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 0.36), woodMat);
        seat.position.set(0, 0.38, sz);
        boat.add(seat);
    }

    // Grab rope around outer hull
    const rope = new THREE.Mesh(new THREE.TorusGeometry(1.54, 0.04, 6, 28), ropeMat);
    rope.rotation.x = Math.PI / 2;
    rope.scale.set(0.84, 1.36, 1);
    rope.position.y = 0.42;
    boat.add(rope);

    // Short stowed wooden paddle
    const paddle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.85, 6), woodMat);
    paddle.rotation.x = Math.PI / 2;
    paddle.position.set(0.68, 0.72, 0.0);
    boat.add(paddle);

    // Up to 4 seated crew sailors in 1950s kapok life vests
    const crewSlots = [
        createSeatedSailor(THREE, "#263B54", "#F2EFE8"),
        createSeatedSailor(THREE, "#3D464E", "#2F353C"),
        createSeatedSailor(THREE, "#586872", "#EAECE8"),
        createSeatedSailor(THREE, "#263B54", "#F2EFE8")
    ];
    const seatPos = [
        [-0.38, 0.22, -0.58],
        [0.38, 0.22, -0.58],
        [-0.38, 0.22, 0.52],
        [0.38, 0.22, 0.52]
    ];
    crewSlots.forEach((s, i) => {
        s.position.set(...seatPos[i]);
        boat.add(s);
    });

    const foam = createWaterFoam(THREE, 2.0);
    foam.scale.set(0.88, 1, 1.36);
    root.add(foam);

    function applyPose(animation, frameIndex = 0) {
        const wave = frameIndex === 0 ? 1 : -1;
        boat.position.y = wave * 0.05;
        boat.rotation.z = wave * 0.035;
        boat.rotation.x = -wave * 0.025;
        foam.visible = true;
        foam.scale.set(0.88 + wave * 0.03, 1, 1.36 + wave * 0.03);
        const count = animation === "empty" ? 0 : Number(animation.replace("crew", "")) || 0;
        crewSlots.forEach((s, i) => {
            s.visible = i < count;
        });
    }

    function updateClipping() {}
    return { root, applyPose, updateClipping };
}

function buildLifeRingAsset(THREE) {
    const root = new THREE.Group();
    const ringGroup = new THREE.Group();
    root.add(ringGroup);

    const whiteMat = stdMat(THREE, "#EFECE4", 0.78);
    const redMat = stdMat(THREE, "#B43028", 0.78);
    const ropeMat = stdMat(THREE, "#C8B892", 0.94);

    // 4 alternating white/crimson quarters forming a 1950s cork lifebuoy
    for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(
            new THREE.TorusGeometry(0.68, 0.19, 10, 12, Math.PI / 2),
            i % 2 === 0 ? whiteMat : redMat
        );
        seg.rotation.x = Math.PI / 2;
        seg.rotation.z = i * (Math.PI / 2);
        seg.position.y = 0.18;
        ringGroup.add(seg);
    }
    const grab = new THREE.Mesh(new THREE.TorusGeometry(0.90, 0.035, 6, 20), ropeMat);
    grab.rotation.x = Math.PI / 2;
    grab.position.y = 0.18;
    ringGroup.add(grab);

    const foam = createWaterFoam(THREE, 1.15);
    root.add(foam);

    function applyPose(animation, frameIndex = 0, totalFrames = 1) {
        const t = totalFrames > 1 ? frameIndex / (totalFrames - 1) : 0;
        const wave = Math.sin(t * Math.PI * 2);
        if (animation === "floating") {
            ringGroup.position.y = 0.02 + wave * 0.05;
            ringGroup.rotation.x = wave * 0.08;
            foam.visible = true;
            foam.scale.setScalar(0.96 + wave * 0.08);
        } else {
            ringGroup.position.y = 0;
            ringGroup.rotation.x = 0;
            foam.visible = false;
        }
    }

    function updateClipping() {}
    return { root, applyPose, updateClipping };
}

export function buildSailorAsset(THREE, materials, spec) {
    if (spec.kind === "rubber-boat") return buildRubberBoatAsset(THREE);
    if (spec.kind === "life-ring") return buildLifeRingAsset(THREE);
    return buildHumanAsset(THREE, materials, spec);
}
