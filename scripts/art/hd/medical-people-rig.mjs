/**
 * GV44 — Procedural 1947–1956 medical staff, ambulance crews & patients rigs.
 *
 * Built on `/hd/infantry-rig.mjs` matching TW07 & GV45 scale/lighting.
 * Strictly **NO red cross and NO red crescent** — pale-blue badge/armband
 * (`#7CC4E8`), plain green cotton scrubs + cap & mask for operating theatre,
 * dress/apron/cap for 1950s ward nurses.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose
} from "/hd/infantry-rig.mjs";

function mat(THREE, color, roughness = 0.86, metalness = 0.05) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addBox(THREE, parent, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
}

function addCyl(THREE, parent, rt, rb, h, segs, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
}

function buildOneMedPerson(THREE, materials, spec, seedOffset = 0) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: spec.coat,
        vestColor: spec.garment === "apron" ? spec.accent : spec.coat,
        helmetColor: spec.accent,
        bootsColor: spec.role.startsWith("patient") ? "#5C544E" : "#2D2A28",
        skinColor: spec.skin,
        accentColor: spec.accent,
        bulkScale: 0.93,
        seed: spec.seed + seedOffset
    });
    rig.root.traverse((o) => {
        if (o.isMesh && o.userData?.team) { o.visible = false; delete o.userData.team; }
        if (o.isMesh && o.geometry?.parameters?.width === 0.44 && o.position.z < -0.2) o.visible = false;
    });
    if (rig.backpackMount) rig.backpackMount.clear();

    // Pale-blue medical armband (ZERO red cross/crescent!)
    if (!spec.role.startsWith("patient") && spec.role !== "surgeon" && spec.role !== "theatre-nurse") {
        addCyl(THREE, rig.leftArm.shoulder, 0.16, 0.16, 0.14, 8, mat(THREE, "#7CC4E8", 0.72), 0, -0.18, 0);
    }

    // Garment silhouette
    if (spec.garment === "dress" || spec.garment === "apron") {
        const skirt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.45, 0.62, 0.88, 10),
            mat(THREE, spec.coat, 0.88)
        );
        skirt.position.set(0, -0.34, 0);
        rig.hips.add(skirt);
    }
    if (spec.garment === "apron") {
        addBox(THREE, rig.hips, 0.56, 0.78, 0.08, mat(THREE, "#F4F1EA", 0.88), 0, -0.04, -0.35);
    }

    // Headwear & surgical mask
    if (rig.helmetMount) {
        rig.helmetMount.clear();
        const h = spec.hat;
        if (h === "nurse-cap") {
            addBox(THREE, rig.helmetMount, 0.56, 0.22, 0.22, mat(THREE, "#F6F4EE", 0.82), 0, 0.18, -0.10);
            addBox(THREE, rig.helmetMount, 0.62, 0.14, 0.56, mat(THREE, "#3E2E22", 0.92), 0, 0.05, 0.06);
        } else if (h === "scrub-cap") {
            addCyl(THREE, rig.helmetMount, 0.34, 0.34, 0.24, 10, mat(THREE, "#587A62", 0.88), 0, 0.14, 0);
            // Cotton surgical mask
            addBox(THREE, rig.helmetMount, 0.52, 0.22, 0.14, mat(THREE, "#ECEAE2", 0.90), 0, -0.22, -0.34);
        } else if (h === "headscarf") {
            addBox(THREE, rig.helmetMount, 0.72, 0.62, 0.70, mat(THREE, spec.accent, 0.9), 0, -0.08, 0.08);
        } else if (h === "peaked-cap") {
            addCyl(THREE, rig.helmetMount, 0.38, 0.34, 0.22, 12, mat(THREE, spec.coat, 0.85), 0, 0.14, 0);
            addBox(THREE, rig.helmetMount, 0.54, 0.05, 0.26, mat(THREE, "#222428", 0.88), 0, 0.02, -0.32, 0.1, 0, 0);
            addCyl(THREE, rig.helmetMount, 0.35, 0.35, 0.06, 12, mat(THREE, "#7CC4E8", 0.78), 0, 0.06, 0);
        } else if (h === "flatcap") {
            addBox(THREE, rig.helmetMount, 0.64, 0.16, 0.68, mat(THREE, spec.coat, 0.88), 0, 0.08, 0.02);
            addBox(THREE, rig.helmetMount, 0.54, 0.05, 0.22, mat(THREE, "#2C2824", 0.9), 0, 0.01, -0.32, 0.08, 0, 0);
        } else {
            addBox(THREE, rig.helmetMount, 0.62, 0.22, 0.64, mat(THREE, "#3E2E22", 0.92), 0, 0.08, 0.04);
        }
    }

    // Trade props
    if (spec.role === "doctor" || spec.role === "midwife") {
        addBox(THREE, rig.rightArm.elbow, 0.24, 0.36, 0.52, mat(THREE, "#4A3628", 0.76), 0.12, -0.26, -0.10);
    } else if (spec.role === "chemist") {
        addCyl(THREE, rig.rightArm.elbow, 0.06, 0.13, 0.28, 8, mat(THREE, "#7CC4E8", 0.25, 0.15), 0, -0.04, -0.34);
    } else if (spec.role === "patient-crutches") {
        addCyl(THREE, rig.leftArm.elbow, 0.035, 0.035, 1.32, 6, mat(THREE, "#8C623C", 0.86), -0.08, -0.38, -0.12);
        addCyl(THREE, rig.rightArm.elbow, 0.035, 0.035, 1.32, 6, mat(THREE, "#8C623C", 0.86), 0.08, -0.38, -0.12);
    }

    return rig;
}

export function buildMedicalPerson(THREE, materials, spec) {
    const root = new THREE.Group();

    if (spec.role === "bearers") {
        const b1 = buildOneMedPerson(THREE, materials, spec, 0);
        const b2 = buildOneMedPerson(THREE, materials, spec, 1);
        b1.root.position.set(0, 0, -1.05);
        b2.root.position.set(0, 0, 1.05);
        const stretcher = new THREE.Group();
        addBox(THREE, stretcher, 0.76, 0.08, 1.98, mat(THREE, "#C8CCD0", 0.35, 0.75), 0, 0.92, 0);
        addBox(THREE, stretcher, 0.68, 0.10, 1.56, mat(THREE, "#7CC4E8", 0.84), 0, 0.98, 0);
        addBox(THREE, stretcher, 0.56, 0.12, 0.28, mat(THREE, "#F4F0E8", 0.82), 0, 1.02, -0.58);
        root.add(b1.root, b2.root, stretcher);
        return {
            root,
            applyPose: (anim, f = 0, t = 4) => {
                resetRigPose(b1); resetRigPose(b2);
                if (anim === "walk" || anim === "carry") {
                    applyWalkPose(b1, f, t);
                    applyWalkPose(b2, f, t);
                    b1.rightArm.shoulder.rotation.x = 0.55; b1.leftArm.shoulder.rotation.x = 0.55;
                    b2.rightArm.shoulder.rotation.x = -0.65; b2.leftArm.shoulder.rotation.x = -0.65;
                    stretcher.position.y = Math.abs(Math.sin((f / t) * Math.PI * 2)) * 0.05;
                } else {
                    applyBreath(b1, f / t); applyBreath(b2, f / t);
                    stretcher.position.y = -0.45;
                }
            }
        };
    }

    if (spec.role === "patient-wheelchair") {
        const rig = buildOneMedPerson(THREE, materials, spec, 0);
        const chair = new THREE.Group();
        const metal = mat(THREE, "#383C42", 0.45, 0.72);
        const wheels = [];
        for (const sx of [-0.52, 0.52]) {
            const w = addCyl(THREE, chair, 0.46, 0.46, 0.08, 12, metal, sx, 0.46, 0.08, 0, 0, Math.PI / 2);
            wheels.push(w);
        }
        addBox(THREE, chair, 0.92, 0.10, 0.82, metal, 0, 0.62, 0);
        addBox(THREE, chair, 0.92, 0.82, 0.10, metal, 0, 1.02, 0.36);
        addBox(THREE, chair, 0.84, 0.08, 0.42, metal, 0, 0.24, -0.46);
        rig.root.position.set(0, -0.18, 0.06);
        root.add(chair, rig.root);
        return {
            root,
            applyPose: (anim, f = 0, t = 4) => {
                resetRigPose(rig);
                rig.hips.position.y = 0.86;
                rig.leftLeg.hip.rotation.x = -1.32; rig.leftLeg.knee.rotation.x = 1.32;
                rig.rightLeg.hip.rotation.x = -1.32; rig.rightLeg.knee.rotation.x = 1.32;
                if (anim === "walk") {
                    const p = (f / Math.max(1, t)) * Math.PI * 2;
                    rig.leftArm.shoulder.rotation.x = -0.35 + Math.sin(p) * 0.32;
                    rig.rightArm.shoulder.rotation.x = -0.35 + Math.sin(p) * 0.32;
                    wheels.forEach((w) => { w.rotation.x = -p; });
                }
            }
        };
    }

    const rig = buildOneMedPerson(THREE, materials, spec, 0);
    root.add(rig.root);

    return {
        root,
        applyPose: (anim, f = 0, t = 4) => {
            resetRigPose(rig);
            const p = (f / Math.max(1, t)) * Math.PI * 2;
            const s = Math.sin(p);
            const c = Math.cos(p);

            if (anim === "walk") {
                applyWalkPose(rig, f, t);
                rig.torso.rotation.x = 0.06;
            } else if (anim === "run") {
                rig.hips.position.y = 1.24 + Math.abs(c) * 0.14;
                rig.torso.rotation.x = 0.30;
                rig.leftLeg.hip.rotation.x = s * 0.84;
                rig.leftLeg.knee.rotation.x = Math.max(0, -s * 0.65) + 0.22;
                rig.rightLeg.hip.rotation.x = -s * 0.84;
                rig.rightLeg.knee.rotation.x = Math.max(0, s * 0.65) + 0.22;
                rig.leftArm.shoulder.rotation.x = -s * 0.86;
                rig.rightArm.shoulder.rotation.x = s * 0.86;
            } else if (anim === "kneel-bandage") {
                rig.hips.position.y = 0.82;
                rig.torso.rotation.x = 0.48;
                rig.leftLeg.hip.rotation.x = -1.0; rig.leftLeg.knee.rotation.x = 1.3;
                rig.rightLeg.hip.rotation.x = -0.7; rig.rightLeg.knee.rotation.x = 1.2;
                rig.rightArm.shoulder.rotation.x = -1.0 + s * 0.22;
                rig.leftArm.shoulder.rotation.x = -0.9 - s * 0.22;
            } else if (anim === "comfort-wash") {
                applyBreath(rig, f / Math.max(1, t));
                rig.rightArm.shoulder.rotation.x = -0.95 + s * 0.18;
                rig.leftArm.shoulder.rotation.x = -0.95 - s * 0.18;
                rig.torso.rotation.y = s * 0.15;
            } else if (anim === "rest") {
                rig.hips.position.y = 0.88;
                rig.torso.rotation.x = 0.08;
                rig.leftLeg.hip.rotation.x = -1.28; rig.leftLeg.knee.rotation.x = 1.28;
                rig.rightLeg.hip.rotation.x = -1.28; rig.rightLeg.knee.rotation.x = 1.28;
            }
        }
    };
}
