/**
 * GV102 — Procedural 1950s idle-life, social & camp Three.js rigs (51 sprites).
 * Built on `/hd/infantry-rig.mjs` with military shoulder pads / helmet stripe /
 * sci-fi visor stripped cleanly. Zero team colour (`team: false`), zero real
 * brand names, zero red cross/crescent, grown-ups only.
 */
import { createInfantryRig, resetRigPose } from "/hd/infantry-rig.mjs";

const M = (THREE, color, roughness = 0.88, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0, opacity = 1) =>
    new THREE.MeshStandardMaterial({
        color, roughness, metalness, emissive, emissiveIntensity,
        transparent: opacity < 1, opacity
    });

function box(THREE, parent, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, noShadow = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    if (noShadow) mesh.userData.noShadow = true;
    parent.add(mesh);
    return mesh;
}

function cyl(THREE, parent, rt, rb, h, segs, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, noShadow = false) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    if (noShadow) mesh.userData.noShadow = true;
    parent.add(mesh);
    return mesh;
}

function cone(THREE, parent, r, h, segs, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, noShadow = false) {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    if (noShadow) mesh.userData.noShadow = true;
    parent.add(mesh);
    return mesh;
}

function makeSetVisible(obj, v) {
    obj.userData.baseVisible = v;
    obj.visible = v;
    obj.traverse((o) => {
        o.userData.baseVisible = v;
        o.visible = v;
    });
}

function makeAdult(THREE, materials, { coat, accent, hat = "flatcap", skin = "#D4A686", seed = 10201, dress = false }) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: coat,
        vestColor: coat,
        helmetColor: accent || "#464038",
        bootsColor: "#2C2620",
        skinColor: skin,
        accentColor: "#262626",
        bulkScale: dress ? 0.86 : 0.94,
        seed
    });
    // Strip military team pads, visor, stripe, backpack
    rig.root.traverse((o) => {
        if (!o.isMesh) return;
        if (o.userData?.team) {
            o.visible = false;
            o.userData.baseVisible = false;
            delete o.userData.team;
        }
        if (o.geometry?.parameters?.width === 0.44 && o.position.z < -0.2) {
            o.visible = false;
            o.userData.baseVisible = false;
        }
    });
    if (rig.backpackMount) rig.backpackMount.clear();

    // 1950s knee-length skirt / dress silhouette if requested
    if (dress) {
        const skirtMat = M(THREE, coat, 0.90);
        cyl(THREE, rig.hips, 0.42, 0.72, 0.86, 10, skirtMat, 0, -0.18, 0);
    }

    // Period hats (1947–1956)
    rig.helmetMount.clear();
    const hm = M(THREE, accent || "#4A4238", 0.88);
    const cloth = M(THREE, coat, 0.90);
    const dark = M(THREE, "#2B2520", 0.92);
    if (hat === "flatcap") {
        box(THREE, rig.helmetMount, 0.62, 0.15, 0.66, hm, 0, 0.08, 0.02);
        box(THREE, rig.helmetMount, 0.54, 0.05, 0.22, hm, 0, 0.01, -0.32, 0.08, 0, 0);
    } else if (hat === "fedora") {
        cyl(THREE, rig.helmetMount, 0.48, 0.50, 0.05, 12, hm, 0, 0.02, 0);
        cyl(THREE, rig.helmetMount, 0.28, 0.34, 0.26, 10, hm, 0, 0.16, 0);
        box(THREE, rig.helmetMount, 0.54, 0.07, 0.54, dark, 0, 0.07, 0);
    } else if (hat === "helmet") {
        cyl(THREE, rig.helmetMount, 0.36, 0.42, 0.24, 12, hm, 0, 0.12, 0);
        box(THREE, rig.helmetMount, 0.76, 0.05, 0.78, hm, 0, 0.02, 0);
    } else if (hat === "peaked-cap" || hat === "kepi") {
        cyl(THREE, rig.helmetMount, 0.36, 0.33, 0.20, 12, hm, 0, 0.12, 0);
        box(THREE, rig.helmetMount, 0.48, 0.05, 0.26, dark, 0, 0.02, -0.34);
    } else if (hat === "alpine-hat") {
        cyl(THREE, rig.helmetMount, 0.46, 0.48, 0.05, 12, hm, 0, 0.02, 0);
        cyl(THREE, rig.helmetMount, 0.27, 0.32, 0.26, 10, hm, 0, 0.16, 0);
        box(THREE, rig.helmetMount, 0.05, 0.22, 0.06, M(THREE, "#E8E2D4", 0.8), 0.24, 0.24, -0.04, 0, 0, -0.32);
    } else if (hat === "kufiya") {
        box(THREE, rig.helmetMount, 0.68, 0.60, 0.68, cloth, 0, -0.08, 0.06);
        const agal = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 12), dark);
        agal.rotation.x = Math.PI / 2; agal.position.set(0, 0.20, 0);
        rig.helmetMount.add(agal);
    } else if (hat === "sunhat") {
        cyl(THREE, rig.helmetMount, 0.62, 0.64, 0.04, 14, M(THREE, "#DFCFA4", 0.9), 0, 0.04, 0);
        cyl(THREE, rig.helmetMount, 0.30, 0.34, 0.22, 12, M(THREE, "#DFCFA4", 0.9), 0, 0.16, 0);
    } else if (hat === "scarf") {
        box(THREE, rig.helmetMount, 0.64, 0.48, 0.64, hm, 0, -0.02, 0.08);
    } else {
        // 1950s hair (wavy bun / bob)
        box(THREE, rig.helmetMount, 0.58, 0.26, 0.60, M(THREE, "#3E2C22", 0.92), 0, 0.04, 0.06);
        cyl(THREE, rig.helmetMount, 0.18, 0.18, 0.20, 8, M(THREE, "#3E2C22", 0.92), 0, -0.06, 0.34);
    }
    return rig;
}

