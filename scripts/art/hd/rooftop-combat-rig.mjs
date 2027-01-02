/**
 * GV51 — Procedural 1950s rooftop soldier Three.js rig (16 facings).
 * Built on `/hd/infantry-rig.mjs` with team pads, stripe and sci-fi visor stripped.
 * Holds a 1950s wooden-stock rifle in `kneel`/`prone`/`fire`/`fallback` and
 * raises field glasses in `spot`. `team: false`, 0 `sheet.team.png`.
 */
import { createInfantryRig, resetRigPose, applyPronePose } from "/hd/infantry-rig.mjs";

const M = (THREE, color, roughness = 0.86, metalness = 0.08, emissive = 0x000000, emissiveIntensity = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });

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

function setVis(obj, v) {
    obj.userData.baseVisible = v;
    obj.visible = v;
    obj.traverse((o) => {
        o.userData.baseVisible = v;
        o.visible = v;
    });
}

export function buildRooftopSoldier(THREE, materials, spec) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: spec.coat,
        vestColor: spec.coat,
        helmetColor: spec.accent,
        bootsColor: "#282420",
        skinColor: spec.skin,
        accentColor: "#262626",
        bulkScale: 0.94,
        seed: spec.seed
    });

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

    // 1950s headgear (no team stripe)
    rig.helmetMount.clear();
    const hm = M(THREE, spec.accent, 0.85, 0.12);
    if (spec.hat === "alpine-hat") {
        cyl(THREE, rig.helmetMount, 0.46, 0.48, 0.05, 12, hm, 0, 0.02, 0);
        cyl(THREE, rig.helmetMount, 0.28, 0.34, 0.26, 10, hm, 0, 0.16, 0);
        box(THREE, rig.helmetMount, 0.05, 0.22, 0.06, M(THREE, "#E8E2D4", 0.8), 0.24, 0.24, -0.04, 0, 0, -0.32);
    } else {
        cyl(THREE, rig.helmetMount, 0.36, 0.42, 0.24, 12, hm, 0, 0.12, 0);
        box(THREE, rig.helmetMount, 0.76, 0.05, 0.78, hm, 0, 0.02, 0);
    }

    // 1950s wooden-stock rifle
    const rifle = new THREE.Group();
    box(THREE, rifle, 0.08, 0.13, 1.38, M(THREE, "#6E4C2E", 0.84), 0, 0, -0.38);
    cyl(THREE, rifle, 0.025, 0.025, 0.90, 6, M(THREE, "#34383C", 0.42, 0.78), 0, 0.05, -0.74, Math.PI / 2, 0, 0);
    const flash = box(THREE, rifle, 0.16, 0.16, 0.24, M(THREE, "#FFD048", 0.2, 0, 0xffa420, 3.2), 0, 0.05, -1.26, 0, 0, 0, true);
    rig.rightArm.handMount.add(rifle);

    // 1950s binocular field glasses
    const binos = new THREE.Group();
    cyl(THREE, binos, 0.075, 0.09, 0.24, 8, M(THREE, "#222426", 0.5, 0.6), -0.09, 0, -0.08, Math.PI / 2, 0, 0);
    cyl(THREE, binos, 0.075, 0.09, 0.24, 8, M(THREE, "#222426", 0.5, 0.6), 0.09, 0, -0.08, Math.PI / 2, 0, 0);
    rig.headGroup.add(binos);
    binos.position.set(0, 0.30, -0.30);

    return {
        root: rig.root,
        applyPose(anim = "kneel", f = 0) {
            setVis(binos, anim === "spot");
            setVis(rifle, anim !== "spot");
            setVis(flash, anim === "fire" && f === 0);

            if (anim === "prone") {
                applyPronePose(rig, f);
                return;
            }
            resetRigPose(rig);
            if (anim === "kneel") {
                rig.hips.position.y = 0.88 - f * 0.03;
                rig.torso.rotation.x = 0.22;
                rig.leftLeg.hip.rotation.set(1.25, 0.12, 0);
                rig.leftLeg.knee.rotation.set(-1.35, 0, 0);
                rig.rightLeg.hip.rotation.set(-0.35, -0.10, 0);
                rig.rightLeg.knee.rotation.set(-1.35, 0, 0);
                rig.rightArm.shoulder.rotation.set(1.10, 0.16, -0.06);
                rig.leftArm.shoulder.rotation.set(1.06, -0.36, 0.08);
            } else if (anim === "fire") {
                const kick = f === 0 ? 0.14 : 0.02;
                rig.hips.position.y = 0.88;
                rig.torso.rotation.x = 0.26 - kick * 0.5;
                rig.leftLeg.hip.rotation.set(1.25, 0.12, 0);
                rig.leftLeg.knee.rotation.set(-1.35, 0, 0);
                rig.rightLeg.hip.rotation.set(-0.35, -0.10, 0);
                rig.rightLeg.knee.rotation.set(-1.35, 0, 0);
                rig.rightArm.shoulder.rotation.set(1.38 + kick, 0.18, -0.05);
                rig.leftArm.shoulder.rotation.set(1.30 + kick, -0.38, 0.08);
            } else if (anim === "spot") {
                rig.hips.position.y = 0.94;
                rig.torso.rotation.x = 0.12;
                rig.headGroup.rotation.y = f === 0 ? -0.18 : 0.18;
                rig.leftLeg.hip.rotation.set(1.22, 0.12, 0);
                rig.leftLeg.knee.rotation.set(-1.32, 0, 0);
                rig.rightLeg.hip.rotation.set(-0.32, -0.10, 0);
                rig.rightLeg.knee.rotation.set(-1.32, 0, 0);
                rig.leftArm.shoulder.rotation.set(1.75, -0.22, 0.12);
                rig.leftArm.elbow.rotation.set(1.05, 0, 0);
                rig.rightArm.shoulder.rotation.set(1.75, 0.22, -0.12);
                rig.rightArm.elbow.rotation.set(1.05, 0, 0);
            } else if (anim === "fallback") {
                rig.hips.position.y = 0.72;
                rig.torso.rotation.x = 0.52;
                rig.headGroup.rotation.y = f === 0 ? 0.45 : -0.35;
                rig.leftLeg.hip.rotation.set(f === 0 ? 0.65 : -0.45, 0, 0);
                rig.leftLeg.knee.rotation.set(-0.85, 0, 0);
                rig.rightLeg.hip.rotation.set(f === 0 ? -0.45 : 0.65, 0, 0);
                rig.rightLeg.knee.rotation.set(-0.85, 0, 0);
                rig.rightArm.shoulder.rotation.set(0.65, 0.30, -0.22);
                rig.leftArm.shoulder.rotation.set(0.55, -0.20, 0.15);
            }
        }
    };
}