function poseSeated(rig, seatKind = "chair", lean = 0.08) {
    resetRigPose(rig);
    const hipY = seatKind === "ground" ? 0.36 : 0.92;
    rig.hips.position.set(0, hipY, 0.06);
    rig.torso.rotation.set(lean, 0, 0);
    rig.headGroup.rotation.set(lean * 0.6, 0, 0);
    if (seatKind === "ground") {
        rig.leftLeg.hip.rotation.set(1.45, 0.35, 0.25);
        rig.leftLeg.knee.rotation.set(-1.55, 0, 0);
        rig.rightLeg.hip.rotation.set(1.45, -0.35, -0.25);
        rig.rightLeg.knee.rotation.set(-1.55, 0, 0);
    } else {
        rig.leftLeg.hip.rotation.set(1.52, 0.08, 0);
        rig.leftLeg.knee.rotation.set(-1.52, 0, 0);
        rig.rightLeg.hip.rotation.set(1.52, -0.08, 0);
        rig.rightLeg.knee.rotation.set(-1.52, 0, 0);
    }
}

function addSeat(THREE, parent, seatKind) {
    const wood = M(THREE, "#7C5A38", 0.90);
    const dark = M(THREE, "#4B3826", 0.92);
    const olive = M(THREE, "#4A563E", 0.85);
    if (seatKind === "crate") {
        box(THREE, parent, 0.96, 0.72, 0.88, wood, 0, 0.36, 0.14);
        box(THREE, parent, 1.00, 0.08, 0.92, dark, 0, 0.72, 0.14);
    } else if (seatKind === "chair") {
        box(THREE, parent, 0.86, 0.10, 0.84, wood, 0, 0.72, 0.12);
        for (const sx of [-0.36, 0.36]) for (const sz of [-0.24, 0.48]) {
            box(THREE, parent, 0.09, 0.72, 0.09, dark, sx, 0.36, sz);
        }
        box(THREE, parent, 0.86, 0.86, 0.09, wood, 0, 1.18, 0.50);
    } else if (seatKind === "helmet") {
        cyl(THREE, parent, 0.44, 0.52, 0.56, 12, olive, 0, 0.28, 0.12);
        box(THREE, parent, 0.92, 0.06, 0.92, M(THREE, "#3E4832", 0.8), 0, 0.04, 0.12);
    } else if (seatKind === "ground") {
        box(THREE, parent, 1.38, 0.06, 1.24, M(THREE, "#7A6A4E", 0.95), 0, 0.03, 0);
    }
}

function buildSeatedCardPlayer(THREE, materials, spec) {
    const root = new THREE.Group();
    addSeat(THREE, root, spec.seat);
    const rig = makeAdult(THREE, materials, spec);
    root.add(rig.root);

    const cardMat = M(THREE, "#F2EDE0", 0.84);
    const backMat = M(THREE, "#983630", 0.82);
    const fan = new THREE.Group();
    for (let i = -1; i <= 1; i++) {
        box(THREE, fan, 0.18, 0.28, 0.03, i === 0 ? backMat : cardMat, i * 0.12, 0, 0, 0, 0, i * -0.22);
    }
    rig.leftArm.handMount.add(fan);
    const slapCard = box(THREE, rig.rightArm.handMount, 0.22, 0.30, 0.03, cardMat, 0, 0, -0.08);
    if (spec.role === "domino-seat") {
        fan.clear();
        box(THREE, fan, 0.28, 0.14, 0.08, M(THREE, "#EDE8DC", 0.8), 0, 0, 0);
        slapCard.scale.set(0.7, 0.4, 2.2);
    } else if (spec.role === "backgammon-seat") {
        fan.clear();
        cyl(THREE, fan, 0.14, 0.14, 0.07, 10, M(THREE, "#9A3830", 0.78), 0, 0, 0, Math.PI / 2, 0, 0);
        slapCard.scale.set(0.7, 0.7, 1.5);
    }

    return {
        root,
        applyPose(anim = "hold", f = 0, tf = 2) {
            const p = f / Math.max(1, tf);
            poseSeated(rig, spec.seat, 0.12);
            makeSetVisible(slapCard, true);
            rig.leftArm.shoulder.rotation.set(0.95, -0.25, 0.15);
            rig.leftArm.elbow.rotation.set(0.78, 0, 0);
            rig.rightArm.shoulder.rotation.set(0.95, 0.25, -0.15);
            rig.rightArm.elbow.rotation.set(0.78, 0, 0);
            if (anim === "deal") {
                rig.rightArm.shoulder.rotation.x = 1.25 - 0.35 * Math.sin(p * Math.PI * 2);
                rig.rightArm.elbow.rotation.x = 0.45;
            } else if (anim === "slap") {
                rig.torso.rotation.x = 0.26;
                rig.rightArm.shoulder.rotation.x = f === 0 ? 1.55 : 0.82;
                rig.rightArm.elbow.rotation.x = f === 0 ? 0.20 : 0.55;
            } else if (anim === "win") {
                rig.torso.rotation.x = -0.06;
                rig.leftArm.shoulder.rotation.set(2.35 - 0.18 * f, -0.18, 0.35);
                rig.rightArm.shoulder.rotation.set(2.45 - 0.18 * f, 0.18, -0.35);
                rig.leftArm.elbow.rotation.x = 0.25;
                rig.rightArm.elbow.rotation.x = 0.25;
            } else if (anim === "lose") {
                rig.torso.rotation.x = 0.34;
                rig.headGroup.rotation.x = 0.32;
                rig.leftArm.shoulder.rotation.set(0.35, -0.15, 0.12);
                rig.rightArm.shoulder.rotation.set(0.35, 0.15, -0.12);
            } else if (anim === "throw") {
                rig.rightArm.shoulder.rotation.set(f === 0 ? 1.65 : 1.05, 0.30, -0.25);
                rig.torso.rotation.y = f === 0 ? -0.18 : 0.14;
                makeSetVisible(slapCard, f === 0);
            } else {
                rig.headGroup.rotation.x = 0.14 + 0.08 * Math.sin(p * Math.PI * 2);
            }
        }
    };
}

function buildTableProp(THREE, spec) {
    const root = new THREE.Group();
    const wood = M(THREE, "#7C5838", 0.90);
    const dark = M(THREE, "#4A3420", 0.92);
    const cloth = M(THREE, spec.prop === "table-cloth" ? "#ECE6D4" : "#5B6E52", 0.94);

    if (spec.prop === "picnic-blanket") {
        box(THREE, root, 2.7, 0.06, 2.4, M(THREE, "#B24C3C", 0.95), 0, 0.03, 0);
        box(THREE, root, 2.72, 0.07, 0.42, M(THREE, "#E6DEC8", 0.95), 0, 0.035, -0.55);
        box(THREE, root, 2.72, 0.07, 0.42, M(THREE, "#E6DEC8", 0.95), 0, 0.035, 0.55);
        box(THREE, root, 0.92, 0.52, 0.64, M(THREE, "#9E7848", 0.90), -0.68, 0.32, -0.52, 0, 0.25, 0);
        cyl(THREE, root, 0.14, 0.14, 0.46, 10, M(THREE, "#3E6278", 0.55, 0.35), 0.72, 0.26, -0.45);
        const plate = cyl(THREE, root, 0.32, 0.28, 0.06, 12, M(THREE, "#EFECE4", 0.78), 0.18, 0.09, 0.35);
        return { root, applyPose: (a, f) => { plate.rotation.y = a === "served" ? f * 0.4 : 0; } };
    }

    if (spec.prop === "soup-kettle") {
        cyl(THREE, root, 0.86, 0.94, 0.96, 14, M(THREE, "#4A5240", 0.60, 0.58), 0, 0.56, 0);
        cyl(THREE, root, 0.74, 0.74, 0.10, 12, M(THREE, "#C88A38", 0.42), 0, 1.02, 0);
        cyl(THREE, root, 0.06, 0.06, 0.95, 6, M(THREE, "#A8AEB4", 0.35, 0.8), 0.25, 1.25, 0, 0, 0, -0.45);
        const steam = box(THREE, root, 0.42, 0.55, 0.42, M(THREE, "#ECEEE8", 1.0, 0, 0, 0, 0.45), 0, 1.48, 0, 0, 0, 0, true);
        return { root, applyPose: (a, f) => { makeSetVisible(steam, a === "served"); steam.position.y = 1.40 + f * 0.18; } };
    }

    // Crate/Tabletop base
    box(THREE, root, 1.85, 0.14, 1.85, wood, 0, 0.92, 0);
    for (const sx of [-0.74, 0.74]) for (const sz of [-0.74, 0.74]) {
        box(THREE, root, 0.14, 0.92, 0.14, dark, sx, 0.46, sz);
    }

    const activeGroup = new THREE.Group();
    root.add(activeGroup);

    if (spec.prop === "cards") {
        box(THREE, root, 1.46, 0.04, 1.46, cloth, 0, 1.00, 0);
        for (const [cx, cz, ry] of [[-0.36, -0.22, 0.3], [0.34, 0.18, -0.4], [-0.14, 0.34, 0.9], [0.22, -0.34, -0.9]]) {
            box(THREE, activeGroup, 0.22, 0.03, 0.32, M(THREE, "#F4EFE2", 0.85), cx, 1.04, cz, 0, ry, 0);
        }
        cyl(THREE, root, 0.14, 0.12, 0.22, 10, M(THREE, "#C8CDD0", 0.45, 0.6), 0.56, 1.12, -0.52);
    } else if (spec.prop === "dominoes") {
        for (let i = 0; i < 6; i++) {
            box(THREE, activeGroup, 0.14, 0.06, 0.28, M(THREE, i % 2 === 0 ? "#EAE4D4" : "#242426", 0.78), -0.48 + i * 0.20, 1.04, (i % 2) * 0.18 - 0.09, 0, i * 0.28, 0);
        }
    } else if (spec.prop === "backgammon") {
        box(THREE, root, 1.50, 0.10, 1.24, M(THREE, "#5A3820", 0.78), 0, 1.04, 0);
        box(THREE, root, 1.36, 0.04, 1.10, M(THREE, "#DCCCA8", 0.86), 0, 1.10, 0);
        for (let i = 0; i < 4; i++) {
            box(THREE, root, 0.18, 0.05, 0.38, M(THREE, i % 2 ? "#8E2E26" : "#2E2A26", 0.84), -0.46 + i * 0.30, 1.11, -0.32);
            cyl(THREE, activeGroup, 0.08, 0.08, 0.05, 8, M(THREE, i % 2 ? "#F2ECE0" : "#2E2622", 0.75), -0.42 + i * 0.26, 1.14, 0.28);
        }
    } else if (spec.prop === "table-cloth") {
        box(THREE, root, 1.96, 0.26, 1.96, cloth, 0, 0.90, 0);
        box(THREE, root, 1.98, 0.05, 0.38, M(THREE, "#A83E38", 0.92), 0, 1.02, 0);
        cyl(THREE, root, 0.28, 0.24, 0.05, 12, M(THREE, "#F4F2EC", 0.7), -0.44, 1.06, 0.22);
        cyl(THREE, root, 0.16, 0.22, 0.52, 10, M(THREE, "#7A9874", 0.35), 0.38, 1.28, -0.24);
        box(THREE, activeGroup, 0.42, 0.20, 0.24, M(THREE, "#C28E4C", 0.9), 0.02, 1.12, 0.32, 0, 0.2, 0);
    }

    return {
        root,
        applyPose(anim = "idle", f = 0) {
            activeGroup.position.y = (anim === "play" || anim === "served") && f % 2 === 1 ? 0.05 : 0;
        }
    };
}

function buildMealDiner(THREE, materials, spec) {
    const root = new THREE.Group();
    addSeat(THREE, root, spec.prop === "picnic" ? "ground" : "chair");
    const rig = makeAdult(THREE, materials, spec);
    root.add(rig.root);

    const tin = M(THREE, "#B8BEC4", 0.38, 0.74);
    const bread = M(THREE, "#C6924E", 0.90);
    const soup = M(THREE, "#C88A38", 0.45);
    const mug = new THREE.Group();
    if (spec.prop === "messtin") {
        box(THREE, rig.leftArm.handMount, 0.38, 0.16, 0.28, tin, 0, 0, -0.10);
        cyl(THREE, mug, 0.04, 0.04, 0.38, 6, tin, 0, 0.05, -0.12, Math.PI / 2, 0, 0);
    } else if (spec.prop === "bread") {
        box(THREE, rig.leftArm.handMount, 0.34, 0.18, 0.22, bread, 0, 0, -0.08);
    } else if (spec.prop === "soup") {
        cyl(THREE, rig.leftArm.handMount, 0.22, 0.14, 0.16, 10, M(THREE, "#EAE6DC", 0.75), 0, 0, -0.08);
        cyl(THREE, rig.leftArm.handMount, 0.18, 0.18, 0.04, 10, soup, 0, 0.07, -0.08);
    } else if (spec.prop === "canteen") {
        cyl(THREE, mug, 0.15, 0.14, 0.28, 10, M(THREE, "#667058", 0.65, 0.45), 0, 0.04, -0.08);
    } else {
        cyl(THREE, rig.leftArm.handMount, 0.24, 0.20, 0.08, 10, M(THREE, "#EFECE4", 0.72), 0, 0, -0.10);
    }
    rig.rightArm.handMount.add(mug);

    return {
        root,
        applyPose(anim = "eat", f = 0, tf = 3) {
            const p = f / Math.max(1, tf);
            poseSeated(rig, spec.prop === "picnic" ? "ground" : "chair", 0.10);
            rig.leftArm.shoulder.rotation.set(1.00, -0.25, 0.15);
            rig.leftArm.elbow.rotation.set(0.85, 0, 0);
            if (anim === "eat") {
                const lift = Math.sin(p * Math.PI * 2);
                rig.rightArm.shoulder.rotation.set(1.10 + 0.35 * lift, 0.25, -0.12);
                rig.rightArm.elbow.rotation.set(0.95 + 0.25 * lift, 0, 0);
                rig.headGroup.rotation.x = 0.16 - 0.10 * lift;
            } else if (anim === "drink") {
                rig.rightArm.shoulder.rotation.set(1.62, 0.15, -0.08);
                rig.rightArm.elbow.rotation.set(1.15, 0, 0);
                rig.headGroup.rotation.x = -0.30 - f * 0.10;
            } else {
                rig.rightArm.shoulder.rotation.set(1.48, 0.22, -0.18 + f * 0.18);
                rig.rightArm.elbow.rotation.set(1.05, 0, 0);
            }
        }
    };
}

function addSmokeProps(THREE, rig, isPipe) {
    const cig = new THREE.Group();
    if (isPipe) {
        cyl(THREE, cig, 0.04, 0.04, 0.32, 6, M(THREE, "#5A3820", 0.72), 0, 0, -0.14, Math.PI / 2, 0, 0);
        cyl(THREE, cig, 0.09, 0.07, 0.14, 8, M(THREE, "#5A3820", 0.72), 0, 0.06, -0.28);
    } else {
        cyl(THREE, cig, 0.032, 0.032, 0.28, 6, M(THREE, "#F4F2EC", 0.85), 0, 0, -0.14, Math.PI / 2, 0, 0);
    }
    const ember = box(THREE, cig, 0.10, 0.10, 0.10, M(THREE, "#FF6E1A", 0.2, 0, 0xff5a08, 3.2), 0, isPipe ? 0.14 : 0, -0.28, 0, 0, 0, true);
    rig.rightArm.handMount.add(cig);

    const wisp = new THREE.Group();
    const wm = M(THREE, "#E2E6EA", 1.0, 0, 0, 0, 0.50);
    box(THREE, wisp, 0.16, 0.18, 0.16, wm, 0, 0.35, -0.40, 0, 0, 0, true);
    box(THREE, wisp, 0.22, 0.22, 0.22, wm, 0.06, 0.62, -0.46, 0, 0, 0, true);
    rig.headGroup.add(wisp);
    return { cig, ember, wisp };
}

function buildSmoker(THREE, materials, spec) {
    const isPair = spec.role === "smoke-pair";
    const root = new THREE.Group();
    const rig = makeAdult(THREE, materials, spec);
    root.add(rig.root);
    const props = addSmokeProps(THREE, rig, spec.prop === "pipe");
    const matchGlow = box(THREE, rig.leftArm.handMount, 0.16, 0.16, 0.16, M(THREE, "#FFD048", 0.2, 0, 0xffaa20, 3.0), 0, 0.04, -0.10, 0, 0, 0, true);

    let rig2 = null;
    if (isPair) {
        rig.root.position.set(-0.56, 0, 0);
        rig.root.rotation.y = Math.PI * 0.42;
        rig2 = makeAdult(THREE, materials, { coat: spec.coat2, accent: "#403C38", hat: spec.hat2, skin: spec.skin, seed: spec.seed + 50 });
        rig2.root.position.set(0.56, 0, 0);
        rig2.root.rotation.y = -Math.PI * 0.42;
        root.add(rig2.root);
    }

    return {
        root,
        applyPose(anim = "draw", f = 0) {
            resetRigPose(rig);
            if (rig2) {
                resetRigPose(rig2);
                rig2.torso.rotation.x = 0.22;
                rig2.rightArm.shoulder.rotation.set(1.28, 0.12, -0.1);
                rig2.rightArm.elbow.rotation.set(0.85, 0, 0);
            }
            makeSetVisible(matchGlow, anim === "strike");
            makeSetVisible(props.ember, anim === "strike" || anim === "draw" || anim === "exhale");
            makeSetVisible(props.wisp, anim === "exhale" || anim === "draw");
            props.wisp.position.y = anim === "exhale" ? 0.18 + f * 0.22 : f * 0.08;

            if (anim === "strike") {
                rig.torso.rotation.x = 0.18;
                rig.leftArm.shoulder.rotation.set(1.42, -0.22, 0.10);
                rig.leftArm.elbow.rotation.set(0.92, 0, 0);
                rig.rightArm.shoulder.rotation.set(1.38, 0.24, -0.10);
                rig.rightArm.elbow.rotation.set(0.98, 0, 0);
            } else if (anim === "draw") {
                rig.rightArm.shoulder.rotation.set(1.52, 0.18, -0.10);
                rig.rightArm.elbow.rotation.set(1.12, 0, 0);
                rig.headGroup.rotation.x = 0.08;
            } else if (anim === "exhale") {
                rig.rightArm.shoulder.rotation.set(0.92, 0.28, -0.18);
                rig.rightArm.elbow.rotation.set(0.45, 0, 0);
                rig.headGroup.rotation.x = -0.22;
            } else if (anim === "flick") {
                rig.rightArm.shoulder.rotation.set(1.15 - f * 0.35, 0.45, -0.35);
                rig.rightArm.elbow.rotation.set(0.32, 0, 0);
            } else if (anim === "tread") {
                rig.headGroup.rotation.x = 0.26;
                rig.rightLeg.hip.rotation.set(f === 0 ? 0.55 : 0.22, 0.18, 0);
                rig.rightLeg.knee.rotation.set(-0.35, 0, 0);
            }
        }
    };
}

function buildFlirt(THREE, materials, spec) {
    const isPair = spec.role === "flirt-pair";
    const root = new THREE.Group();
    const rig = makeAdult(THREE, materials, { ...spec, dress: spec.prop === "dress" });
    root.add(rig.root);

    let flower = null;
    if (spec.prop === "flower") {
        flower = new THREE.Group();
        cyl(THREE, flower, 0.03, 0.03, 0.48, 6, M(THREE, "#4D7B38", 0.88), 0, 0.18, -0.10);
        cyl(THREE, flower, 0.14, 0.06, 0.12, 8, M(THREE, "#D65A64", 0.78), 0, 0.44, -0.10);
        rig.rightArm.handMount.add(flower);
    }

    let rig2 = null;
    if (isPair) {
        rig.root.position.set(-0.54, 0, 0);
        rig2 = makeAdult(THREE, materials, { coat: spec.coat2, accent: "#5E4842", hat: spec.hat2, skin: spec.skin, seed: spec.seed + 77, dress: true });
        rig2.root.position.set(0.54, 0, 0);
        root.add(rig2.root);
    }

    return {
        root,
        applyPose(anim = "lean", f = 0, tf = 2) {
            const p = f / Math.max(1, tf);
            resetRigPose(rig);
            if (rig2) resetRigPose(rig2);
            if (anim === "lean") {
                rig.torso.rotation.set(0, 0, 0.14);
                rig.rightLeg.hip.rotation.set(0.28, -0.25, -0.12);
                rig.rightLeg.knee.rotation.set(-0.42, 0, 0);
            } else if (anim === "adjust") {
                rig.rightArm.shoulder.rotation.set(2.05, 0.22, -0.18);
                rig.rightArm.elbow.rotation.set(0.88, 0, 0);
            } else if (anim === "offer") {
                rig.rightArm.shoulder.rotation.set(1.38, 0.08, -0.05);
                rig.rightArm.elbow.rotation.set(0.22, 0, 0);
            } else if (anim === "laugh") {
                rig.headGroup.rotation.x = -0.24 - f * 0.08;
                rig.torso.rotation.x = -0.10;
                if (rig2) rig2.headGroup.rotation.x = -0.22 + f * 0.08;
            } else if (anim === "lookaway") {
                rig.headGroup.rotation.y = 0.72 * (f === 0 ? 1 : -1);
                rig.torso.rotation.y = 0.22;
            } else if (anim === "turneddown") {
                rig.torso.rotation.x = 0.24;
                rig.headGroup.rotation.set(0.28, 0.35, 0);
                rig.leftArm.shoulder.rotation.set(0.32, 0, 0.08);
                rig.rightArm.shoulder.rotation.set(0.32, 0, -0.08);
            } else if (anim === "link" && rig2) {
                rig.rightArm.shoulder.rotation.set(0.85, 0.32, -0.35);
                rig2.leftArm.shoulder.rotation.set(0.85, -0.32, 0.35);
                rig.hips.position.y = 1.38 + (f % 2) * 0.04;
                rig2.hips.position.y = 1.38 + ((f + 1) % 2) * 0.04;
            } else if (anim === "dance" && rig2) {
                const sway = Math.sin(p * Math.PI * 2) * 0.20;
                rig.root.rotation.y = Math.PI * 0.45 + sway;
                rig2.root.rotation.y = -Math.PI * 0.45 + sway;
                rig.rightArm.shoulder.rotation.set(1.25, 0.2, -0.15);
                rig2.leftArm.shoulder.rotation.set(1.25, -0.2, 0.15);
            }
        }
    };
}

function buildSleeper(THREE, materials, spec) {
    const root = new THREE.Group();
    const rig = makeAdult(THREE, materials, { ...spec, hat: "none" });
    root.add(rig.root);

    let blanket = null;
    if (spec.pose === "blanket") {
        blanket = box(THREE, root, 1.32, 0.48, 2.25, M(THREE, spec.accent, 0.94), 0, 0.32, 0.22);
    } else if (spec.pose === "wheel") {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.34, 8, 16), M(THREE, "#2A2C2E", 0.92));
        tire.position.set(0, 1.05, 0.88);
        tire.rotation.y = Math.PI / 2;
        root.add(tire);
        cyl(THREE, root, 0.62, 0.62, 0.38, 12, M(THREE, "#646862", 0.58, 0.5), 0, 1.05, 0.88, 0, 0, Math.PI / 2);
    } else if (spec.pose === "hammock") {
        for (const sz of [-1.75, 1.75]) {
            cyl(THREE, root, 0.12, 0.14, 2.15, 8, M(THREE, "#6B4C30", 0.92), 0, 1.05, sz);
        }
        box(THREE, root, 1.24, 0.12, 2.65, M(THREE, "#D6CCB0", 0.95), 0, 0.95, 0);
    }

    return {
        root,
        applyPose(anim = "sleep", f = 0) {
            resetRigPose(rig);
            const wake = anim === "wake-slow" ? (f === 0 ? 0.35 : 0.72) : anim === "wake-start" ? (f === 0 ? 0.65 : 1.0) : 0;
            if (spec.pose === "wheel") {
                rig.hips.position.set(0, 0.42, 0.12);
                rig.torso.rotation.set(-0.22 + wake * 0.38, 0, anim === "sleep" ? 0.14 : 0);
                rig.headGroup.rotation.set(0.32 - wake * 0.38, 0, 0.18 * (1 - wake));
                rig.leftLeg.hip.rotation.set(1.42, 0.18, 0.12);
                rig.leftLeg.knee.rotation.set(-0.45, 0, 0);
                rig.rightLeg.hip.rotation.set(1.42, -0.18, -0.12);
                rig.rightLeg.knee.rotation.set(-0.45, 0, 0);
                return;
            }
            const hy = spec.pose === "hammock" ? 1.18 : 0.42;
            rig.hips.position.set(0, hy, 0.15);
            rig.hips.rotation.set(-Math.PI * 0.48 + wake * 0.95, 0, spec.pose === "side" ? 0.92 * (1 - wake) : 0);
            rig.torso.rotation.set(wake * 0.35, 0, 0);
            rig.headGroup.rotation.set(0.12 + wake * 0.28, 0.15 * (1 - wake), 0);
            if (spec.pose === "side") {
                rig.leftLeg.hip.rotation.set(0.72, 0, 0);
                rig.leftLeg.knee.rotation.set(-0.95, 0, 0);
                rig.rightLeg.hip.rotation.set(0.82, 0, 0);
                rig.rightLeg.knee.rotation.set(-1.05, 0, 0);
            }
            if (blanket) blanket.scale.set(1, 1 - wake * 0.35, 1 - wake * 0.28);
        }
    };
}

function buildTent(THREE, spec) {
    const root = new THREE.Group();
    const canvas = M(THREE, spec.coat, 0.94);
    const trim = M(THREE, spec.accent, 0.92);
    const pole = M(THREE, "#6B4E32", 0.90);
    const dark = M(THREE, "#222222", 0.95);

    const canopy = new THREE.Group();
    root.add(canopy);
    if (spec.style === "pyramid") {
        cone(THREE, canopy, 1.95, 2.15, 4, canvas, 0, 1.08, 0, 0, Math.PI / 4, 0);
        box(THREE, canopy, 0.72, 1.05, 0.08, dark, 0, 0.54, -1.26);
        box(THREE, canopy, 2.65, 0.12, 2.65, trim, 0, 0.08, 0);
    } else if (spec.style === "ridge") {
        const geo = new THREE.CylinderGeometry(0.18, 1.65, 2.85, 3, 1);
        geo.rotateX(Math.PI / 2);
        const mesh = new THREE.Mesh(geo, canvas);
        mesh.position.set(0, 0.88, 0);
        mesh.scale.set(1.05, 0.86, 1.0);
        canopy.add(mesh);
        box(THREE, canopy, 0.68, 0.96, 0.08, dark, 0, 0.48, -1.38);
        box(THREE, canopy, 0.14, 0.14, 3.05, pole, 0, 1.68, 0);
    } else {
        // A-frame
        const geo = new THREE.CylinderGeometry(0.06, 1.55, 2.75, 3, 1);
        geo.rotateX(Math.PI / 2);
        const mesh = new THREE.Mesh(geo, canvas);
        mesh.position.set(0, 0.82, 0);
        mesh.scale.set(1.0, 0.92, 1.0);
        canopy.add(mesh);
        box(THREE, canopy, 0.62, 0.92, 0.08, dark, 0, 0.46, -1.32);
        cyl(THREE, canopy, 0.07, 0.07, 1.72, 6, pole, 0, 0.86, -1.42);
        cyl(THREE, canopy, 0.07, 0.07, 1.72, 6, pole, 0, 0.86, 1.42);
    }

    return {
        root,
        applyPose(anim = "stand", f = 0) {
            if (anim === "stand") {
                canopy.scale.set(1, 1, 1);
                canopy.rotation.set(0, 0, 0);
            } else if (anim === "pitch") {
                canopy.scale.set(1, f === 0 ? 0.32 : 0.72, 1);
                canopy.rotation.z = f === 0 ? 0.16 : 0.06;
            } else if (anim === "strike") {
                canopy.scale.set(1, f === 0 ? 0.68 : 0.24, 1);
                canopy.rotation.z = f === 0 ? -0.06 : -0.18;
            }
        }
    };
}

function buildCampfire(THREE, spec) {
    const root = new THREE.Group();
    const stone = M(THREE, spec.style === "brick" ? "#8E4A3A" : "#6C6E6E", 0.94);
    const log = M(THREE, "#4E3420", 0.95);
    const ash = M(THREE, "#3E3C38", 0.98);

    // Base ring / brick pit / tripod
    const count = spec.style === "brick" ? 8 : 7;
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        box(THREE, root, 0.38, 0.26, 0.30, stone, Math.cos(a) * 0.86, 0.13, Math.sin(a) * 0.86, 0, -a, 0);
    }
    cyl(THREE, root, 0.72, 0.78, 0.10, 12, ash, 0, 0.05, 0);
    for (const ry of [0.2, 1.25, 2.3]) {
        box(THREE, root, 1.15, 0.18, 0.18, log, 0, 0.22, 0, 0, ry, 0.20);
    }
    if (spec.style === "tripod") {
        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            cyl(THREE, root, 0.05, 0.06, 2.1, 6, log, Math.cos(a) * 0.56, 0.95, Math.sin(a) * 0.56, Math.sin(a) * -0.45, 0, Math.cos(a) * 0.45);
        }
    }

    const lowG = new THREE.Group(), medG = new THREE.Group(), highG = new THREE.Group();
    const fRed = M(THREE, "#FF5E14", 0.2, 0, 0xff4a08, 2.8);
    const fYel = M(THREE, "#FFB828", 0.2, 0, 0xffaa18, 3.2);
    cone(THREE, lowG, 0.34, 0.58, 7, fRed, 0, 0.48, 0, 0, 0, 0, true);
    cone(THREE, medG, 0.48, 0.95, 8, fRed, 0, 0.68, 0, 0, 0, 0, true);
    cone(THREE, medG, 0.28, 0.62, 7, fYel, 0.10, 0.56, -0.05, 0, 0, 0, true);
    cone(THREE, highG, 0.64, 1.38, 9, fRed, 0, 0.92, 0, 0, 0, 0, true);
    cone(THREE, highG, 0.42, 0.98, 8, fYel, -0.08, 0.80, 0.08, 0, 0, 0, true);
    cone(THREE, highG, 0.30, 0.72, 6, fYel, 0.22, 0.72, -0.14, 0, 0, 0, true);
    root.add(lowG, medG, highG);

    return {
        root,
        applyPose(anim = "med", f = 0) {
            makeSetVisible(lowG, anim === "low");
            makeSetVisible(medG, anim === "med");
            makeSetVisible(highG, anim === "high");
            const wobble = f % 2 === 0 ? 1.0 : 1.12;
            lowG.scale.set(1, wobble, 1);
            medG.scale.set(1, wobble, 1);
            highG.scale.set(1, wobble, 1);
        }
    };
}

function buildCampProp(THREE, spec) {
    const root = new THREE.Group();
    if (spec.prop === "bedroll") {
        const rolled = cyl(THREE, root, 0.34, 0.34, 1.55, 10, M(THREE, spec.coat, 0.94), 0, 0.34, 0, 0, 0, Math.PI / 2);
        const strap = cyl(THREE, rolled, 0.36, 0.36, 0.10, 10, M(THREE, spec.accent, 0.88), -0.42, 0, 0);
        strap.rotation.z = 0;
        const open = box(THREE, root, 1.32, 0.14, 2.35, M(THREE, spec.coat, 0.95), 0, 0.08, 0);
        return {
            root,
            applyPose(anim = "rolled") {
                makeSetVisible(rolled, anim === "rolled");
                makeSetVisible(open, anim === "open");
            }
        };
    }
    if (spec.prop === "kettle") {
        const wood = M(THREE, spec.accent, 0.92);
        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            cyl(THREE, root, 0.05, 0.06, 2.15, 6, wood, Math.cos(a) * 0.56, 0.96, Math.sin(a) * 0.56, Math.sin(a) * -0.44, 0, Math.cos(a) * 0.44);
        }
        cyl(THREE, root, 0.34, 0.38, 0.46, 10, M(THREE, spec.coat, 0.48, 0.65), 0, 0.72, 0);
        const steam = box(THREE, root, 0.32, 0.44, 0.32, M(THREE, "#ECEEE8", 1.0, 0, 0, 0, 0.48), 0, 1.24, 0, 0, 0, 0, true);
        return {
            root,
            applyPose(anim = "idle", f = 0) {
                makeSetVisible(steam, anim === "boil");
                steam.position.y = 1.18 + f * 0.18;
            }
        };
    }
    // Packs (3 pile arrangements)
    const p1 = box(THREE, root, 0.72, 0.68, 0.50, M(THREE, spec.coat, 0.94), -0.34, 0.34, 0, 0, 0.25, 0);
    const p2 = box(THREE, root, 0.66, 0.56, 0.48, M(THREE, spec.accent, 0.92), 0.38, 0.28, 0.14, 0, -0.35, 0);
    const p3 = cyl(THREE, root, 0.14, 0.14, 0.38, 10, M(THREE, "#6E767A", 0.52, 0.5), 0.05, 0.20, -0.46);
    return {
        root,
        applyPose(anim = "pile1") {
            makeSetVisible(p2, anim !== "pile1");
            makeSetVisible(p3, anim === "pile3");
            p1.rotation.y = anim === "pile2" ? -0.3 : 0.25;
        }
    };
}

function buildGuard(THREE, materials, spec) {
    const root = new THREE.Group();
    const rig = makeAdult(THREE, materials, spec);
    root.add(rig.root);
    // Wooden-stock 1950s rifle at shoulder/order
    const rifle = new THREE.Group();
    box(THREE, rifle, 0.08, 0.14, 1.62, M(THREE, "#6B4A2E", 0.85), 0, 0, -0.42);
    cyl(THREE, rifle, 0.025, 0.025, 1.05, 6, M(THREE, "#34383C", 0.45, 0.78), 0, 0.05, -0.85, Math.PI / 2, 0, 0);
    rig.rightArm.handMount.add(rifle);

    return {
        root,
        applyPose(anim = "stamp", f = 0, tf = 3) {
            resetRigPose(rig);
            if (anim === "stamp") {
                const lift = f % 2 === 0;
                rig.leftLeg.hip.rotation.set(lift ? 0.58 : 0, 0, 0);
                rig.leftLeg.knee.rotation.set(lift ? -0.85 : 0, 0, 0);
                rig.rightLeg.hip.rotation.set(!lift && f < tf - 1 ? 0.58 : 0, 0, 0);
                rig.rightLeg.knee.rotation.set(!lift && f < tf - 1 ? -0.85 : 0, 0, 0);
                rig.leftArm.shoulder.rotation.set(1.15, -0.35, 0.12);
                rig.rightArm.shoulder.rotation.set(0.85, 0.12, -0.06);
                rig.hips.position.y = lift ? 1.35 : 1.40;
            } else if (anim === "look") {
                rig.headGroup.rotation.y = f === 0 ? -0.55 : 0.55;
                rig.rightArm.shoulder.rotation.set(0.75, 0.12, -0.08);
            } else {
                rig.hips.position.y = 1.38 - f * 0.03;
            }
        }
    };
}

export function buildIdleLife(THREE, materials, spec) {
    if (spec.role === "cards-seat" || spec.role === "domino-seat" || spec.role === "backgammon-seat") {
        return buildSeatedCardPlayer(THREE, materials, spec);
    }
    if (spec.role === "prop-table" || spec.role === "prop-meal") {
        return buildTableProp(THREE, spec);
    }
    if (spec.role === "meal") return buildMealDiner(THREE, materials, spec);
    if (spec.role === "smoke" || spec.role === "smoke-pair") return buildSmoker(THREE, materials, spec);
    if (spec.role === "flirt" || spec.role === "flirt-pair") return buildFlirt(THREE, materials, spec);
    if (spec.role === "sleep") return buildSleeper(THREE, materials, spec);
    if (spec.role === "tent") return buildTent(THREE, spec);
    if (spec.role === "fire") return buildCampfire(THREE, spec);
    if (spec.role === "camp-prop") return buildCampProp(THREE, spec);
    if (spec.role === "guard") return buildGuard(THREE, materials, spec);
    throw new Error(`Unknown GV102 role: ${spec.role}`);
}
